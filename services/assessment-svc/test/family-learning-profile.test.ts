/**
 * Family-facing profile + guardian acknowledgement (WS5).
 *
 * Pins: the family view serves the EXACT governing revision with calibration
 * flags and separated review statuses; acknowledgement is guardian-seat-only,
 * pinned to the revision uuid, idempotent, refuses superseded revisions with
 * a typed 409, and carries no path that could write a measured placement.
 *
 * Governing selection (shared @aivo/db selector): the newest APPROVED
 * revision governs however many newer pending/superseded revisions exist
 * (the old "10 newest of any status" window answered 404 behind 10 of them);
 * a newer pending revision is reported, never substituted; another tenant's
 * rows under the same learner id never leak. Legacy placements (no
 * calibration record) never get an enrollment-centred band.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// Skips without DATABASE_URL on ordinary runs; FAILS under
// AIVO_REQUIRE_DB_CERTIFICATION=1 instead of reporting a green skip.
const SKIP = dbSuiteSkip();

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

type RevisionSpec = {
  profileVersion: number;
  reviewStatus: "approved" | "pending_review" | "superseded";
  tenantId?: string;
  enrolledGrade?: string;
  revisionReason?: string;
  academicPlacements?: Record<string, unknown>;
};

/** Append revisions straight into the table (the writers' own suites cover how they are produced). */
async function insertRevisions(db: any, s: { tenantId: string; learnerId: string }, specs: RevisionSpec[]) {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  return db
    .insert(learnerAdaptiveProfiles)
    .values(
      specs.map((r) => ({
        tenantId: r.tenantId ?? s.tenantId,
        learnerId: s.learnerId,
        profileVersion: r.profileVersion,
        enrolledGrade: r.enrolledGrade ?? "6",
        targetCurriculumGrade: r.enrolledGrade ?? "6",
        academicPlacements: r.academicPlacements ?? {},
        revisionReason: r.revisionReason ?? "evidence_synthesis",
        reviewStatus: r.reviewStatus,
      })),
    )
    .returning();
}

async function openHarness() {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  const parentToken = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
  const close = async () => {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  };
  const view = () =>
    app.inject({
      method: "GET",
      url: `/api/assessments/learner/${s.learnerId}/profile/family-view`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
  const acknowledge = (revisionId: string) =>
    app.inject({
      method: "POST",
      url: `/api/assessments/learner/${s.learnerId}/profile/revisions/${revisionId}/acknowledge`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { decision: "approved" },
    });
  return { db, s, view, acknowledge, close };
}

test("more than ten newer pending/superseded revisions never hide the governing one (was 404)", { skip: SKIP }, async () => {
  const { learnerAdaptiveProfiles } = await import("@aivo/db");
  const { desc, eq } = await import("drizzle-orm");
  const h = await openHarness();
  try {
    // v2..v12 above the approved v1: even versions pending, odd superseded,
    // so v12 is the newest pending one.
    const newer = await insertRevisions(
      h.db,
      h.s,
      Array.from({ length: 11 }, (_, i) => ({
        profileVersion: i + 2,
        reviewStatus: (i + 2) % 2 === 0 ? ("pending_review" as const) : ("superseded" as const),
      })),
    );
    const v12 = newer.find((r: any) => r.profileVersion === 12);

    // The regression condition: the historic window (10 newest rows of any
    // status) holds no approved row at all.
    const window = await h.db
      .select({ reviewStatus: learnerAdaptiveProfiles.reviewStatus })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, h.s.learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(10);
    assert.equal(window.some((r: any) => r.reviewStatus === "approved"), false);

    const res = await h.view();
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.revisionId, h.s.rev1.id);
    assert.equal(body.profileVersion, 1);
    assert.deepEqual(body.newerPendingRevision, { revisionId: v12.id, profileVersion: 12 });
    // The governing placements are served, not a newer revision's.
    assert.equal(body.academicPlacements.find((p: any) => p.subjectKey === "reading").bandLabel, "3-5");

    // The acknowledge route resolves the same governing revision: v1 is
    // acknowledgeable, the newest pending one is a typed conflict.
    const ackGoverning = await h.acknowledge(h.s.rev1.id);
    assert.equal(ackGoverning.statusCode, 200, ackGoverning.body);
    assert.equal((ackGoverning.json() as any).revisionId, h.s.rev1.id);
    const ackPending = await h.acknowledge(v12.id);
    assert.equal(ackPending.statusCode, 409);
    assert.deepEqual(ackPending.json(), {
      error: "revision_superseded",
      currentRevisionId: h.s.rev1.id,
      currentProfileVersion: 1,
    });
  } finally {
    await h.close();
  }
});

test("a newer pending revision never displaces the governing one and is reported beside it", { skip: SKIP }, async () => {
  const h = await openHarness();
  try {
    const [pending] = await insertRevisions(h.db, h.s, [
      {
        profileVersion: 2,
        reviewStatus: "pending_review",
        academicPlacements: {
          reading: { currentIndependentLevel: "6", calibration: "band", bandLabel: "5-7" },
        },
      },
    ]);
    const res = await h.view();
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.revisionId, h.s.rev1.id);
    const reading = body.academicPlacements.find((p: any) => p.subjectKey === "reading");
    assert.equal(reading.currentIndependentLevel, "4", "governing placement, not the pending one");
    assert.equal(reading.bandLabel, "3-5");
    assert.deepEqual(body.newerPendingRevision, { revisionId: pending.id, profileVersion: 2 });
    assert.equal(body.professionalReviewStatus, "not_required");

    // Only an APPROVED newer revision takes over; the pending one is then
    // below the head and no longer reported as newer.
    const [approved] = await insertRevisions(h.db, h.s, [{ profileVersion: 3, reviewStatus: "approved" }]);
    const after = (await h.view()).json() as any;
    assert.equal(after.revisionId, approved.id);
    assert.equal(after.newerPendingRevision, null);
  } finally {
    await h.close();
  }
});

test("family view reads the governing row and ONE newer-revision statement (newest pending + count) — no measured-from read for a baseline", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const [pending] = await insertRevisions(db, s, [
    { profileVersion: 2, reviewStatus: "pending_review" },
    { profileVersion: 3, reviewStatus: "superseded" },
  ]);
  // Same pool, plus a logger recording every statement the route issues.
  const statements: string[] = [];
  const logged = drizzle((db as any).$client, {
    logger: { logQuery: (query: string) => void statements.push(query) },
  });
  const app = await buildApp(logged);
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
    assert.deepEqual(body.newerPendingRevision, { revisionId: pending.id, profileVersion: 2 });
    // 2.0 reports the count of newer non-governing revisions (pending v2 and
    // superseded v3) beside the newest pending one.
    assert.equal(body.newerRevisions.newerNonGoverningCount, 2);
    assert.equal(body.newerRevisions.newestPending.revisionId, pending.id);
    // Exactly two revision reads — the governing row, and ONE statement for
    // the newest pending row with the count (one snapshot, so an approval
    // between two reads can never split them). A baseline governs, so no
    // measured-from row is read.
    const revisionReads = statements.filter((q) => /from "learner_adaptive_profiles"/i.test(q));
    assert.equal(revisionReads.length, 2, revisionReads.join("\n"));
    assert.equal(revisionReads.filter((q) => /count\(/i.test(q)).length, 1, revisionReads.join("\n"));
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("tenant scoping: the same learner id under another tenant never leaks into view or acknowledge", { skip: SKIP }, async () => {
  const h = await openHarness();
  try {
    const foreignTenant = randomUUID();
    // Foreign rows are newer on both axes — an approved v5 carrying a math
    // placement and a pending v6.
    const foreign = await insertRevisions(h.db, h.s, [
      {
        profileVersion: 5,
        reviewStatus: "approved",
        tenantId: foreignTenant,
        academicPlacements: { math: { currentIndependentLevel: "9", calibration: "band", bandLabel: "8-9" } },
      },
      { profileVersion: 6, reviewStatus: "pending_review", tenantId: foreignTenant },
    ]);
    const foreignApproved = foreign.find((r: any) => r.profileVersion === 5);

    const res = await h.view();
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.revisionId, h.s.rev1.id);
    assert.equal(body.newerPendingRevision, null);
    assert.equal(body.academicPlacements.some((p: any) => p.subjectKey === "math"), false);

    // A foreign revision id is not this learner's revision at all…
    const ackForeign = await h.acknowledge(foreignApproved.id);
    assert.equal(ackForeign.statusCode, 404);
    assert.equal((ackForeign.json() as any).error, "revision_not_found");
    // …and the foreign approved row does not supersede the learner's own.
    const ackOwn = await h.acknowledge(h.s.rev1.id);
    assert.equal(ackOwn.statusCode, 200, ackOwn.body);
  } finally {
    await h.close();
  }
});

test("legacy placement without calibration: no enrollment-centred band, stored levels untouched", { skip: SKIP }, async () => {
  const h = await openHarness();
  try {
    // A pre-calibration baseline row: enrolled 7, measured independent 3,
    // supported 4 — none of the calibration/precision fields exist.
    const [legacy] = await insertRevisions(h.db, h.s, [
      {
        profileVersion: 2,
        reviewStatus: "approved",
        revisionReason: "baseline",
        enrolledGrade: "7",
        academicPlacements: {
          math: {
            targetGrade: "7",
            currentIndependentLevel: "3",
            currentSupportedLevel: "4",
            currentInstructionalLevel: "4",
            confidence: 0.5,
            evidenceSources: ["baseline_adaptive"],
            lastUpdatedAt: "2025-01-15T00:00:00.000Z",
          },
        },
      },
    ]);
    const res = await h.view();
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.revisionId, legacy.id);
    assert.equal(body.normalizedAssessmentBand, "7");
    const math = body.academicPlacements.find((p: any) => p.subjectKey === "math");
    assert.equal(math.calibration, "band");
    assert.equal(math.bandLabel, null, "no band is invented for a legacy placement");
    assert.equal(math.exactGradeEquivalent, null);
    assert.equal(math.precisionReason, "legacy_revision");
    assert.equal(math.currentIndependentLevel, "3");
    assert.equal(math.currentSupportedLevel, "4");
    assert.equal(math.currentInstructionalLevel, "4");
    assert.equal(math.targetGrade, "7");
    // The enrollment-centred fallback produced "5-7" here; no placement may
    // carry it. Scoped to the placements, which hold no generated ids — a
    // raw-body scan also reads the random learner/revision UUIDs, and a v4
    // UUID contains "5-7" at a group boundary often enough to flake.
    for (const p of body.academicPlacements) {
      assert.equal(p.bandLabel, null, `${p.subjectKey}: legacy placements carry no band`);
    }
    assert.equal(JSON.stringify(body.academicPlacements).includes("5-7"), false);
  } finally {
    await h.close();
  }
});

test("a legacy `all` pseudo-placement is an instructional override, never a family placement row", { skip: SKIP }, async () => {
  const { createDb, learnerAdaptiveProfiles } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    // A pre-Phase-3 recommendation_effect revision stored a subject-less
    // delivery change under academicPlacements.all.
    const [legacy] = await db
      .insert(learnerAdaptiveProfiles)
      .values({
        tenantId: s.tenantId,
        learnerId: s.learnerId,
        profileVersion: 2,
        enrolledGrade: "6",
        targetCurriculumGrade: "6",
        academicPlacements: {
          ...(s.rev1.academicPlacements as Record<string, unknown>),
          all: { currentInstructionalLevel: "5", source: "parent_approved_recommendation" },
        },
        revisionReason: "recommendation_effect",
        reviewStatus: "approved",
      })
      .returning();
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const res = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/${s.learnerId}/profile/family-view`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.revisionId, legacy.id);
    assert.deepEqual(
      body.academicPlacements.map((p: any) => p.subjectKey),
      ["reading"],
    );
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});
