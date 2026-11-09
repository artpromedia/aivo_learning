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
  freeChoiceFor,
  isFamilyTenantType,
  isLivePaidCoverage,
  normalizeStoredPlan,
  resolveLearnerTutorAccess,
  tenantRowGrant,
  tenantSubscriptionStatusAt,
  TENANT_PERIOD_ENDED_STATUS,
  type FreeChoiceReading,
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

/*
 * What an ENDED sponsorship means, and what an explicit Free choice means
 * (h4, P05 verifier finding). The rows above are read as an organization's
 * rows: an ended contract denies. For a FAMILY tenant an ended sponsorship
 * row grants nothing, so the child resolves as having no billing record
 * (Free). Otherwise, aligning the entitlement runtime with the period-end
 * rule would lock a family on an ended pilot out of all learning, although
 * its parent explicitly chose Free.
 */

test("isFamilyTenantType: only B2C_FAMILY (trimmed, any case); unknown is not a family", () => {
  for (const t of ["B2C_FAMILY", " b2c_family ", "b2c_Family"]) assert.equal(isFamilyTenantType(t), true, JSON.stringify(t));
  for (const t of ["B2B_SCHOOL", "B2B_DISTRICT", "B2B_NONPROFIT", "B2B_FOUNDATION", "", null, undefined, "FAMILY"]) {
    assert.equal(isFamilyTenantType(t), false, JSON.stringify(t));
  }
});

/** tenantType, stored row → the grant, written by hand (null = grants nothing). */
const GRANTS: ReadonlyArray<{
  tenantType: string | null;
  plan: string;
  stripeStatus: string;
  periodEnd: number | null;
  grant: { planId: string; status: string; sponsorshipType: string } | null;
}> = [
  // A family's ENDED sponsorship grants nothing: past its period end, or stored as ended.
  { tenantType: "B2C_FAMILY", plan: "enterprise", stripeStatus: "ACTIVE", periodEnd: -2 * DAY, grant: null },
  { tenantType: "B2C_FAMILY", plan: "district", stripeStatus: "active", periodEnd: -1, grant: null },
  { tenantType: "B2C_FAMILY", plan: "school", stripeStatus: "active", periodEnd: -DAY, grant: null },
  { tenantType: "B2C_FAMILY", plan: "enterprise", stripeStatus: "expired", periodEnd: 20 * DAY, grant: null },
  { tenantType: " b2c_family ", plan: "enterprise", stripeStatus: " EXPIRED ", periodEnd: null, grant: null },
  // An organization's ended sponsorship keeps governing (the resolver denies).
  { tenantType: "B2B_DISTRICT", plan: "district", stripeStatus: "ACTIVE", periodEnd: -DAY, grant: { planId: "enterprise", status: "expired", sponsorshipType: "enterprise" } },
  { tenantType: "B2B_SCHOOL", plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, grant: { planId: "enterprise", status: "expired", sponsorshipType: "enterprise" } },
  { tenantType: "B2B_NONPROFIT", plan: "enterprise", stripeStatus: "active", periodEnd: -DAY, grant: { planId: "enterprise", status: "expired", sponsorshipType: "enterprise" } },
  // An unknown tenant type changes nothing about what is served.
  { tenantType: null, plan: "enterprise", stripeStatus: "active", periodEnd: -2 * DAY, grant: { planId: "enterprise", status: "expired", sponsorshipType: "enterprise" } },
  // A LIVE sponsorship is granted on every tenant type, a family's included.
  { tenantType: "B2C_FAMILY", plan: "enterprise", stripeStatus: "active", periodEnd: 20 * DAY, grant: { planId: "enterprise", status: "active", sponsorshipType: "enterprise" } },
  { tenantType: "B2C_FAMILY", plan: "district", stripeStatus: "ACTIVE", periodEnd: null, grant: { planId: "enterprise", status: "active", sponsorshipType: "enterprise" } },
  // A stored `canceled` does not end a sponsorship: only `expired` does (`isEnterpriseSponsorshipExpired`).
  { tenantType: "B2C_FAMILY", plan: "enterprise", stripeStatus: "canceled", periodEnd: 20 * DAY, grant: { planId: "enterprise", status: "canceled", sponsorshipType: "enterprise" } },
  // Consumer rows are granted as stored; the resolver's consumer floor makes an ended one Free.
  { tenantType: "B2C_FAMILY", plan: "pro", stripeStatus: "active", periodEnd: -2 * DAY, grant: { planId: "pro", status: "expired", sponsorshipType: "consumer" } },
  { tenantType: "B2C_FAMILY", plan: "premium", stripeStatus: "TRIALING", periodEnd: 20 * DAY, grant: { planId: "premium", status: "trialing", sponsorshipType: "consumer" } },
  { tenantType: "B2C_FAMILY", plan: "free", stripeStatus: "active", periodEnd: null, grant: { planId: "free", status: "active", sponsorshipType: "free" } },
];

test("tenantRowGrant: an ended sponsorship grants a family's child nothing; an organization's keeps governing", () => {
  for (const row of GRANTS) {
    const label = `${JSON.stringify(row.tenantType)} ${row.plan}/${JSON.stringify(row.stripeStatus)}/${row.periodEnd === null ? "no end" : `${row.periodEnd}ms`}`;
    const grant = tenantRowGrant(
      { plan: row.plan, stripeStatus: row.stripeStatus, currentPeriodEnd: row.periodEnd === null ? null : at(row.periodEnd) },
      row.tenantType,
      NOW,
    );
    if (row.grant === null) {
      assert.equal(grant, null, `${label}: grants nothing`);
    } else {
      assert.ok(grant, `${label}: grants ${row.grant.planId}`);
      assert.equal(grant.planId, row.grant.planId, `${label}: plan`);
      assert.equal(grant.status, row.grant.status, `${label}: status`);
      assert.equal(grant.sponsorshipType, row.grant.sponsorshipType, `${label}: sponsorship`);
      assert.equal(grant.storedPlan, row.plan, `${label}: the stored plan string is kept`);
    }
  }
});

/** A resolved plan → what an explicit Free choice means, and what the resolver serves, by hand. */
const CHOICES: ReadonlyArray<{
  plan: StoredPlanReading & { planId: string };
  choice: FreeChoiceReading;
  served: "pro" | "premium" | "enterprise" | "free" | "denied";
}> = [
  { plan: { source: "none", planId: "free", storedPlan: null, status: "active", sponsorshipType: "free" }, choice: "free", served: "free" },
  { plan: { source: "tenant", planId: "free", storedPlan: "free", status: "active", sponsorshipType: "free" }, choice: "free", served: "free" },
  { plan: { source: "assignment", planId: "pro", storedPlan: "pro", status: "active", sponsorshipType: "consumer" }, choice: "covered", served: "pro" },
  { plan: { source: "tenant", planId: "pro", storedPlan: "pro", status: " active", sponsorshipType: "consumer" }, choice: "covered", served: "pro" },
  { plan: { source: "tenant", planId: "pro", storedPlan: "pro", status: "expired", sponsorshipType: "consumer" }, choice: "free", served: "free" },
  { plan: { source: "tenant", planId: "pro", storedPlan: "pro", status: "canceled", sponsorshipType: "consumer" }, choice: "free", served: "free" },
  { plan: { source: "tenant", planId: "pro", storedPlan: "pro", status: "unpaid", sponsorshipType: "consumer" }, choice: "free", served: "free" },
  { plan: { source: "tenant", planId: "premium", storedPlan: "premium", status: "trialing", sponsorshipType: "consumer" }, choice: "covered", served: "premium" },
  // past_due keeps access in Stripe's retry window (the default grace policy), so it is coverage.
  { plan: { source: "assignment", planId: "premium", storedPlan: "premium", status: "past_due", sponsorshipType: "consumer" }, choice: "covered", served: "premium" },
  { plan: { source: "tenant", planId: "enterprise", storedPlan: "enterprise", status: "active", sponsorshipType: "enterprise" }, choice: "covered", served: "enterprise" },
  { plan: { source: "assignment", planId: "enterprise", storedPlan: "enterprise", status: "active", sponsorshipType: "enterprise", enterpriseContractId: "c-1" }, choice: "covered", served: "enterprise" },
  // An organization's ended sponsorship: denied, so Free is NOT what this learner gets.
  { plan: { source: "tenant", planId: "enterprise", storedPlan: "district", status: "expired", sponsorshipType: "enterprise" }, choice: "sponsorship_ended", served: "denied" },
  { plan: { source: "tenant", planId: "enterprise", storedPlan: "enterprise", status: " EXPIRED ", sponsorshipType: "enterprise" }, choice: "sponsorship_ended", served: "denied" },
];

test("freeChoiceFor: 'free' exactly when the resolver serves Free; an organization's ended sponsorship is never 'free'", () => {
  for (const row of CHOICES) {
    const label = `${row.plan.source} ${row.plan.storedPlan}/${JSON.stringify(row.plan.status)}`;
    assert.equal(freeChoiceFor(row.plan), row.choice, `${label}: Free choice`);
    const access = resolveLearnerTutorAccess({
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: NOW,
      selectedSubjects: [],
      usage: { committedSeconds: 0, reservedSeconds: 0 },
      ...accessInputsForPlan(row.plan),
    });
    assert.equal(access.allowed ? access.planId : "denied", row.served, `${label}: served (${access.denialReason})`);
  }
});

test("a family's ended sponsorship, read end to end: no grant, so the child is Free and the Free choice is true", () => {
  for (const [plan, stripeStatus, periodEnd] of [
    ["enterprise", "ACTIVE", -2 * DAY],
    ["district", "active", -1],
  ] as const) {
    const row = { plan, stripeStatus, currentPeriodEnd: at(periodEnd) };
    // The loaders resolve a learner with no applicable record as `none` (Free).
    assert.equal(tenantRowGrant(row, "B2C_FAMILY", NOW), null);
    const none = { source: "none" as const, planId: "free", storedPlan: null, status: "active", sponsorshipType: "free" as const };
    assert.equal(freeChoiceFor(none), "free");

    // The same row on a district tenant: an expired contract that denies, and a refused Free choice.
    const org = tenantRowGrant(row, "B2B_DISTRICT", NOW);
    assert.ok(org);
    assert.equal(freeChoiceFor({ source: "tenant", ...org }), "sponsorship_ended");
  }
});
