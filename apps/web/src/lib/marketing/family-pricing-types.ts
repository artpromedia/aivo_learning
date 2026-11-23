import type { HouseholdDiscountTier } from "@/lib/billing/householdEstimator";
import type { PlanDecisionVM } from "./plan-decision";

/**
 * The ONE public family-pricing view model.
 *
 * Produced by exactly one server adapter (`lib/marketing/family-pricing.ts`)
 * and consumed by the homepage families column, `/families/pricing`, and the
 * family portion of `/pricing`, so the three surfaces cannot tell different
 * commercial stories. Pure types + guards only (no server imports), so client
 * islands can share them.
 *
 * Rules the shape encodes:
 *   - every amount is catalog cents, formatted once by the adapter;
 *   - `policy` is the SERVED household discount policy or null — null means
 *     "render nothing numeric about savings", never a default ladder;
 *   - `policyState === "flat"` means billing serves a ladder with no savings
 *     (rollout off): the ladder, estimator and examples are all absent;
 *   - `annualAvailable === false` means no annual control anywhere;
 *   - `focus === null` means no add-on card (never a fourth plan column);
 *   - `degraded === true` means copy + safe CTA only — no figures at all.
 */

export type FamilyPlanId = "free" | "pro" | "premium";

export interface FamilyTrialOfferVM {
  durationDays: number;
  autoRenews: false;
  requiresPaymentMethod: false;
  nextPlan: "free";
}

export interface FamilyPlanVM {
  id: FamilyPlanId;
  /** Catalog display name, e.g. "AIVO Pro". */
  name: string;
  /** Monthly per-learner list in cents (0 for Free). */
  amountCents: number;
  /** Annual per-learner list in cents — present ONLY when annual is available. */
  annualAmountCents: number | null;
  /** "$0" | "$119" | "$149.99" — formatted once here, never re-assembled. */
  displayPrice: string;
  /** "$1,190" when annual is available, else null. */
  annualDisplayPrice: string | null;
  trialDays: number;
  requiresCardForTrial: boolean;
  /** Whether acquisition copy may advertise the trial under the served offer. */
  trialPromotable?: boolean;
  /** Non-renewing 30-day household trial terms when offered on this plan. */
  familyTrial?: FamilyTrialOfferVM | null;
  /** appHostUrl("/signup?plan=<id>&intent=trial") when familyTrial is offered. */
  trialHref?: string | null;
  /** Consumer offer version this plan card was built from. */
  offerVersion?: string;
  weeklyMinutes: number | null;
  coreSubjectCount: number;
  includedTutorCount: number;
  selectableSubjectLimit: number;
  seats: { parent: number | null; caregiver: number | null; therapist: number | null; teacher: number | null };
  selfServeCheckout: boolean;
  /** Visual emphasis only — never a "most chosen" claim. */
  featured: boolean;
  /** appHostUrl("/signup?plan=<id>") — validated plan ids only. */
  signupHref: string;
  /**
   * The SAME decision fields for every plan (UX pack 2026-10-19, M-2): charge
   * and billing period, how it starts, instruction, subject/tutor reach,
   * collaboration and material restrictions — derived from PLAN_CATALOG,
   * with open values as explicit states (unlimited / unknown), never guesses.
   */
  decision: PlanDecisionVM;
}

export interface HouseholdPolicyVM {
  /** e.g. "household-graduated.v3" — stamped on every rendered ladder. */
  version: string;
  tiers: HouseholdDiscountTier[];
}

export type HouseholdPolicyState =
  /** Served ladder with at least one discounted position. */
  | "active"
  /** Served ladder grants no discount (rollout off) — nothing numeric renders. */
  | "flat"
  /** Billing unreachable / unconfigured / malformed — nothing numeric renders. */
  | "unavailable";

export interface FocusAddOnVM {
  id: "focus";
  name: string;
  amountCents: number;
  /** "$9.99" */
  displayPrice: string;
  catalogVersion: string;
  /** /focus */
  learnMoreHref: string;
  /** appHostUrl("/signup") — Focus is added per learner after sign-up. */
  ctaHref: string;
}

export interface CatalogFacts {
  totalTutors: number | null;
  freeTutors: number | null;
  freeWeeklyMinutes: number | null;
  proSelectableSubjects: number | null;
  trialDays: number | null;
  trialNeedsCard: boolean | null;
}

export type FamilyPricingDegradedReason = "catalog_unreadable" | "catalog_mismatch";

export interface FamilyPricingViewModel {
  degraded: boolean;
  degradedReason: FamilyPricingDegradedReason | null;
  /** Resolved offer version (equals PLAN_CATALOG_VERSION on baseline). */
  catalogVersion: string;
  /** Consumer offer version served by billing-svc (or baseline when offline). */
  offerVersion?: string;
  plans: FamilyPlanVM[];
  annualAvailable: boolean;
  policy: HouseholdPolicyVM | null;
  policyState: HouseholdPolicyState;
  focus: FocusAddOnVM | null;
  facts: CatalogFacts;
}

/** True when the ladder, estimator, compact chips and examples may render figures. */
export function savingsRenderable(
  vm: Pick<FamilyPricingViewModel, "degraded" | "policy" | "policyState">,
): vm is Pick<FamilyPricingViewModel, "degraded" | "policyState"> & { policy: HouseholdPolicyVM } {
  return !vm.degraded && vm.policyState === "active" && vm.policy !== null && vm.policy.tiers.length > 0;
}

/** Paid, self-serve plans — the only ones the estimator prices. */
export function paidPlans(vm: Pick<FamilyPricingViewModel, "plans">): FamilyPlanVM[] {
  return vm.plans.filter((p) => p.selfServeCheckout && p.amountCents > 0);
}
