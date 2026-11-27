/**
 * g4 (h4 followup, P1): the lesson/session gates learning-svc serves through
 * @aivo/entitlement-runtime read a stored TENANT subscription row exactly as
 * billing-svc does — read-time period-end expiry, the sponsorship's contract
 * state from its resolved status, and a FAMILY's ended sponsorship falling
 * back to Free — so what billing-svc reports to the Free-choice UI ("already
 * covered" / "Free" / "sponsorship ended") is what the learner is served.
 * Real migrated Postgres; skipped when DATABASE_URL is unset, and a FAILURE
 * without one under AIVO_REQUIRE_DB_CERTIFICATION=1 (the P07 learning-svc leg
 * `db-certification-learning` runs it as a required suite).
 *
 * Before: the runtime hard-coded every sponsorship to an ACTIVE contract and
 * skipped the period-end expiry, so an ended school/district pilot kept
 * serving enterprise tutor access and a family's ended pilot was served as a
 * live contract while billing-svc answered "Free".
 *
 * Expected outcomes are written out by hand from the billing rules; the
 * coverage column is additionally cross-checked against the shared reader
 * billing-svc answers Free activation with (`isLivePaidCoverage` over
 * `tenantRowGrant`).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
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

type TenantType = "B2C_FAMILY" | "B2B_SCHOOL" | "B2B_DISTRICT";

async function oneLearnerTenant(
  type: TenantType,
  row: { plan: string; stripeStatus: string; periodEnd: Date | null } | null,
  assignment?: { planId: string; status: string; sponsorshipType: string },
) {
  const { tenants, users, learners, subscriptions, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG } = await import("@aivo/billing-entitlements");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `g4-runtime-${stamp}`, type } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Runtime Parent", role: "PARENT", email: `g4-rt-p-${stamp}@runtime.test.local`, emailVerified: true } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Runtime Learner", role: "LEARNER", email: `g4-rt-k-${stamp}@runtime.test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Runtime Learner" } as any)
    .returning();
  if (row) {
    await db.insert(subscriptions).values({
      tenantId: t.id,
      userId: parent.id,
      plan: row.plan,
      stripeStatus: row.stripeStatus,
      stripeSubscriptionId: `sub_g4_runtime_${stamp}`,
      currentPeriodEnd: row.periodEnd,
    } as any);
  }
  if (assignment) {
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: t.id,
      accountOwnerId: parent.id,
      planId: assignment.planId,
      planVersion: PLAN_CATALOG[assignment.planId as "pro"].version,
      status: assignment.status,
      sponsorshipType: assignment.sponsorshipType,
      subscriptionItemId: `si_g4_runtime_${stamp}`,
      currentPeriodEnd: new Date(Date.now() + 20 * DAY),
    } as any);
  }
  return { tenantId: t.id as string, learnerId: learner.id as string, periodEnd: row?.periodEnd ?? null };
}

const ROWS: ReadonlyArray<{
  type: TenantType;
  plan: string;
  stripeStatus: string;
  periodEnd: number | null;
  served: "pro" | "premium" | "enterprise" | "free" | "denied";
  covered: boolean;
}> = [
  // Past the period end, whatever the stored status: nothing paid.
  { type: "B2C_FAMILY", plan: "pro", stripeStatus: "active", periodEnd: -2 * DAY, served: "free", covered: false },
  { type: "B2C_FAMILY", plan: "premium", stripeStatus: "trialing", periodEnd: -2 * DAY, served: "free", covered: false },
  // A FAMILY's ended sponsorship grants nothing: the child learns on Free, never locked out.
  { type: "B2C_FAMILY", plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, served: "free", covered: false },
  { type: "B2C_FAMILY", plan: "district", stripeStatus: "ACTIVE", periodEnd: -60_000, served: "free", covered: false },
  // J1.5 universal expiry floor: an ORGANIZATION's ended sponsorship floors to Free (never served as a live contract, never locks out the learner).
  { type: "B2B_SCHOOL", plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, served: "free", covered: false },
  { type: "B2B_DISTRICT", plan: "district", stripeStatus: "ACTIVE", periodEnd: -60_000, served: "free", covered: false },
  { type: "B2B_DISTRICT", plan: "district", stripeStatus: " Expired", periodEnd: null, served: "free", covered: false },
  // Live rows keep what they grant — no silent downgrade of a paid family plan.
  { type: "B2C_FAMILY", plan: "pro", stripeStatus: " active", periodEnd: 20 * DAY, served: "pro", covered: true },
  { type: "B2C_FAMILY", plan: "pro", stripeStatus: "active", periodEnd: null, served: "pro", covered: true },
  { type: "B2C_FAMILY", plan: "family", stripeStatus: "active", periodEnd: 20 * DAY, served: "premium", covered: true },
  { type: "B2C_FAMILY", plan: "enterprise", stripeStatus: "active", periodEnd: 20 * DAY, served: "enterprise", covered: true },
  { type: "B2B_DISTRICT", plan: "district", stripeStatus: "active", periodEnd: 20 * DAY, served: "enterprise", covered: true },
];

for (const row of ROWS) {
  const label = `${row.type} ${row.plan}/${JSON.stringify(row.stripeStatus)}/${row.periodEnd === null ? "no end" : `${Math.round(row.periodEnd / 60_000)}min`}`;

  test(`lesson gate, tenant row ${label}: serves ${row.served}, and billing-svc coverage says covered=${row.covered}`, { skip: SKIP }, async () => {
    const { resolveSessionAccess, authorizeSession, resolveTutorSessionAccess, readWeeklyUsage } = await import("@aivo/entitlement-runtime");
    const { isLivePaidCoverage, tenantRowGrant } = await import("@aivo/billing-entitlements");

    const periodEnd = row.periodEnd === null ? null : new Date(Date.now() + row.periodEnd);
    const f = await oneLearnerTenant(row.type, { plan: row.plan, stripeStatus: row.stripeStatus, periodEnd });
    const requestedAt = new Date();

    // billing-svc's reading of the same row (the shared reader it uses).
    const grant = tenantRowGrant({ plan: row.plan, stripeStatus: row.stripeStatus, currentPeriodEnd: periodEnd }, row.type, requestedAt);
    assert.equal(grant ? isLivePaidCoverage(grant.planId, grant.status) : false, row.covered, "billing-svc coverage");

    const lesson = await resolveSessionAccess(db, { learnerId: f.learnerId, tenantId: f.tenantId, tutorKey: "nova", subjectId: "math", requestedAt });
    assert.equal(lesson.access.allowed ? lesson.access.planId : "denied", row.served, `lesson gate (${lesson.access.entitlementSource}, ${lesson.access.denialReason})`);
    if (row.served === "denied") assert.equal(lesson.access.denialReason, "enterprise_contract_restriction");
    const servesPaid = lesson.access.allowed && lesson.access.planId !== "free";
    assert.equal(servesPaid, row.covered, "the lesson gate serves paid access exactly when billing-svc says the child is covered");

    const tutor = await resolveTutorSessionAccess(db, { learnerId: f.learnerId, tenantId: f.tenantId, tutorKey: "sage", requestedAt });
    assert.equal(tutor.access.allowed ? tutor.access.planId : "denied", row.served, "tutor-keyed gate agrees");

    // Session creation: only a Free learner is metered against the weekly
    // pool; a denied session opens no reservation.
    const auth = await authorizeSession(db, { learnerId: f.learnerId, tenantId: f.tenantId, tutorKey: "nova", subjectId: "math", requestedAt });
    assert.equal(auth.access.allowed ? auth.access.planId : "denied", row.served, "authorizeSession agrees");
    assert.equal(auth.reservation !== null, row.served === "free", "a reservation opens only for a Free (usage-limited) learner");
    const usage = await readWeeklyUsage(db, f.learnerId, auth.usageWeek);
    assert.equal(usage.reservedSeconds > 0, row.served === "free", "a denied or unlimited session reserves no pool time");
  });
}

test("lesson gate: a live per-learner Pro plan is served over an ENDED sponsorship row — a paid family plan is never silently downgraded", { skip: SKIP }, async () => {
  const { resolveSessionAccess } = await import("@aivo/entitlement-runtime");
  const f = await oneLearnerTenant(
    "B2C_FAMILY",
    { plan: "enterprise", stripeStatus: "active", periodEnd: new Date(Date.now() - 2 * DAY) },
    { planId: "pro", status: "active", sponsorshipType: "consumer" },
  );
  const { access } = await resolveSessionAccess(db, { learnerId: f.learnerId, tenantId: f.tenantId, tutorKey: "nova", subjectId: "math", requestedAt: new Date() });
  assert.equal(access.allowed, true);
  assert.equal(access.planId, "pro");
  assert.equal(access.downgradedFromPlanId, null);
});

test("lesson gate: a canceled per-learner plan falls through to the tenant row, flooring to Free under J1.5 when expired", { skip: SKIP }, async () => {
  const { resolveSessionAccess } = await import("@aivo/entitlement-runtime");
  const f = await oneLearnerTenant(
    "B2B_SCHOOL",
    { plan: "enterprise", stripeStatus: "active", periodEnd: new Date(Date.now() - 2 * DAY) },
    { planId: "pro", status: "canceled", sponsorshipType: "consumer" },
  );
  const { access } = await resolveSessionAccess(db, { learnerId: f.learnerId, tenantId: f.tenantId, tutorKey: "nova", subjectId: "math", requestedAt: new Date() });
  assert.equal(access.allowed, true, "the ended school contract floors to Free under J1.5 (never served as live enterprise)");
  assert.equal(access.planId, "free");
});
