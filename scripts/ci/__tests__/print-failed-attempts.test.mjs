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
