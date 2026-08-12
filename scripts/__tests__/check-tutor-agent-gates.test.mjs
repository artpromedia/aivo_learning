/**
 * Tests for the tutor-agent release gates (scripts/check-tutor-agent-gates.mjs).
 *
 * Three layers, mirroring how the other gate meta-tests pin behavior:
 *   1. the gate must PASS on the real tree (the acceptance criterion — a
 *      red gate on main means real drift, not a broken gate);
 *   2. the gate's --self-test must pass (each of the five checks is proven
 *      able to fail against sabotaged synthetic fixtures);
 *   3. the gate must FAIL CLOSED on a repo where the audited files are
 *      absent — inability to look is never a pass.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "check-tutor-agent-gates.mjs");
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function runGate(args) {
  try {
    const stdout = execFileSync(process.execPath, [GATE, ...args], { encoding: "utf8" });
    return { status: 0, stdout };
  } catch (err) {
    return { status: err.status ?? 1, stdout: String(err.stdout ?? "") + String(err.stderr ?? "") };
  }
}

test("gate passes on the current tree", () => {
  const { status, stdout } = runGate(["--repo", REPO_ROOT]);
  assert.equal(status, 0, `gate should pass on the committed tree, output:\n${stdout}`);
  assert.match(stdout, /PASS: total=/);
});

test("gate emits schema-shaped JSON evidence with zero blocking findings", () => {
  const { status, stdout } = runGate(["--repo", REPO_ROOT, "--json"]);
  assert.equal(status, 0);
  const doc = JSON.parse(stdout);
  assert.equal(doc.script, "check-tutor-agent-gates");
  assert.equal(doc.summary.p0 + doc.summary.p1, 0);
  assert.ok(Array.isArray(doc.findings));
});

test("--self-test proves every check can fail", () => {
  const { status, stdout } = runGate(["--self-test"]);
  assert.equal(status, 0, `self-test should pass, output:\n${stdout}`);
  assert.match(stdout, /SELF-TEST PASS/);
  // Every check id must appear as a caught sabotage — a check the
  // self-test stops exercising is a check that could silently rot.
  for (const check of [
    "profile-drift",
    "tool-parity",
    "dataset-manifests",
    "client-bypass",
    "no-online-training",
  ]) {
    assert.match(stdout, new RegExp(`caught by ${check}`), `self-test no longer proves "${check}" can fail`);
  }
});

test("gate fails closed on a repo with none of the audited files", () => {
  const empty = mkdtempSync(path.join(tmpdir(), "tutor-agent-gates-empty-"));
  try {
    const { status, stdout } = runGate(["--repo", empty, "--quiet"]);
    assert.equal(status, 1, "an empty repo must fail the gate, never pass by absence");
    assert.match(stdout, /FAIL: total=/);
    // All five checks must report they are unverifiable, not skip.
    for (const check of [
      "profile-drift",
      "tool-parity",
      "dataset-manifests",
      "client-bypass",
      "no-online-training",
    ]) {
      assert.match(stdout, new RegExp(`\\(${check}\\)`), `check "${check}" did not fail closed on an empty repo`);
    }
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
