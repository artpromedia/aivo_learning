// =============================================================================
// e2e-lane-result — the machine-readable lane classification (incident
// 2026-08-28): infra_failure / product_test_failure / test_plan_failure are
// derived from the per-flow journal, all three fail, and a lane with zero
// executed tests is never ok.
// =============================================================================
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLaneResult } from "../e2e-lane-result.mjs";

const final = (flow, status, classification, extra = {}) => ({
  kind: "flow-final",
  flow,
  status,
  classification,
  attempts: 1,
  durationMs: 1000,
  ...extra,
});

test("green lane: ok, no failure classes, counts identities hold", () => {
  const r = buildLaneResult({
    journalEntries: [final("a.yaml", "passed", "passed"), final("b.yaml", "passed", "passed")],
    plannedFlows: ["a.yaml", "b.yaml"],
    lane: "ios-device-small-iphone",
    platform: "ios",
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.failureClasses, []);
  assert.deepEqual(r.counts, { planned: 2, executed: 2, passed: 2, failed: 0, notExecuted: 0, missing: 0 });
  assert.equal(r.invariants.plannedEqualsAccounted, true);
  assert.equal(r.invariants.zeroExecuted, false);
});

test("product assertion failure → product_test_failure, never hidden", () => {
  const r = buildLaneResult({
    journalEntries: [
      final("a.yaml", "passed", "passed"),
      final("b.yaml", "failed", "product-failure", { failureMessage: "Assertion is false: id=login-cta" }),
    ],
    plannedFlows: ["a.yaml", "b.yaml"],
    lane: "l",
    platform: "android",
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.failureClasses, ["product_test_failure"]);
});

test("driver/device death → infra_failure", () => {
  const r = buildLaneResult({
    journalEntries: [final("a.yaml", "failed", "infrastructure"), final("b.yaml", "passed", "passed")],
    plannedFlows: ["a.yaml", "b.yaml"],
    lane: "l",
    platform: "ios",
  });
  assert.deepEqual(r.failureClasses, ["infra_failure"]);
});

test("not-executed (budget exhaustion) and missing records → test_plan_failure", () => {
  const r = buildLaneResult({
    journalEntries: [final("a.yaml", "passed", "passed"), final("b.yaml", "not-executed", "not-executed")],
    plannedFlows: ["a.yaml", "b.yaml", "c.yaml"], // c never journaled → missing
    lane: "l",
    platform: "android",
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.failureClasses, ["test_plan_failure"]);
  assert.deepEqual(r.counts, { planned: 3, executed: 1, passed: 1, failed: 0, notExecuted: 1, missing: 1 });
  assert.equal(r.invariants.plannedEqualsAccounted, true);
});

test("zero planned flows is a test_plan_failure — an empty plan is never green", () => {
  const r = buildLaneResult({ journalEntries: [], plannedFlows: [], lane: "l", platform: "ios" });
  assert.equal(r.ok, false);
  assert.deepEqual(r.failureClasses, ["test_plan_failure"]);
  assert.equal(r.invariants.zeroExecuted, true);
});

test("zero EXECUTED flows is a test_plan_failure even with a nonempty plan (provisioning died)", () => {
  const r = buildLaneResult({ journalEntries: [], plannedFlows: ["a.yaml", "b.yaml"], lane: "l", platform: "ios" });
  assert.equal(r.ok, false);
  assert.ok(r.failureClasses.includes("test_plan_failure"));
  assert.equal(r.counts.missing, 2);
});

test("mixed infra + product failures report BOTH classes", () => {
  const r = buildLaneResult({
    journalEntries: [
      final("a.yaml", "failed", "infrastructure"),
      final("b.yaml", "failed", "product-failure"),
      final("c.yaml", "passed", "passed"),
    ],
    plannedFlows: ["a.yaml", "b.yaml", "c.yaml"],
    lane: "l",
    platform: "android",
  });
  assert.deepEqual([...r.failureClasses].sort(), ["infra_failure", "product_test_failure"]);
});

test("device metadata rides in the result verbatim", () => {
  const deviceInfo = { platform: "ios", deviceName: "iPhone SE (3rd generation)", udid: "U", locale: "en_US", contentSize: "accessibility-medium" };
  const r = buildLaneResult({
    journalEntries: [final("a.yaml", "passed", "passed")],
    plannedFlows: ["a.yaml"],
    lane: "l",
    platform: "ios",
    deviceInfo,
  });
  assert.deepEqual(r.device, deviceInfo);
});

test("a repeated failure has its own class, fails the lane, and is not reported as infrastructure", () => {
  const r = buildLaneResult({
    journalEntries: [
      final("a.yaml", "failed", "repeated-failure", { failureMessage: "repeated failure: both attempts failed at inputText (command 37), running" }),
      final("b.yaml", "passed", "passed"),
    ],
    plannedFlows: ["a.yaml", "b.yaml"],
    lane: "android-shard5",
    platform: "android",
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.failureClasses, ["repeated_failure"]);
});
