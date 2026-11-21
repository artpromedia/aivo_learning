/**
 * Plan-catalog adapter for marketing surfaces.
 *
 * The backend catalog (packages/billing-entitlements → PLAN_CATALOG, versioned
 * by PLAN_CATALOG_VERSION) is the ONLY source of prices, trial terms,
 * inclusions, seat limits and tutor counts. Marketing never hardcodes them —
 * docs/subscription-package-catalog.md is explicit that there are no plan cards
 * defined in frontend code, and the pricing drift test enforces it.
 *
 * This module exists so marketing pages depend on one shape, and so a catalog
 * fetch failure degrades to "see pricing" rather than to a wrong number.
 */

import type { PlanId } from "@aivo/billing-entitlements";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  PLAN_CATALOG_VERSION,
  displayPriceForOffer,
  getConsumerOffer,
  isConsumerPlanId,
  offerTermsFor,
  planDefinitionForOffer,
} from "@aivo/billing-entitlements";
import { flag } from "./flags";

export interface MarketingPlan {
  id: PlanId;
  /** "Aivo Free" / "Aivo Pro" / … — display name from the catalog. */
  name: string;
  /** Formatted for display, e.g. "$0" or "$39.99/learner/month". Never assembled locally. */
  price: string;
  /** Raw minor units, for a11y labels and structured data. `null` = contract-priced. */
  amountCents: number | null;
  /** 0 = no trial. Drives the "Try X free for N days" CTA label. */
  trialDays: number;
  requiresCardForTrial: boolean;
  /** Whether acquisition copy may advertise the trial under this offer version. */
  trialPromotable?: boolean;
  /** Pooled weekly active-instruction minutes; `null` = unlimited. */
  weeklyMinutes: number | null;
  /** Always-included subjects. */
  coreSubjectCount: number;
  /** How many extra subjects the guardian may choose (Pro = 2). */
  selectableSubjectLimit: number;
  /** Structurally included tutors before per-learner selection. */
  includedTutorCount: number;
  seats: { parent: number | null; caregiver: number | null; therapist: number | null; teacher: number | null };
  selfServeCheckout: boolean;
  /** Consumer offer version this plan entry was resolved from. */
  offerVersion?: string;
}

export interface MarketingPricing {
  plans: MarketingPlan[];
  catalogVersion: string;
  /** True when annual prices may render at all. Gated end-to-end on checkout support. */
  annualAvailable: boolean;
  /** True when the catalog could not be read and copy must avoid figures. */
  degraded: boolean;
}

/** Plans shown on the family pricing page, in order. Enterprise lives on the institutional route. */
const FAMILY_PLAN_ORDER: readonly PlanId[] = ["free", "pro", "premium"];

function toMarketingPlan(id: PlanId, offerVersion: string): MarketingPlan {
  const p = planDefinitionForOffer(id, offerVersion);
  const terms = isConsumerPlanId(id) ? offerTermsFor(id, offerVersion) : null;
  return {
    id,
    name: p.displayName,
    price: displayPriceForOffer(id, offerVersion),
    amountCents: p.amountCents,
    trialDays: p.trialDays,
    requiresCardForTrial: p.requiresPaymentMethodForTrial,
    trialPromotable: (terms?.trialTermsStatus ?? "confirmed") === "confirmed" && p.trialDays > 0,
    weeklyMinutes: p.weeklyInstructionMinutes,
    coreSubjectCount: p.coreSubjects.length,
    selectableSubjectLimit: p.selectableSubjectLimit,
    includedTutorCount: p.includedTutors.length,
    seats: { ...p.collaborationLimits },
    selfServeCheckout: p.selfServeCheckout,
    offerVersion,
  };
}

/**
 * Read the catalog for a marketing surface.
 *
 * apps/web depends on @aivo/billing-entitlements directly, so this is a local
 * read rather than a network call — but it is still wrapped: a catalog shape
 * change must degrade the page, never crash the marketing route or, worse,
 * render a partially-populated price.
 */
export function getMarketingPricing(
  order: readonly PlanId[] = FAMILY_PLAN_ORDER,
  offerVersion: string = BASELINE_CONSUMER_OFFER_VERSION,
): MarketingPricing {
  const annualAvailable = flag("pricing.annual.enabled");
  const resolvedVersion = getConsumerOffer(offerVersion)?.version ?? PLAN_CATALOG_VERSION;
  try {
    if (offerVersion && !getConsumerOffer(offerVersion)) {
      throw new Error(`unknown offer version: ${offerVersion}`);
    }
    const plans = order.map((id) => toMarketingPlan(id, resolvedVersion));
    // A plan with a paid interval but no amount is a broken catalog read, not a free plan.
    const broken = plans.some((p) => p.id !== "free" && p.amountCents === null);
    if (broken) throw new Error("catalog amounts missing");
    return { plans, catalogVersion: resolvedVersion, annualAvailable, degraded: false };
  } catch {
    return { plans: [], catalogVersion: resolvedVersion, annualAvailable: false, degraded: true };
  }
}

/**
 * Trial CTA label. Returns `null` when the plan has no trial, so the caller
 * renders the plain "Start on Free" style CTA instead of inventing a trial.
 */
export function trialCtaSuffix(plan: MarketingPlan): string | null {
  return plan.trialDays > 0 ? `${plan.trialDays}` : null;
}

/**
 * The honest cross-plan claims marketing is allowed to make from catalog data.
 * Anything not derivable here needs approved copy, not arithmetic.
 */
export function catalogFacts(pricing: MarketingPricing) {
  const premium = pricing.plans.find((p) => p.id === "premium");
  const pro = pricing.plans.find((p) => p.id === "pro");
  const free = pricing.plans.find((p) => p.id === "free");
  return {
    /** e.g. 14 — used for "fourteen specialists", never typed as a literal. */
    totalTutors: premium?.includedTutorCount ?? null,
    freeTutors: free?.includedTutorCount ?? null,
    freeWeeklyMinutes: free?.weeklyMinutes ?? null,
    proSelectableSubjects: pro?.selectableSubjectLimit ?? null,
    trialDays: pro?.trialDays ?? null,
    trialNeedsCard: pro?.requiresCardForTrial ?? null,
  };
}
