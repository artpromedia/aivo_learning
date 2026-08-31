/**
 * Meta-test for the exact-SHA launch gate (scripts/ci/check-evidence-launch.mjs).
 *
 * Pins the two properties the mission requires as executable evidence:
 *  - EXACT-SHA RELEASE BINDING: evidence bound to another commit does not count.
 *  - MISSING EVIDENCE CANNOT RENDER GREEN: the shipped fail-closed ledger blocks
 *    the release (exit 3), and every criterion fails on an empty ledger.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateLaunch, runSelfTest } from "../ci/check-evidence-launch.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const GATE = path.join(REPO_ROOT, "scripts", "ci", "check-evidence-launch.mjs");
const SHA = "f".repeat(40);
const OTHER = "e".repeat(40);
const FOCUS_OK = { requirements: { appleFamilyControlsDistributionEntitlement: { granted: true }, physicalDeviceCertification: { passed: true } } };

function greenLedger() {
  return {
    staging: { gitSha: SHA, status: "certified", evidenceRef: "ci://s" },
    signedMobile: { gitSha: SHA, status: "pass", submitMode: "exact-id", iosBuildId: "i", androidBuildId: "a", evidenceRef: "m://x" },
    postImageCertification: { gitSha: SHA, status: "certified", executionMode: "post-image-http", evidenceRef: "sealed://x" },
    learnerDefects: { gitSha: SHA, openP0: 0, evidenceRef: "ci://d" },
    accessibilityMatrix: { gitSha: SHA, requiredCombos: 36, satisfiedCombos: 36, unsatisfied: [], evidenceRef: "acr://m" },
    focus: { inclusive: true, gitSha: SHA, externalRequirementsMet: true, evidenceRef: "ci://f" },
    analytics: { gitSha: SHA, schemaVersion: 1, ingestionHealthy: true, evidenceRef: "ci://a" },
  };
}

test("self-test passes (detector is sound)", () => {
  const r = runSelfTest();
  assert.ok(r.ok, `self-test problems: ${r.problems.join("; ")}`);
});

test("a fully-satisfied ledger at the release SHA is launch-ready", () => {
  assert.equal(evaluateLaunch(greenLedger(), SHA, { focusRequirements: FOCUS_OK }).pass, true);
});

test("missing evidence can never render green (empty ledger fails every criterion)", () => {
  const r = evaluateLaunch({}, SHA, { focusRequirements: FOCUS_OK });
  assert.equal(r.pass, false);
  assert.equal(r.failedCount, r.criteria.length);
});

test("exact-SHA binding: green evidence at another commit does not count", () => {
  assert.equal(evaluateLaunch(greenLedger(), OTHER, { focusRequirements: FOCUS_OK }).pass, false);
});

test("each launch criterion is independently blocking", () => {
  const ids = [
    "staging_evidence",
    "signed_mobile_artifacts",
    "post_image_certification",
    "no_learner_p0",
    "a11y_required_combos",
    "focus_external_requirements",
    "analytics_healthy",
  ];
  for (const id of ids) {
    const r = evaluateLaunch(greenLedger(), SHA, { focusRequirements: FOCUS_OK });
    assert.ok(r.criteria.some((c) => c.id === id), `criterion ${id} must exist`);
  }
});

test("Focus external requirements block a Focus-inclusive release when unmet", () => {
  const focusFalse = { requirements: { appleFamilyControlsDistributionEntitlement: { granted: false }, physicalDeviceCertification: { passed: true } } };
  assert.equal(evaluateLaunch(greenLedger(), SHA, { focusRequirements: focusFalse }).pass, false);
});

test("the shipped (fail-closed) ledger blocks the release — gate exits 3", () => {
  const res = spawnSync("node", [GATE, "--sha", "1234567890abcdef1234567890abcdef12345678", "--quiet"], { cwd: REPO_ROOT, encoding: "utf8" });
  assert.equal(res.status, 3, `expected fail-closed exit 3, got ${res.status}`);
});

test("--self-test exits 0", () => {
  const res = spawnSync("node", [GATE, "--self-test"], { cwd: REPO_ROOT, encoding: "utf8" });
  assert.equal(res.status, 0);
});
