/**
 * M05 — live derived reports carry REAL source-as-of timestamps, never a
 * constructed relative date. Pre-fix, the report list backdated a "Monthly
 * Progress Report" to now-2d / now-5d / now-7d by arithmetic, so a brand-new
 * learner appeared to have a report history. Now each entry's generatedAt is
 * the newest underlying row's own timestamp, marked derivedLive. Runs vs
 * Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await app.ready();
  return { app, db };
}
async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("report list: real source timestamps, no fabricated backdating", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenants, users, learners, learnerPlanAssignments, brainStates, iepGoals } = await import("@aivo/db");
  const { FAMILY_OFFER_2026_11_VERSION } = await import("@aivo/billing-entitlements");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `rlt-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `rlt-p-${stamp}@test.local` } as any).returning();
  const [lu] = await db.insert(users).values({ tenantId: t.id, name: "Kid", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: lu.id, parentId: parent.id, name: "Kid" } as any).returning();
  await db.insert(learnerPlanAssignments).values({
    tenantId: t.id, learnerId: learner.id, accountOwnerId: parent.id,
    planId: "premium", planVersion: FAMILY_OFFER_2026_11_VERSION, status: "active", sponsorshipType: "consumer",
  } as any);

  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT" });

  // No data domains at all → NO invented reports.
  let res = await app.inject({ method: "GET", url: `/api/family/learners/${learner.id}/reports`, headers: { authorization: `Bearer ${token}` } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), []);

  // A brain state written at a KNOWN time → the progress entry carries THAT
  // time (the source's own updatedAt), not a now-minus-2-days construction.
  const knownBrainAt = new Date("2026-08-01T10:00:00Z");
  await db.insert(brainStates).values({ tenantId: t.id, learnerId: learner.id, masteryLevels: {}, createdAt: knownBrainAt, updatedAt: knownBrainAt } as any);
  const knownGoalAt = new Date("2026-09-02T08:30:00Z");
  await db.insert(iepGoals).values({ learnerId: learner.id, goalText: "Reads 60 wpm", createdAt: knownGoalAt, updatedAt: knownGoalAt } as any);

  res = await app.inject({ method: "GET", url: `/api/family/learners/${learner.id}/reports`, headers: { authorization: `Bearer ${token}` } });
  assert.equal(res.statusCode, 200);
  const reports = res.json() as Array<{ type: string; generatedAt: string; sourceAsOf: string; derivedLive: boolean; title: string }>;
  const progress = reports.find((r) => r.type === "progress");
  const iep = reports.find((r) => r.type === "iep");
  assert.ok(progress && iep);
  assert.equal(progress!.generatedAt, knownBrainAt.toISOString());
  assert.equal(progress!.sourceAsOf, knownBrainAt.toISOString());
  assert.equal(progress!.derivedLive, true);
  assert.equal(iep!.generatedAt, knownGoalAt.toISOString());
  // Honest title: a live derived view, not a "Monthly" artifact that was
  // never generated.
  assert.ok(!progress!.title.toLowerCase().includes("monthly"));

  await app.close();
});
