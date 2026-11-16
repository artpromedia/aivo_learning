/**
 * The Free-package promise at the tutor-svc gate (DB-backed).
 *
 * A Free family — NO subscription row anywhere — must get exactly the
 * promised 2 tutors (Sage: ELA, Nova: Math) with the pooled 60-minute
 * weekly quota, enforced server-side at session start:
 *   - Sage and Nova sessions are allowed and metered (reservation opens);
 *   - every other tutor is denied with an upgrade recommendation;
 *   - once the week's 3600 seconds are committed, even Sage/Nova deny with
 *     quota_exhausted and a reset date.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function ctx() {
  const { createDb } = await import("@aivo/db");
  const lib = await import("../src/lib/entitlements.js");
  const db = createDb(process.env.DATABASE_URL!);
  return { db, ...lib };
}

async function teardown(db: any) {
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
}

async function seedFreeLearner(db: any): Promise<{ tenantId: string; learnerId: string }> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `free-gate-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Free Parent",
      role: "PARENT",
      email: `free-gate-p-${stamp}@test.local`,
    } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Free Learner",
      role: "LEARNER",
      email: `free-gate-l-${stamp}@test.local`,
    } as any)
    .returning();
  const [l] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Free Learner" } as any)
    .returning();
  return { tenantId: t.id as string, learnerId: l.id as string };
}

test("free family (no subscription row): Sage + Nova allowed and metered, all other tutors denied", { skip: SKIP }, async () => {
  const { db, checkLearnerSessionAccess, meterTutorSessionStart } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);

    // The two promised tutors.
    for (const tutorKey of ["sage", "nova"] as const) {
      const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey });
      assert.ok(gate, "gating active (AIVO_ALLOW_UNGATED_TUTORS unset)");
      assert.equal(gate!.access.allowed, true, `${tutorKey} allowed on Free`);
      assert.equal(gate!.access.planId, "free");
      assert.equal(gate!.access.usageLimited, true);
      assert.equal(gate!.access.weeklyLimitSeconds, 3600);
    }

    // The other 12 tutors are locked with an actionable upsell.
    for (const tutorKey of [
      "spark",
      "chrono",
      "pixel",
      "echo",
      "harmony",
      "atlas",
      "cadence",
      "vigor",
      "lingua",
      "forge",
      "compass",
      "muse",
    ] as const) {
      const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey });
      assert.equal(gate!.access.allowed, false, `${tutorKey} locked on Free`);
      assert.ok(gate!.access.recommendedPlanId, `${tutorKey} denial recommends an upgrade`);
    }

    // Metering: starting a Sage session reserves pool time tied to it.
    const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey: "sage" });
    const usage = await meterTutorSessionStart({
      db,
      learnerId,
      tenantId,
      gate: gate!,
      tutorKey: "sage",
      sessionId: "00000000-0000-4000-8000-000000000001",
      sourcePlatform: "learner_app",
    });
    assert.ok(usage, "usage snapshot returned for metered plan");
    assert.equal(usage!.weeklyLimitSeconds, 3600);
    assert.ok(usage!.reservedSeconds > 0);
  } finally {
    await teardown(db);
  }
});

test("free family at the weekly cap: even Sage/Nova deny with quota_exhausted + reset date", { skip: SKIP }, async () => {
  const { db, checkLearnerSessionAccess } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const { learnerWeeklyUsage } = await import("@aivo/db");
    const { usageWeekKey } = await import("@aivo/billing-entitlements");
    await db.insert(learnerWeeklyUsage).values({
      learnerId,
      tenantId,
      usageWeek: usageWeekKey(new Date()),
      poolingKey: "__pooled__",
      planId: "free",
      committedSeconds: 3600,
      reservedSeconds: 0,
    });
    const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey: "nova" });
    assert.equal(gate!.access.allowed, false);
    assert.equal(gate!.access.denialReason, "quota_exhausted");
    assert.ok(gate!.access.resetsAt, "reset date present for the limit screen");
    assert.equal(gate!.access.remainingSeconds, 0);
  } finally {
    await teardown(db);
  }
});
