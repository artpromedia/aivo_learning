import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  CANDIDATE_SCHEMA,
  RECEIPT_SCHEMA,
  SERVER_EVIDENCE_SCHEMA,
  receiptShapeProblems,
  signServerEvidence,
  verifyJourneyEvidence,
} from "../../scripts/curriculum/journey-evidence.mjs";
import { JOURNEY_RECEIPT_SCHEMA, createJourneyRecorder, opaqueRef, tokenOrNull, writeJourneyReceipt } from "./journey-receipt.ts";
import type { JourneySourceClass } from "./journey-receipt.ts";

/**
 * The recorder and the verifier are written apart (the e2e package is not in
 * the workspace), so these tests hold them together: what the recorder writes
 * must be what scripts/curriculum/journey-evidence.mjs accepts as well formed.
 */
const KEY = "unit-test-journey-evidence-key-0123456789";
const COMMIT = "a".repeat(40);
const TENANT = "5b8f6c1e-0000-4000-8000-000000000001";
const LEARNER = "5b8f6c1e-0000-4000-8000-000000000002";
const candidate = { candidateId: "rc-unit-1", commit: COMMIT, environment: "candidate-unit", tenantRef: opaqueRef(TENANT) };
/** The candidate's database, named by the manifest and by the export (C12). A receipt does not carry it. */
const DATABASE_REF = opaqueRef("unit-test candidate database");
const manifest = {
  schema: CANDIDATE_SCHEMA,
  ...candidate,
  databaseRef: DATABASE_REF,
  builds: { web: "web-2026.11.23+a1", ios: null, android: null },
  flags: { learnerStageV1: true },
  notBefore: "2026-11-23T00:00:00Z",
  maxReceiptAgeHours: 72,
};
const row = { id: "math:5:web", cellId: "math:5", grade: "5", subject: "math", platform: "web", status: "untested", ordinaryEntryPoint: "/learner", objectiveIds: ["obj.math.5.a"] };

/** A clock that advances one minute per reading, so recorded times are ordered and reproducible. */
function clock() {
  let minute = 0;
  return () => new Date(Date.parse("2026-11-23T10:00:00Z") + minute++ * 60_000);
}

function record(sourceClass: JourneySourceClass, { apiDriven = false } = {}) {
  const recorder = createJourneyRecorder({
    receiptId: "rcpt-math-5-web-1",
    sourceClass,
    candidate,
    platform: "web",
    client: { build: "web-2026.11.23+a1", deviceClass: "browser", os: "Chromium 142" },
    cellId: "math:5",
    actor: { signedIn: true, entryPoint: "/learner", learnerRef: opaqueRef(LEARNER) },
    effectiveFlags: { learnerStageV1: true },
    evidenceLink: "https://ci.example/artifacts/math-5-web.json",
    now: clock(),
  });
  recorder.session({ sessionId: "sess-1", taskId: "task-1" });
  recorder.deliver({ objectiveId: "obj.math.5.a", contentId: "nova.fractions", contentVersion: "v3", artifactVersion: "plan-v2", rubricVersion: "policy-7" });
  recorder.action("entry", "open_today");
  recorder.reach("entry");
  recorder.action("launch", "start_lesson");
  recorder.reach("delivered");
  recorder.action("work", "submit", { kind: "attempt", id: "att-1" });
  recorder.action("feedback", "request_cue");
  recorder.support("scaffold_coach", "instructional");
  recorder.action("revision", "submit", { kind: "attempt", id: "att-2" });
  recorder.observe({ kind: "independent_check", attemptId: "att-1", mode: "tap", eligible: true, assessable: true, help: "none" });
  recorder.observe({ kind: "first_cue_revision", cueAttemptId: "att-1", revisionAttemptId: "att-2", mode: "tap", corrected: true });
  if (apiDriven) {
    recorder.apiAttempt("att-api-1");
    recorder.apiCompletion("cmp-1");
  } else recorder.action("recap", "complete", { kind: "completion", id: "cmp-1" });
  recorder.reach("completed");
  return recorder.finish({ outcome: "passed", inputMode: "tap" });
}

const serverEvidence = (attemptIds: string[]) =>
  signServerEvidence(
    {
      schema: SERVER_EVIDENCE_SCHEMA,
      ...candidate,
      databaseRef: DATABASE_REF,
      exportedAt: "2026-11-23T11:00:00Z",
      sessions: [
        {
          sessionId: "sess-1",
          learnerRef: opaqueRef(LEARNER),
          objectiveId: "obj.math.5.a",
          contentId: "nova.fractions",
          contentVersion: "v3",
          artifactVersion: "plan-v2",
          rubricVersion: "policy-7",
          attempts: attemptIds.map((attemptId, index) => ({
            attemptId,
            result: index === 0 ? "incorrect" : "correct",
            inputMode: "tap",
            hintsUsed: index === 1 ? 1 : 0,
            issuedAt: new Date(Date.parse("2026-11-23T10:03:00Z") + index * 60_000).toISOString(),
          })),
          completion: { completionId: "cmp-1", issuedAt: "2026-11-23T10:07:00Z", evidenceOutcome: "progress" },
        },
      ],
    },
    KEY,
  );

const verify = (receipt: unknown, attemptIds: string[]) =>
  verifyJourneyEvidence({
    platformRows: [row],
    receipts: [receipt],
    candidate: manifest,
    serverEvidence: serverEvidence(attemptIds),
    serverEvidenceKey: KEY,
    now: Date.parse("2026-11-23T12:00:00Z"),
  });

describe("the journey recorder writes receipts the verifier reads", () => {
  it("uses the verifier's schema and produces a well-formed receipt", () => {
    assert.equal(JOURNEY_RECEIPT_SCHEMA, RECEIPT_SCHEMA);
    const receipt = record("live_candidate");
    assert.deepEqual(receiptShapeProblems(receipt), []);
    assert.deepEqual(receipt.serverEvidence, { sessionId: "sess-1", taskId: "task-1", attemptIds: ["att-1", "att-2"], completionId: "cmp-1" });
    assert.deepEqual(receipt.uiActions.map((action) => action.seq), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(receipt.stagesReached, ["entry", "delivered", "completed"]);
  });

  it("a UI-driven live journey with matching server evidence verifies", () => {
    const report = verify(record("live_candidate"), ["att-1", "att-2"]);
    assert.deepEqual(report.rejected, []);
    assert.equal(report.totals.resolved.passed, 1);
  });

  it("a fixture receipt is read and awarded nothing", () => {
    const receipt = record("fixture", { apiDriven: true });
    assert.deepEqual(receiptShapeProblems(receipt), []);
    const report = verify(receipt, ["att-1", "att-2", "att-api-1"]);
    assert.equal(report.totals.resolved.passed, 0);
    assert.equal(report.totals.resolved.untested, 1);
    assert.deepEqual(report.refusedNonLive.map((entry) => entry.reasons), [["fixture_only:not_live_evidence"]]);
  });

  it("an API-driven journey cannot pass by being labelled live", () => {
    const report = verify(record("live_candidate", { apiDriven: true }), ["att-1", "att-2", "att-api-1"]);
    assert.equal(report.totals.resolved.passed, 0);
    assert.deepEqual(report.rejected[0].reasons, ["fixture_only:attempt_without_ui_action", "fixture_only:completion_without_ui_action"]);
  });
});

describe("the journey recorder keeps learner work and raw IDs out", () => {
  it("carries opaque references, never the tenant or learner ID", () => {
    const text = JSON.stringify(record("fixture"));
    assert.ok(!text.includes(TENANT));
    assert.ok(!text.includes(LEARNER));
    assert.match(opaqueRef(LEARNER), /^[0-9a-f]{64}$/);
  });

  it("refuses free text where an identifier belongs", () => {
    const recorder = createJourneyRecorder({
      receiptId: "rcpt-1", sourceClass: "fixture", candidate, platform: "web", client: { build: "b", deviceClass: "browser", os: "o" },
      cellId: "math:5", actor: { signedIn: true, entryPoint: "/learner", learnerRef: opaqueRef(LEARNER) }, effectiveFlags: {}, evidenceLink: "https://ci.example/x",
    });
    assert.throws(() => recorder.action("work", "typed: three quarters is bigger"), /receipts never carry free text/);
    assert.throws(() => recorder.action("work", "submit", { kind: "attempt", id: "my answer was 3/4 because" }), /receipts never carry free text/);
    assert.equal(tokenOrNull("3f2c7a1e-5d1b-4a66-9f0e-1c2d3e4f5a6b"), "3f2c7a1e-5d1b-4a66-9f0e-1c2d3e4f5a6b");
    assert.equal(tokenOrNull("the learner wrote this"), null);
    assert.equal(tokenOrNull(undefined), null);
  });

  it("never invents a completion ID for a journey that did not complete", () => {
    const recorder = createJourneyRecorder({
      receiptId: "rcpt-blocked", sourceClass: "fixture", candidate, platform: "web", client: { build: "b", deviceClass: "browser", os: "o" },
      cellId: "math:5", actor: { signedIn: true, entryPoint: "/learner", learnerRef: opaqueRef(LEARNER) }, effectiveFlags: {}, evidenceLink: "https://ci.example/x", now: clock(),
    });
    recorder.session({ sessionId: "sess-2" });
    recorder.action("entry", "open_today");
    recorder.reach("entry");
    recorder.action("work", "submit", { kind: "attempt", id: "att-9" });
    assert.throws(() => recorder.finish({ outcome: "passed", inputMode: "tap" }), /needs the completion ID the server issued/);
    assert.throws(() => recorder.finish({ outcome: "failed", inputMode: "tap" }), /needs its blocked stage and reason code/);
    const receipt = recorder.finish({ outcome: "failed", inputMode: "tap", blocked: { stage: "work", reasonCode: "submit_rejected" } });
    assert.equal(receipt.serverEvidence.completionId, null);
    assert.deepEqual(receiptShapeProblems(receipt), []);
    const file = writeJourneyReceipt(mkdtempSync(path.join(tmpdir(), "journey-receipt-")), receipt);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), receipt);
  });
});
