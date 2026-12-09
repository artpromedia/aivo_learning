import assert from "node:assert/strict";
import { test } from "node:test";
import { adaptiveBaselineSessions, learnerAdaptiveProfiles, learnerProfiles } from "@aivo/db";
import { finalizeBaselineSession, serviceAuditRequest } from "../src/services/baseline-finalizer.js";

const learner = { id: "learner", tenantId: "tenant" };
const finalizedAt = "2026-01-02T12:00:00.000Z";
const original = {
  learnerId: learner.id, sessionId: "session-a", finalizedAt,
  adaptiveProfileId: "revision-a", adaptiveProfileVersion: 3, revisionMatchesSession: true,
  priorGoverningRevision: { id: "earlier", profileVersion: 1 },
  thetaPlacement: 0, subjectThetas: { math: 0.3 }, itemsAdministered: 6,
  profile: { thetaPlacement: 0 }, subjectPlacements: null,
  dynamicAssessment: { retestedItems: 0, bySubject: {} },
  placementLanguage: { requestedLocale: null, source: null, fallbackApplied: false, subjects: {} },
  alreadyFinalized: false,
};
const revision = {
  id: "revision-a", profileVersion: 3, sourceBaselineSessionId: "session-a",
  academicPlacements: {
    math: { source: "baseline", measurement: { theta: 0.33, basis: "estimated", lineage: { measuredInLanguage: "fr" } } },
    reading: { source: "carried_forward", measurement: { theta: 2, basis: "estimated" } },
  },
};

async function replay(state: Record<string, unknown>, linked = true) {
  const row = { id: original.sessionId, finalizedAt: new Date(finalizedAt), state };
  const reads: unknown[] = [];
  // Only reads are implemented. A retry must never enter the write transaction.
  const db = {
    select: () => ({
      from(table: unknown) {
        reads.push(table);
        const query = {
          where: () => query,
          orderBy: () => query,
          limit: async () => {
            if (table === adaptiveBaselineSessions) return [row];
            if (table === learnerProfiles) return [{ thetaPlacement: 2, subjectThetas: { reading: 2 }, itemsAdministered: 17 }];
            if (table === learnerAdaptiveProfiles) {
              if (reads.filter(t => t === table).length === 1) return linked ? [revision] : [];
              return linked ? [] : [{ id: "later", profileVersion: 9 }];
            }
            throw new Error("Unexpected replay read");
          },
        };
        return query;
      },
    }),
  };
  const result = await finalizeBaselineSession({
    db, learner, row, estimator: "sgd", request: serviceAuditRequest({}, "test"), log: {},
  });
  assert.equal(result.kind, "already_finalized");
  assert.ok(!reads.includes(learnerProfiles), "a replay must not read the learner's mutable latest measurements");
  return result.response;
}

test("replaying A twice after B returns A's entire receipt, including the original prior governor", async () => {
  for (let retry = 0; retry < 2; retry++) {
    const result = await replay({ finalizationReceipt: { version: 1, response: original } });
    assert.deepEqual(result, { ...original, alreadyFinalized: true });
  }
});

test("an older linked run uses only its own estimator and measured placements, never carried subjects", async () => {
  const result = await replay({
    estimatorShadow: { servingEstimator: "posterior", posterior: { theta: 0.5 }, sgd: { theta: 0.9 } },
  });
  assert.equal(result.adaptiveProfileId, revision.id);
  assert.equal(result.revisionMatchesSession, true);
  assert.equal(result.thetaPlacement, 0.5);
  assert.equal(result.itemsAdministered, null);
  assert.deepEqual(result.subjectThetas, { math: 0.3 });
  assert.equal(result.placementLanguage.subjects.math?.measuredInLanguage, "fr");
  assert.equal(result.placementLanguage.subjects.reading, undefined);
});

test("a pre-0296 session retains its compatibility pointer without attributing later measurements", async () => {
  const result = await replay({}, false);
  assert.equal(result.revisionMatchesSession, false);
  assert.equal(result.adaptiveProfileId, "later");
  assert.equal(result.adaptiveProfileVersion, 9);
  assert.equal(result.thetaPlacement, null);
  assert.equal(result.subjectThetas, null);
  assert.equal(result.itemsAdministered, null);
  assert.equal(result.profile, undefined);
  assert.equal(result.priorGoverningRevision, null);
});

test("a receipt with no linked revision never borrows a revision or a measurement", async () => {
  const result = await replay({ finalizationReceipt: { version: 1, response: original } }, false);
  assert.equal(result.revisionMatchesSession, false);
  assert.equal(result.adaptiveProfileId, null);
  assert.equal(result.adaptiveProfileVersion, null);
  assert.equal(result.thetaPlacement, null);
  assert.equal(result.subjectThetas, null);
  assert.equal(result.itemsAdministered, null);
  assert.equal(result.profile, undefined);
});

test("a receipt that names a different round, learner or revision cannot be replayed", async () => {
  for (const patch of [
    { sessionId: "session-b" }, { learnerId: "other" }, { adaptiveProfileId: "revision-b" },
    { adaptiveProfileVersion: 4 }, { finalizedAt: "2026-01-05T12:00:00.000Z" },
  ]) {
    const result = await replay({ finalizationReceipt: { version: 1, response: { ...original, ...patch } } });
    assert.equal(result.adaptiveProfileId, revision.id);
    assert.equal(result.thetaPlacement, null);
    assert.equal(result.profile, undefined);
  }
});
