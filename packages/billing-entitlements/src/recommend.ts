/**
 * Deterministic upgrade-recommendation engine (product spec §8).
 *
 * The rule of thumb: recommend the LOWEST plan that satisfies the request.
 * Never reflexively push Premium when Pro (or a free Pro-slot selection)
 * resolves the gate.
 */

import { PLAN_CATALOG, type PlanId } from "./plans.js";

/** Why a learner hit an entitlement gate (durable upgrade-request reason). */
export type UpgradeRequestReason =
  | "weekly_minutes_exhausted"
  | "homework_monthly_minutes_exhausted"
  | "subject_locked"
  | "tutor_locked"
  | "pro_subject_limit_reached"
  | "premium_specialist_requested"
  | "subscription_inactive";

export type DenialReason =
  | "none"
  | "quota_exhausted"
  | "homework_monthly_minutes_exhausted"
  | "subject_not_selected"
  | "premium_only"
  | "subscription_inactive"
  | "enterprise_contract_restriction";

export type UpgradeAction =
  | "none"
  | "request_parent_upgrade"
  | "select_pro_subject"
  | "replace_pro_subject"
  | "upgrade_to_premium"
  | "contact_organization_admin"
  | "contact_sales";

export interface RecommendationInput {
  planId: PlanId;
  sponsorshipType: "free" | "consumer" | "enterprise";
  denialReason: DenialReason;
  /** Active Pro additional-subject selections already made. */
  selectedCount: number;
}

export interface Recommendation {
  recommendedPlanId: PlanId | null;
  /** A secondary plan to surface alongside the primary (e.g. "or Premium"). */
  alsoOfferPlanId: PlanId | null;
  upgradeAction: UpgradeAction;
}

const NONE: Recommendation = {
  recommendedPlanId: null,
  alsoOfferPlanId: null,
  upgradeAction: "none",
};

export function recommendUpgrade(input: RecommendationInput): Recommendation {
  // Enterprise never routes to consumer checkout.
  if (input.sponsorshipType === "enterprise") {
    if (input.denialReason === "none") return NONE;
    return { recommendedPlanId: null, alsoOfferPlanId: null, upgradeAction: "contact_organization_admin" };
  }

  switch (input.denialReason) {
    case "none":
      return NONE;

    // Free weekly quota reached → Pro satisfies it; offer Premium too.
    case "quota_exhausted":
      return {
        recommendedPlanId: "pro",
        alsoOfferPlanId: "premium",
        upgradeAction: "request_parent_upgrade",
      };

    // Pro monthly Homework Helper allowance (120 active min) exhausted → Premium unlimited.
    case "homework_monthly_minutes_exhausted":
      return {
        recommendedPlanId: "premium",
        alsoOfferPlanId: null,
        upgradeAction: input.planId === "pro" ? "upgrade_to_premium" : "request_parent_upgrade",
      };

    // Speech / SEL → Premium only.
    case "premium_only":
      return {
        recommendedPlanId: "premium",
        alsoOfferPlanId: null,
        upgradeAction: input.planId === "pro" ? "upgrade_to_premium" : "request_parent_upgrade",
      };

    case "subscription_inactive":
      return {
        recommendedPlanId: input.planId === "free" ? "pro" : input.planId,
        alsoOfferPlanId: null,
        upgradeAction: "request_parent_upgrade",
      };

    case "subject_not_selected": {
      if (input.planId === "free") {
        // A selectable subject on Free → Pro with that subject selected.
        return {
          recommendedPlanId: "pro",
          alsoOfferPlanId: "premium",
          upgradeAction: "request_parent_upgrade",
        };
      }
      if (input.planId === "pro") {
        const limit = PLAN_CATALOG.pro.selectableSubjectLimit;
        if (input.selectedCount < limit) {
          // A free slot remains → just select it; no upgrade needed.
          return { recommendedPlanId: null, alsoOfferPlanId: null, upgradeAction: "select_pro_subject" };
        }
        // Third subject → replace one or move to Premium.
        return {
          recommendedPlanId: "premium",
          alsoOfferPlanId: "premium",
          upgradeAction: "replace_pro_subject",
        };
      }
      return { recommendedPlanId: "premium", alsoOfferPlanId: null, upgradeAction: "request_parent_upgrade" };
    }

    case "enterprise_contract_restriction":
      return { recommendedPlanId: null, alsoOfferPlanId: null, upgradeAction: "contact_organization_admin" };
  }
}

/** Map an entitlement denial to the durable upgrade-request reason code. */
export function denialToUpgradeReason(
  denialReason: DenialReason,
  planId: PlanId,
  atSelectableLimit: boolean,
): UpgradeRequestReason {
  switch (denialReason) {
    case "quota_exhausted":
      return "weekly_minutes_exhausted";
    case "homework_monthly_minutes_exhausted":
      return "homework_monthly_minutes_exhausted";
    case "premium_only":
      return "premium_specialist_requested";
    case "subscription_inactive":
      return "subscription_inactive";
    case "enterprise_contract_restriction":
      return "tutor_locked";
    case "subject_not_selected":
      if (planId === "pro" && atSelectableLimit) return "pro_subject_limit_reached";
      return "subject_locked";
    case "none":
    default:
      return "subject_locked";
  }
}
