/**
 * g4 (h4 followup, P1) — the lesson/tutor-session gates of
 * @aivo/entitlement-runtime and billing-svc's "is this child covered?" must
 * give the same answer for the same stored rows.
 *
 * billing-svc reads a learner's plan as: live per-learner assignment →
 * tenant row through `tenantRowGrant` (read-time period-end expiry
 * `tenantSubscriptionStatusAt`; a FAMILY tenant's ended sponsorship grants
 * nothing) → Free. Free activation then answers with `isLivePaidCoverage`
 * ("already covered", SUBSCRIPTION_ACTIVE) and `freeChoiceFor` ("free" /
 * "sponsorship_ended"). Those are the shared readers in
 * @aivo/billing-entitlements; the billing side below is rebuilt from exactly
 * them, the way services/billing-svc/src/lib/learner-assignments.ts and
 * free-activation.ts call them.
 *
 * The runtime side is the REAL gate: `resolveSessionAccess` (learning-svc
 * lesson start / session creation) and `resolveTutorSessionAccess`
 * (tutor-svc chat/agent/homework), fed the raw rows through an in-memory
 * stand-in for the drizzle query chain (no Postgres needed, so this runs in
 * the infra-free verify job; services/learning-svc/tests/
 * entitlement-runtime-tenant-rows.test.ts runs the same rules against a real
 * migrated Postgres).
 *
 * Before this change the runtime hard-coded every sponsorship to an ACTIVE
 * contract, skipped the period-end expiry and did not trim statuses: an
 * ended district pilot kept serving enterprise tutor access that billing-svc
 * reported as ended, and a family's ended pilot was served as a live
 * contract while Free activation answered "Free".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  freeChoiceFor,
  isLivePaidCoverage,
  normalizeStoredPlan,
  tenantRowGrant,
  PLAN_CATALOG,
  type TutorKey,
  type SubjectId,
} from "@aivo/billing-entitlements";
import {
  effectiveLearnerPlanAssignments,
  learnerPlanAssignments,
  learnerSubjectSelections,
  learnerWeeklyUsage,
  learners,
  subscriptions,
  tenants,
  enterpriseSeatAssignments,
} from "@aivo/db";
import { resolveSessionAccess, resolveTutorSessionAccess } from "../src/index.js";

const LEARNER = "00000000-0000-4000-8000-0000000000a1";
const TENANT = "00000000-0000-4000-8000-0000000000b1";
const NOW = new Date("2026-09-23T12:00:00.000Z");
const DAY = 86_400_000;

type Rows = {
  tenantType?: string | null;
  subscription?: Record<string, unknown> | null;
  assignment?: Record<string, unknown> | null;
};

/**
 * The drizzle chain the runtime reads with — `select().from(t).where()`
 * [`.orderBy()`] [`.limit(n)`], awaited — answering from one learner's rows.
 * Filters are not evaluated: every table holds only this learner's/tenant's
 * rows, which is exactly what the where clauses select.
 */
function fakeDb(rows: Rows) {
  const assignmentRows = rows.assignment ? [rows.assignment] : [];
  const byTable = new Map<unknown, unknown[]>([
    [learnerSubjectSelections, []],
    [learnerWeeklyUsage, []],
    [learnerPlanAssignments, assignmentRows],
    [effectiveLearnerPlanAssignments, assignmentRows],
    [learners, [{ id: LEARNER }]],
    [subscriptions, rows.subscription ? [rows.subscription] : []],
    [tenants, rows.tenantType === undefined ? [] : [{ type: rows.tenantType }]],
    // No enterprise seat in these rows: the resolver must read the table and find none.
    [enterpriseSeatAssignments, []],
  ]);
  return {
    select: () => ({
      from: (table: unknown) => {
        if (!byTable.has(table)) throw new Error("the runtime read a table this stand-in does not model");
        const result = byTable.get(table)!;
        const chain: any = {
          where: () => chain,
          orderBy: () => chain,
          limit: async (n: number) => result.slice(0, n),
          then: (resolve: (v: unknown[]) => unknown, reject: (e: unknown) => unknown) =>
            Promise.resolve(result).then(resolve, reject),
        };
        return chain;
      },
    }),
  };
}

/** billing-svc's resolved plan for the same rows, built from the shared readers only. */
function billingReading(rows: Rows) {
  const a = rows.assignment as { planId: string; status: string; sponsorshipType?: string } | null | undefined;
  if (a && ["active", "trialing", "grace", "past_due"].includes(a.status)) {
    return {
      source: "assignment" as const,
      planId: a.planId,
      storedPlan: a.planId,
      status: a.status,
      sponsorshipType: (a.sponsorshipType ?? "consumer") as "free" | "consumer" | "enterprise",
    };
  }
  const grant = rows.subscription ? tenantRowGrant(rows.subscription as any, rows.tenantType ?? null, NOW) : null;
  if (grant) {
    return { source: "tenant" as const, planId: grant.planId, storedPlan: grant.storedPlan, status: grant.status, sponsorshipType: grant.sponsorshipType };
  }
  return { source: "none" as const, planId: "free", storedPlan: null, status: "active", sponsorshipType: "free" as const };
}

async function gate(rows: Rows, tutorKey: TutorKey = "nova", subjectId: SubjectId = "math", requestedAt = NOW) {
  const { access } = await resolveSessionAccess(fakeDb(rows), {
    learnerId: LEARNER,
    tenantId: TENANT,
    tutorKey,
    subjectId,
    requestedAt,
  });
  return access;
}

/** Raw stored statuses: Stripe/app-store vocabulary, legacy casing, stray whitespace, unknowns. */
const RAW_STATUSES = [
  "active", "trialing", "past_due", "unpaid", "canceled", "cancelled", "incomplete",
  "incomplete_expired", "inactive", "grace", "expired", "paused", "",
  " active", "active\n", "Active", "TRIALING", "CANCELLED", "PAST_DUE ", " expired", "EXPIRED",
];
const TENANT_TYPES = ["B2C_FAMILY", "B2B_SCHOOL", "B2B_DISTRICT", null];
const STORED_PLANS = ["free", "pro", "premium", "family", "single", "enterprise", "district", "school"];
const PERIOD_ENDS: Array<[string, Date | string | null]> = [
  ["no end", null],
  ["ended", new Date(NOW.getTime() - 2 * DAY)],
  ["ended a minute ago", new Date(NOW.getTime() - 60_000)],
  ["future", new Date(NOW.getTime() + 20 * DAY)],
  ["unreadable end", "not-a-date"],
];

function tenantRowCases(): Array<{ label: string; rows: Rows }> {
  const out: Array<{ label: string; rows: Rows }> = [];
  for (const tenantType of TENANT_TYPES) {
    for (const plan of STORED_PLANS) {
      for (const stripeStatus of RAW_STATUSES) {
        for (const [endLabel, currentPeriodEnd] of PERIOD_ENDS) {
          out.push({
            label: `${tenantType ?? "unknown-type"} ${plan}/${JSON.stringify(stripeStatus)}/${endLabel}`,
            rows: { tenantType, subscription: { plan, stripeStatus, status: null, currentPeriodEnd } },
          });
        }
      }
    }
  }
  // Rows written before the Stripe mirror existed: only the legacy enum.
  for (const status of ["ACTIVE", "CANCELLED", "PAST_DUE", "TRIALING"]) {
    for (const plan of ["pro", "enterprise"]) {
      out.push({
        label: `B2B_SCHOOL ${plan}/legacy ${status}`,
        rows: { tenantType: "B2B_SCHOOL", subscription: { plan, stripeStatus: null, status, currentPeriodEnd: null } },
      });
    }
  }
  return out;
}

test("tenant rows: 'already covered' ⇔ the runtime's lesson gate serves the paid plan or live contract, for every status, tenant type and period end", async () => {
  const disagreements: string[] = [];
  for (const { label, rows } of tenantRowCases()) {
    const billing = billingReading(rows);
    const covered = isLivePaidCoverage(billing.planId, billing.status);
    const access = await gate(rows);
    const servesPaid =
      access.allowed &&
      (billing.sponsorshipType === "enterprise"
        ? access.entitlementSource === "enterprise_contract"
        : access.planId === billing.planId && access.planId !== "free" && access.downgradedFromPlanId === null);
    if (covered !== servesPaid) {
      disagreements.push(`${label}: covered=${covered} runtime=${access.allowed ? access.planId : `denied(${access.denialReason})`}`);
    }
  }
  assert.deepEqual(disagreements, [], "billing-svc coverage and the runtime gate read a tenant row differently");
});

test("tenant rows: an explicit Free choice means what the runtime serves — every non-covered row floors to 'free' under J1.5 universal expiry floor", async () => {
  const disagreements: string[] = [];
  const seen = new Set<string>();
  for (const { label, rows } of tenantRowCases()) {
    const billing = billingReading(rows);
    if (isLivePaidCoverage(billing.planId, billing.status)) continue;
    const choice = freeChoiceFor(billing);
    seen.add(choice);
    const access = await gate(rows);
    const runtime = access.allowed
      ? access.planId === "free" ? "free" : `paid:${access.planId}`
      : access.denialReason === "enterprise_contract_restriction" ? "sponsorship_ended" : `denied:${access.denialReason}`;
    if (runtime !== choice) disagreements.push(`${label}: Free choice=${choice} runtime=${runtime}`);
  }
  assert.deepEqual(disagreements, [], "Free activation's answer must be what the lesson gate actually serves");
  assert.deepEqual([...seen].sort(), ["free"], "J1.5 universal expiry floor serves Free for every non-covered row");
});

test("per-learner assignments: coverage agrees with the runtime, and a live paid plan is never silently downgraded — even over an ended sponsorship row", async () => {
  const disagreements: string[] = [];
  const endedSponsorship = { plan: "enterprise", stripeStatus: "active", status: null, currentPeriodEnd: new Date(NOW.getTime() - 2 * DAY) };
  for (const tenantType of ["B2C_FAMILY", "B2B_SCHOOL"]) {
    for (const planId of ["pro", "premium", "enterprise"]) {
      for (const status of ["active", "trialing", "grace", "past_due", "canceled", "inactive", "unpaid"]) {
        const sponsorshipType = normalizeStoredPlan(planId).sponsorshipType;
        const rows: Rows = {
          tenantType,
          subscription: endedSponsorship,
          assignment: { planId, planVersion: PLAN_CATALOG[planId as "pro"].version, status, sponsorshipType, enterpriseContractId: null },
        };
        const billing = billingReading(rows);
        const covered = isLivePaidCoverage(billing.planId, billing.status);
        const access = await gate(rows);
        const servesPaid = access.allowed && access.planId === billing.planId && access.planId !== "free" && access.downgradedFromPlanId === null;
        if (covered !== servesPaid) {
          disagreements.push(`${tenantType} assignment ${planId}/${status}: covered=${covered} runtime=${access.allowed ? access.planId : `denied(${access.denialReason})`}`);
        }
      }
    }
  }
  assert.deepEqual(disagreements, []);
});

/*
 * Hand-written expectations (independent of the shared readers): what the
 * learner is served, from the billing rules in words (incl. J1.5 universal expiry floor).
 */
const EXPECTED: ReadonlyArray<{ why: string; rows: Rows; served: "free" | "pro" | "premium" | "enterprise" | "denied" }> = [
  {
    why: "a FAMILY's ended pilot sponsorship grants nothing: the child learns on Free ($0, no card), never locked out, never served the ended contract",
    rows: { tenantType: "B2C_FAMILY", subscription: { plan: "enterprise", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() - 2 * DAY) } },
    served: "free",
  },
  {
    why: "a SCHOOL's ended sponsorship floors to Free under J1.5 universal expiry floor (never served as a live contract, never locks out the learner)",
    rows: { tenantType: "B2B_SCHOOL", subscription: { plan: "enterprise", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() - 2 * DAY) } },
    served: "free",
  },
  {
    why: "a district contract stored EXPIRED (any casing) floors to Free under J1.5",
    rows: { tenantType: "B2B_DISTRICT", subscription: { plan: "district", stripeStatus: " EXPIRED", currentPeriodEnd: null } },
    served: "free",
  },
  {
    why: "an unknown tenant type with an ended sponsorship floors to Free under J1.5 (never served as a live contract)",
    rows: { tenantType: null, subscription: { plan: "school", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() - 60_000) } },
    served: "free",
  },
  {
    why: "a live district contract is served as the contract",
    rows: { tenantType: "B2B_DISTRICT", subscription: { plan: "district", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() + 20 * DAY) } },
    served: "enterprise",
  },
  {
    why: "a family's Pro tenant row past its period end floors to Free",
    rows: { tenantType: "B2C_FAMILY", subscription: { plan: "pro", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() - 2 * DAY) } },
    served: "free",
  },
  {
    why: "a paid family plan (legacy 'family' row, renewing) stays Premium — no silent downgrade",
    rows: { tenantType: "B2C_FAMILY", subscription: { plan: "family", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() + 20 * DAY) } },
    served: "premium",
  },
  {
    why: "a stored ' active' Pro row with a future period end stays Pro (trimmed like billing-svc)",
    rows: { tenantType: "B2C_FAMILY", subscription: { plan: "pro", stripeStatus: " active", currentPeriodEnd: new Date(NOW.getTime() + 20 * DAY) } },
    served: "pro",
  },
  {
    why: "a live per-learner Pro plan wins over an ended sponsorship row — paid coverage is never silently downgraded",
    rows: {
      tenantType: "B2C_FAMILY",
      subscription: { plan: "enterprise", stripeStatus: "active", currentPeriodEnd: new Date(NOW.getTime() - 2 * DAY) },
      assignment: { planId: "pro", planVersion: PLAN_CATALOG.pro.version, status: "active", sponsorshipType: "consumer", enterpriseContractId: null },
    },
    served: "pro",
  },
];

for (const c of EXPECTED) {
  test(`served: ${c.why}`, async () => {
    const access = await gate(c.rows);
    assert.equal(access.allowed ? access.planId : "denied", c.served, `${access.entitlementSource} / ${access.denialReason}`);
    if (c.served === "denied") assert.equal(access.denialReason, "enterprise_contract_restriction");
    // The tutor-keyed gate (tutor-svc chat/agent/homework) decides the same.
    const tutor = await resolveTutorSessionAccess(fakeDb(c.rows), { learnerId: LEARNER, tenantId: TENANT, tutorKey: "sage", requestedAt: NOW });
    assert.equal(tutor.access.allowed ? tutor.access.planId : "denied", c.served, "tutor-keyed gate agrees");
  });
}

test("expiry is judged at the request time: the same row serves the contract before its period end and floors to Free after it (J1.5)", async () => {
  const end = new Date(NOW.getTime() + 60 * 60_000);
  const rows: Rows = { tenantType: "B2B_SCHOOL", subscription: { plan: "enterprise", stripeStatus: "active", currentPeriodEnd: end } };
  const before = await gate(rows, "nova", "math", new Date(end.getTime() - 1_000));
  const after = await gate(rows, "nova", "math", new Date(end.getTime() + 1_000));
  assert.equal(before.allowed, true);
  assert.equal(before.entitlementSource, "enterprise_contract");
  assert.equal(after.allowed, true);
  assert.equal(after.planId, "free");
});

test("a Free learner with no billing record is served Free with the weekly pool (no card, $0)", async () => {
  const access = await gate({ tenantType: "B2C_FAMILY", subscription: null });
  assert.equal(access.allowed, true);
  assert.equal(access.planId, "free");
  assert.equal(access.usageLimited, true);
  assert.equal(access.weeklyLimitSeconds, 3600);
});
