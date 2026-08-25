/**
 * Family-facing profile + guardian acknowledgement (WS5).
 *
 * Pins: the family view serves the EXACT governing revision with calibration
 * flags and separated review statuses; acknowledgement is guardian-seat-only,
 * pinned to the revision uuid, idempotent, refuses superseded revisions with
 * a typed 409, and carries no path that could write a measured placement.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function buildApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerFamilyLearningProfileRoutes } = await import(
    "../src/routes/family-learning-profile.js"
  );
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerFamilyLearningProfileRoutes(app);
  await app.ready();
  return app;
}

async function seed(db: any) {
  const { tenants, users, learners, learnerAdaptiveProfiles } = await import("@aivo/db");
  const tenantId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: `t-${tenantId.slice(0, 8)}` });
  const parentId = randomUUID();
  const coParentId = randomUUID();
  const outsiderId = randomUUID();
  await db.insert(users).values([
    { id: parentId, tenantId, name: "Parent", email: `p-${parentId.slice(0, 8)}@x.test`, role: "PARENT" },
    { id: coParentId, tenantId, name: "CoParent", email: `c-${coParentId.slice(0, 8)}@x.test`, role: "PARENT" },
    { id: outsiderId, tenantId, name: "Outsider", email: `o-${outsiderId.slice(0, 8)}@x.test`, role: "PARENT" },
  ] as any);
  const learnerUserId = randomUUID();
  await db
    .insert(users)
    .values({ id: learnerUserId, tenantId, name: "Kid", email: `k-${learnerUserId.slice(0, 8)}@x.test`, role: "LEARNER" } as any);
  const learnerId = randomUUID();
  await db.insert(learners).values({
    id: learnerId,
    tenantId,
    userId: learnerUserId,
    parentId,
    name: "Test Learner",
    gradeLevel: "6",
  } as any);
  const [rev1] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "6",
      targetCurriculumGrade: "6",
      academicPlacements: {
        reading: {
          targetGrade: "6",
          currentIndependentLevel: "4",
          currentSupportedLevel: "5",
          currentInstructionalLevel: "5",
          confidence: 0.8,
          evidenceSources: ["baseline_adaptive"],
          lastUpdatedAt: new Date().toISOString(),
          calibration: "band",
          bandLabel: "3-5",
          exactGradeEquivalent: null,
          precisionReason: "no_validated_cut_scores",
          precisionMethod: "grade-precision/1.0.0",
          cutScoreVersion: null,
        },
      },
      revisionReason: "baseline",
      reviewStatus: "approved",
      assessmentMethod: "adaptive-baseline-2pl/test",
      calibrationVersion: "baseline-core@v-test",
      effectiveAt: new Date(),
    })
    .returning();
  return { tenantId, parentId, coParentId, outsiderId, learnerId, rev1 };
}

test("family view serves the governing revision with calibration flags and separated statuses", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/${s.learnerId}/profile/family-view`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.revisionId, s.rev1.id);
    assert.equal(body.profileVersion, 1);
    assert.equal(body.exactEnrolledGrade, "6");
    assert.equal(body.normalizedAssessmentBand, "6");
    assert.equal(body.assessmentMethod, "adaptive-baseline-2pl/test");
    assert.equal(body.calibrationVersion, "baseline-core@v-test");
    const reading = body.academicPlacements.find((p: any) => p.subjectKey === "reading");
    assert.equal(reading.calibration, "band");
    assert.equal(reading.bandLabel, "3-5");
    assert.equal(reading.exactGradeEquivalent, null);
    assert.equal(body.guardianReviewStatus, "pending");
    // Baseline revision without a human reviewer: professional review is
    // honestly "not required" for ordinary B2C instruction.
    assert.equal(body.professionalReviewStatus, "not_required");

    // LEARNER tokens never read this adult surface.
    const learnerToken = await signJWT({ sub: s.learnerId, role: "LEARNER", tenantId: s.tenantId }, "5m");
    const denied = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/${s.learnerId}/profile/family-view`,
      headers: { authorization: `Bearer ${learnerToken}` },
    });
    assert.equal(denied.statusCode, 403);
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("acknowledgement: guardian seat only, pinned to the exact revision, idempotent", { skip: SKIP }, async () => {
  const { createDb, learnerAdaptiveProfiles, learnerParents, learnerProfileAcknowledgements } =
    await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    const parentToken = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const outsiderToken = await signJWT({ sub: s.outsiderId, role: "PARENT", tenantId: s.tenantId }, "5m");

    // An unrelated adult — even a PARENT in the same tenant — cannot acknowledge.
    const forbidden = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${s.rev1.id}/acknowledge`,
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: { decision: "approved" },
    });
    assert.equal(forbidden.statusCode, 403);

    // The primary parent acknowledges the exact governing revision.
    const ack = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${s.rev1.id}/acknowledge`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { decision: "approved", note: "Looks right to me" },
    });
    assert.equal(ack.statusCode, 200, ack.body);
    const ackBody = ack.json() as any;
    assert.equal(ackBody.revisionId, s.rev1.id);
    assert.equal(ackBody.guardianReviewStatus, "acknowledged");
    assert.equal(ackBody.replayed, false);

    // Replay is idempotent: no duplicate receipt.
    const replay = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${s.rev1.id}/acknowledge`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { decision: "approved", note: "Looks right to me" },
    });
    assert.equal(replay.statusCode, 200);
    assert.equal((replay.json() as any).replayed, true);
    const receipts = await db
      .select()
      .from(learnerProfileAcknowledgements)
      .where(eq(learnerProfileAcknowledgements.learnerId, s.learnerId));
    assert.equal(receipts.length, 1);

    // The revision row's denormalized status reflects the decision.
    const [rev] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.id, s.rev1.id));
    assert.equal(rev.guardianReviewStatus, "acknowledged");
    assert.equal(rev.guardianReviewedBy, s.parentId);

    // An accepted co-parent seat has equal standing.
    await db.insert(learnerParents).values({
      tenantId: s.tenantId,
      learnerId: s.learnerId,
      userId: s.coParentId,
      parentEmail: "co@x.test",
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
    });
    const coToken = await signJWT({ sub: s.coParentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const coAck = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${s.rev1.id}/acknowledge`,
      headers: { authorization: `Bearer ${coToken}` },
      payload: { decision: "context_added", note: "Mornings are harder than this suggests" },
    });
    assert.equal(coAck.statusCode, 200, coAck.body);
    assert.equal((coAck.json() as any).decision, "context_added");

    // A SUPERSEDED revision cannot be acknowledged: appending a newer
    // approved revision makes the old acknowledge a typed 409 carrying the
    // current revision identity.
    const [rev2] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId: s.tenantId,
        learnerId: s.learnerId,
        profileVersion: 2,
        enrolledGrade: "6",
        targetCurriculumGrade: "6",
        academicPlacements: {},
        revisionReason: "evidence_synthesis",
        reviewStatus: "approved",
      })
      .returning();
    const stale = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${s.rev1.id}/acknowledge`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { decision: "approved" },
    });
    assert.equal(stale.statusCode, 409);
    const staleBody = stale.json() as any;
    assert.equal(staleBody.error, "revision_superseded");
    assert.equal(staleBody.currentRevisionId, rev2.id);

    // The acknowledge surface has NO path to a measured placement: the body
    // schema strips unknown fields (additionalProperties: false + Fastify's
    // removeAdditional), so a forged level can never reach the handler — and
    // the revision's measured placements are byte-identical afterward.
    const [beforeForge] = await db
      .select({ academicPlacements: learnerAdaptiveProfiles.academicPlacements })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.id, rev2.id));
    const forged = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${rev2.id}/acknowledge`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { decision: "approved", currentIndependentLevel: "8" } as any,
    });
    assert.equal(forged.statusCode, 200);
    const [afterForge] = await db
      .select({ academicPlacements: learnerAdaptiveProfiles.academicPlacements })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.id, rev2.id));
    assert.deepEqual(afterForge.academicPlacements, beforeForge.academicPlacements);
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});
