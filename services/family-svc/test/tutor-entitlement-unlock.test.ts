/**
 * Tutor unlock — Signal 3 (effective entitlement coverage).
 *
 * GET /api/family/learners/:learnerId/tutors derived `unlocked` only from
 * usage signals (lesson sessions + brain_states.activeTutors), so a Pro
 * parent who selected Music still saw Cadence locked ("isn't in your plan
 * yet") until a music lesson existed. The route now also unlocks a tutor
 * when the learner's effective entitlement covers a subject it backs — the
 * same loadLearnerPlan + resolveLearnerTutorAccess reading billing-svc
 * serves — and an inactive, canceled or downgraded plan grants nothing.
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without
 * DATABASE_URL so CI without a DB just no-ops.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerFamilyCalendarTutorsRoutes } = await import(
    "../src/routes/family-calendar-tutors.js"
  );
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerFamilyCalendarTutorsRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

const uniq = (p: string) => `${p}-${crypto.randomUUID()}@test.local`;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** A parent + learner on a fresh tenant. */
async function seedLearner(db: any) {
  const { users, learners, tenants } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ type: "B2C_FAMILY", name: "Tutor Unlock Family" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Parent", role: "PARENT", email: uniq("parent"), emailVerified: true } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: uniq("kid") } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return { tenant: t, parent, learner, token };
}

async function assignPlan(db: any, learnerId: string, tenantId: string, ownerId: string, status = "active") {
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  return db.insert(learnerPlanAssignments).values({
    learnerId,
    tenantId,
    accountOwnerId: ownerId,
    planId: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    status,
    sponsorshipType: "consumer",
  } as any);
}

async function selectSubject(db: any, learnerId: string, subjectId: string) {
  const { learnerSubjectSelections } = await import("@aivo/db");
  return db.insert(learnerSubjectSelections).values({ learnerId, subjectId, status: "active" } as any);
}

function listTutors(app: any, token: string, learnerId: string) {
  return app.inject({
    method: "GET",
    url: `/api/family/learners/${learnerId}/tutors`,
    headers: { authorization: `Bearer ${token}` },
  });
}

const tutorsById = (body: any) => {
  const rows = Array.isArray(body) ? body : (body?.tutors ?? body?.data ?? []);
  return new Map(rows.map((t: any) => [t.id, t]));
};

test("a Pro learner with music selected sees cadence unlocked", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { tenant, parent, learner, token } = await seedLearner(db);
    await assignPlan(db, learner.id, tenant.id, parent.id);
    await selectSubject(db, learner.id, "music");
    const res = await listTutors(app, token, learner.id);
    assert.equal(res.statusCode, 200);
    const tutors = tutorsById(res.json());
    assert.equal(tutors.get("cadence")?.unlocked, true, "music selection unlocks cadence");
    assert.equal(tutors.get("nova")?.unlocked, true, "core tutors stay unlocked");
    assert.equal(tutors.get("atlas")?.unlocked, false, "unselected expansion tutors stay locked");
  } finally {
    await teardown();
  }
});

test("a Pro learner with NO selection keeps cadence locked", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { tenant, parent, learner, token } = await seedLearner(db);
    await assignPlan(db, learner.id, tenant.id, parent.id);
    const res = await listTutors(app, token, learner.id);
    assert.equal(res.statusCode, 200);
    assert.equal(tutorsById(res.json()).get("cadence")?.unlocked, false);
  } finally {
    await teardown();
  }
});

test("a canceled plan does not unlock cadence even with a stale selection", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { tenant, parent, learner, token } = await seedLearner(db);
    await assignPlan(db, learner.id, tenant.id, parent.id, "canceled");
    await selectSubject(db, learner.id, "music"); // leftover row from before the cancellation
    const res = await listTutors(app, token, learner.id);
    assert.equal(res.statusCode, 200);
    assert.equal(
      tutorsById(res.json()).get("cadence")?.unlocked,
      false,
      "a stale selection on an inactive plan grants nothing",
    );
  } finally {
    await teardown();
  }
});

test("another tenant's parent still gets 403", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learner } = await seedLearner(db);
    const { users, tenants } = await import("@aivo/db");
    const [otherT] = await db.insert(tenants).values({ type: "B2C_FAMILY", name: "Other" } as any).returning();
    const [otherParent] = await db
      .insert(users)
      .values({ tenantId: otherT.id, name: "Other", role: "PARENT", email: uniq("other"), emailVerified: true } as any)
      .returning();
    const otherToken = await tokenFor({ sub: otherParent.id, tenantId: otherT.id, role: "PARENT", email: otherParent.email });
    const res = await listTutors(app, otherToken, learner.id);
    assert.equal(res.statusCode, 403);
  } finally {
    await teardown();
  }
});

test("signals 1 and 2 still unlock: a music session or activeTutors entry", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { lessonSessions, brainStates } = await import("@aivo/db");

    // Signal 1 — a real lesson session for the subject (no paid plan at all).
    const a = await seedLearner(db);
    await db.insert(lessonSessions).values({
      tenantId: a.tenant.id,
      learnerId: a.learner.id,
      tutorSku: "ADDON_TUTOR_MUSIC",
      subject: "music",
      status: "COMPLETED",
      startedAt: new Date(),
    } as any);
    const resA = await listTutors(app, a.token, a.learner.id);
    assert.equal(resA.statusCode, 200);
    assert.equal(tutorsById(resA.json()).get("cadence")?.unlocked, true, "a music session unlocks cadence");

    // Signal 2 — brain_states.activeTutors lists the tutor.
    const b = await seedLearner(db);
    await db.insert(brainStates).values({
      tenantId: b.tenant.id,
      learnerId: b.learner.id,
      activeTutors: ["cadence"],
    } as any);
    const resB = await listTutors(app, b.token, b.learner.id);
    assert.equal(resB.statusCode, 200);
    assert.equal(tutorsById(resB.json()).get("cadence")?.unlocked, true, "activeTutors still unlocks cadence");
  } finally {
    await teardown();
  }
});
