/**
 * Governing-revision parity across every assessment-svc reader that answers
 * "which revision governs this learner?" — all of them now go through the
 * shared @aivo/db selector (selectGoverningRevision), so they can never name
 * different revisions:
 *
 *   - GET  …/profile/family-view                    (revisionId)
 *   - POST …/profile/revisions/:id/acknowledge      (accepts only the governing id)
 *   - GET  /api/assessments/onboarding/:id/projection (currentProfileRevisionId)
 *   - GET  …/profile/revisions/latest[?status=approved] (revision.id)
 *   - loadBaselineAccessContext                     (sources.profileRevisionId)
 *
 * The fixture is adversarial on purpose: the approved v1 sits beneath eleven
 * newer pending/superseded revisions (beyond the historic 10-row window) AND
 * the same learner id carries a newer approved + pending pair under a
 * foreign tenant. Every reader must still answer v1.
 *
 * DB-backed; skips cleanly without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function buildApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerFamilyLearningProfileRoutes } = await import("../src/routes/family-learning-profile.js");
  const { registerLearnerAdaptiveProfileRoutes } = await import("../src/routes/learner-adaptive-profile.js");
  const { registerOnboardingProjectionRoutes } = await import("../src/routes/onboarding-projection.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerFamilyLearningProfileRoutes(app);
  await registerLearnerAdaptiveProfileRoutes(app);
  await registerOnboardingProjectionRoutes(app);
  await app.ready();
  return app;
}

async function seed(db: any) {
  const { tenants, users, learners, learnerAdaptiveProfiles } = await import("@aivo/db");
  const tenantId = randomUUID();
  const foreignTenantId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: `t-${tenantId.slice(0, 8)}` });
  const parentId = randomUUID();
  const learnerUserId = randomUUID();
  await db.insert(users).values([
    { id: parentId, tenantId, name: "Parent", email: `p-${parentId.slice(0, 8)}@x.test`, role: "PARENT" },
    { id: learnerUserId, tenantId, name: "Kid", email: `k-${learnerUserId.slice(0, 8)}@x.test`, role: "LEARNER" },
  ] as any);
  const learnerId = randomUUID();
  await db.insert(learners).values({
    id: learnerId,
    tenantId,
    userId: learnerUserId,
    parentId,
    name: "Parity Learner",
    gradeLevel: "6",
  } as any);

  const row = (
    profileVersion: number,
    reviewStatus: string,
    accessProfile: Record<string, unknown>,
    rowTenant = tenantId,
  ) => ({
    tenantId: rowTenant,
    learnerId,
    profileVersion,
    enrolledGrade: "6",
    targetCurriculumGrade: "6",
    academicPlacements: {},
    accessProfile,
    revisionReason: profileVersion === 1 ? "baseline" : "evidence_synthesis",
    reviewStatus,
  });
  const inserted = await db
    .insert(learnerAdaptiveProfiles)
    .values([
      // Governing: approved v1 carrying the human-approved access record.
      row(1, "approved", { requiresReadAloud: true }),
      // v2..v12: never-approved revisions proposing a different access record.
      ...Array.from({ length: 11 }, (_, i) =>
        row(i + 2, (i + 2) % 2 === 0 ? "pending_review" : "superseded", { requiresAAC: true }),
      ),
      // Foreign tenant, same learner id: a newer approved and a newer pending.
      row(13, "approved", { responseMode: "partner" }, foreignTenantId),
      row(14, "pending_review", { responseMode: "partner" }, foreignTenantId),
    ])
    .returning();
  const byVersion = (v: number) => inserted.find((r: any) => r.profileVersion === v);
  return { tenantId, parentId, learnerId, v1: byVersion(1), v12: byVersion(12), foreignApproved: byVersion(13) };
}

test("every governing reader names the same revision past the 10-row window and across tenants", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { loadBaselineAccessContext } = await import("../src/services/baseline-access-context.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const headers = { authorization: `Bearer ${token}` };
    const base = `/api/assessments/learner/${s.learnerId}/profile`;

    const family = await app.inject({ method: "GET", url: `${base}/family-view`, headers });
    assert.equal(family.statusCode, 200, family.body);
    assert.equal((family.json() as any).revisionId, s.v1.id);

    const onboarding = await app.inject({
      method: "GET",
      url: `/api/assessments/onboarding/${s.learnerId}/projection`,
      headers,
    });
    assert.equal(onboarding.statusCode, 200, onboarding.body);
    assert.equal((onboarding.json() as any).currentProfileRevisionId, s.v1.id);
    assert.equal((onboarding.json() as any).currentProfileVersion, 1);

    for (const url of [`${base}/revisions/latest`, `${base}/revisions/latest?status=approved`]) {
      const latest = await app.inject({ method: "GET", url, headers });
      assert.equal(latest.statusCode, 200, latest.body);
      assert.equal((latest.json() as any).revision.id, s.v1.id, url);
    }

    const ctx = await loadBaselineAccessContext(db, s.learnerId, s.tenantId);
    assert.equal(ctx.sources.profileRevisionId, s.v1.id);
    assert.equal(ctx.sources.profileVersion, 1);
    assert.equal(ctx.requiresReadAloud, true, "the approved access record feeds the baseline");
    assert.equal(ctx.requiresAAC, false, "a never-approved newer record does not");
    assert.equal(ctx.responseMode, null, "another tenant's record does not");

    const ackGoverning = await app.inject({
      method: "POST",
      url: `${base}/revisions/${s.v1.id}/acknowledge`,
      headers,
      payload: { decision: "approved" },
    });
    assert.equal(ackGoverning.statusCode, 200, ackGoverning.body);
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("revisions/latest non-approved filters stay tenant-scoped", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const s = await seed(db);
  const app = await buildApp(db);
  try {
    const token = await signJWT({ sub: s.parentId, role: "PARENT", tenantId: s.tenantId }, "5m");
    const headers = { authorization: `Bearer ${token}` };
    const base = `/api/assessments/learner/${s.learnerId}/profile/revisions/latest`;

    // Newest own pending is v12 — the foreign v14 pending never answers.
    const pending = await app.inject({ method: "GET", url: `${base}?status=pending_review`, headers });
    assert.equal(pending.statusCode, 200, pending.body);
    assert.equal((pending.json() as any).revision.id, s.v12.id);

    // "any" is the newest own row of any status (v12), never foreign v14.
    const any = await app.inject({ method: "GET", url: `${base}?status=any`, headers });
    assert.equal(any.statusCode, 200, any.body);
    assert.equal((any.json() as any).revision.profileVersion, 12);
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("revisions/latest?status=approved is 404 only when no approved revision exists", { skip: SKIP }, async () => {
  const { createDb, tenants, users, learners, learnerAdaptiveProfiles } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = await buildApp(db);
  try {
    const tenantId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: `t-${tenantId.slice(0, 8)}` });
    const parentId = randomUUID();
    const learnerUserId = randomUUID();
    await db.insert(users).values([
      { id: parentId, tenantId, name: "Parent", email: `p-${parentId.slice(0, 8)}@x.test`, role: "PARENT" },
      { id: learnerUserId, tenantId, name: "Kid", email: `k-${learnerUserId.slice(0, 8)}@x.test`, role: "LEARNER" },
    ] as any);
    const learnerId = randomUUID();
    await db
      .insert(learners)
      .values({ id: learnerId, tenantId, userId: learnerUserId, parentId, name: "No Approved", gradeLevel: "4" } as any);
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      revisionReason: "evidence_synthesis",
      reviewStatus: "pending_review",
    });
    const token = await signJWT({ sub: parentId, role: "PARENT", tenantId }, "5m");
    const headers = { authorization: `Bearer ${token}` };
    const latest = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/${learnerId}/profile/revisions/latest?status=approved`,
      headers,
    });
    assert.equal(latest.statusCode, 404);
    assert.deepEqual(latest.json(), { error: "no_revision", status: "approved" });
    const family = await app.inject({
      method: "GET",
      url: `/api/assessments/learner/${learnerId}/profile/family-view`,
      headers,
    });
    assert.equal(family.statusCode, 404);
    assert.equal((family.json() as any).error, "no_profile_revision");
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});
