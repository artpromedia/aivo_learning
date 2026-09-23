/**
 * How a STORED plan reaches the entitlement resolver — the one reading shared
 * by every service that loads a learner's plan from the database and then
 * calls `resolveLearnerTutorAccess` (billing-svc `learner-access`, and the
 * DB-backed runtime that learning-svc and tutor-svc gate lessons and tutor
 * sessions with).
 *
 * WHY THIS LIVES HERE (h4, P05 verifier finding)
 *
 * billing-svc and `@aivo/entitlement-runtime` each rebuilt these inputs on
 * their own, and they drifted in the fail-open direction. For the same
 * tenant subscription row:
 *   - billing-svc expired a row past `current_period_end` at read time (pilot
 *     and coupon grants have no renewal webhook to flip them), and the
 *     runtime did not. Free activation and billing-svc saw "not covered";
 *     the runtime kept serving Pro, Premium or enterprise tutor access after
 *     the grant ended;
 *   - billing-svc derived the enterprise contract's state from the stored
 *     status, and the runtime hard-coded it to `active`;
 *   - billing-svc trimmed stored statuses, and the runtime did not.
 * Both services read these through the two functions below, so a stored row
 * cannot mean one plan to "is this child covered?" and another to "may this
 * child start this session?".
 */

import type { EnterpriseContractAccess, ResolveLearnerTutorAccessInput } from "./access.js";
import { isEnterpriseSponsorshipExpired, normalizeSubscriptionStatus } from "./status.js";

/**
 * What a tenant row's status becomes once its period has ended. It is outside
 * the consumer vocabulary, so `normalizeSubscriptionStatus` reads it as
 * `inactive` (Pro/Premium floor to Free), and `isEnterpriseSponsorshipExpired`
 * reads it as an ended sponsorship. Both readings agree that it grants nothing
 * paid.
 */
export const TENANT_PERIOD_ENDED_STATUS = "expired" as const;

/** The stored columns of a tenant-level `subscriptions` row this rule reads. */
export interface TenantSubscriptionStatusRow {
  stripeStatus?: string | null;
  status?: string | null;
  currentPeriodEnd?: Date | string | number | null;
}

/**
 * The status a TENANT-level subscription row grants at `now`. This is the
 * grandfathered fallback that single-learner and roster-less tenants resolve
 * through.
 *
 * A row past its `current_period_end` grants nothing, whatever its stored
 * status says. Pilot and coupon grants have no renewal webhook to flip their
 * ACTIVE status, so expiry is enforced here at read time; a Stripe renewal
 * keeps `current_period_end` in the future. A period end that cannot be read
 * as a time is treated as ended: an unknown end date never extends paid
 * access. No period end at all means the row has no end date, and its stored
 * status decides.
 *
 * Otherwise the stored status is returned lowercased: the Stripe mirror first,
 * then the legacy enum column. Callers read it through
 * `accessInputsForPlan` / `isLivePaidCoverage`, which trim it and map it
 * onto the vocabulary.
 */
export function tenantSubscriptionStatusAt(
  row: TenantSubscriptionStatusRow,
  now: Date = new Date(),
): string {
  if (row.currentPeriodEnd != null) {
    const end = new Date(row.currentPeriodEnd).getTime();
    if (!Number.isFinite(end) || end < now.getTime()) return TENANT_PERIOD_ENDED_STATUS;
  }
  return String(row.stripeStatus ?? row.status ?? "inactive").toLowerCase();
}

/** The fields of a RESOLVED learner plan (assignment → tenant row → none) that decide access. */
export interface StoredPlanReading {
  /** Where the plan came from; `none` means no billing record, which is Free. */
  source: "assignment" | "tenant" | "none";
  /** The stored plan string (`subscriptions.plan` / assignment `plan_id`). */
  storedPlan: string | null;
  /** The resolved status, after `tenantSubscriptionStatusAt` for a tenant row. */
  status: string | null;
  sponsorshipType: "free" | "consumer" | "enterprise";
  /** The seat assignment's contract id, when there is one. */
  enterpriseContractId?: string | null;
}

export type StoredPlanAccessInputs = Pick<
  ResolveLearnerTutorAccessInput,
  "storedPlan" | "subscriptionStatus" | "enterpriseContract"
>;

/**
 * The resolver inputs a resolved plan stands for:
 *   - `storedPlan`: null when there is no billing record (Free);
 *   - `subscriptionStatus`: the shared `normalizeSubscriptionStatus` reading
 *     (trimmed, case-folded; anything unknown is `inactive`, never live);
 *   - `enterpriseContract`: for a sponsorship only, `expired` exactly when
 *     `isEnterpriseSponsorshipExpired` says so (the reading
 *     `isLivePaidCoverage` uses), otherwise `active`. It is never simply
 *     assumed to be active.
 */
export function accessInputsForPlan(plan: StoredPlanReading): StoredPlanAccessInputs {
  const enterpriseContract: EnterpriseContractAccess | null =
    plan.sponsorshipType === "enterprise"
      ? {
          contractId: plan.enterpriseContractId ?? "tenant",
          status: isEnterpriseSponsorshipExpired(plan.status) ? "expired" : "active",
          allowedSubjects: null,
          allowedTutors: null,
        }
      : null;
  return {
    storedPlan: plan.source === "none" ? null : plan.storedPlan,
    subscriptionStatus: normalizeSubscriptionStatus(plan.status),
    enterpriseContract,
  };
}
