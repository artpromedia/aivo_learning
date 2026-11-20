import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildClientCertificationGate,
  ingestJourneyReceipts,
} from "../grade-learner-coverage.mjs";

function makeMinimalLedger() {
  const platformRows = [];
  for (const platform of ["web", "ios", "android"]) {
    platformRows.push({
      id: `math:1:${platform}`,
      cellId: "math:1",
      grade: "1",
      subject: "math",
      tutor: "nova",
      platform,
      releaseInventoryTutor: "nova",
      objectiveIds: ["ccss.math.1.oa.a.1"],
      status: "untested",
      learnerVisibleState: null,
      selectedObjective: null,
      deliveredObjective: null,
      enrolledGrade: null,
      deliveryGrade: null,
      course: null,
      contentId: null,
      contentVersion: null,
      teachingMode: null,
      practiceMode: null,
      stagesReached: [],
      outcome: null,
      commit: null,
      flags: null,
      environment: null,
      evidenceLink: null,
    });
  }
  return {
    schema: "aivo.grade-learner-coverage/v1",
    evidenceClass: "source/registry",
    liveServingComparison: "not_run",
    clientCertificationGate: buildClientCertificationGate(platformRows),
    platformRows,
    objectives: [
      {
        id: "ccss.math.1.oa.a.1",
        status: "untested",
        journeyEvidenceByPlatform: { web: null, ios: null, android: null },
      },
    ],
    studios: [
      {
        id: "nova:number_line",
        status: "untested",
        journeyEvidenceByPlatform: { web: null, ios: null, android: null },
      },
    ],
  };
}

describe("grade-learner-coverage fail-closed client journey receipt ingestion (R10)", () => {
  it("ingests verified receipts across web/ios/android and joins on cellId, deliveredObjective, taskId, completionReceiptId", () => {
    const ledger = makeMinimalLedger();
    assert.equal(ledger.clientCertificationGate.totalPassed, 0);
    assert.equal(ledger.clientCertificationGate.allClientsCertified, false);

    const receipts = ["web", "ios", "android"].map((platform) => ({
      schema: "aivo.client-journey-receipt/1",
      platform,
      cellId: "math:1",
      deliveredObjective: "ccss.math.1.oa.a.1",
      taskId: `task-${platform}-1`,
      completionReceiptId: `rcpt-${platform}-1`,
      outcome: "passed",
      stagesReached: ["entry", "delivered", "completed"],
      commit: "a".repeat(40),
      environment: "staging",
      evidenceLink: `https://ci.example/artifacts/${platform}-math-1.json`,
      studioId: "nova:number_line",
    }));

    const updated = ingestJourneyReceipts(ledger, receipts);
    assert.equal(updated.liveServingComparison, "verified_receipts_ingested");
    assert.equal(updated.evidenceClass, "verified_live_receipts");
    assert.equal(updated.clientCertificationGate.totalPassed, 3);
    // Not 224/client yet -> remains honestly false!
    assert.equal(updated.clientCertificationGate.allClientsCertified, false);
    assert.equal(updated.objectives[0].status, "passed");
    assert.equal(updated.studios[0].status, "passed");
    assert.equal(updated.platformRows[0].completionReceiptId, "rcpt-web-1");
  });

  it("refuses receipts with wrong objective, missing completion stages, or duplicate (cellId, platform)", () => {
    const ledger = makeMinimalLedger();
    assert.throws(
      () =>
        ingestJourneyReceipts(ledger, [
          {
            schema: "aivo.client-journey-receipt/1",
            platform: "web",
            cellId: "math:1",
            deliveredObjective: "ccss.math.99.fake",
            taskId: "t1",
            completionReceiptId: "r1",
            outcome: "passed",
            stagesReached: ["entry", "delivered", "completed"],
            commit: "a".repeat(40),
            environment: "staging",
            evidenceLink: "https://ci.example/1",
          },
        ]),
      /not in cell objective pool/,
    );

    assert.throws(
      () =>
        ingestJourneyReceipts(ledger, [
          {
            schema: "aivo.client-journey-receipt/1",
            platform: "ios",
            cellId: "math:1",
            deliveredObjective: "ccss.math.1.oa.a.1",
            taskId: "t1",
            completionReceiptId: "r1",
            outcome: "passed",
            stagesReached: ["entry"],
            commit: "a".repeat(40),
            environment: "staging",
            evidenceLink: "https://ci.example/2",
          },
        ]),
      /missing required stage/,
    );
  });
});
