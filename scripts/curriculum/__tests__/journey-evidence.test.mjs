import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ingestJourneyReceipts, readJourneyReceipts, writeJourneyEvidence } from "../grade-learner-coverage.mjs";
import {
  EXPECTED_JOURNEYS,
  GRADE_LABELS,
  INPUT_MODES,
  PLATFORMS,
  SUBJECT_IDS,
  checkServerEvidence,
  computeLearningMeasures,
  measure,
  receiptShapeProblems,
  renderJourneyEvidenceMarkdown,
  signServerEvidence,
  verifyJourneyEvidence,
} from "../journey-evidence.mjs";
import {
  KEY,
  LEARNER_REF,
  NOW,
  makeCandidate,
  makeJourney,
  makeLedger,
  onlyRejection,
  ref,
  signedExport,
  verify,
} from "./journey-evidence.fixture.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const LEDGER_JSON = "docs/curriculum/k12-7/grade-learner-coverage.generated.json";
const SAMPLE = join(REPO, "docs/curriculum/k12-7/journey-evidence-synthetic-sample");
const SAMPLE_AS_OF = "2026-11-23T12:00:00Z";
const readJson = (rel) => JSON.parse(readFileSync(join(REPO, rel), "utf8"));
const sampleJson = (name) => JSON.parse(readFileSync(join(SAMPLE, name), "utf8"));
/** The committed 672-row ledger, with its objective shards read back in. Needs no build. */
function committedLedger() {
  const committed = readJson(LEDGER_JSON);
  return { ...committed, objectives: committed.objectiveShards.flatMap((shard) => readJson(`docs/curriculum/k12-7/${shard.file}`).rows) };
}

/** A journey whose receipt (and, optionally, server session) has been altered after the fact. */
function altered(change, options) {
  const journey = makeJourney(options);
  const copy = structuredClone(journey);
  change(copy.receipt, copy.session, copy.ids);
  return copy;
}
const hasReason = (reasons, prefix) => reasons.some((reason) => reason === prefix || reason.startsWith(`${prefix}:`));

describe("a candidate-bound receipt becomes evidence only with matching server evidence", () => {
  it("awards a pass to a signed-in UI journey whose attempts and completion the server issued", () => {
    const journey = makeJourney();
    const report = verify([journey]);
    assert.deepEqual(report.rejected, []);
    assert.equal(report.provenance.serverEvidence, "verified");
    assert.deepEqual(report.receipts, { read: 1, acceptedLive: 1, refusedNonLive: 0, rejected: 0, passesAwarded: 1 });
    const cell = report.cells.find((row) => row.id === "math:1:web");
    assert.equal(cell.status, "passed");
    assert.equal(cell.auditStatus, "passed");
    const [attempt] = cell.attempts;
    assert.equal(attempt.completionId, journey.ids.completion);
    assert.equal(attempt.sessionId, journey.ids.session);
    assert.equal(attempt.serverAttemptCount, 3);
    assert.equal(attempt.clientBuild, "web-2026.11.23+a1");
    assert.equal(attempt.deviceClass, "browser");
    assert.equal(attempt.inputMode, "tap");
    assert.deepEqual(attempt.effectiveFlags, { learnerStageV1: true });
    assert.deepEqual(attempt.supportHistory, [{ kind: "first_cue", class: "instructional", count: 1 }]);
    assert.deepEqual(
      { objectiveId: attempt.delivered.objectiveId, artifactVersion: attempt.delivered.artifactVersion, rubricVersion: attempt.delivered.rubricVersion },
      { objectiveId: "obj.math.1.a", artifactVersion: "artifact-7", rubricVersion: "rubric-3" },
    );
  });

  it("overlays the ledger row and the certification gate through the importer", () => {
    const journeys = PLATFORMS.map((platform) => makeJourney({ platform }));
    const ledger = ingestJourneyReceipts(makeLedger(), journeys.map((journey) => journey.receipt), {
      candidate: makeCandidate(),
      serverEvidence: signedExport(journeys.map((journey) => journey.session)),
      serverEvidenceKey: KEY,
      now: NOW,
    });
    assert.equal(ledger.clientCertificationGate.totalPassed, 3);
    assert.equal(ledger.clientCertificationGate.allClientsCertified, false);
    assert.equal(ledger.evidenceClass, "verified_live_receipts");
    const row = ledger.platformRows.find((entry) => entry.id === "math:1:ios");
    assert.equal(row.status, "passed");
    assert.equal(row.completionReceiptId, "cmp-math-1-ios-1");
    assert.equal(row.rubricVersion, "rubric-3");
    assert.equal(row.clientBuild, "4.2.0 (812)");
    assert.equal(row.attempts.length, 1);
    assert.equal(ledger.objectives.find((objective) => objective.id === "obj.math.1.a").status, "passed");
  });

  it("refuses to verify anything against an invalid candidate manifest", () => {
    assert.throws(() => verify([makeJourney()], { candidate: makeCandidate({ commit: "not-a-sha" }) }), /candidate manifest is invalid.*malformed:commit/);
    assert.throws(() => verify([makeJourney()], { candidate: { ...makeCandidate(), maxReceiptAgeHours: 0 } }), /malformed:maxReceiptAgeHours/);
  });
});

describe("the verifier rejects receipts that are not this candidate's evidence", () => {
  const cases = [
    ["a different commit", (r) => { r.candidate.commit = "b".repeat(40); }, "candidate_mismatch"],
    ["a different candidate ID", (r) => { r.candidate.candidateId = "rc-unit-0"; }, "candidate_mismatch"],
    ["a different client build", (r) => { r.client.build = "web-2026.11.22+zz"; }, "build_mismatch"],
    ["a different tenant", (r) => { r.candidate.tenantRef = ref("another tenant"); }, "tenant_mismatch"],
    ["a different environment", (r) => { r.candidate.environment = "staging"; }, "environment_mismatch"],
    ["a flag that differs from the candidate's", (r) => { r.effectiveFlags.learnerStageV1 = false; }, "flags_mismatch"],
    ["an attempt from before the candidate existed", (r) => { r.attempt.startedAt = "2026-11-22T23:00:00Z"; }, "stale"],
    ["an attempt dated in the future", (r) => { r.attempt.endedAt = "2026-11-24T10:00:00Z"; }, "stale"],
    ["a signed-out journey", (r) => { r.actor.signedIn = false; }, "not_signed_in"],
    ["an entry point that is not the ordinary one", (r) => { r.actor.entryPoint = "/learner/stage/nova?debug=1"; }, "not_ordinary_entry_point"],
    ["an objective outside the cell", (r, s) => { r.delivered.objectiveId = "obj.math.9.z"; s.objectiveId = "obj.math.9.z"; }, "objective_not_in_cell_pool"],
    ["a server session the export does not hold", (r) => { r.serverEvidence.sessionId = "sess-invented"; }, "fabricated"],
    ["an attempt ID the server never issued", (r) => { r.serverEvidence.attemptIds.push("att-invented"); }, "fabricated"],
    ["a completion ID the server never issued", (r) => { r.serverEvidence.completionId = "cmp-invented"; r.uiActions.at(-1).serverRef.id = "cmp-invented"; }, "fabricated"],
    ["a rubric version the server did not deliver", (r) => { r.delivered.rubricVersion = "rubric-9"; }, "fabricated"],
    ["an artifact version the server did not deliver", (r) => { r.delivered.artifactVersion = "artifact-9"; }, "fabricated"],
    ["a learner other than the session's", (r) => { r.actor.learnerRef = ref("another learner"); }, "fabricated"],
    ["an input mode the server did not record", (r) => { r.inputMode = "voice"; }, "fabricated"],
    ["a support history that hides a hint the server counted", (r) => { r.supportHistory = []; }, "fabricated"],
    ["an observation that contradicts the server's verdict", (r) => { r.observations.find((o) => o.kind === "first_cue_revision").corrected = false; }, "fabricated"],
    ["a transfer reported unaided where the server counted a hint", (r, s) => { s.attempts[2].hintsUsed = 1; }, "fabricated"],
    ["server attempts outside the journey's time window", (r, s) => { s.attempts[0].issuedAt = "2026-11-23T08:00:00Z"; }, "fabricated"],
    ["a pass whose attempts no UI action produced", (r) => { r.uiActions = r.uiActions.filter((a) => a.serverRef?.kind !== "attempt").map((a, i) => ({ ...a, seq: i + 1 })); }, "fixture_only"],
    ["a pass whose completion no UI action produced", (r) => { r.uiActions = r.uiActions.slice(0, -1); }, "fixture_only"],
    ["server attempts the receipt does not account for", (r, s) => { s.attempts.push({ attemptId: "att-api-driven", result: "correct", inputMode: "tap", hintsUsed: 0, issuedAt: "2026-11-23T10:06:30Z" }); }, "fixture_only"],
    ["a synthetic identifier in a receipt labelled live", (r) => { r.receiptId = "SYNTHETIC-relabelled"; }, "synthetic"],
  ];
  for (const [name, change, family] of cases) {
    it(`rejects ${name}`, () => {
      const report = verify([altered(change)]);
      assert.ok(hasReason(onlyRejection(report), family), `expected ${family}, got ${onlyRejection(report)}`);
      assert.equal(report.totals.resolved.passed, 0);
      assert.equal(report.totals.resolved.untested, 6);
      assert.equal(report.totals.bySourceClass.live_candidate.passesAwarded, 0);
    });
  }

  it("rejects a receipt older than the candidate allows", () => {
    const report = verify([makeJourney()], { now: NOW + 100 * 3_600_000 });
    assert.deepEqual(onlyRejection(report), ["stale:too_old"]);
  });

  it("rejects every live pass when no server evidence verifies", () => {
    const journey = makeJourney();
    const tampered = signedExport([journey.session]);
    tampered.sessions[0].completion.completionId = "cmp-edited";
    const unverifiable = [
      [{ serverEvidence: null }, "server_evidence_absent"],
      [{ serverEvidenceKey: null }, "server_evidence_key_missing"],
      [{ serverEvidenceKey: "a-different-key-of-sufficient-length-000" }, "server_evidence_signature_invalid"],
      [{ serverEvidence: tampered }, "server_evidence_content_changed"],
      [{ serverEvidence: signedExport([journey.session], { commit: "c".repeat(40) }) }, "server_evidence_candidate_mismatch"],
      [{ serverEvidence: signedExport([journey.session], { tenantRef: ref("another tenant") }) }, "server_evidence_tenant_mismatch"],
      [{ serverEvidence: signedExport([journey.session], { synthetic: true }) }, "server_evidence_is_synthetic"],
      [{ serverEvidence: signedExport([journey.session, journey.session]) }, "server_evidence_duplicate_identifier:session"],
    ];
    for (const [over, reason] of unverifiable) {
      const report = verify([journey], over);
      assert.deepEqual(onlyRejection(report), [`provenance_unverifiable:${reason}`]);
      assert.equal(report.provenance.serverEvidence, "not_verified");
      assert.equal(report.totals.resolved.passed, 0);
    }
  });

  it("accepts an export only from the database the candidate names (C12)", () => {
    const journey = makeJourney();
    const { databaseRef: _omitted, ...unbound } = makeCandidate();
    const cases = [
      // A candidate that is not synthetic and names no database: nothing says which database is its own.
      [{ candidate: unbound }, "server_evidence_database_not_declared_by_candidate"],
      [{ serverEvidence: signedExport([journey.session], { databaseRef: ref("another database") }) }, "server_evidence_database_mismatch"],
      [{ serverEvidence: signedExport([journey.session], { databaseRef: undefined }) }, "server_evidence_database_mismatch"],
      // The exporter counted lessons that another build or candidate served from the same database.
      [{ serverEvidence: signedExport([journey.session], { otherDeploymentSessions: 2 }) }, "server_evidence_database_shared"],
    ];
    for (const [over, reason] of cases) {
      const report = verify([journey], over);
      assert.deepEqual(onlyRejection(report), [`provenance_unverifiable:${reason}`]);
      assert.equal(report.totals.resolved.passed, 0);
    }
    assert.equal(verify([journey], { serverEvidence: signedExport([journey.session], { otherDeploymentSessions: 0 }) }).totals.resolved.passed, 1);
  });

  it("verifies a test export only beside a synthetic candidate, which awards nothing (C12)", () => {
    const journey = makeJourney();
    const testExport = signedExport([journey.session], { synthetic: true, notice: "TEST DATABASE EXPORT" });
    // Beside a real candidate the test export is no provenance at all.
    const live = verify([journey], { serverEvidence: testExport });
    assert.deepEqual(onlyRejection(live), ["provenance_unverifiable:server_evidence_is_synthetic"]);
    assert.equal(live.provenance.syntheticExport, false);
    // Beside a synthetic candidate it verifies, is reported as a test export, and the receipt is still awarded nothing.
    const rehearsal = verify([journey], { serverEvidence: testExport, candidate: makeCandidate({ synthetic: true }) });
    assert.deepEqual(rehearsal.provenance, { serverEvidence: "verified", reason: null, sessions: 1, syntheticExport: true });
    assert.deepEqual(onlyRejection(rehearsal), ["synthetic:candidate"]);
    assert.equal(rehearsal.totals.resolved.passed, 0);
    assert.equal(rehearsal.receipts.passesAwarded, 0);
    assert.match(renderJourneyEvidenceMarkdown(rehearsal), /Server evidence: verified\. The export is a TEST OR SAMPLE export: it supports no live pass\./);
    assert.doesNotMatch(renderJourneyEvidenceMarkdown(verify([journey])), /TEST OR SAMPLE export/);
  });

  it("checks a receipt against what the exporter adds to a session: assistance, flags and the serving decision (C12)", () => {
    const journey = makeJourney();
    const exported = (change) => {
      const session = structuredClone(journey.session);
      change(session);
      return { serverEvidence: signedExport([session]) };
    };
    // The exporter's optional fields are part of the export's shape and change nothing for a truthful receipt.
    const full = exported((session) => {
      session.status = "COMPLETED";
      session.startedAt = "2026-11-23T10:00:00.000Z";
      session.effectiveFlags = { learnerStageV1: true, lessonScorerVersion: "domain-scorer@v3" };
      session.supportHistory = [{ kind: "scaffold_applied", class: "instructional", count: 1 }];
      session.attempts[1] = { ...session.attempts[1], recordedResult: "correct", validity: null, reasonCode: null, workStatus: "supported", assistance: "cue", countsTowardMastery: true };
    });
    assert.equal(verify([journey], full).totals.resolved.passed, 1);
    // A flag the server recorded differently from the receipt.
    const flag = verify([journey], exported((session) => { session.effectiveFlags = { learnerStageV1: false }; }));
    assert.deepEqual(onlyRejection(flag), ["fabricated:effective_flag_contradicts_server:learnerStageV1"]);
    // Help the server classed as instructional, on an attempt the receipt calls an unaided transfer.
    const helped = verify([journey], exported((session) => { session.attempts[2].assistance = "worked_example"; }));
    assert.deepEqual(onlyRejection(helped), ["fabricated:observation_contradicts_server:fresh_transfer[4]"]);
    // The same help with no instructional support listed in the receipt at all.
    const silent = altered((r) => { r.supportHistory = []; });
    const omitted = verify([silent], exported((session) => {
      session.attempts[1].hintsUsed = 0;
      session.attempts[1].assistance = "cue";
    }));
    assert.deepEqual(onlyRejection(omitted), ["fabricated:support_history_omits_server_assistance"]);
    // Assistive entry (a partner, an observation record) is not instructional help.
    assert.equal(verify([journey], exported((session) => { session.attempts[2].assistance = "partner"; })).totals.resolved.passed, 1);
    // A field outside the allow-list fails the whole export, wherever it sits.
    const stray = verify([journey], exported((session) => { session.attempts[0].response = "7"; }));
    assert.deepEqual(onlyRejection(stray), ["provenance_unverifiable:server_evidence_malformed:private_learner_work:sessions[0].attempts[0].response"]);
  });

  it("rejects a legacy /1 receipt, which carries no provenance at all", () => {
    const legacy = {
      schema: "aivo.client-journey-receipt/1", platform: "web", cellId: "math:1", deliveredObjective: "obj.math.1.a", taskId: "t", completionReceiptId: "c",
      outcome: "passed", stagesReached: ["entry", "delivered", "completed"], commit: "a".repeat(40), environment: "staging", evidenceLink: "https://ci.example/1",
    };
    const report = verify([], { receipts: [legacy] });
    assert.deepEqual(onlyRejection(report), ["legacy_schema_no_provenance"]);
    assert.deepEqual(report.totals.bySourceClass.legacy_v1, { receipts: 1, claimedPassed: 1, accepted: 0, passesAwarded: 0 });
    assert.equal(report.totals.resolved.passed, 0);
  });

  it("rejects documents that are not receipts, and receipts for rows the ledger does not have", () => {
    const unknownCell = altered((r) => { r.cellId = "math:13"; });
    const report = verify([unknownCell], { receipts: [null, "passed", { schema: "aivo.something-else/1" }, unknownCell.receipt] });
    assert.deepEqual(report.rejected.map((entry) => entry.reasons[0]), ["malformed:document", "malformed:document", "unsupported_schema", "unknown_cell"]);
    assert.equal(report.totals.bySourceClass.unrecognized.receipts, 3);
  });
});

describe("duplicates count once or not at all", () => {
  it("counts a receipt supplied twice once", () => {
    const journey = makeJourney();
    const report = verify([journey], { receipts: [journey.receipt, structuredClone(journey.receipt)] });
    assert.deepEqual(onlyRejection(report), ["duplicate_receipt"]);
    assert.equal(report.totals.resolved.passed, 1);
    assert.equal(report.cells.find((cell) => cell.id === "math:1:web").attempts.length, 1);
  });

  it("rejects both of two different receipts that share a receipt ID", () => {
    const journey = makeJourney();
    const other = makeJourney({ cellId: "reading:K" });
    other.receipt.receiptId = journey.receipt.receiptId;
    const report = verify([journey, other]);
    assert.deepEqual(report.rejected.map((entry) => entry.reasons), [["conflicting_receipt_id"], ["conflicting_receipt_id"]]);
    assert.equal(report.totals.resolved.passed, 0);
  });

  it("rejects both receipts when one server session is cited for two platforms", () => {
    const web = makeJourney();
    const ios = altered((r) => {
      r.receiptId = "rcpt-reused-on-ios";
      r.platform = "ios";
      r.client = { build: "4.2.0 (812)", deviceClass: "physical", os: "iOS 19.1", device: "unit-test device" };
      r.actor.entryPoint = "LearnerHome";
    });
    const report = verify([web], { receipts: [web.receipt, ios.receipt] });
    assert.deepEqual(report.rejected.map((entry) => entry.reasons), [["duplicate_server_evidence"], ["duplicate_server_evidence"]]);
    assert.equal(report.totals.resolved.passed, 0);
  });

  it("rejects two receipts that claim the same attempt number for one cell and platform", () => {
    const first = makeJourney({ tag: "run-a" });
    const second = makeJourney({ tag: "run-b" });
    const report = verify([first, second]);
    assert.deepEqual(report.rejected.map((entry) => entry.reasons), [["duplicate_attempt_ordinal"], ["duplicate_attempt_ordinal"]]);
    assert.equal(report.totals.resolved.total, 6);
    assert.equal(report.totals.resolved.passed, 0);
  });
});

describe("passed, failed, held, unavailable and untested are separate, over the full denominator", () => {
  it("reports each status once per cell and platform", () => {
    const journeys = [
      makeJourney({ cellId: "math:1", platform: "web" }),
      makeJourney({ cellId: "math:1", platform: "ios", outcome: "failed" }),
      makeJourney({ cellId: "math:1", platform: "android", outcome: "held", blocked: { stage: "feedback", reasonCode: "review_pending" } }),
      makeJourney({ cellId: "reading:K", platform: "web", outcome: "unavailable", blocked: { stage: "launch", reasonCode: "no_lesson_offered" } }),
    ];
    const report = verify(journeys);
    assert.deepEqual(report.rejected, []);
    assert.deepEqual(report.totals.resolved, { passed: 1, failed: 1, held: 1, unavailable: 1, untested: 2, total: 6 });
    assert.deepEqual(report.totals.byPlatform.resolved.web, { passed: 1, failed: 0, held: 0, unavailable: 1, untested: 0, total: 2 });
    assert.deepEqual(report.totals.byGrade.resolved["1"], { passed: 1, failed: 1, held: 1, unavailable: 0, untested: 0, total: 3 });
    assert.deepEqual(report.totals.bySubject.resolved.reading, { passed: 0, failed: 0, held: 0, unavailable: 1, untested: 2, total: 3 });
    assert.equal(report.denominator.journeys, 6);

    const ledger = ingestJourneyReceipts(makeLedger(), journeys.map((journey) => journey.receipt), {
      candidate: makeCandidate(), serverEvidence: signedExport(journeys.map((journey) => journey.session)), serverEvidenceKey: KEY, now: NOW,
    });
    assert.deepEqual(ledger.clientCertificationGate.byClient.ios, { passed: 0, total: 2, failed: 1, unavailable: 0, held: 0, untested: 1, ready: false });
    assert.equal(ledger.platformRows.find((row) => row.id === "math:1:ios").learnerVisibleState, "journey_failed");
  });

  it("records a blocked attempt without a completion ID and never as a pass", () => {
    const blocked = makeJourney({ outcome: "failed" });
    assert.equal(blocked.receipt.serverEvidence.completionId, null);
    const ledger = ingestJourneyReceipts(makeLedger(), [blocked.receipt], {
      candidate: makeCandidate(), serverEvidence: signedExport([blocked.session]), serverEvidenceKey: KEY, now: NOW,
    });
    const row = ledger.platformRows.find((entry) => entry.id === "math:1:web");
    assert.equal(row.status, "failed");
    assert.equal(row.completionReceiptId, null);
    assert.deepEqual(row.attempts[0].blocked, { stage: "work", reasonCode: "submit_rejected" });
    assert.equal(ledger.clientCertificationGate.totalPassed, 0);
  });

  it("accepts an attempt blocked before any server session existed, with nothing to cite", () => {
    const journey = altered((r) => {
      r.outcome = "unavailable";
      r.blocked = { stage: "launch", reasonCode: "no_lesson_offered" };
      r.serverEvidence = { sessionId: null, taskId: null, attemptIds: [], completionId: null };
      r.uiActions = r.uiActions.slice(0, 1);
      r.stagesReached = ["entry"];
      r.observations = [];
      r.inputMode = null;
      r.supportHistory = [];
      r.delivered = { objectiveId: null, contentId: null, contentVersion: null, artifactVersion: null, rubricVersion: null };
    });
    const report = verify([journey], { serverEvidence: null });
    assert.deepEqual(report.rejected, []);
    const cell = report.cells.find((row) => row.id === "math:1:web");
    assert.equal(cell.status, "unavailable");
    assert.equal(cell.attempts[0].serverLinked, false);
    assert.equal(cell.attempts[0].completionId, null);
  });

  it("rejects a pass with no completion ID, a completed stage with no completion ID, and a non-pass with no reason", () => {
    const noCompletion = altered((r) => { r.serverEvidence.completionId = null; r.uiActions = r.uiActions.slice(0, -1); });
    assert.ok(receiptShapeProblems(noCompletion.receipt).includes("malformed:serverEvidence.completionId:passed_without_completion"));
    const claimedCompleted = altered((r) => { r.stagesReached.push("completed"); }, { outcome: "failed" });
    assert.deepEqual(receiptShapeProblems(claimedCompleted.receipt), ["malformed:stagesReached:completed_without_completion_id"]);
    const noReason = altered((r) => { r.blocked = null; }, { outcome: "held" });
    assert.deepEqual(receiptShapeProblems(noReason.receipt), ["malformed:blocked:non_pass_without_reason"]);
    const missingStage = altered((r) => { r.stagesReached = ["entry", "completed"]; });
    assert.deepEqual(receiptShapeProblems(missingStage.receipt), ["malformed:stagesReached:passed_missing_stage:delivered"]);
    for (const journey of [noCompletion, claimedCompleted, noReason, missingStage]) assert.equal(verify([journey]).totals.resolved.passed, 0);
  });

  it("rejects a blocked attempt that invents a completion ID", () => {
    const journey = altered((r) => { r.serverEvidence.completionId = "cmp-invented"; }, { outcome: "failed" });
    assert.deepEqual(onlyRejection(verify([journey])), ["fabricated:completion_not_server_issued"]);
  });
});

describe("a retest keeps the first failure and the attempt history", () => {
  const first = makeJourney({ outcome: "failed" });
  const retest = makeJourney({ ordinal: 2, retestOf: first.receipt.receiptId });

  it("counts the cell once, keeps the audit status, and reports raw and resolved totals", () => {
    const report = verify([retest, first]);
    assert.deepEqual(report.rejected, []);
    const cell = report.cells.find((row) => row.id === "math:1:web");
    assert.equal(cell.auditStatus, "failed");
    assert.equal(cell.status, "passed");
    assert.deepEqual(cell.attempts.map((attempt) => [attempt.ordinal, attempt.outcome, attempt.completionId]), [[1, "failed", null], [2, "passed", retest.ids.completion]]);
    assert.deepEqual(report.totals.firstAttempt, { passed: 0, failed: 1, held: 0, unavailable: 0, untested: 5, total: 6 });
    assert.deepEqual(report.totals.resolved, { passed: 1, failed: 0, held: 0, unavailable: 0, untested: 5, total: 6 });
    assert.deepEqual(report.totals.retests, { cellsRetested: 1, firstFailureRetained: 1, passedOnRetest: 1, attemptsRecorded: 2 });
    assert.equal(report.totals.bySourceClass.live_candidate.passesAwarded, 1);
  });

  it("keeps the audit status and history on the ledger row", () => {
    const ledger = ingestJourneyReceipts(makeLedger(), [first.receipt, retest.receipt], {
      candidate: makeCandidate(), serverEvidence: signedExport([first.session, retest.session]), serverEvidenceKey: KEY, now: NOW,
    });
    const row = ledger.platformRows.find((entry) => entry.id === "math:1:web");
    assert.deepEqual([row.auditStatus, row.status, row.attempts.length], ["failed", "passed", 2]);
    assert.equal(ledger.platformRows.length, 6);
    assert.equal(ledger.clientCertificationGate.byClient.web.passed, 1);
  });

  it("counts each cell once in the learning measures, by first attempt or by latest", () => {
    const report = verify([first, retest]);
    assert.equal(report.measures.firstAttempt.journeys, 1);
    assert.equal(report.measures.resolved.journeys, 1);
    // The first attempt was blocked before the transfer; the retest reached it.
    assert.equal(report.measures.firstAttempt.overall.unaidedSuccessfulTransferPerFreshTransferOpportunity.status, "unavailable");
    assert.deepEqual(report.measures.resolved.overall.unaidedSuccessfulTransferPerFreshTransferOpportunity, { numerator: 1, denominator: 1, unassessed: 0, rate: 1, status: "available" });
    assert.equal(report.measures.resolved.overall.unresolvedSubmissions.denominator, 3);
  });

  it("rejects a retest that does not name a verified earlier attempt", () => {
    assert.deepEqual(onlyRejection(verify([retest])), ["retest_unlinked"]);
    const stale = altered((r) => { r.candidate.commit = "b".repeat(40); }, { outcome: "failed" });
    const report = verify([stale, retest]);
    assert.deepEqual(report.rejected.map((entry) => entry.reasons), [["candidate_mismatch"], ["retest_unlinked"]]);
    assert.equal(report.totals.resolved.passed, 0);
  });
});

describe("fixtures and synthetic receipts award zero live passes", () => {
  it("refuses a fixture pass and a synthetic pass, and leaves the row untested", () => {
    const fixture = makeJourney({ sourceClass: "fixture" });
    const synthetic = makeJourney({ cellId: "reading:K", sourceClass: "synthetic" });
    const report = verify([fixture, synthetic]);
    assert.deepEqual(report.rejected, []);
    assert.deepEqual(report.refusedNonLive.map((entry) => [entry.sourceClass, entry.claimedOutcome, entry.awarded, entry.reasons]), [
      ["fixture", "passed", "none", ["fixture_only:not_live_evidence"]],
      ["synthetic", "passed", "none", ["synthetic:not_live_evidence"]],
    ]);
    assert.deepEqual(report.totals.resolved, { passed: 0, failed: 0, held: 0, unavailable: 0, untested: 6, total: 6 });
    assert.deepEqual(report.totals.bySourceClass.fixture, { receipts: 1, claimedPassed: 1, accepted: 0, passesAwarded: 0 });
    assert.deepEqual(report.totals.bySourceClass.synthetic, { receipts: 1, claimedPassed: 1, accepted: 0, passesAwarded: 0 });
    assert.equal(report.measures.resolved.observations, 0);
    assert.equal(report.rehearsal.measures.journeys, 2);
    assert.deepEqual(report.rehearsal.sourceClasses, ["fixture", "synthetic"]);
    assert.throws(
      () => ingestJourneyReceipts(makeLedger(), [fixture.receipt], { candidate: makeCandidate(), now: NOW, strict: true }),
      /Journey receipts refused \(1\).*fixture_only:not_live_evidence/,
    );
  });

  it("awards nothing against a candidate manifest labelled synthetic, even with a valid signed export", () => {
    const journey = makeJourney();
    const report = verify([journey], { candidate: makeCandidate({ synthetic: true }) });
    assert.deepEqual(onlyRejection(report), ["synthetic:candidate"]);
  });

  it("refuses every receipt of the committed synthetic sample and changes no row of the real ledger", () => {
    const ledger = committedLedger();
    const { receipts, sources } = readJourneyReceipts(join(SAMPLE, "receipts"));
    assert.equal(receipts.length, 5);
    for (const receipt of receipts) {
      assert.equal(receipt.sourceClass, "synthetic");
      assert.match(receipt.notice, /^SYNTHETIC SAMPLE/);
      assert.match(receipt.receiptId, /^SYNTHETIC-/);
      assert.deepEqual(receiptShapeProblems(receipt), []);
    }
    const context = { sources, candidate: sampleJson("candidate.synthetic.json"), serverEvidence: sampleJson("server-evidence.synthetic.json"), serverEvidenceKey: KEY, now: Date.parse(SAMPLE_AS_OF) };
    const evidence = ingestJourneyReceipts(ledger, receipts, context);
    assert.equal(evidence.platformRows.length, EXPECTED_JOURNEYS);
    assert.ok(evidence.platformRows.every((row) => row.status === "untested"));
    assert.equal(evidence.clientCertificationGate.totalPassed, 0);
    assert.equal(evidence.evidenceClass, "source/registry");
    assert.equal(evidence.journeyEvidence.receipts.refusedNonLive, 5);
    assert.equal(evidence.journeyEvidence.receipts.passesAwarded, 0);
    assert.equal(evidence.journeyEvidence.totals.resolved.untested, 672);
    assert.equal(evidence.journeyEvidence.candidate.synthetic, true);

    // Relabelled as live, the sample still awards nothing: synthetic markers, a synthetic candidate, no signed export.
    const relabelled = receipts.map((receipt) => ({ ...receipt, sourceClass: "live_candidate" }));
    const forged = ingestJourneyReceipts(ledger, relabelled, context).journeyEvidence;
    assert.equal(forged.receipts.rejected, 5);
    assert.equal(forged.totals.resolved.untested, 672);
    for (const entry of forged.rejected) assert.ok(hasReason(entry.reasons, "synthetic"), entry.reasons.join());
    // Even a live-looking candidate and a self-signed copy of the sample export cannot get past the markers.
    const { synthetic: _s, notice: _n, ...candidate } = context.candidate;
    const { integrity: _i, synthetic: _s2, notice: _n2, ...exportBody } = context.serverEvidence;
    const selfSigned = ingestJourneyReceipts(ledger, relabelled, { ...context, candidate, serverEvidence: signServerEvidence(exportBody, KEY) }).journeyEvidence;
    assert.equal(selfSigned.totals.resolved.passed, 0);
    assert.equal(selfSigned.receipts.rejected, 5);
  });
});

describe("the full 672-journey denominator", () => {
  it("is 14 grades by 16 subjects by 3 platforms, all untested in the committed ledger", () => {
    const committed = readJson(LEDGER_JSON);
    assert.equal(EXPECTED_JOURNEYS, 672);
    assert.equal(committed.platformRows.length, 672);
    assert.ok(committed.platformRows.every((row) => row.status === "untested"));
    assert.deepEqual([...new Set(committed.platformRows.map((row) => row.grade))], [...GRADE_LABELS]);
    assert.deepEqual([...new Set(committed.platformRows.map((row) => row.subject))].sort(), [...SUBJECT_IDS]);
    const report = verifyJourneyEvidence({ platformRows: committed.platformRows, receipts: [], candidate: makeCandidate(), now: NOW });
    assert.deepEqual(report.denominator, { journeys: 672, expected: 672, complete: true });
    assert.deepEqual(report.totals.resolved, { passed: 0, failed: 0, held: 0, unavailable: 0, untested: 672, total: 672 });
    for (const platform of PLATFORMS) assert.equal(report.totals.byPlatform.resolved[platform].total, 224);
    for (const grade of GRADE_LABELS) assert.equal(report.totals.byGrade.resolved[grade].total, 48);
    for (const subject of SUBJECT_IDS) assert.equal(report.totals.bySubject.resolved[subject].total, 42);
    assert.equal(report.totals.byAccessRoute.not_run.untested, 672);
    assert.equal(report.measures.resolved.overall.assessableWorkPerEligibleIndependentCheck.status, "unavailable");
  });
});

describe("learning measures", () => {
  const entry = (observations, over = {}) => ({ grade: "1", subject: "math", platform: "web", observations, ...over });

  it("reports a zero denominator as unavailable, never 0% or 100%", () => {
    assert.deepEqual(measure(0, 0, 0), { numerator: 0, denominator: 0, unassessed: 0, rate: null, status: "unavailable" });
    assert.deepEqual(measure(0, 0, 3), { numerator: 0, denominator: 0, unassessed: 3, rate: null, status: "unavailable" });
    assert.deepEqual(measure(1, 3, 2), { numerator: 1, denominator: 3, unassessed: 2, rate: 0.3333, status: "available" });
    const empty = computeLearningMeasures([]);
    for (const group of [empty.overall, ...Object.values(empty.byGrade), ...Object.values(empty.bySubject), ...Object.values(empty.byPlatform), ...Object.values(empty.byMode)]) {
      for (const name of ["assessableWorkPerEligibleIndependentCheck", "correctedRevisionsPerFirstCueOpportunity", "unaidedSuccessfulTransferPerFreshTransferOpportunity", "deniedInputRecovery", "completionAfterModeRecovery", "falseNegativeScoring", "unresolvedSubmissions"]) {
        assert.deepEqual(group[name], { numerator: 0, denominator: 0, unassessed: 0, rate: null, status: "unavailable" });
      }
    }
    // Every group is present even with nothing observed. (Key order is not asserted: integer-like keys sort first.)
    assert.deepEqual(Object.keys(empty.byGrade).sort(), [...GRADE_LABELS].sort());
    assert.deepEqual(Object.keys(empty.bySubject).sort(), [...SUBJECT_IDS].sort());
    assert.deepEqual(Object.keys(empty.byPlatform).sort(), [...PLATFORMS].sort());
    assert.deepEqual(Object.keys(empty.byMode).sort(), [...INPUT_MODES].sort());
    assert.equal(Object.keys(empty.byGrade).length, 14);
    assert.equal(Object.keys(empty.bySubject).length, 16);
    assert.deepEqual(empty.rows, []);
  });

  it("counts assessable work per eligible independent check, with ineligible and undetermined checks unassessed", () => {
    const { overall } = computeLearningMeasures([entry([
      { kind: "independent_check", attemptId: "a1", mode: "tap", eligible: true, assessable: true, help: "none" },
      { kind: "independent_check", attemptId: "a2", mode: "tap", eligible: true, assessable: false, help: "none" },
      { kind: "independent_check", attemptId: "a3", mode: "tap", eligible: true, assessable: null, help: "none" },
      { kind: "independent_check", attemptId: null, mode: "tap", eligible: false, ineligibleReason: "practice_only", assessable: null, help: "none" },
      { kind: "independent_check", attemptId: null, mode: "tap", eligible: false, ineligibleReason: "personal_reflection_skipped", assessable: null, help: "none" },
    ])]);
    assert.deepEqual(overall.assessableWorkPerEligibleIndependentCheck, { numerator: 1, denominator: 2, unassessed: 3, rate: 0.5, status: "available" });
  });

  it("counts corrected revisions per first-cue opportunity and unaided success per fresh transfer opportunity", () => {
    const { overall } = computeLearningMeasures([entry([
      { kind: "first_cue_revision", cueAttemptId: "a1", revisionAttemptId: "a2", mode: "type", corrected: true },
      { kind: "first_cue_revision", cueAttemptId: "a3", revisionAttemptId: "a4", mode: "type", corrected: false },
      { kind: "first_cue_revision", cueAttemptId: "a5", revisionAttemptId: null, mode: "type", corrected: null },
      { kind: "fresh_transfer", attemptId: "t1", mode: "type", fresh: true, help: "none", successful: true },
      { kind: "fresh_transfer", attemptId: "t2", mode: "aac", fresh: true, help: "assistive", successful: true },
      { kind: "fresh_transfer", attemptId: "t3", mode: "type", fresh: true, help: "instructional", successful: true },
      { kind: "fresh_transfer", attemptId: "t4", mode: "type", fresh: true, help: "none", successful: false },
      { kind: "fresh_transfer", attemptId: null, mode: "type", fresh: true, help: "none", successful: null },
      { kind: "fresh_transfer", attemptId: "t6", mode: "type", fresh: false, help: "none", successful: true },
    ])]);
    assert.deepEqual(overall.correctedRevisionsPerFirstCueOpportunity, { numerator: 1, denominator: 2, unassessed: 1, rate: 0.5, status: "available" });
    // Assistive input still counts as unaided; instructional help does not. A seen task is not a fresh opportunity.
    assert.deepEqual(overall.unaidedSuccessfulTransferPerFreshTransferOpportunity, { numerator: 2, denominator: 4, unassessed: 2, rate: 0.5, status: "available" });
    assert.deepEqual(overall.help, { unaided: 4, assistiveInputOnly: 1, instructionalHelp: 1, independent: 5, total: 6 });
  });

  it("tracks denied-input recovery and completion after mode recovery apart from the learning measures", () => {
    const { overall, byMode } = computeLearningMeasures([entry([
      { kind: "denied_input", deniedMode: "voice", recoveredMode: "type", completedAfterRecovery: true },
      { kind: "denied_input", deniedMode: "voice", recoveredMode: "tap", completedAfterRecovery: false },
      { kind: "denied_input", deniedMode: "voice", recoveredMode: "tap", completedAfterRecovery: null },
      { kind: "denied_input", deniedMode: "draw", recoveredMode: null, completedAfterRecovery: null },
    ])]);
    assert.deepEqual(overall.deniedInputRecovery, { numerator: 3, denominator: 4, unassessed: 0, rate: 0.75, status: "available" });
    assert.deepEqual(overall.completionAfterModeRecovery, { numerator: 1, denominator: 2, unassessed: 1, rate: 0.5, status: "available" });
    assert.equal(overall.assessableWorkPerEligibleIndependentCheck.status, "unavailable");
    assert.equal(byMode.voice.deniedInputRecovery.denominator, 3);
    assert.deepEqual(byMode.draw.deniedInputRecovery, { numerator: 0, denominator: 1, unassessed: 0, rate: 0, status: "available" });
    assert.equal(byMode.draw.completionAfterModeRecovery.status, "unavailable");
  });

  it("counts false-negative scoring and unresolved submissions", () => {
    const { overall } = computeLearningMeasures([entry([
      { kind: "submission", attemptId: "s1", mode: "tap", resolved: true, referenceCorrect: true, scoredCorrect: true },
      { kind: "submission", attemptId: "s2", mode: "tap", resolved: true, referenceCorrect: true, scoredCorrect: false },
      { kind: "submission", attemptId: "s3", mode: "tap", resolved: true, referenceCorrect: false, scoredCorrect: false },
      { kind: "submission", attemptId: "s4", mode: "tap", resolved: true, referenceCorrect: null, scoredCorrect: false },
      { kind: "submission", attemptId: "s5", mode: "tap", resolved: false, referenceCorrect: true, scoredCorrect: null },
    ])]);
    assert.deepEqual(overall.falseNegativeScoring, { numerator: 1, denominator: 2, unassessed: 2, rate: 0.5, status: "available" });
    assert.deepEqual(overall.unresolvedSubmissions, { numerator: 1, denominator: 5, unassessed: 0, rate: 0.2, status: "available" });
  });

  it("breaks every measure out by grade, subject, platform and mode", () => {
    const check = (mode, assessable) => ({ kind: "independent_check", attemptId: "x", mode, eligible: true, assessable, help: "none" });
    const measures = computeLearningMeasures([
      entry([check("tap", true), check("aac", false)]),
      entry([check("tap", true)], { grade: "Pre-K", subject: "art", platform: "ios" }),
    ]);
    const name = "assessableWorkPerEligibleIndependentCheck";
    assert.deepEqual([measures.byGrade["1"][name].numerator, measures.byGrade["1"][name].denominator], [1, 2]);
    assert.deepEqual([measures.byGrade["Pre-K"][name].numerator, measures.byGrade["Pre-K"][name].denominator], [1, 1]);
    assert.equal(measures.byGrade["12"][name].status, "unavailable");
    assert.deepEqual([measures.bySubject.math[name].denominator, measures.bySubject.art[name].denominator, measures.bySubject.music[name].denominator], [2, 1, 0]);
    assert.deepEqual([measures.byPlatform.web[name].denominator, measures.byPlatform.ios[name].denominator, measures.byPlatform.android[name].status], [2, 1, "unavailable"]);
    assert.deepEqual([measures.byMode.tap[name].numerator, measures.byMode.aac[name].numerator, measures.byMode.aac[name].denominator], [2, 0, 1]);
    assert.deepEqual(measures.rows.map((row) => [row.grade, row.subject, row.platform, row.mode, row[name].numerator, row[name].denominator]), [
      ["Pre-K", "art", "ios", "tap", 1, 1],
      ["1", "math", "web", "tap", 1, 1],
      ["1", "math", "web", "aac", 0, 1],
    ]);
    assert.deepEqual([measures.journeys, measures.observations], [2, 3]);
  });

  it("computes the report's measures only from verified live receipts", () => {
    const live = makeJourney();
    const fixture = makeJourney({ cellId: "reading:K", sourceClass: "fixture" });
    const rejected = altered((r) => { r.client.build = "wrong"; }, { platform: "ios" });
    const report = verify([live, fixture, rejected]);
    assert.equal(report.measures.resolved.journeys, 1);
    assert.equal(report.measures.resolved.bySubject.reading.unresolvedSubmissions.status, "unavailable");
    assert.deepEqual(report.measures.resolved.byPlatform.web.correctedRevisionsPerFirstCueOpportunity, { numerator: 1, denominator: 1, unassessed: 0, rate: 1, status: "available" });
    assert.equal(report.measures.resolved.byPlatform.ios.correctedRevisionsPerFirstCueOpportunity.status, "unavailable");
  });
});

describe("exported receipts carry no learner work", () => {
  it("rejects a receipt that carries a response, a transcript, a name or a raw ID", () => {
    for (const [change, reason] of [
      [(r) => { r.response = "3/4 is bigger because"; }, "private_learner_work:response"],
      [(r) => { r.observations[0].transcript = "the learner said"; }, "private_learner_work:observations[0].transcript"],
      [(r) => { r.actor.name = "A. Learner"; }, "private_learner_work:actor.name"],
      [(r) => { r.actor.learnerId = "8d0b"; }, "private_learner_work:actor.learnerId"],
      [(r) => { r.uiActions[2].answer = { choiceIndex: 1 }; }, "private_learner_work:uiActions[2].answer"],
      [(r) => { r.debug = { anything: 1 }; }, "unexpected_field:debug"],
      [(r) => { r.actor.learnerRef = "learner-42"; }, "malformed:actor.learnerRef"],
      [(r) => { r.uiActions[0].action = "typed: my dog is called Rex"; }, "malformed:uiActions[0].action"],
    ]) {
      const journey = altered(change);
      assert.deepEqual(receiptShapeProblems(journey.receipt), [reason]);
      assert.equal(verify([journey]).totals.resolved.passed, 0);
    }
  });

  it("writes no learner reference and no observation detail into the report", () => {
    const report = verify([makeJourney(), makeJourney({ cellId: "reading:K", sourceClass: "fixture" })]);
    const text = JSON.stringify(report) + renderJourneyEvidenceMarkdown(report);
    assert.ok(!text.includes(LEARNER_REF));
    assert.ok(!/"(learnerRef|observations|uiActions)":/.test(JSON.stringify(report.cells)));
    assert.match(renderJourneyEvidenceMarkdown(report), /Passes awarded: 1\./);
  });
});

describe("server-evidence export", () => {
  it("verifies only with the signing key, unchanged content and this candidate", () => {
    const journey = makeJourney();
    const doc = signedExport([journey.session]);
    const ok = checkServerEvidence(doc, { key: KEY, candidate: makeCandidate() });
    assert.equal(ok.verified, true);
    assert.equal(ok.sessions.get(journey.ids.session).completion.completionId, journey.ids.completion);
    assert.equal(checkServerEvidence({ ...doc, exportedAt: "2026-11-23T11:30:00Z" }, { key: KEY, candidate: makeCandidate() }).reason, "server_evidence_content_changed");
    assert.equal(checkServerEvidence(doc, { key: KEY, candidate: makeCandidate({ candidateId: "rc-unit-2" }) }).reason, "server_evidence_candidate_mismatch");
    assert.throws(() => signServerEvidence({}, "short"), /signing key missing or shorter than 32 bytes/);
    const withWork = signServerEvidence({ ...doc, integrity: undefined, sessions: [{ ...journey.session, response: "learner text" }] }, KEY);
    assert.equal(checkServerEvidence(withWork, { key: KEY, candidate: makeCandidate() }).reason, "server_evidence_malformed:private_learner_work:sessions[0].response");
  });
});

describe("the importer command", () => {
  const script = join(REPO, "scripts/curriculum/grade-learner-coverage.mjs");
  const ledgerFiles = [LEDGER_JSON, "docs/curriculum/k12-7/grade-learner-coverage.md"];
  const sha = (rel) => createHash("sha256").update(readFileSync(join(REPO, rel))).digest("hex");
  const sampleArgs = (out) => ({
    receiptsDir: join(SAMPLE, "receipts"),
    candidatePath: join(SAMPLE, "candidate.synthetic.json"),
    serverEvidencePath: join(SAMPLE, "server-evidence.synthetic.json"),
    evidenceOut: out,
    now: Date.parse(SAMPLE_AS_OF),
  });
  const capture = () => {
    const lines = { out: [], err: [] };
    return { lines, log: { log: (line) => lines.out.push(line), error: (line) => lines.err.push(line) } };
  };
  const cli = (args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

  it("writes the committed sample report from the committed ledger, awards nothing, and leaves the ledger untouched", () => {
    const before = ledgerFiles.map(sha);
    const out = mkdtempSync(join(tmpdir(), "journey-evidence-"));
    const { lines, log } = capture();
    const { report, exitCode } = writeJourneyEvidence(committedLedger(), { ...sampleArgs(out), log });
    assert.equal(exitCode, 0);
    assert.deepEqual(lines.err, []);
    assert.deepEqual(lines.out, ["Verified 5 receipts against 672 journeys: 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested; 5 refused as fixture or synthetic, 0 rejected."]);
    assert.equal(readFileSync(join(out, "journey-evidence.md"), "utf8"), readFileSync(join(SAMPLE, "expected-report.md"), "utf8"));
    assert.deepEqual(JSON.parse(readFileSync(join(out, "journey-evidence.json"), "utf8")), JSON.parse(JSON.stringify(report)));
    assert.equal(report.cells.length, 672);
    assert.equal(report.clientCertificationGate.totalPassed, 0);
    assert.equal(report.rehearsal.measures.journeys, 4);
    assert.deepEqual(ledgerFiles.map(sha), before);
  });

  it("ends non-zero under --strict when a receipt is refused, and when the certification gate is required", () => {
    const strict = capture();
    assert.equal(writeJourneyEvidence(committedLedger(), { ...sampleArgs(mkdtempSync(join(tmpdir(), "journey-evidence-"))), strict: true, log: strict.log }).exitCode, 1);
    assert.match(strict.lines.err.join("\n"), /^Strict: 5 receipts were refused or rejected/);
    const gated = capture();
    assert.equal(writeJourneyEvidence(committedLedger(), { ...sampleArgs(mkdtempSync(join(tmpdir(), "journey-evidence-"))), requireAllClientsCertified: true, log: gated.log }).exitCode, 1);
    assert.match(gated.lines.err.join("\n"), /^Client certification gate failed: expected 224 verified passes per client/);
  });

  it("runs end to end from the built ledger and reproduces the committed sample report", () => {
    assert.ok(existsSync(join(REPO, "packages/lesson-shell/dist/index.js")), "build first: pnpm --filter @aivo/lesson-shell build");
    const before = ledgerFiles.map(sha);
    const out = mkdtempSync(join(tmpdir(), "journey-evidence-"));
    const args = sampleArgs(out);
    const result = cli(["--receipts-dir", args.receiptsDir, "--candidate", args.candidatePath, "--server-evidence", args.serverEvidencePath, "--evidence-out", out, "--as-of", SAMPLE_AS_OF]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Verified 5 receipts against 672 journeys: 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested; 5 refused as fixture or synthetic, 0 rejected\./);
    assert.equal(readFileSync(join(out, "journey-evidence.md"), "utf8"), readFileSync(join(SAMPLE, "expected-report.md"), "utf8"));
    assert.deepEqual(ledgerFiles.map(sha), before);
  });

  it("refuses receipts without a candidate manifest or a separate evidence directory, before doing any work", () => {
    const receipts = join(SAMPLE, "receipts");
    const candidate = join(SAMPLE, "candidate.synthetic.json");
    for (const [args, message] of [
      [["--receipts-dir", receipts], /--receipts-dir requires --candidate <manifest\.json> and --evidence-out <dir>/],
      [["--receipts-dir", receipts, "--candidate", candidate, "--evidence-out", join(receipts, "out")], /--evidence-out must be outside --receipts-dir/],
      [["--receipts-dir", receipts, "--candidate", candidate, "--evidence-out", tmpdir(), "--check"], /--check verifies the committed source ledger and cannot be combined with --receipts-dir/],
      [["--receipts-dir", receipts, "--candidate", candidate, "--evidence-out", tmpdir(), "--as-of", "yesterday"], /--as-of is not a time: yesterday/],
      [["--strict"], /apply only with --receipts-dir/],
    ]) {
      const result = cli(args);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, message);
    }
    assert.ok(!existsSync(join(receipts, "out")));
  });
});
