/**
 * h4 (P05 review) — Free activation's "already covered?" (`paidCoverage`,
 * built on the shared `isLivePaidCoverage`) and billing-svc's REAL tutor
 * access path (`resolveAccess` → `resolveLearnerTutorAccess`) must give the
 * same answer for the same stored plan, fed the RAW stored status.
 *
 * The package test that claimed this passed every status through
 * `normalizeSubscriptionStatus` — the function under test — before handing
 * it to the resolver, while billing-svc's access path used its OWN copy of
 * the vocabulary (no trim; a case-sensitive `=== "expired"` for
 * sponsorships). The two could drift without any test noticing: a stored
 * " active" was live coverage to Free activation (refused as "already
 * covered") and a lapsed plan to tutor access (served as Free); a stored
 * "EXPIRED" sponsorship ended coverage for one and kept enterprise access
 * for the other.
 *
 * No database: the effective plan is handed in, and the weekly-usage read is
 * a stub that answers "no usage" (usage does not decide the plan).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getTutorKeyForSubject, normalizeStoredPlan, PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";
import { resolveAccess } from "../src/lib/learner-access.js";
import { paidCoverage } from "../src/lib/free-activation.js";
import type { EffectivePlan } from "../src/lib/learner-assignments.js";

/** `db.select().from().where().limit()` → [] (loadWeeklyUsage's only query). */
const noUsageDb = { select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }) };

const NOW = new Date("2026-09-23T12:00:00.000Z");
const SUBJECT = "math" as const;
const TUTOR = getTutorKeyForSubject(SUBJECT);

/** Raw statuses as rows can store them: Stripe/app-store vocabulary, legacy casing, stray whitespace, unknowns. */
const RAW_STATUSES = [
  "active", "trialing", "past_due", "unpaid", "canceled", "cancelled", "incomplete",
  "incomplete_expired", "inactive", "grace", "expired", "paused", "",
  " active", "active\n", "Active", "TRIALING", " trialing ", "CANCELLED", "PAST_DUE ",
  " expired", "EXPIRED", "Expired\t",
];

function effective(storedPlan: string, status: string, source: EffectivePlan["source"]): EffectivePlan {
  const norm = normalizeStoredPlan(storedPlan);
  return {
    source,
    learnerId: "00000000-0000-4000-8000-0000000000aa",
    tenantId: "00000000-0000-4000-8000-0000000000bb",
    planId: norm.planId,
    planVersion: PLAN_CATALOG_VERSION,
    status,
    sponsorshipType: norm.sponsorshipType as EffectivePlan["sponsorshipType"],
    storedPlan,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    enterpriseContractId: null,
    selectedSubjects: [],
    accountOwnerId: null,
  };
}

async function accessFor(eff: EffectivePlan) {
  const { access } = await resolveAccess(noUsageDb, {
    learnerId: eff.learnerId,
    tenantId: eff.tenantId,
    tutorKey: TUTOR,
    subjectId: SUBJECT,
    requestedAt: NOW,
    effective: eff,
  });
  return access;
}

test("consumer plans: 'already covered' ⇔ tutor access keeps the paid plan, for every raw stored status", async () => {
  const disagreements: string[] = [];
  for (const source of ["assignment", "tenant"] as const) {
    for (const stored of ["pro", "premium", "family"]) {
      for (const status of RAW_STATUSES) {
        const eff = effective(stored, status, source);
        const covered = paidCoverage(eff) !== null;
        const access = await accessFor(eff);
        const accessKeepsPaid = access.planId === eff.planId && access.downgradedFromPlanId === null;
        if (covered !== accessKeepsPaid) {
          disagreements.push(`${source}/${stored}/${JSON.stringify(status)}: covered=${covered} access=${access.planId}`);
        }
      }
    }
  }
  assert.deepEqual(disagreements, [], "Free activation and tutor access must read a stored status the same way");
});

test("enterprise sponsorships: 'already covered' ⇔ tutor access is granted by the contract, for every raw stored status", async () => {
  const disagreements: string[] = [];
  for (const source of ["assignment", "tenant"] as const) {
    for (const stored of ["enterprise", "district"]) {
      for (const status of RAW_STATUSES) {
        const eff = effective(stored, status, source);
        const covered = paidCoverage(eff) !== null;
        const access = await accessFor(eff);
        const contractGrants = access.allowed && access.entitlementSource === "enterprise_contract";
        if (covered !== contractGrants) {
          disagreements.push(`${source}/${stored}/${JSON.stringify(status)}: covered=${covered} allowed=${access.allowed} (${access.denialReason ?? "-"})`);
        }
      }
    }
  }
  assert.deepEqual(disagreements, [], "an ended sponsorship is ended for both, whatever its casing");
});

test("the cross-check is not vacuous: both outcomes occur for each family of plans", async () => {
  const seen = new Set<string>();
  for (const stored of ["pro", "enterprise"]) {
    for (const status of RAW_STATUSES) seen.add(`${stored}:${paidCoverage(effective(stored, status, "tenant")) !== null}`);
  }
  assert.deepEqual([...seen].sort(), ["enterprise:false", "enterprise:true", "pro:false", "pro:true"]);
});
