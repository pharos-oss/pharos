#!/usr/bin/env node
// Resolve the pull request, trust decision, and review input for the workflow.
// This script only reads event data and the GitHub API. It never executes PR code.

import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const TRUSTED_ASSOCIATIONS = new Set(["OWNER", "MEMBER", "COLLABORATOR"])
const COMMAND_RE = /(^|\s)\/(?:opencode|oc)(?=\s|$)/i
const MAX_DIFF_CHARS = 180_000
const MAX_BODY_CHARS = 8_000
const MAX_FOCUS_CHARS = 2_000

const eventName = process.env.EVENT_NAME || ""
const eventPath = process.env.GITHUB_EVENT_PATH
const repository = process.env.REPOSITORY || process.env.GITHUB_REPOSITORY || ""
const reviewDir = process.env.REVIEW_DIR || path.join(process.env.RUNNER_TEMP || "/tmp", "opencode-review")
const outputFile = process.env.GITHUB_OUTPUT

mkdirSync(reviewDir, { recursive: true })

function setOutput(key, value) {
  const text = String(value ?? "").replace(/\r?\n/g, " ")
  if (outputFile) {
    writeFileSync(outputFile, `${key}=${text}\n`, { flag: "a" })
  }
  console.log(`Output ${key}=${text}`)
}

function skip(reason) {
  console.log(`Skipping review: ${reason}`)
  setOutput("should_run", "false")
  setOutput("skip_reason", reason)
  process.exit(0)
}

function readEvent() {
  if (!eventPath) skip("GITHUB_EVENT_PATH is not set")
  try {
    return JSON.parse(readFileSync(eventPath, "utf8"))
  } catch (error) {
    skip(`cannot read event payload: ${error.message}`)
  }
}

function gh(args) {
  return execFileSync("gh", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GH_TOKEN: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "" },
    stdio: ["ignore", "pipe", "pipe"],
  })
}

function ghJson(args) {
  return JSON.parse(gh(args))
}

function clean(value) {
  return String(value ?? "").trim()
}

function truncate(text, limit) {
  const value = String(text ?? "")
  if (value.length <= limit) return value
  return `${value.slice(0, limit)}\n\n[truncated ${value.length - limit} characters]`
}

function commandFocus(body) {
  return clean(String(body ?? "").replace(COMMAND_RE, " ")).slice(0, MAX_FOCUS_CHARS)
}

function isBot(user) {
  return user?.type === "Bot" || /\[bot\]$/i.test(user?.login || "")
}

function sameRepository(fullName) {
  return clean(fullName).toLowerCase() === clean(repository).toLowerCase()
}

function fetchPullRequest(number) {
  return ghJson(["api", `repos/${repository}/pulls/${number}`])
}

function parseChangedFiles(diff) {
  const files = []
  for (const line of String(diff).split("\n")) {
    if (line.startsWith("+++ b/")) {
      const name = line.slice(6).trim()
      if (name && name !== "/dev/null" && !files.includes(name)) files.push(name)
    }
  }
  return files
}

const event = readEvent()
let mode = "review"
let triggerKind = "auto"
let prNumber = 0
let commentId = ""
let focus = ""
let commentContext = null
let pullRequest = null

if (eventName === "pull_request") {
  const pr = event.pull_request
  if (!pr) skip("event has no pull_request payload")
  if (pr.draft) skip("draft pull request")
  if (isBot(pr.user)) skip("pull request author is a bot")
  if (!TRUSTED_ASSOCIATIONS.has(pr.author_association)) skip("pull request author is not a trusted collaborator")
  if (!sameRepository(pr.head?.repo?.full_name)) skip("automatic reviews are limited to same-repository pull requests")
  prNumber = pr.number
  pullRequest = {
    number: pr.number,
    title: pr.title,
    body: pr.body,
    user: pr.user,
    author_association: pr.author_association,
    draft: pr.draft,
    state: pr.state,
    html_url: pr.html_url,
    head: { sha: pr.head.sha, ref: pr.head.ref, repo: pr.head.repo },
    base: { sha: pr.base.sha, ref: pr.base.ref, repo: pr.base.repo },
    changed_files: pr.changed_files,
    additions: pr.additions,
    deletions: pr.deletions,
  }
} else if (eventName === "issue_comment") {
  const issue = event.issue
  const comment = event.comment
  if (!issue?.pull_request) skip("comment is not on a pull request")
  if (!COMMAND_RE.test(comment?.body || "")) skip("comment does not contain /opencode or /oc")
  if (isBot(comment?.user)) skip("comment author is a bot")
  if (!TRUSTED_ASSOCIATIONS.has(comment?.author_association)) skip("comment author is not a trusted collaborator")
  prNumber = issue.number
  triggerKind = "command"
  focus = commandFocus(comment.body)
} else if (eventName === "pull_request_review_comment") {
  const pr = event.pull_request
  const comment = event.comment
  if (!pr || !comment) skip("event has no pull_request_review_comment payload")
  if (!COMMAND_RE.test(comment.body || "")) skip("review comment does not contain /opencode or /oc")
  if (isBot(comment.user)) skip("comment author is a bot")
  if (!TRUSTED_ASSOCIATIONS.has(comment.author_association)) skip("comment author is not a trusted collaborator")
  prNumber = pr.number
  triggerKind = "command"
  mode = "reply"
  commentId = comment.id
  focus = commandFocus(comment.body)
  commentContext = {
    id: comment.id,
    path: comment.path,
    line: comment.line ?? comment.original_line,
    side: comment.side || "RIGHT",
    diff_hunk: comment.diff_hunk,
    body: comment.body,
    url: comment.html_url,
  }
} else if (eventName === "workflow_dispatch") {
  const input = process.env.INPUT_PR || event.inputs?.pr
  prNumber = Number(input)
  if (!Number.isInteger(prNumber) || prNumber <= 0) skip("workflow_dispatch input 'pr' is not a positive integer")
  triggerKind = "manual"
  focus = clean(process.env.INPUT_FOCUS || event.inputs?.focus || "").slice(0, MAX_FOCUS_CHARS)
} else {
  skip(`unsupported event: ${eventName}`)
}

if (!repository) skip("repository is not set")
if (!prNumber) skip("pull request number is missing")

if (!pullRequest) {
  pullRequest = fetchPullRequest(prNumber)
}

if (pullRequest.state && pullRequest.state !== "open") skip("pull request is not open")

const headSha = clean(pullRequest.head?.sha)
const baseSha = clean(pullRequest.base?.sha)
const headRepo = clean(pullRequest.head?.repo?.full_name)
const baseRepo = clean(pullRequest.base?.repo?.full_name)
if (!headSha) skip("pull request head SHA is missing")

let diff = ""
try {
  diff = gh(["pr", "diff", String(prNumber), "--repo", repository, "--patch", "--color", "never"])
} catch (error) {
  console.log(`::warning::Could not read the pull request diff: ${error.message}`)
}

if (!diff.trim()) skip("pull request has no textual diff")

const changedFiles = parseChangedFiles(diff)
const model = clean(process.env.OPENCODE_MODEL) || "opencode/deepseek-v4.1-flash-free"
const diffFile = path.join(reviewDir, "pr.diff")
const inputFile = path.join(reviewDir, "review-input.md")
const contextFile = path.join(reviewDir, "context.json")

writeFileSync(diffFile, diff)

const lines = [
  "# Pull request review input",
  "",
  `- Repository: \`${repository}\``,
  `- Pull request: #${prNumber}`,
  `- Title: ${clean(pullRequest.title) || "(no title)"}`,
  `- Author: @${clean(pullRequest.user?.login) || "unknown"} (${clean(pullRequest.author_association) || "unknown"})`,
  `- Base: \`${clean(pullRequest.base?.ref) || "?"}\` (${baseSha.slice(0, 12)})`,
  `- Head: \`${clean(pullRequest.head?.ref) || "?"}\` (${headSha.slice(0, 12)})`,
  `- URL: ${clean(pullRequest.html_url)}`,
  "",
]

if (pullRequest.body) {
  lines.push("## Description", "", truncate(pullRequest.body, MAX_BODY_CHARS), "")
}

if (focus) {
  lines.push("## Review focus", "", focus, "")
}

if (commentContext) {
  lines.push(
    "## Inline comment context",
    "",
    `- File: \`${commentContext.path || "unknown"}\``,
    `- Line: ${commentContext.line ?? "unknown"}`,
    `- Side: ${commentContext.side || "RIGHT"}`,
    "",
    "The comment that requested this review:",
    "",
    truncate(commentContext.body, MAX_BODY_CHARS),
    "",
  )
  if (commentContext.diff_hunk) {
    lines.push("Diff hunk around the comment:", "", "````diff", commentContext.diff_hunk, "````", "")
  }
}

lines.push(
  "## Changed files",
  "",
  ...(changedFiles.length ? changedFiles.map((file) => `- \`${file}\``) : ["- (could not parse the changed-file list)"]),
  "",
  "## Diff",
  "",
  "````diff",
  truncate(diff, MAX_DIFF_CHARS),
  "````",
  "",
)

writeFileSync(inputFile, lines.join("\n"))

const context = {
  mode,
  trigger_kind: triggerKind,
  repository,
  pr_number: prNumber,
  head_sha: headSha,
  base_sha: baseSha,
  head_repo: headRepo,
  base_repo: baseRepo,
  comment_id: commentId,
  focus,
  title: clean(pullRequest.title),
  url: clean(pullRequest.html_url),
  model,
  diff_file: diffFile,
  input_file: inputFile,
}

writeFileSync(contextFile, `${JSON.stringify(context, null, 2)}\n`)

setOutput("should_run", "true")
setOutput("mode", mode)
setOutput("trigger_kind", triggerKind)
setOutput("pr_number", prNumber)
setOutput("head_sha", headSha)
setOutput("base_sha", baseSha)
setOutput("head_repo", headRepo)
setOutput("comment_id", commentId)
setOutput("focus", focus)

console.log(`Resolved ${mode} review for PR #${prNumber} at ${headSha.slice(0, 12)} (${triggerKind}).`)
console.log(`Changed files: ${changedFiles.length}; diff characters: ${diff.length}.`)
