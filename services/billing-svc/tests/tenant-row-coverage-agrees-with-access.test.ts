/**
 * h4 (P05 verifier finding): a stored TENANT subscription row means the same
 * thing to Free activation ("already covered?") and to billing-svc's access
 * path, including once its `current_period_end` has passed. Real Postgres;
 * skipped when DATABASE_URL is unset.
 *
 * tests/paid-coverage-agrees-with-access.test.ts cross-checks raw statuses
 * on a hand-built effective plan with no period end, so it never runs the
 * loader's read-time expiry. This file seeds the rows and goes through
 * `loadLearnerEffectivePlan`. It also pins that billing-svc reads the row
 * with the SHARED rule (`tenantSubscriptionStatusAt` in
 * @aivo/billing-entitlements), the one the entitlement runtime that gates
 * lessons and tutor sessions has to adopt (h4 followup). Until it does, the
 * runtime keeps serving paid access on these ended rows.
 *
 * An ENDED sponsorship depends on whose tenant it is (`tenantRowGrant`): on a
 * FAMILY tenant it grants nothing and the child resolves to Free (source
 * `none`), so a family on an ended pilot is never locked out of learning; on
 * a school or district tenant the ended contract keeps governing (denied).
 *
 * Expected outcomes are written out by hand from the billing rules.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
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

async function oneLearnerTenant(type: TenantType, plan: string, stripeStatus: string, periodEnd: Date | null) {
  const { tenants, users, learners, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `tenant-row-${stamp}`, type } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Row Parent", role: "PARENT", email: `row-p-${stamp}@tenant-row.test.local`, emailVerified: true } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Row Learner", role: "LEARNER", email: `row-k-${stamp}@tenant-row.test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Row Learner" } as any)
    .returning();
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan,
    stripeStatus,
    stripeSubscriptionId: `sub_tenant_row_${stamp}`,
    currentPeriodEnd: periodEnd,
  } as any);
  return { tenantId: t.id as string, learnerId: learner.id as string };
}

const ROWS: ReadonlyArray<{
  type: TenantType;
  plan: string;
  stripeStatus: string;
  periodEnd: number | null;
  /** `tenant` when the row applies; `none` when it grants nothing (the child is on Free). */
  source: "tenant" | "none";
  served: "pro" | "premium" | "enterprise" | "free" | "denied";
  covered: boolean;
}> = [
  { type: "B2C_FAMILY", plan: "pro", stripeStatus: "active", periodEnd: -2 * DAY, source: "tenant", served: "free", covered: false },
  { type: "B2C_FAMILY", plan: "premium", stripeStatus: "trialing", periodEnd: -2 * DAY, source: "tenant", served: "free", covered: false },
  // A family's ended sponsorship grants nothing: the child is on Free, never locked out.
  { type: "B2C_FAMILY", plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, source: "none", served: "free", covered: false },
  { type: "B2C_FAMILY", plan: "district", stripeStatus: "ACTIVE", periodEnd: -60_000, source: "none", served: "free", covered: false },
  // J1.5 universal expiry floor: an ended organization sponsorship grants nothing paid and floors to Free.
  { type: "B2B_SCHOOL", plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, source: "none", served: "free", covered: false },
  { type: "B2B_DISTRICT", plan: "district", stripeStatus: "ACTIVE", periodEnd: -60_000, source: "none", served: "free", covered: false },
  { type: "B2C_FAMILY", plan: "pro", stripeStatus: " active", periodEnd: 20 * DAY, source: "tenant", served: "pro", covered: true },
  { type: "B2C_FAMILY", plan: "pro", stripeStatus: "active", periodEnd: null, source: "tenant", served: "pro", covered: true },
  { type: "B2C_FAMILY", plan: "enterprise", stripeStatus: "active", periodEnd: 20 * DAY, source: "tenant", served: "enterprise", covered: true },
  { type: "B2B_DISTRICT", plan: "district", stripeStatus: "active", periodEnd: 20 * DAY, source: "tenant", served: "enterprise", covered: true },
];

for (const row of ROWS) {
  const label = `${row.type} ${row.plan}/${JSON.stringify(row.stripeStatus)}/${row.periodEnd === null ? "no end" : `${Math.round(row.periodEnd / 60_000)}min`}`;

  test(`tenant row ${label}: Free activation says covered=${row.covered} and access serves ${row.served}`, { skip: SKIP }, async () => {
    const { tenantSubscriptionStatusAt } = await import("@aivo/billing-entitlements");
    const { loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js");
    const { resolveAccess, resolveLearnerEntitlementSnapshot } = await import("../src/lib/learner-access.js");
    const { paidCoverage } = await import("../src/lib/free-activation.js");

    const periodEnd = row.periodEnd === null ? null : new Date(Date.now() + row.periodEnd);
    const f = await oneLearnerTenant(row.type, row.plan, row.stripeStatus, periodEnd);

    const effective = await loadLearnerEffectivePlan(db, f.learnerId, f.tenantId);
    assert.equal(effective.source, row.source);
    if (row.source === "tenant") {
      // billing-svc reads the row through the shared rule, nothing of its own.
      assert.equal(
        effective.status,
        tenantSubscriptionStatusAt({ stripeStatus: row.stripeStatus, currentPeriodEnd: periodEnd }),
      );
    } else {
      assert.equal(effective.planId, "free", "a row that grants nothing leaves the child on Free");
    }
    assert.equal(paidCoverage(effective) !== null, row.covered, `Free activation coverage (status ${JSON.stringify(effective.status)})`);

    const requestedAt = new Date();
    const { access } = await resolveAccess(db, {
      learnerId: f.learnerId,
      tenantId: f.tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt,
    });
    assert.equal(access.allowed ? access.planId : "denied", row.served, `access (${access.entitlementSource}, ${access.denialReason})`);

    const snapshot = await resolveLearnerEntitlementSnapshot(db, f.learnerId, f.tenantId, requestedAt);
    const math = snapshot.subjects.find((s) => s.subjectId === "math")!;
    assert.equal(math.access.allowed ? math.access.planId : "denied", row.served, "the entitlement snapshot agrees");
  });
}
