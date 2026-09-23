/**
 * The shared reading of a STORED plan (h4, P05 verifier finding): the
 * tenant-row period-end rule and the resolver inputs a resolved plan stands
 * for. billing-svc and the DB-backed entitlement runtime (learning-svc,
 * tutor-svc) must derive these the same way. Before, the runtime skipped the
 * period-end rule and hard-coded every enterprise contract to `active`, so a
 * pilot or coupon grant past its period end was "not covered" to Free
 * activation while the runtime kept serving paid tutor access.
 *
 * Every expectation below is written out by hand from the billing rules. None
 * of them is computed with the functions under test.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accessInputsForPlan,
  isLivePaidCoverage,
  normalizeStoredPlan,
  resolveLearnerTutorAccess,
  tenantSubscriptionStatusAt,
  TENANT_PERIOD_ENDED_STATUS,
  type StoredPlanReading,
} from "../src/index.js";

const NOW = new Date("2026-09-23T12:00:00.000Z");
const DAY = 86_400_000;
const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

test("a tenant row past its period end grants nothing, whatever its stored status", () => {
  for (const stripeStatus of ["active", "ACTIVE", " trialing ", "past_due", "canceled"]) {
    assert.equal(
      tenantSubscriptionStatusAt({ stripeStatus, currentPeriodEnd: at(-2 * DAY) }, NOW),
      "expired",
      JSON.stringify(stripeStatus),
    );
  }
  assert.equal(TENANT_PERIOD_ENDED_STATUS, "expired");
  // One millisecond past the end is past it.
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "active", currentPeriodEnd: at(-1) }, NOW), "expired");
  // An ISO string or epoch number is read the same as a Date.
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "active", currentPeriodEnd: at(-DAY).toISOString() }, NOW), "expired");
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "active", currentPeriodEnd: at(-DAY).getTime() }, NOW), "expired");
});

test("an unreadable period end is treated as ended: an unknown end date never extends paid access", () => {
  for (const currentPeriodEnd of ["not-a-date", "", new Date(Number.NaN)]) {
    assert.equal(
      tenantSubscriptionStatusAt({ stripeStatus: "active", currentPeriodEnd }, NOW),
      "expired",
      JSON.stringify(String(currentPeriodEnd)),
    );
  }
});

test("a tenant row inside its period, or with no end date, keeps its stored status (lowercased)", () => {
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "active", currentPeriodEnd: at(20 * DAY) }, NOW), "active");
  // The period end itself is not yet past it.
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "active", currentPeriodEnd: NOW }, NOW), "active");
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "TRIALING", currentPeriodEnd: null }, NOW), "trialing");
  // Stripe mirror first, then the legacy enum column, then nothing = inactive.
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: "past_due", status: "ACTIVE" }, NOW), "past_due");
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: null, status: "ACTIVE" }, NOW), "active");
  assert.equal(tenantSubscriptionStatusAt({}, NOW), "inactive");
  // Whitespace is left for the vocabulary readers, which trim it.
  assert.equal(tenantSubscriptionStatusAt({ stripeStatus: " Active" }, NOW), " active");
});

test("accessInputsForPlan: the resolver inputs each stored plan stands for", () => {
  const plan = (p: Partial<StoredPlanReading>): StoredPlanReading => ({
    source: "tenant",
    storedPlan: "pro",
    status: "active",
    sponsorshipType: "consumer",
    ...p,
  });
  // No billing record is Free: no stored plan reaches the resolver.
  assert.deepEqual(accessInputsForPlan(plan({ source: "none", storedPlan: "pro" })), {
    storedPlan: null,
    subscriptionStatus: "active",
    enterpriseContract: null,
  });
  // Consumer statuses are read trimmed and case-folded; unknown ones are never live.
  for (const [raw, means] of [
    [" active", "active"],
    ["TRIALING ", "trialing"],
    ["Cancelled", "canceled"],
    ["grace", "inactive"],
    ["expired", "inactive"],
    ["", "inactive"],
    [null, "inactive"],
  ] as const) {
    const inputs = accessInputsForPlan(plan({ status: raw }));
    assert.equal(inputs.subscriptionStatus, means, JSON.stringify(raw));
    assert.equal(inputs.enterpriseContract, null, "a consumer plan has no contract");
    assert.equal(inputs.storedPlan, "pro");
  }
  // A sponsorship's contract ends exactly when the sponsorship has expired.
  // It is never hard-coded to active.
  for (const [raw, contract] of [
    ["active", "active"],
    ["trialing", "active"],
    ["canceled", "active"],
    ["expired", "expired"],
    ["EXPIRED", "expired"],
    [" expired\t", "expired"],
  ] as const) {
    const inputs = accessInputsForPlan(plan({ storedPlan: "district", sponsorshipType: "enterprise", status: raw }));
    assert.equal(inputs.enterpriseContract?.status, contract, JSON.stringify(raw));
    assert.equal(inputs.enterpriseContract?.contractId, "tenant");
    assert.equal(inputs.enterpriseContract?.allowedSubjects, null);
    assert.equal(inputs.enterpriseContract?.allowedTutors, null);
  }
  const seat = accessInputsForPlan(
    plan({ source: "assignment", storedPlan: "enterprise", sponsorshipType: "enterprise", enterpriseContractId: "contract-7" }),
  );
  assert.equal(seat.enterpriseContract?.contractId, "contract-7");
});

/**
 * Stored tenant rows → the outcome billing rules define, written by hand:
 *   covered  what Free activation / the plan station must answer;
 *   access   what the resolver must serve for Mathematics with Nova:
 *            the kept paid plan, "free" (consumer floor), or "denied"
 *            (an ended sponsorship).
 */
const TENANT_ROWS: ReadonlyArray<{
  plan: string;
  stripeStatus: string;
  periodEnd: number | null;
  covered: boolean;
  access: "pro" | "premium" | "enterprise" | "free" | "denied";
}> = [
  { plan: "pro", stripeStatus: "active", periodEnd: 20 * DAY, covered: true, access: "pro" },
  { plan: "pro", stripeStatus: " active", periodEnd: 20 * DAY, covered: true, access: "pro" },
  { plan: "pro", stripeStatus: "active", periodEnd: -2 * DAY, covered: false, access: "free" },
  { plan: "pro", stripeStatus: "active", periodEnd: null, covered: true, access: "pro" },
  { plan: "pro", stripeStatus: "canceled", periodEnd: 20 * DAY, covered: false, access: "free" },
  { plan: "premium", stripeStatus: "trialing", periodEnd: 20 * DAY, covered: true, access: "premium" },
  { plan: "premium", stripeStatus: "trialing", periodEnd: -2 * DAY, covered: false, access: "free" },
  { plan: "enterprise", stripeStatus: "active", periodEnd: 20 * DAY, covered: true, access: "enterprise" },
  { plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, covered: false, access: "denied" },
  { plan: "district", stripeStatus: "ACTIVE", periodEnd: -1, covered: false, access: "denied" },
  { plan: "district", stripeStatus: "active", periodEnd: null, covered: true, access: "enterprise" },
];

test("a stored tenant row means the same thing to Free activation and to tutor access, including after its period ends", () => {
  for (const row of TENANT_ROWS) {
    const label = `${row.plan}/${JSON.stringify(row.stripeStatus)}/${row.periodEnd === null ? "no end" : `${row.periodEnd / DAY}d`}`;
    const norm = normalizeStoredPlan(row.plan);
    const status = tenantSubscriptionStatusAt(
      { stripeStatus: row.stripeStatus, currentPeriodEnd: row.periodEnd === null ? null : at(row.periodEnd) },
      NOW,
    );
    assert.equal(isLivePaidCoverage(norm.planId, status), row.covered, `${label}: coverage`);

    const access = resolveLearnerTutorAccess({
      learnerId: "l-1",
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: NOW,
      selectedSubjects: [],
      usage: { committedSeconds: 0, reservedSeconds: 0 },
      ...accessInputsForPlan({ source: "tenant", storedPlan: row.plan, status, sponsorshipType: norm.sponsorshipType }),
    });
    const served = access.allowed ? access.planId : "denied";
    assert.equal(served, row.access, `${label}: access (${access.entitlementSource}, ${access.denialReason})`);
  }
});
