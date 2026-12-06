#!/usr/bin/env node
// Convert the OpenCode JSON event stream (read from stdin) into a validated
// findings object. The stream never arrives through an argument, so no path is
// ever taken from model output or command-line input.

import { readFileSync } from "node:fs"

const MAX_FINDINGS = 50
const MAX_SUMMARY = 4_000
const MAX_BODY = 4_000
const MAX_TITLE = 160

function readInput() {
  try {
    return readFileSync(0, "utf8")
  } catch (error) {
    console.error(`Cannot read the OpenCode event stream from stdin: ${error.message}`)
    process.exit(1)
  }
}

function collectText(raw) {
  const chunks = []
  let sawJsonEvent = false
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    sawJsonEvent = true
    if (typeof event.part?.text === "string") chunks.push(event.part.text)
    else if (typeof event.text === "string") chunks.push(event.text)
  }
  if (chunks.length === 0) return sawJsonEvent ? "" : raw
  return chunks.join("")
}

const FENCE = "```"

// Scan fenced blocks by hand. Patterns such as
// /```(?:json)?\s*\n?([\s\S]*?)```/g backtrack super-linearly on repeated or
// unterminated fences, so keep the scan linear with indexOf.
function fencedBlocks(text) {
  const blocks = []
  let index = 0
  while (index <= text.length) {
    const open = text.indexOf(FENCE, index)
    if (open < 0) break

    let start = open + FENCE.length
    if (text.slice(start, start + 4).toLowerCase() === "json") start += 4
    while (start < text.length && text[start].trim() === "") start++

    const close = text.indexOf(FENCE, start)
    if (close < 0) break

    blocks.push(text.slice(start, close))
    index = close + FENCE.length
  }
  return blocks
}

function balancedObjects(text) {
  const objects = []
  let start = -1
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (char === "{") {
      if (depth === 0) start = i
      depth++
    } else if (char === "}") {
      if (depth > 0) {
        depth--
        if (depth === 0 && start >= 0) {
          objects.push(text.slice(start, i + 1))
          start = -1
        }
      }
    }
  }
  return objects
}

function parseCandidate(candidate) {
  try {
    const value = JSON.parse(candidate)
    return value && typeof value === "object" && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

function findReviewObject(text) {
  const trimmed = text.trim()
  const candidates = [trimmed, ...fencedBlocks(trimmed)]

  const first = trimmed.indexOf("{")
  const last = trimmed.lastIndexOf("}")
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1))

  candidates.push(...balancedObjects(trimmed))

  // Prefer the last valid object: models sometimes include an example before
  // the real answer.
  let fallback = null
  for (let i = candidates.length - 1; i >= 0; i--) {
    const value = parseCandidate(candidates[i])
    if (!value) continue
    if (Array.isArray(value.findings) || Array.isArray(value.issues) || Array.isArray(value.comments)) return value
    if (typeof value.summary === "string") fallback = fallback || value
  }
  return fallback
}

function text(value, limit) {
  return String(value ?? "").trim().slice(0, limit)
}

function normalizeFinding(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const file = text(value.path, 500).replace(/^\.?\//, "")
  const line = Number(value.line)
  if (!file || !Number.isInteger(line) || line <= 0) return null
  const side = text(value.side, 10).toUpperCase() === "LEFT" ? "LEFT" : "RIGHT"
  const severity = ["high", "medium", "low"].includes(text(value.severity, 10).toLowerCase())
    ? text(value.severity, 10).toLowerCase()
    : "medium"
  const confidence = ["high", "medium", "low"].includes(text(value.confidence, 10).toLowerCase())
    ? text(value.confidence, 10).toLowerCase()
    : "medium"
  const criterion = text(value.criterion ?? value.rc, 10).toUpperCase()
  const title = text(value.title, MAX_TITLE) || "Review finding"
  const body = text(value.body, MAX_BODY)
  if (!body) return null
  return {
    path: file,
    line,
    side,
    severity,
    confidence,
    criterion: /^RC(?:[1-9]|1[0-7])$/.test(criterion) ? criterion : "",
    title,
    body,
  }
}

function normalize(raw) {
  const summary = text(raw?.summary, MAX_SUMMARY)
  const source = Array.isArray(raw?.findings) ? raw.findings : Array.isArray(raw?.issues) ? raw.issues : []
  const findings = source.map(normalizeFinding).filter(Boolean).slice(0, MAX_FINDINGS)
  return { summary, findings }
}

const modelText = collectText(readInput())
const parsed = findReviewObject(modelText)

if (!parsed) {
  const result = {
    summary: text(modelText, MAX_SUMMARY) || "The review model did not return a parseable result.",
    findings: [],
    parse_error: true,
  }
  process.stdout.write(`${JSON.stringify(result)}\n`)
  process.exit(0)
}

const result = normalize(parsed)
if (!result.summary && result.findings.length === 0) {
  result.summary = "The review model returned no summary and no findings."
}

process.stdout.write(`${JSON.stringify(result)}\n`)
