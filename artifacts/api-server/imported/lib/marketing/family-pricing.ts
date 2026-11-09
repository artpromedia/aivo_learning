import "server-only";

import {
  ADDON_CATALOG,
  ADDON_CATALOG_VERSION,
  PLAN_CATALOG,
  listAmountCentsForPlan,
  type PlanId,
} from "@aivo/billing-entitlements";
import { readServedBillingCatalog, type ServedBillingCatalog, type ReadOptions } from "@/server/services/billing/publicCatalog";
import { formatCents } from "@/lib/billing/householdEstimator";
import { appHostUrl } from "@/lib/marketing-links";
import { SIGNUP_CHECKOUT_INTERVALS } from "@/lib/api/signupPlan";
import { flag } from "./flags";
import { planDecision } from "./plan-decision";
import { catalogFacts, getMarketingPricing, type MarketingPlan } from "./pricing";
import type {
  FamilyPlanId,
  FamilyPlanVM,
  FamilyPricingViewModel,
  FocusAddOnVM,
  HouseholdPolicyState,
  HouseholdPolicyVM,
} from "./family-pricing-types";

export type * from "./family-pricing-types";
export { paidPlans, savingsRenderable } from "./family-pricing-types";

/**
 * The ONE server-side adapter behind every public family-pricing surface.
 *
 * Sources, in order of authority:
 *   1. `@aivo/billing-entitlements` PLAN_CATALOG / ADDON_CATALOG — the
 *      canonical plan economics (prices, trial terms, inclusions, seats). Read
 *      locally through `getMarketingPricing()`; never typed here.
 *   2. The SERVED billing catalog (`readServedBillingCatalog`) — the only
 *      trustworthy source for the household discount ladder and annual
 *      availability, because billing-svc resolves both through the rollout
 *      flag checkout honors.
 *   3. Marketing approval flags (`pricing.annual.enabled`, `focus.readiness`).
 *
 * Fail-closed rules:
 *   - served amounts / trial terms that disagree with the canonical catalog
 *     DEGRADE the whole surface (`catalog_mismatch`) — marketing must not pick
 *     a side in a price disagreement;
 *   - a served ladder with no discounted position is `flat` — nothing numeric
 *     about savings renders (never a default ladder);
 *   - billing unreachable/unconfigured/malformed → `policy: null`, annual
 *     unavailable, plans still canonical (never fabricated);
 *   - annual renders only when the flag is on AND billing serves annual
 *     amounts for every paid plan that equal the canonical annual rule AND
 *     the signup checkout can charge an annual interval
 *     (SIGNUP_CHECKOUT_INTERVALS) — a card must never show a price the
 *     handoff cannot complete.
 */

const FAMILY_PLAN_IDS: readonly FamilyPlanId[] = ["free", "pro", "premium"];

export function formatListPrice(cents: number): string {
  return cents === 0 ? "$0" : formatCents(cents);
}

function isFamilyPlanId(id: PlanId): id is FamilyPlanId {
  return (FAMILY_PLAN_IDS as readonly string[]).includes(id);
}

function degradedVm(reason: FamilyPricingViewModel["degradedReason"], catalogVersion: string): FamilyPricingViewModel {
  return {
    degraded: true,
    degradedReason: reason,
    catalogVersion,
    plans: [],
    annualAvailable: false,
    policy: null,
    policyState: "unavailable",
    focus: null,
    facts: {
      totalTutors: null,
      freeTutors: null,
      freeWeeklyMinutes: null,
      proSelectableSubjects: null,
      trialDays: null,
      trialNeedsCard: null,
    },
  };
}

/**
 * Served plans must agree with the canonical catalog on every customer-visible
 * economic fact we render. Any disagreement is a cross-system drift, which is
 * exactly what this surface exists to make impossible to publish.
 */
export function servedMatchesCanonical(served: ServedBillingCatalog, local: readonly MarketingPlan[]): boolean {
  for (const plan of local) {
    const s = served.plans.find((p) => p.id === plan.id);
    if (!s) return false;
    if (s.amountCents !== undefined && (s.amountCents ?? null) !== plan.amountCents) return false;
    if (s.trialDays !== undefined && s.trialDays !== plan.trialDays) return false;
    if (s.requiresPaymentMethodForTrial !== undefined && s.requiresPaymentMethodForTrial !== plan.requiresCardForTrial) {
      return false;
    }
    if (s.selfServeCheckout !== undefined && s.selfServeCheckout !== plan.selfServeCheckout) return false;
  }
  return true;
}

function policyFromServed(served: ServedBillingCatalog | null): { policy: HouseholdPolicyVM | null; state: HouseholdPolicyState } {
  const wire = served?.householdDiscountPolicy;
  if (!wire) return { policy: null, state: "unavailable" };
  const tiers = wire.tiers.map((t) => ({
    paidLearnerPositionFrom: t.paidLearnerPositionFrom,
    paidLearnerPositionTo: t.paidLearnerPositionTo,
    percentageOff: t.percentageOff,
  }));
  const active = tiers.some((t) => t.percentageOff > 0);
  return { policy: { version: wire.version, tiers }, state: active ? "active" : "flat" };
}

/**
 * Annual is real only when the flag is on AND billing serves the canonical
 * annual amount for every paid plan AND the signup checkout can charge it.
 */
function annualFromServed(
  flagOn: boolean,
  served: ServedBillingCatalog | null,
  local: readonly MarketingPlan[],
  checkoutIntervals: readonly ("monthly" | "annual")[],
): boolean {
  if (!flagOn || !served || !checkoutIntervals.includes("annual")) return false;
  return local
    .filter((p) => p.selfServeCheckout && (p.amountCents ?? 0) > 0)
    .every((p) => {
      const s = served.plans.find((x) => x.id === p.id);
      const expected = p.id === "pro" || p.id === "premium" ? listAmountCentsForPlan(p.id, "annual") : null;
      return !!s && typeof s.annualAmountCents === "number" && s.annualAmountCents > 0 && s.annualAmountCents === expected;
    });
}

function focusFromCatalogs(served: ServedBillingCatalog | null): FocusAddOnVM | null {
  if (!flag("focus.readiness")) return null;
  const def = ADDON_CATALOG.focus;
  if (!def.active || !def.selfServeCheckout) return null;
  if (served) {
    // When billing is reachable the add-on must be served and agree on price;
    // a served catalog that does not carry Focus means checkout cannot sell it.
    const s = (served.addons ?? []).find((a) => a.id === def.id);
    if (!s || s.active === false || (s.amountCents !== undefined && s.amountCents !== def.amountCents)) return null;
  }
  return {
    id: "focus",
    name: def.displayName,
    amountCents: def.amountCents,
    displayPrice: formatCents(def.amountCents),
    catalogVersion: ADDON_CATALOG_VERSION,
    learnMoreHref: "/focus",
    ctaHref: appHostUrl("/signup"),
  };
}

function toFamilyPlan(plan: MarketingPlan, annualAvailable: boolean): FamilyPlanVM | null {
  if (!isFamilyPlanId(plan.id)) return null;
  const amountCents = plan.amountCents ?? 0;
  const annualAmountCents =
    annualAvailable && (plan.id === "pro" || plan.id === "premium") && amountCents > 0
      ? listAmountCentsForPlan(plan.id, "annual")
      : null;
  return {
    id: plan.id,
    name: plan.name,
    amountCents,
    annualAmountCents,
    displayPrice: formatListPrice(amountCents),
    annualDisplayPrice: annualAmountCents === null ? null : formatCents(annualAmountCents),
    trialDays: plan.trialDays,
    requiresCardForTrial: plan.requiresCardForTrial,
    weeklyMinutes: plan.weeklyMinutes,
    coreSubjectCount: plan.coreSubjectCount,
    includedTutorCount: plan.includedTutorCount,
    selectableSubjectLimit: plan.selectableSubjectLimit,
    seats: { ...plan.seats },
    selfServeCheckout: plan.selfServeCheckout,
    featured: plan.id === "pro",
    signupHref: appHostUrl(`/signup?plan=${plan.id}`),
    decision: planDecision(plan.id, { annualAmountCents }),
  };
}

export interface FamilyPricingOptions {
  /** Forwarded to the served-catalog reader (tests). */
  read?: ReadOptions;
  /**
   * Intervals the signup checkout can charge. Defaults to the real handoff
   * capability (SIGNUP_CHECKOUT_INTERVALS); tests override it to prove the
   * annual gate opens only when checkout can complete an annual purchase.
   */
  checkoutIntervals?: readonly ("monthly" | "annual")[];
}

export async function getFamilyPricingViewModel(opts: FamilyPricingOptions = {}): Promise<FamilyPricingViewModel> {
  const local = getMarketingPricing(FAMILY_PLAN_IDS);
  if (local.degraded || local.plans.length !== FAMILY_PLAN_IDS.length) {
    return degradedVm("catalog_unreadable", local.catalogVersion);
  }

  const read = await readServedBillingCatalog(opts.read);
  const served = read.status === "served" ? read.catalog : null;
  if (served && !servedMatchesCanonical(served, local.plans)) {
    console.warn("[family-pricing] served billing catalog disagrees with PLAN_CATALOG — degrading the public pricing surface");
    return degradedVm("catalog_mismatch", local.catalogVersion);
  }

  const annualAvailable = annualFromServed(
    local.annualAvailable,
    served,
    local.plans,
    opts.checkoutIntervals ?? SIGNUP_CHECKOUT_INTERVALS,
  );
  const { policy, state } = policyFromServed(served);
  const plans = local.plans.map((p) => toFamilyPlan(p, annualAvailable)).filter((p): p is FamilyPlanVM => p !== null);

  return {
    degraded: false,
    degradedReason: null,
    catalogVersion: local.catalogVersion,
    plans,
    annualAvailable,
    policy,
    policyState: state,
    focus: focusFromCatalogs(served),
    facts: catalogFacts(local),
  };
}

/** Canonical plan display names by id — for surfaces that only need labels. */
export function familyPlanName(id: FamilyPlanId): string {
  return PLAN_CATALOG[id].displayName;
}
