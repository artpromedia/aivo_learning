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
 * Both services read these through the functions below, so a stored row
 * cannot mean one plan to "is this child covered?" and another to "may this
 * child start this session?".
 *
 * `tenantRowGrant` also decides what an ENDED sponsorship means (a family's
 * child falls back to Free; an organization's learner stays denied), and
 * `freeChoiceFor` is what an explicit Free choice means for a resolved plan.
 * Aligning the runtime with the period-end rule without that decision would
 * have locked families on an ended pilot out of all learning, Free included.
 */

import {
  resolveLearnerTutorAccess,
  type EnterpriseContractAccess,
  type ResolveLearnerTutorAccessInput,
} from "./access.js";
import { normalizeStoredPlan, type PlanId, type SponsorshipType } from "./plans.js";
import {
  isEnterpriseSponsorshipExpired,
  isLivePaidCoverage,
  normalizeSubscriptionStatus,
} from "./status.js";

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

/**
 * The tenant type whose learners are one family's own children: the account
 * owner makes each child's explicit Free/paid choice. Every other type
 * (school, district, sponsor org) is an organization that governs its
 * learners' access itself.
 */
export const FAMILY_TENANT_TYPE = "B2C_FAMILY" as const;

/**
 * Is `type` (a `tenants.type` value) a family tenant? An unknown or missing
 * type is NOT: an ended sponsorship then keeps governing (the pre-existing
 * reading), so an unreadable tenant never changes what a learner is served.
 */
export function isFamilyTenantType(type: string | null | undefined): boolean {
  return String(type ?? "").trim().toUpperCase() === FAMILY_TENANT_TYPE;
}

/** A tenant-level `subscriptions` row: its plan plus the columns `tenantSubscriptionStatusAt` reads. */
export interface TenantSubscriptionRow extends TenantSubscriptionStatusRow {
  plan?: string | null;
}

/** What a tenant row grants the learner the grandfathered fallback applies to. */
export interface TenantRowGrant {
  planId: PlanId;
  /** The stored plan string, as the row holds it. */
  storedPlan: string | null;
  /** `tenantSubscriptionStatusAt` of the row. */
  status: string;
  sponsorshipType: SponsorshipType;
}

/**
 * What a TENANT subscription row grants at `now`, or null when it grants
 * nothing and the learner resolves as having no billing record (Free: $0, no
 * card). One rule for billing-svc and the entitlement runtime.
 *
 * The status is `tenantSubscriptionStatusAt` (read-time period-end expiry).
 *
 * An ENDED sponsorship (an enterprise/district/school row past its period
 * end, or stored `expired`) on a FAMILY tenant grants nothing (h4, P05
 * verifier finding). Before, it resolved to an expired enterprise contract,
 * which denies every lesson, Free included, while Free activation answered
 * "activated". Families on an ended pilot or coupon grant were then locked
 * out of all learning despite an explicit Free choice. Now:
 *   - a family's child falls back to Free exactly as the loaders already
 *     treat an ended per-learner record (a non-live assignment is skipped),
 *     and as the resolver floors a lapsed consumer plan. This keeps account
 *     -> child -> explicit Free choice -> learning intact;
 *   - nothing is written, so a RENEWED sponsorship (a newer live row) governs
 *     again. No Free record can shadow a renewal;
 *   - on a school, district or sponsor-org tenant (or an unknown type) the
 *     ended contract keeps governing, and access stays denied. It is the
 *     organization's decision, and an ended district pilot must not grant
 *     tutor access.
 *
 * Every other row is granted as stored: its normalized plan, with the
 * resolver applying the consumer floor and the contract state through
 * `accessInputsForPlan`.
 */
export function tenantRowGrant(
  row: TenantSubscriptionRow,
  tenantType: string | null | undefined,
  now: Date = new Date(),
): TenantRowGrant | null {
  const norm = normalizeStoredPlan(row.plan);
  const status = tenantSubscriptionStatusAt(row, now);
  if (norm.sponsorshipType === "enterprise" && isEnterpriseSponsorshipExpired(status) && isFamilyTenantType(tenantType)) {
    return null;
  }
  return { planId: norm.planId, storedPlan: row.plan ?? null, status, sponsorshipType: norm.sponsorshipType };
}

/** The fields of a RESOLVED learner plan (assignment → tenant row → none) that decide access. */
export interface StoredPlanReading {
  /** Where the plan came from; `none` means no billing record, which is Free. */
  source: "assignment" | "tenant" | "none";
  /** The stored plan string (`subscriptions.plan` / assignment `plan_id`). */
  storedPlan: string | null;
  /** The stored catalog/offer version (`plan_version`) for historical contract resolution. */
  planVersion?: string | null;
  /** The resolved status, after `tenantSubscriptionStatusAt` for a tenant row. */
  status: string | null;
  sponsorshipType: "free" | "consumer" | "enterprise";
  /** The seat assignment's contract id, when there is one. */
  enterpriseContractId?: string | null;
}

export type StoredPlanAccessInputs = Pick<
  ResolveLearnerTutorAccessInput,
  "storedPlan" | "planVersion" | "subscriptionStatus" | "enterpriseContract"
>;

/**
 * The resolver inputs a resolved plan stands for:
 *   - `storedPlan`: null when there is no billing record (Free);
 *   - `planVersion`: the purchased offer version (or undefined for active catalog);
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
  const base: StoredPlanAccessInputs = {
    storedPlan: plan.source === "none" ? null : plan.storedPlan,
    subscriptionStatus: normalizeSubscriptionStatus(plan.status),
    enterpriseContract,
  };
  if (plan.source !== "none" && plan.planVersion) {
    base.planVersion = plan.planVersion;
  }
  return base;
}

/**
 * What an explicit Free choice means for a learner whose RESOLVED plan is
 * `plan` (assignment -> tenant row -> none, as the loaders return it).
 *
 *   - `covered`: a live paid or sponsored plan (`isLivePaidCoverage`, the
 *     plan station's reading). The choice is refused as SUBSCRIPTION_ACTIVE
 *     and nothing is written, so a paid plan is never silently downgraded;
 *   - `free`: the resolver serves this learner the Free plan. That covers no
 *     billing record, a stored Free row, a lapsed consumer plan floored to
 *     Free, and a family's ended sponsorship (`tenantRowGrant`). Recording
 *     the choice is true;
 *   - `sponsorship_ended`: an ended sponsorship still governs the learner (a
 *     school, district or sponsor-org tenant), and the resolver denies every
 *     lesson (`enterprise_contract_restriction`). Answering "Free activated"
 *     there would be false. The choice is refused with a typed answer.
 *
 * `free` is decided by the resolver itself (Mathematics with Nova, a Free
 * core pair), not by a parallel rule, so "activated" cannot disagree with
 * what the learner is actually served. Anything the resolver does not serve
 * as Free, and that is not live coverage, is never answered as "free".
 */
export type FreeChoiceReading = "covered" | "free" | "sponsorship_ended";

export function freeChoiceFor(plan: StoredPlanReading & { planId: string }): FreeChoiceReading {
  if (isLivePaidCoverage(plan.planId, plan.status)) return "covered";
  const access = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: new Date(),
    selectedSubjects: [],
    usage: { committedSeconds: 0, reservedSeconds: 0 },
    ...accessInputsForPlan(plan),
  });
  return access.planId === "free" && access.sponsorshipType === "free" ? "free" : "sponsorship_ended";
}
