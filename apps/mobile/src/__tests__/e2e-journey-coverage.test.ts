import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error — plain .mjs module loaded by the node runner
import { coverageLedger, validateJourneyCoverage } from "../../scripts/e2e-journey-coverage.mjs";
// @ts-expect-error — plain .mjs module loaded by the node runner
import { testPlanDigest, TEST_PLAN_SCHEMA } from "../../scripts/e2e-test-plan.mjs";
// @ts-expect-error — plain .mjs module loaded by the node runner
import { REQUIRED_SERVED_SURFACES } from "../../../../scripts/ci/verify-e2e-certification.mjs";

test("the mandatory coverage register resolves all flows and documents every exception", () => {
  assert.deepEqual(validateJourneyCoverage(), []);
});

test("validation rejects missing, contradictory, and incomplete coverage", () => {
  const exception = {
    reason: "A deterministic device fixture is unavailable.",
    compensatingEvidence: "A component test exercises the boundary.",
    reEnable: "Provision the synthetic per-platform fixture.",
  };
  assert.deepEqual(validateJourneyCoverage({
    "no-assertion": {},
    "both-assertions": { flows: ["login-learner.yaml"], exception },
    "missing-file": { flows: ["missing-coverage-flow.yaml"] },
    "short-exception": { exception: { ...exception, reEnable: "" } },
  }), [
    "no-assertion: must have flows XOR exception",
    "both-assertions: must have flows XOR exception",
    "missing-file: flow missing-coverage-flow.yaml does not exist",
    "short-exception: exception.reEnable missing or too thin",
  ]);
});

test("the ledger reports the latest candidate receipt separately for each required platform", () => {
  const manifestId = "learner-today";
  const webSpec = "e2e/tests/today.spec.ts";
  const flowName = "learner-stage-today.yaml";
  const journey = {
    id: manifestId,
    requiredPlatforms: ["web", "android", "ios"],
    evidence: {
      webPlaywrightSpec: webSpec,
      androidMaestroFlow: `apps/mobile/.maestro/flows/${flowName}`,
      iosMaestroFlow: { debt: "pending candidate fixture" },
    },
  };
  const commit = "a".repeat(40);
  const digest = "b".repeat(64);
  const receipt = {
    schema: "aivo.e2e-closure-journey-receipt/1",
    receiptId: "latest-web",
    sha: commit,
    journeyId: manifestId,
    evidence: webSpec,
    platform: "web",
    finishedAt: "2026-11-28T12:00:00Z",
    outcome: "failed",
  };
  const plan = {
    schema: TEST_PLAN_SCHEMA,
    releaseSha: commit,
    timingBaselineSha256: digest,
    journeyGroupsSha256: digest,
    shards: { android: [{ flows: flowName }] },
  };
  const certification = {
    e2eCertificationVersion: 1,
    workflow: "mobile-e2e.yml",
    sha: commit,
    runId: "123",
    runAttempt: "2",
    platform: "android",
    artifact: { sha256: digest },
    flows: [{ flow: flowName, status: "passed", finishedAt: "2026-11-28T12:01:00Z" }],
    testPlan: { schema: TEST_PLAN_SCHEMA, record: plan, digest: testPlanDigest(plan), lane: "android" },
    servedRelease: {
      verified: true,
      surfaces: REQUIRED_SERVED_SURFACES.map((name: string) => ({ name, sha: commit, status: 200 })),
    },
  };
  assert.deepEqual(coverageLedger([journey], [
    { ...receipt, receiptId: "bad-date", finishedAt: "invalid" },
    receipt,
    { ...receipt, receiptId: "older-web", outcome: "passed", finishedAt: "2026-11-27T12:00:00Z" },
    { ...receipt, receiptId: "other-journey", journeyId: "another-journey" },
    { ...receipt, receiptId: "other-spec", evidence: "e2e/tests/unrelated.spec.ts" },
    { ...receipt, receiptId: "curriculum-cell", schema: "aivo.client-journey-receipt/2" },
    certification,
    { ...certification, platform: "ios" },
    {
      ...certification,
      runAttempt: "3",
      servedRelease: { verified: true, surfaces: [] },
      flows: [{ flow: flowName, status: "passed", finishedAt: "2026-11-29T12:01:00Z" }],
    },
  ]), [{
    id: manifestId,
    requiredPlatforms: journey.requiredPlatforms,
    lastReceipts: {
      web: { receiptId: "latest-web", outcome: "failed", commit, endedAt: Date.parse(receipt.finishedAt) },
      android: { receiptId: `123.2/${flowName}`, outcome: "passed", commit, endedAt: Date.parse(certification.flows[0]!.finishedAt) },
      ios: null,
    },
  }]);
});
