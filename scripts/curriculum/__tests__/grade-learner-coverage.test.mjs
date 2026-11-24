import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildClientCertificationGate,
  ingestJourneyReceipts,
} from "../grade-learner-coverage.mjs";
import { KEY, NOW, makeCandidate, makeJourney, makeLedger, signedExport } from "./journey-evidence.fixture.mjs";

function makeMinimalLedger() {
  const ledger = makeLedger([["math", "1"]]);
  return { ...ledger, clientCertificationGate: buildClientCertificationGate(ledger.platformRows) };
}

/** The verification context for journeys built by `makeJourney`: their candidate and a signed export of their sessions. */
const contextFor = (journeys, over = {}) => ({
  candidate: makeCandidate(),
  serverEvidence: signedExport(journeys.map((journey) => journey.session)),
  serverEvidenceKey: KEY,
  now: NOW,
  ...over,
});

describe("grade-learner-coverage fail-closed client journey receipt ingestion (R10)", () => {
  it("ingests verified receipts across web/ios/android and joins on cellId, deliveredObjective, taskId, completionReceiptId", () => {
    const ledger = makeMinimalLedger();
    assert.equal(ledger.clientCertificationGate.totalPassed, 0);
    assert.equal(ledger.clientCertificationGate.allClientsCertified, false);

    const journeys = ["web", "ios", "android"].map((platform) => makeJourney({ platform }));
    for (const journey of journeys) journey.receipt.delivered.studioId = "nova:number_line";

    const updated = ingestJourneyReceipts(ledger, journeys.map((journey) => journey.receipt), contextFor(journeys));
    assert.deepEqual(updated.journeyEvidence.rejected, []);
    assert.equal(updated.liveServingComparison, "verified_receipts_ingested");
    assert.equal(updated.evidenceClass, "verified_live_receipts");
    assert.equal(updated.clientCertificationGate.totalPassed, 3);
    // Not 224/client yet -> remains honestly false!
    assert.equal(updated.clientCertificationGate.allClientsCertified, false);
    assert.equal(updated.objectives[0].status, "passed");
    assert.equal(updated.studios[0].status, "passed");
    assert.equal(updated.platformRows[0].completionReceiptId, "cmp-math-1-web-1");
    assert.equal(updated.platformRows[0].taskId, "task-math-1-web-1");
    assert.equal(updated.platformRows[0].deliveredObjective, "obj.math.1.a");
    // The input ledger is not mutated.
    assert.equal(ledger.platformRows[0].status, "untested");
  });

  it("refuses receipts with wrong objective, missing completion stages, or duplicate (cellId, platform)", () => {
    const ledger = makeMinimalLedger();
    const strict = (journeys, receipts = journeys.map((journey) => journey.receipt)) =>
      ingestJourneyReceipts(ledger, receipts, contextFor(journeys, { strict: true }));

    const wrongObjective = makeJourney();
    wrongObjective.receipt.delivered.objectiveId = "ccss.math.99.fake";
    wrongObjective.session.objectiveId = "ccss.math.99.fake";
    assert.throws(() => strict([wrongObjective]), /objective_not_in_cell_pool/);

    const missingStage = makeJourney({ platform: "ios" });
    missingStage.receipt.stagesReached = ["entry"];
    assert.throws(() => strict([missingStage]), /passed_missing_stage:delivered, malformed:stagesReached:passed_missing_stage:completed/);

    const first = makeJourney({ tag: "run-a" });
    const second = makeJourney({ tag: "run-b" });
    assert.throws(() => strict([first, second]), /duplicate_attempt_ordinal/);
    assert.throws(() => strict([first], [first.receipt, first.receipt]), /duplicate_receipt/);

    // Without strict the same receipts are listed as rejected and change no row.
    const lenient = ingestJourneyReceipts(ledger, [wrongObjective.receipt, missingStage.receipt], contextFor([wrongObjective, missingStage]));
    assert.equal(lenient.journeyEvidence.rejected.length, 2);
    assert.ok(lenient.platformRows.every((row) => row.status === "untested"));
    assert.equal(lenient.clientCertificationGate.totalPassed, 0);
    assert.equal(lenient.evidenceClass, "source/registry");
  });

  it("awards nothing to an aivo.client-journey-receipt/1 receipt, and verifies nothing without a candidate", () => {
    const ledger = makeMinimalLedger();
    const legacy = ["web", "ios", "android"].map((platform) => ({
      schema: "aivo.client-journey-receipt/1",
      platform,
      cellId: "math:1",
      deliveredObjective: "obj.math.1.a",
      taskId: `task-${platform}-1`,
      completionReceiptId: `rcpt-${platform}-1`,
      outcome: "passed",
      stagesReached: ["entry", "delivered", "completed"],
      commit: "a".repeat(40),
      environment: "staging",
      evidenceLink: `https://ci.example/artifacts/${platform}-math-1.json`,
    }));
    const updated = ingestJourneyReceipts(ledger, legacy, contextFor([]));
    assert.deepEqual(updated.journeyEvidence.rejected.map((entry) => entry.reasons), [["legacy_schema_no_provenance"], ["legacy_schema_no_provenance"], ["legacy_schema_no_provenance"]]);
    assert.equal(updated.clientCertificationGate.totalPassed, 0);
    assert.equal(updated.liveServingComparison, "not_run");
    assert.throws(() => ingestJourneyReceipts(ledger, legacy), /cannot be verified without a candidate manifest/);
    // No receipts and no candidate: the ledger is returned unchanged, with its gate recomputed.
    assert.equal(ingestJourneyReceipts(ledger, []).clientCertificationGate.totalPassed, 0);
  });

  it("counts failed apart from held in the certification gate", () => {
    const rows = makeMinimalLedger().platformRows;
    rows[0].status = "failed";
    rows[1].status = "held";
    const gate = buildClientCertificationGate(rows);
    assert.deepEqual(gate.byClient.web, { passed: 0, total: 1, failed: 1, unavailable: 0, held: 0, untested: 0, ready: false });
    assert.deepEqual(gate.byClient.ios, { passed: 0, total: 1, failed: 0, unavailable: 0, held: 1, untested: 0, ready: false });
  });
});
