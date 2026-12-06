#!/usr/bin/env node
// Post a GitHub pull request review with optional inline comments.
// The model output is never trusted for API paths or line numbers: findings are
// anchored only when they match a line that actually exists in the diff.

import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const MAX_INLINE_COMMENTS = 30
const MAX_BODY = 60_000
const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 }
const REPOSITORY_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

function readJson(file, label) {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch (error) {
    console.error(`Cannot read ${label} (${file}): ${error.message}`)
    process.exit(1)
  }
}

function readText(file, label) {
  try {
    return readFileSync(file, "utf8")
  } catch (error) {
    console.error(`Cannot read ${label} (${file}): ${error.message}`)
    process.exit(1)
  }
}

function normalizePath(value) {
  return String(value ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/^[ab]\//, "")
}

function escapeMentions(value) {
  return String(value ?? "").replace(/@(?=[A-Za-z0-9_-])/g, "@\u200b")
}

function truncate(value, limit) {
  const text = String(value ?? "")
  return text.length <= limit ? text : `${text.slice(0, limit)}\n\n[truncated]`
}

// Collapse untrusted API output to a single printable line before it reaches a
// log sink, so a crafted error body cannot inject new log entries.
function safeMessage(value, limit = 500) {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, limit)
}

function errorDetail(body) {
  if (body && typeof body === "object" && typeof body.message === "string") return body.message
  if (typeof body === "string") return body
  return "no message"
}

function parseDiff(diff) {
  const files = new Map()
  let current = null
  let inHunk = false
  let oldLine = 0
  let newLine = 0

  function ensure(pathname) {
    if (!pathname) return null
    if (!files.has(pathname)) files.set(pathname, { right: new Set(), left: new Set() })
    return files.get(pathname)
  }

  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith("diff --git ")) {
      current = { path: null, oldPath: null }
      inHunk = false
      continue
    }
    if (!current) continue

    if (!inHunk && line.startsWith("--- a/")) {
      current.oldPath = normalizePath(line.slice(6))
      continue
    }
    if (!inHunk && line.startsWith("--- /dev/null")) {
      current.oldPath = null
      continue
    }
    if (!inHunk && line.startsWith("+++ b/")) {
      current.path = normalizePath(line.slice(6))
      ensure(current.path)
      continue
    }
    if (!inHunk && line.startsWith("+++ /dev/null")) {
      current.path = current.oldPath
      ensure(current.path)
      continue
    }

    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      inHunk = true
      continue
    }

    if (!inHunk) continue

    const file = current.path ? ensure(current.path) : null
    if (!file) continue

    if (line.startsWith("+")) {
      file.right.add(newLine)
      newLine++
    } else if (line.startsWith("-")) {
      file.left.add(oldLine)
      oldLine++
    } else if (line.startsWith(" ")) {
      file.right.add(newLine)
      file.left.add(oldLine)
      newLine++
      oldLine++
    }
  }

  return files
}

function isValidLine(files, finding) {
  const file = files.get(normalizePath(finding.path))
  if (!file) return false
  const lines = finding.side === "LEFT" ? file.left : file.right
  return lines.has(Number(finding.line))
}

function severityLabel(value) {
  return ["high", "medium", "low"].includes(String(value).toLowerCase())
    ? String(value).toLowerCase()
    : "medium"
}

function formatFinding(finding, includeLocation = true) {
  const location = includeLocation ? `\`${finding.path}:${finding.line}\` — ` : ""
  const checklist = finding.criterion ? ` · Checklist: ${finding.criterion}` : ""
  return [
    `**${location}${escapeMentions(finding.title)}**`,
    "",
    escapeMentions(truncate(finding.body, 8_000)),
    "",
    `<sub>Severity: ${severityLabel(finding.severity)} · Confidence: ${severityLabel(finding.confidence)}${checklist}</sub>`,
  ].join("\n")
}

function formatFindingList(findings, includeLocation = true) {
  if (findings.length === 0) return ""
  return findings
    .map((finding) => `- ${formatFinding(finding, includeLocation).replace(/\n/g, "\n  ")}`)
    .join("\n\n")
}

function buildReviewBody({ summary, inlineFindings, unanchoredFindings, model, headSha, includeAllFindings, note }) {
  const parts = ["## OpenCode review", ""]

  if (summary) {
    parts.push(escapeMentions(truncate(summary, 8_000)), "")
  } else if (inlineFindings.length === 0 && unanchoredFindings.length === 0) {
    parts.push("No substantive issues found.", "")
  } else if (inlineFindings.length > 0 && unanchoredFindings.length === 0) {
    parts.push("See the inline comments for details.", "")
  }

  if (note) parts.push(`> ${note}`, "")

  if (unanchoredFindings.length > 0) {
    parts.push("### Findings that could not be anchored to a diff line", "")
    parts.push(formatFindingList(unanchoredFindings, true), "")
  }

  if (includeAllFindings && inlineFindings.length > 0) {
    parts.push("### Findings", "")
    parts.push(formatFindingList(inlineFindings, true), "")
  }

  parts.push(
    "<sub>Reviewed by OpenCode with `" +
      escapeMentions(model || "unknown model") +
      "` at `" +
      String(headSha || "").slice(0, 12) +
      "`.</sub>",
  )

  return truncate(parts.join("\n"), MAX_BODY)
}

function buildReplyBody({ summary, findings, model, headSha }) {
  const parts = ["### OpenCode review", ""]
  if (summary) parts.push(escapeMentions(truncate(summary, 8_000)), "")
  if (findings.length > 0) {
    parts.push(formatFindingList(findings, true), "")
  } else if (!summary) {
    parts.push("No substantive issues found.", "")
  }
  parts.push(
    "<sub>Reviewed by OpenCode with `" +
      escapeMentions(model || "unknown model") +
      "` at `" +
      String(headSha || "").slice(0, 12) +
      "`.</sub>",
  )
  return truncate(parts.join("\n"), MAX_BODY)
}

async function request(url, payload, token) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "opencode-review",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify(payload),
  })
  const text = await response.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { ok: response.ok, status: response.status, body }
}

const reviewDir = process.env.REVIEW_DIR || path.join(process.env.RUNNER_TEMP || "/tmp", "opencode-review")
const context = readJson(process.env.CONTEXT_FILE || path.join(reviewDir, "context.json"), "context")
const findings = readJson(process.env.FINDINGS_FILE || path.join(reviewDir, "findings.json"), "findings")
const diff = readText(context.diff_file, "diff")

const repository = String(process.env.GITHUB_REPOSITORY || "").trim()
const token = process.env.GITHUB_TOKEN || ""
const apiUrl = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/$/, "")
const dryRun = ["1", "true"].includes(String(process.env.DRY_RUN || "").toLowerCase())
const prNumber = Number(process.env.PR_NUMBER)
const commentId = Number(process.env.COMMENT_ID)
let model = context.model || process.env.OPENCODE_MODEL || "opencode/deepseek-v4.1-flash-free"
try {
  const used = readFileSync(path.join(reviewDir, "model-used.txt"), "utf8").trim()
  if (used) model = used
} catch {
  // No fallback was used; keep the configured model.
}
const headSha = context.head_sha || ""
const summary = String(findings.summary || "")
const allFindings = Array.isArray(findings.findings) ? findings.findings : []
const parseError = Boolean(findings.parse_error)

if (!REPOSITORY_RE.test(repository)) {
  console.error("GITHUB_REPOSITORY is missing or not in owner/name form")
  process.exit(1)
}
if (!Number.isInteger(prNumber) || prNumber <= 0) {
  console.error("PR_NUMBER is missing or not a positive integer")
  process.exit(1)
}
if (!dryRun && !token) {
  console.error("GITHUB_TOKEN is not set")
  process.exit(1)
}

if (context.mode === "reply") {
  if (!Number.isInteger(commentId) || commentId <= 0) {
    console.error("Reply mode requires a numeric comment_id")
    process.exit(1)
  }
  const replyBody = buildReplyBody({ summary, findings: allFindings, model, headSha })
  const url = `${apiUrl}/repos/${repository}/pulls/${prNumber}/comments/${commentId}/replies`
  const payload = { body: replyBody }

  if (dryRun) {
    writeFileSync(path.join(reviewDir, "dry-run-reply.json"), `${JSON.stringify({ url, payload }, null, 2)}\n`)
    console.log("Dry run: wrote the reply payload to the review directory.")
    process.exit(0)
  }

  const result = await request(url, payload, token)
  if (!result.ok) {
    console.error(`GitHub API error ${result.status}: ${safeMessage(errorDetail(result.body))}`)
    process.exit(1)
  }
  console.log(`Posted reply for comment ${commentId}.`)
  process.exit(0)
}

if (context.trigger_kind === "auto" && allFindings.length === 0) {
  console.log("Automatic review found no actionable findings; no comment posted.")
  process.exit(0)
}

const files = parseDiff(diff)
const sorted = [...allFindings].sort((a, b) => {
  const severity = (SEVERITY_ORDER[a.severity] ?? 1) - (SEVERITY_ORDER[b.severity] ?? 1)
  if (severity !== 0) return severity
  const fileOrder = String(a.path).localeCompare(String(b.path))
  if (fileOrder !== 0) return fileOrder
  return Number(a.line) - Number(b.line)
})

const inlineFindings = []
const unanchoredFindings = []

for (const finding of sorted) {
  if (inlineFindings.length < MAX_INLINE_COMMENTS && isValidLine(files, finding)) {
    inlineFindings.push(finding)
  } else {
    unanchoredFindings.push(finding)
  }
}

const note = parseError
  ? "The review model did not return the expected JSON. The summary below is its raw output."
  : ""

const body = buildReviewBody({
  summary,
  inlineFindings,
  unanchoredFindings,
  model,
  headSha,
  includeAllFindings: false,
  note,
})

const comments = inlineFindings.map((finding) => ({
  path: normalizePath(finding.path),
  line: Number(finding.line),
  side: finding.side === "LEFT" ? "LEFT" : "RIGHT",
  body: formatFinding(finding, false),
}))

const reviewUrl = `${apiUrl}/repos/${repository}/pulls/${prNumber}/reviews`
const payload = {
  commit_id: headSha,
  event: "COMMENT",
  body,
}
if (comments.length > 0) payload.comments = comments

if (dryRun) {
  writeFileSync(path.join(reviewDir, "dry-run-review.json"), `${JSON.stringify({ url: reviewUrl, payload }, null, 2)}\n`)
  console.log("Dry run: wrote the review payload to the review directory.")
  process.exit(0)
}

let result = await request(reviewUrl, payload, token)

if (!result.ok && result.status === 422 && comments.length > 0) {
  console.error("GitHub rejected the inline comments; retrying with a summary-only review.")
  const fallbackBody = buildReviewBody({
    summary,
    inlineFindings,
    unanchoredFindings,
    model,
    headSha,
    includeAllFindings: true,
    note: "GitHub rejected the inline comments, so all findings are listed below.",
  })
  result = await request(
    reviewUrl,
    { commit_id: headSha, event: "COMMENT", body: fallbackBody },
    token,
  )
}

if (!result.ok) {
  console.error(`GitHub API error ${result.status}: ${safeMessage(errorDetail(result.body))}`)
  process.exit(1)
}

console.log(`Posted review with ${comments.length} inline comment(s).`)
