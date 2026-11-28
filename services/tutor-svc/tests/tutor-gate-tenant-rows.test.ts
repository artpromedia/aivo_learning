/**
 * g4 (h4 followup, P1): tutor-svc's per-learner session gate
 * (`checkLearnerSessionAccess` → @aivo/entitlement-runtime) reads a stored
 * tenant subscription row exactly as billing-svc does. Real migrated
 * Postgres; skipped when DATABASE_URL is unset (the CI billing-integration
 * job provides one).
 *
 *   - an ENDED school/district sponsorship is denied at tutor session start
 *     (it was served as a live enterprise contract: the runtime hard-coded
 *     the contract ACTIVE and skipped the period-end expiry);
 *   - a FAMILY's ended sponsorship leaves the child on Free — Sage + Nova
 *     with the metered weekly pool, $0, no card — never locked out;
 *   - a paid family plan that is still live keeps every tutor (no silent
 *     downgrade).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const DAY = 86_400_000;

let db: any;

before(async () => {
  if (SKIP) return;
  const { createDb } = await import("@aivo/db");
  db = createDb(process.env.DATABASE_URL!);
});

after(async () => {
  if (SKIP || !db) return;
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
});

async function seed(type: "B2C_FAMILY" | "B2B_SCHOOL" | "B2B_DISTRICT", plan: string, stripeStatus: string, periodEndOffsetMs: number | null) {
  const { tenants, users, learners, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `g4-tutor-gate-${stamp}`, type } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Gate Parent", role: "PARENT", email: `g4-tg-p-${stamp}@tutor-gate.test.local` } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Gate Learner", role: "LEARNER", email: `g4-tg-l-${stamp}@tutor-gate.test.local` } as any)
    .returning();
  const [l] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Gate Learner" } as any)
    .returning();
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan,
    stripeStatus,
    stripeSubscriptionId: `sub_g4_tutor_gate_${stamp}`,
    currentPeriodEnd: periodEndOffsetMs === null ? null : new Date(Date.now() + periodEndOffsetMs),
  } as any);
  return { tenantId: t.id as string, learnerId: l.id as string };
}

test("ended SCHOOL sponsorship: floors to Free under J1.5 — Sage + Nova allowed on Free, paid tutors upsold", { skip: SKIP }, async () => {
  const { checkLearnerSessionAccess } = await import("../src/lib/entitlements.js");
  const { tenantId, learnerId } = await seed("B2B_SCHOOL", "enterprise", "active", -2 * DAY);
  for (const tutorKey of ["nova", "sage"] as const) {
    const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey });
    assert.ok(gate, "gating active (AIVO_ALLOW_UNGATED_TUTORS unset)");
    assert.equal(gate!.access.allowed, true, `${tutorKey} allowed on Free`);
    assert.equal(gate!.access.planId, "free");
  }
  const spark = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey: "spark" });
  assert.equal(spark!.access.allowed, false, "paid-only tutor is not served on expired contract");
  assert.notEqual(spark!.access.denialReason, "enterprise_contract_restriction");
});

test("DISTRICT contract stored EXPIRED (odd casing): floors to Free under J1.5", { skip: SKIP }, async () => {
  const { checkLearnerSessionAccess } = await import("../src/lib/entitlements.js");
  const { tenantId, learnerId } = await seed("B2B_DISTRICT", "district", "Expired ", null);
  const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey: "nova" });
  assert.equal(gate!.access.allowed, true);
  assert.equal(gate!.access.planId, "free");
});

test("FAMILY's ended sponsorship: the child is on Free — Sage + Nova allowed and metered, other tutors upsold", { skip: SKIP }, async () => {
  const { checkLearnerSessionAccess, meterTutorSessionStart } = await import("../src/lib/entitlements.js");
  const { tenantId, learnerId } = await seed("B2C_FAMILY", "enterprise", "active", -2 * DAY);
  for (const tutorKey of ["sage", "nova"] as const) {
    const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey });
    assert.equal(gate!.access.allowed, true, `${tutorKey} allowed on Free`);
    assert.equal(gate!.access.planId, "free");
    assert.equal(gate!.access.usageLimited, true);
    assert.equal(gate!.access.weeklyLimitSeconds, 3600);
  }
  const spark = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey: "spark" });
  assert.equal(spark!.access.allowed, false);
  assert.notEqual(spark!.access.denialReason, "enterprise_contract_restriction", "the ended contract no longer governs a family's child");
  assert.ok(spark!.access.recommendedPlanId, "the denial recommends a plan");

  const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey: "nova" });
  const usage = await meterTutorSessionStart({
    db, learnerId, tenantId, gate: gate!, tutorKey: "nova",
    sessionId: "00000000-0000-4000-8000-0000000000c4", sourcePlatform: "learner_app",
  });
  assert.ok(usage && usage.reservedSeconds > 0, "Free tutor time is metered against the weekly pool");
});

test("live paid FAMILY plan (legacy 'family' row, renewing): every tutor stays unlocked — no silent downgrade", { skip: SKIP }, async () => {
  const { checkLearnerSessionAccess } = await import("../src/lib/entitlements.js");
  const { tenantId, learnerId } = await seed("B2C_FAMILY", "family", "active", 20 * DAY);
  for (const tutorKey of ["nova", "spark", "harmony"] as const) {
    const gate = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey });
    assert.equal(gate!.access.allowed, true, `${tutorKey} allowed on the paid plan`);
    assert.equal(gate!.access.planId, "premium");
    assert.equal(gate!.access.downgradedFromPlanId, null);
    assert.equal(gate!.access.usageLimited, false);
  }
});
