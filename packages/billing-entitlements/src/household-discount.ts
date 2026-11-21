/**
 * Household additional-learner discount policy — the SINGLE versioned source
 * of truth for the graduated multi-learner discount.
 *
 * Aivo does NOT sell a flat household/Family subscription. Every paid learner
 * keeps an individually attributable subscription (own plan, own provider
 * subscription/item, own invoice attribution); a household earns an automatic
 * graduated discount by PAID-LEARNER POSITION:
 *
 *   position 1 → 0%   ·  position 2 → 15%  ·  position 3 → 25%
 *   position 4 → 35%  ·  position 5+ → 40%
 *
 * The discount changes PRICE ONLY — never tutors, subjects, allowances,
 * entitlements, personalization, or care-team capabilities. Entitlement
 * resolution must never read anything from this module.
 *
 * The policy is separately versioned billing CONFIGURATION. Frontend
 * components, checkout handlers, email templates, and the mobile apps must
 * never embed these percentages — they render server-calculated amounts
 * (price previews / household summaries) that carry the policy version used.
 */

import { type PlanId, type SelfServePlanId } from "./plans.js";
import { listAmountCentsForOffer } from "./offers.js";

// ── policy definition ───────────────────────────────────────────────────────

export type HouseholdDiscountPolicyStatus = "draft" | "active" | "retired";

export interface HouseholdDiscountTierDefinition {
  /** First paid-learner position this tier covers (1-based, inclusive). */
  paidLearnerPositionFrom: number;
  /** Last covered position (inclusive), or `null` for an open-ended tier. */
  paidLearnerPositionTo: number | null;
  /** Whole-number percentage off the learner's own plan list price. */
  percentageOff: number;
}

export interface HouseholdDiscountPolicyDefinition {
  id: string;
  /** Immutable version tag stamped onto every allocation/snapshot/invoice. */
  version: string;
  effectiveAt: string; // ISO 8601
  expiresAt: string | null;
  status: HouseholdDiscountPolicyStatus;
  tiers: readonly HouseholdDiscountTierDefinition[];
}

/** The currently active policy version (Household Discount Policy V1 ladder). */
export const HOUSEHOLD_DISCOUNT_POLICY_VERSION = "household-graduated.v3";

/**
 * Every policy version this codebase knows how to interpret. Historical
 * versions are RETAINED, never edited: invoices, allocations, and price
 * snapshots reference the version they were computed under, and rebalances
 * of grandfathered households must still resolve the old ladder.
 */
export const HOUSEHOLD_DISCOUNT_POLICIES: readonly HouseholdDiscountPolicyDefinition[] = [
  {
    id: "household-graduated",
    version: HOUSEHOLD_DISCOUNT_POLICY_VERSION,
    effectiveAt: "2026-08-01T00:00:00.000Z",
    expiresAt: null,
    status: "active",
    tiers: [
      { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
      { paidLearnerPositionFrom: 2, paidLearnerPositionTo: 2, percentageOff: 15 },
      { paidLearnerPositionFrom: 3, paidLearnerPositionTo: 3, percentageOff: 25 },
      { paidLearnerPositionFrom: 4, paidLearnerPositionTo: 4, percentageOff: 35 },
      { paidLearnerPositionFrom: 5, paidLearnerPositionTo: null, percentageOff: 40 },
    ],
  },
];

export function getHouseholdDiscountPolicy(
  version: string,
): HouseholdDiscountPolicyDefinition | null {
  return HOUSEHOLD_DISCOUNT_POLICIES.find((p) => p.version === version) ?? null;
}

/**
 * The policy in force at `at` (default: now). Exactly one policy may be
 * `active` inside its effective window; a misconfigured catalog (none
 * active) throws rather than silently pricing without a policy.
 */
export function getActiveHouseholdDiscountPolicy(
  at: Date = new Date(),
): HouseholdDiscountPolicyDefinition {
  const t = at.getTime();
  const live = HOUSEHOLD_DISCOUNT_POLICIES.filter(
    (p) =>
      p.status === "active" &&
      new Date(p.effectiveAt).getTime() <= t &&
      (p.expiresAt == null || new Date(p.expiresAt).getTime() > t),
  );
  const policy = live[live.length - 1];
  if (!policy) {
    throw new Error("no active household discount policy is configured");
  }
  return policy;
}

// ── discount math ───────────────────────────────────────────────────────────

/**
 * Percentage off for a 1-based paid-learner position under `policy`.
 * Position 0 / negative positions are invalid; positions past the last
 * closed tier fall into the open-ended tier.
 */
export function householdDiscountPercentForPosition(
  paidLearnerPosition: number,
  policy: HouseholdDiscountPolicyDefinition = getActiveHouseholdDiscountPolicy(),
): number {
  if (!Number.isInteger(paidLearnerPosition) || paidLearnerPosition < 1) {
    throw new Error(`invalid paid learner position: ${paidLearnerPosition}`);
  }
  for (const tier of policy.tiers) {
    if (
      paidLearnerPosition >= tier.paidLearnerPositionFrom &&
      (tier.paidLearnerPositionTo == null || paidLearnerPosition <= tier.paidLearnerPositionTo)
    ) {
      return tier.percentageOff;
    }
  }
  // A ladder without a covering tier never silently discounts.
  return 0;
}

/**
 * Round-half-up on cents in integer space (`round_half_up(list * pct / 100)`),
 * avoiding floating-point boundary drift. Percentages are whole numbers by
 * policy contract; a non-integer percentage is a configuration error.
 */
export function householdDiscountAmountCents(
  listAmountCents: number,
  percentageOff: number,
): number {
  if (!Number.isInteger(listAmountCents) || listAmountCents < 0) {
    throw new Error(`invalid listAmountCents: ${listAmountCents}`);
  }
  if (!Number.isInteger(percentageOff) || percentageOff < 0 || percentageOff > 100) {
    throw new Error(`invalid percentageOff: ${percentageOff}`);
  }
  return Math.floor((listAmountCents * percentageOff + 50) / 100);
}

export interface HouseholdDiscountComputation {
  paidLearnerPosition: number;
  listAmountCents: number;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  policyVersion: string;
}

/** List → (discount, net) for one learner at one household position. */
export function computeHouseholdDiscount(
  listAmountCents: number,
  paidLearnerPosition: number,
  policy: HouseholdDiscountPolicyDefinition = getActiveHouseholdDiscountPolicy(),
): HouseholdDiscountComputation {
  const discountPercent = householdDiscountPercentForPosition(paidLearnerPosition, policy);
  const discountAmountCents = householdDiscountAmountCents(listAmountCents, discountPercent);
  return {
    paidLearnerPosition,
    listAmountCents,
    discountPercent,
    discountAmountCents,
    netAmountCents: listAmountCents - discountAmountCents,
    policyVersion: policy.version,
  };
}

// ── billing intervals ───────────────────────────────────────────────────────

export type HouseholdBillingInterval = "monthly" | "annual";

export function isHouseholdBillingInterval(v: string): v is HouseholdBillingInterval {
  return v === "monthly" || v === "annual";
}

/**
 * Canonical per-learner list price for a self-serve plan at an interval,
 * under an OFFER VERSION (the baseline offer when none is given).
 * Annual = monthly list × 10 (two months free); the same discount
 * percentages apply to the annual list.
 *
 * A quote for a NEW learner subscription passes the offer on sale. Anything
 * priced for an EXISTING subscription passes the version stamped on that
 * subscription, so a household's earlier purchases keep their list price
 * when the offer on sale changes.
 */
export function listAmountCentsForPlan(
  planId: SelfServePlanId,
  interval: HouseholdBillingInterval,
  offerVersion?: string | null,
): number {
  const monthly = listAmountCentsForOffer(planId, offerVersion);
  if (monthly == null || monthly <= 0) {
    throw new Error(`plan ${planId} has no consumer list price`);
  }
  return interval === "annual" ? monthly * 10 : monthly;
}

// ── position eligibility ────────────────────────────────────────────────────

/**
 * Who funds a learner subscription. Only `consumer` (household-paid) rows
 * ever count toward paid-learner positions; every sponsored source is
 * excluded from the ladder without affecting the sponsored learner's access.
 */
export type HouseholdFundingSource =
  | "consumer"
  | "free"
  | "enterprise"
  | "district"
  | "school"
  | "pilot"
  | "scholarship"
  | "ngo";

export function isHouseholdFundingSource(v: string): v is HouseholdFundingSource {
  return (
    v === "consumer" ||
    v === "free" ||
    v === "enterprise" ||
    v === "district" ||
    v === "school" ||
    v === "pilot" ||
    v === "scholarship" ||
    v === "ngo"
  );
}

/**
 * Subscription lifecycle states that count toward household positions:
 * live paid coverage (`active`) and trial-converting coverage (`trialing`).
 * Revoked / expired / refunded / charged-back / canceled / past-grace states
 * never hold a position.
 */
export const HOUSEHOLD_POSITION_ELIGIBLE_STATUSES: readonly string[] = ["active", "trialing"];

export interface HouseholdPositionEligibilityInput {
  planId: PlanId | string;
  status: string;
  fundingSource: HouseholdFundingSource | string;
}

/**
 * Whether a learner subscription occupies a paid-learner position.
 * Counted: active or trial-converting CONSUMER-PAID subscriptions on a paid
 * plan. Not counted: free learners; enterprise/district/school-funded,
 * pilot-grant, scholarship, or NGO-sponsored learners; and any revoked,
 * expired, refunded, or canceled subscription.
 */
export function countsTowardHouseholdPosition(input: HouseholdPositionEligibilityInput): boolean {
  if (input.fundingSource !== "consumer") return false;
  if (!HOUSEHOLD_POSITION_ELIGIBLE_STATUSES.includes(input.status)) return false;
  return input.planId === "pro" || input.planId === "premium";
}

// ── position ranking ────────────────────────────────────────────────────────

export interface HouseholdRankableSubscription {
  id: string;
  /** Time the subscription FIRST became paid (original paid activation). */
  paidActivatedAt: Date | string;
}

/**
 * Deterministic paid-learner ranking: the oldest active paid learner is the
 * primary full-price learner (position 1); the rest rank by original paid
 * activation time. Ties (same millisecond) break on subscription id so a
 * recalculation is stable and idempotent. Positions are never customer-
 * reorderable.
 */
export function rankPaidLearnerPositions<T extends HouseholdRankableSubscription>(
  subscriptions: readonly T[],
): Array<T & { paidLearnerPosition: number }> {
  const sorted = [...subscriptions].sort((a, b) => {
    const ta = new Date(a.paidActivatedAt).getTime();
    const tb = new Date(b.paidActivatedAt).getTime();
    if (ta !== tb) return ta - tb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return sorted.map((s, i) => ({ ...s, paidLearnerPosition: i + 1 }));
}

// ── whole-household allocation ──────────────────────────────────────────────

export interface HouseholdAllocationInput extends HouseholdRankableSubscription {
  learnerId: string;
  listAmountCents: number;
}

export interface HouseholdAllocationRow {
  learnerSubscriptionId: string;
  learnerId: string;
  paidLearnerPosition: number;
  listAmountCents: number;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  policyVersion: string;
}

/**
 * Pure allocation for a whole household: rank the ELIGIBLE paid
 * subscriptions (callers filter with `countsTowardHouseholdPosition` first)
 * and apply each learner's positional discount to that learner's OWN plan
 * list price (mixed Pro/Premium households discount each list separately).
 * Deterministic and side-effect free — the transactional rebalance persists
 * this output and diffs it against current allocations for idempotency.
 */
export function computeHouseholdAllocations(
  subscriptions: readonly HouseholdAllocationInput[],
  policy: HouseholdDiscountPolicyDefinition = getActiveHouseholdDiscountPolicy(),
): HouseholdAllocationRow[] {
  return rankPaidLearnerPositions(subscriptions).map((sub) => {
    const d = computeHouseholdDiscount(sub.listAmountCents, sub.paidLearnerPosition, policy);
    return {
      learnerSubscriptionId: sub.id,
      learnerId: sub.learnerId,
      paidLearnerPosition: d.paidLearnerPosition,
      listAmountCents: d.listAmountCents,
      discountPercent: d.discountPercent,
      discountAmountCents: d.discountAmountCents,
      netAmountCents: d.netAmountCents,
      policyVersion: d.policyVersion,
    };
  });
}

/** Sum of net learner prices — the ONLY way a household total is derived. */
export function householdTotalCents(rows: readonly { netAmountCents: number }[]): number {
  return rows.reduce((sum, r) => sum + r.netAmountCents, 0);
}
