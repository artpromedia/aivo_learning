import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { failedAttempts, renderFailedAttempts, safeLines } from "../print-failed-attempts.mjs";

const SCRIPT = resolve(fileURLToPath(new URL("../print-failed-attempts.mjs", import.meta.url)));

const failed = {
  kind: "attempt",
  flow: "learner-lesson-complete.yaml",
  attempt: 1,
  classification: "product-failure",
  debugDir: "/home/runner/.maestro/tests/2026-12-13_041500",
  lastRoot: "lesson-root-not-ready",
  hierarchyDigest: "We couldn't get this lesson ready.\n  Try again #lesson-retry",
  maestroLogTail: "Running flow learner-lesson-complete\nInputting text 4821\nAssertion is false: id: lesson-root-welcome is visible",
  adbCrashLog: "12-13 04:46:01.000 E AndroidRuntime: FATAL EXCEPTION: main",
};
const passed = { kind: "attempt", flow: "home.yaml", attempt: 1, classification: "passed" };
const final = { kind: "flow-final", flow: "learner-lesson-complete.yaml", status: "failed" };

const journal = (...records) => records.map((r) => (typeof r === "string" ? r : JSON.stringify(r))).join("\n");

test("only failing attempt records are selected, unreadable lines are counted", () => {
  const { attempts, unreadable } = failedAttempts(journal(passed, failed, final, "not json"));
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].flow, "learner-lesson-complete.yaml");
  assert.equal(unreadable, 1);
});

test("a failing attempt prints its screen, log tail and crash buffer as plain lines", () => {
  const text = renderFailedAttempts(journal(failed));
  assert.match(text, /^=== learner-lesson-complete\.yaml, attempt 1: product-failure$/m);
  assert.match(text, /^screen root at failure: lesson-root-not-ready$/m);
  assert.match(text, /^--- adb logcat -b crash ---\n12-13 04:46:01\.000 E AndroidRuntime: FATAL EXCEPTION: main$/m);
  assert.match(text, /^Assertion is false: id: lesson-root-welcome is visible$/m);
});

test("typed input never prints, from any field", () => {
  const text = renderFailedAttempts(
    journal({ ...failed, hierarchyDigest: "Inputting text 4821", adbCrashLog: "x\nInputting text 4821" }),
  );
  assert.doesNotMatch(text, /4821/);
  assert.deepEqual(safeLines("a\r\nInputting text 1\n\nb  "), ["a", "b"]);
});

test("an iOS attempt without a crash field prints no crash section; an empty one says so", () => {
  const { adbCrashLog, ...ios } = failed;
  assert.doesNotMatch(renderFailedAttempts(journal(ios)), /adb logcat/);
  assert.match(renderFailedAttempts(journal({ ...failed, adbCrashLog: null })), /\(crash buffer empty, or no device attached\)/);
});

test("output is bounded and says how many attempts were left out", () => {
  const many = Array.from({ length: 3 }, (_, i) => ({ ...failed, attempt: i + 1 }));
  const text = renderFailedAttempts(journal(...many), 2);
  assert.equal((text.match(/^=== /gm) ?? []).length, 2);
  assert.match(text, /1 more failing attempt\(s\) are in the raw journal above\./);
});

test("a journal with no failure says so", () => {
  assert.equal(renderFailedAttempts(journal(passed, final)), "No failing attempt is recorded in the journal.");
});

test("the CLI reads a journal file and exits 0, also when the file is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "failed-attempts-"));
  const path = join(dir, "journal.jsonl");
  writeFileSync(path, journal(passed, failed));
  assert.match(execFileSync(process.execPath, [SCRIPT, path], { encoding: "utf8" }), /FATAL EXCEPTION/);
  assert.equal(execFileSync(process.execPath, [SCRIPT, join(dir, "missing.jsonl")], { encoding: "utf8" }).trim(), "no journal written");
});

// ── M3 (D19, run 49390751469): every failed flow, not the shard's last ──

import { mkdirSync } from "node:fs";
import { commandTrail, MAX_TRAIL_LINES } from "../print-failed-attempts.mjs";

/** A shard's debug root: an early flow that failed twice, then a later flow that passed. */
function shardFixture() {
  const root = mkdtempSync(join(tmpdir(), "maestro-tests-"));
  const dirs = {
    first: join(root, "2026-12-14_220745"),
    second: join(root, "2026-12-14_221108"),
    lastPassed: join(root, "2026-12-14_221737"),
  };
  for (const dir of Object.values(dirs)) mkdirSync(dir);
  const failedLog = (n) =>
    [
      `Running flow language-family-parent attempt ${n}`,
      "onCommandStart: Tap on id: auth-email-input RUNNING",
      "Tapping on element: UiElement(text=Enter your email address)",
      "onCommandFinished: Tap on id: auth-email-input COMPLETED",
      "onCommandStart: Input text ${EMAIL} RUNNING",
      "Inputting text: parent@example.test",
      "some unrelated debug line",
    ].join("\n");
  writeFileSync(join(dirs.first, "maestro.log"), failedLog(1));
  writeFileSync(join(dirs.second, "maestro.log"), failedLog(2));
  writeFileSync(join(dirs.lastPassed, "maestro.log"), "Running flow login-learner\nonCommandFinished: Assert learner home COMPLETED");
  const attempt = (n, debugDir) => ({
    kind: "attempt",
    flow: "language-family-parent.yaml",
    attempt: n,
    classification: "infrastructure",
    classificationReason: "the JUnit failure matched the infrastructure signature /DeviceServerDiedException/i",
    failureText: "maestro.android.DeviceServerDiedException: Device server died during 'inputText' on emulator-5554",
    failingStep: "inputText (command 37), running",
    debugDir,
    lastRoot: null,
    hierarchyDigest: null,
    maestroLogTail: null,
  });
  const text = journal(
    attempt(1, dirs.first),
    attempt(2, dirs.second),
    { kind: "flow-final", flow: "language-family-parent.yaml", status: "failed", classification: "repeated-failure" },
    { kind: "attempt", flow: "login-learner.yaml", attempt: 1, classification: "passed" },
    { kind: "flow-final", flow: "login-learner.yaml", status: "passed" },
  );
  return { root, dirs, text };
}

test("a failed flow that is not the shard's last shows its step, failure text and its own command trail", () => {
  const { text } = shardFixture();
  const out = renderFailedAttempts(text, undefined, { readTrail: commandTrail });
  assert.match(out, /^=== language-family-parent\.yaml, attempt 1: infrastructure$/m);
  assert.match(out, /^=== language-family-parent\.yaml, attempt 2: infrastructure$/m);
  assert.match(out, /^why this class: the JUnit failure matched the infrastructure signature \/DeviceServerDiedException\/i$/m);
  assert.match(out, /^failing step: inputText \(command 37\), running$/m);
  assert.match(out, /^failure text: maestro\.android\.DeviceServerDiedException: Device server died during 'inputText'/m);
  // Each attempt's trail comes from its own directory.
  assert.match(out, /^Running flow language-family-parent attempt 1$/m);
  assert.match(out, /^Running flow language-family-parent attempt 2$/m);
  assert.match(out, /^onCommandStart: Input text \$\{EMAIL\} RUNNING$/m);
  // The passing last flow, whose directory is the newest, is not what is printed.
  assert.doesNotMatch(out, /login-learner/);
  // Typed input and non-command lines stay out.
  assert.doesNotMatch(out, /example\.test/);
  assert.doesNotMatch(out, /unrelated debug line/);
});

test("without --trail the report has no trail section; a missing directory is said, not thrown", () => {
  const { text } = shardFixture();
  assert.doesNotMatch(renderFailedAttempts(text), /command trail of this attempt/);
  const gone = journal({ kind: "attempt", flow: "a.yaml", attempt: 1, classification: "infrastructure", debugDir: "/nonexistent/dir" });
  const out = renderFailedAttempts(gone, undefined, { readTrail: commandTrail });
  assert.match(out, /^\(no maestro\.log in this attempt's debug directory\)$/m);
  assert.equal(commandTrail(null), "");
});

test("the command trail keeps the last lines only", () => {
  const dir = mkdtempSync(join(tmpdir(), "trail-"));
  const lines = Array.from({ length: MAX_TRAIL_LINES + 25 }, (_, i) => `onCommandStart: step ${i}`);
  writeFileSync(join(dir, "maestro.log"), lines.join("\n"));
  const trail = commandTrail(dir).split("\n");
  assert.equal(trail.length, MAX_TRAIL_LINES);
  assert.equal(trail.at(-1), `onCommandStart: step ${MAX_TRAIL_LINES + 24}`);
});

test("the CLI prints the trail of an early failed flow with --trail", () => {
  const { root, text } = shardFixture();
  const path = join(root, "journal.jsonl");
  writeFileSync(path, text);
  const out = execFileSync(process.execPath, [SCRIPT, path, "--trail"], { encoding: "utf8" });
  assert.match(out, /^--- command trail of this attempt \(typed input excluded\) ---\nRunning flow language-family-parent attempt 1$/m);
  assert.doesNotMatch(out, /login-learner/);
});
