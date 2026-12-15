#!/usr/bin/env node
/**
 * Print every failing Maestro attempt from a shard's journal in a form a
 * person can read in the job log.
 *
 * Why this exists. The job log used to show only the maestro.log of the LAST
 * debug directory, so a flow that failed early was described by whatever flow
 * ran after it. apps/mobile/scripts/run-maestro-flows.mjs now records each
 * failing attempt's own evidence in journal.jsonl while the device is still
 * up (`kind: "attempt"` records with debugDir, lastRoot, hierarchyDigest,
 * maestroLogTail and, on Android, adbCrashLog from `adb logcat -b crash`).
 * The raw journal is printed too, but its multi-line fields are escaped JSON.
 * This prints them as plain lines, per attempt.
 *
 * Safety. The runner already drops "Inputting text" lines and redacts PIN and
 * secret lines from maestroLogTail; this script drops "Inputting text" lines
 * again, from every multi-line field, so a journal written by an older runner
 * cannot print typed input. It prints nothing the raw journal does not.
 *
 * Usage: node scripts/ci/print-failed-attempts.mjs <journal.jsonl> [--trail]
 *   --trail  also print each failing attempt's command trail, read from the
 *            maestro.log in that attempt's own debug directory.
 * Always exits 0: it is evidence for a failure that is already reported.
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

export const MAX_ATTEMPTS = 20;
const TYPED_INPUT = /Inputting text/i;

/** Lines of a multi-line journal field, without typed input. */
export function safeLines(value) {
  if (typeof value !== "string") return [];
  return value
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0 && !TYPED_INPUT.test(line));
}

/** The failing attempt records of a journal, and how many lines were unreadable. */
export function failedAttempts(text) {
  const attempts = [];
  let unreadable = 0;
  for (const line of String(text).split(/\r?\n/)) {
    if (line.trim() === "") continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      unreadable += 1;
      continue;
    }
    if (!record || typeof record !== "object" || record.kind !== "attempt") continue;
    if (record.classification === "passed") continue;
    attempts.push(record);
  }
  return { attempts, unreadable };
}

const TRAIL_LINE = /Running flow|onCommandStart|onCommandFinished|Tapping on element|Launching app/;
export const MAX_TRAIL_LINES = 150;

/**
 * The command trail of ONE attempt, from the maestro.log in its own debug
 * directory (the journal's debugDir). The workflow used to print the trail of
 * the newest directory only, which belongs to the shard's last flow: in run
 * 49390751469 that flow passed, so the trail said nothing about the three
 * flows that failed before it.
 */
export function commandTrail(debugDir, maxLines = MAX_TRAIL_LINES) {
  if (typeof debugDir !== "string" || !debugDir) return "";
  const path = join(debugDir, "maestro.log");
  if (!existsSync(path)) return "";
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return "";
  }
  return text
    .split(/\r?\n/)
    .filter((line) => TRAIL_LINE.test(line) && !TYPED_INPUT.test(line))
    .slice(-maxLines)
    .join("\n");
}

function section(out, title, value, absent) {
  out.push(`--- ${title} ---`);
  const lines = safeLines(value);
  if (lines.length === 0) out.push(absent);
  else out.push(...lines);
}

/** The plain-text report for a journal's text. */
export function renderFailedAttempts(text, maxAttempts = MAX_ATTEMPTS, { readTrail = null } = {}) {
  const { attempts, unreadable } = failedAttempts(text);
  const out = [];
  if (attempts.length === 0) {
    out.push("No failing attempt is recorded in the journal.");
  }
  for (const record of attempts.slice(0, maxAttempts)) {
    const flow = typeof record.flow === "string" ? record.flow : "(unknown flow)";
    const attempt = Number.isInteger(record.attempt) ? record.attempt : "?";
    const classification = typeof record.classification === "string" ? record.classification : "(unclassified)";
    out.push(`=== ${flow}, attempt ${attempt}: ${classification}`);
    if (typeof record.classificationReason === "string" && record.classificationReason) out.push(`why this class: ${record.classificationReason}`);
    if (typeof record.failingStep === "string" && record.failingStep) out.push(`failing step: ${record.failingStep}`);
    for (const line of safeLines(record.failureText).slice(0, 1)) out.push(`failure text: ${line}`);
    if (typeof record.lastRoot === "string" && record.lastRoot) out.push(`screen root at failure: ${record.lastRoot}`);
    if (typeof record.debugDir === "string" && record.debugDir) out.push(`debug directory: ${record.debugDir}`);
    section(out, "screen at failure (text digest)", record.hierarchyDigest, "(no screen hierarchy recorded)");
    section(out, "maestro log tail (typed input excluded)", record.maestroLogTail, "(no maestro log recorded)");
    if ("adbCrashLog" in record) {
      section(out, "adb logcat -b crash", record.adbCrashLog, "(crash buffer empty, or no device attached)");
    }
    if (readTrail) {
      section(out, "command trail of this attempt (typed input excluded)", readTrail(record.debugDir), "(no maestro.log in this attempt's debug directory)");
    }
  }
  if (attempts.length > maxAttempts) {
    out.push(`${attempts.length - maxAttempts} more failing attempt(s) are in the raw journal above.`);
  }
  if (unreadable > 0) out.push(`${unreadable} journal line(s) were not JSON and were skipped.`);
  return out.join("\n");
}

function main(argv) {
  const path = argv[2];
  if (!path || !existsSync(path)) {
    console.log("no journal written");
    return;
  }
  const readTrail = argv.includes("--trail") ? commandTrail : null;
  console.log(renderFailedAttempts(readFileSync(path, "utf8"), MAX_ATTEMPTS, { readTrail }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv);
}
