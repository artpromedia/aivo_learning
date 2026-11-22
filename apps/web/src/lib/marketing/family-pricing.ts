import "server-only";

import {
  ADDON_CATALOG,
  ADDON_CATALOG_VERSION,
  BASELINE_CONSUMER_OFFER_VERSION,
  FAMILY_TRIAL,
  FAMILY_TRIAL_OFFER_VERSION,
  PLAN_CATALOG,
  getConsumerOffer,
  listAmountCentsForPlan,
  planCatalogForOffer,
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
 *   1. `@aivo/billing-entitlements` offer registry (`planCatalogForOffer` /
 *      `ADDON_CATALOG`) — canonical plan economics per offer version (prices,
 *      trial terms, inclusions, seats). Read locally through
 *      `getMarketingPricing()`; never typed here.
 *   2. The SERVED billing catalog (`readServedBillingCatalog`) — the only
 *      trustworthy source for which offer version is on sale, the household
 *      discount ladder, and annual availability, because billing-svc resolves
 *      all three through the rollout flags checkout honors.
 *   3. Marketing approval flags (`pricing.annual.enabled`, `focus.readiness`).
 *
 * Fail-closed rules:
 *   - an unregistered `offerVersion`, conflicting per-plan offer versions, or
 *     served amounts / trial terms that disagree with `planCatalogForOffer(offerVersion)`
 *     DEGRADE the whole surface (`catalog_mismatch`);
 *   - a served ladder with no discounted position is `flat` — nothing numeric
 *     about savings renders (never a default ladder);
 *   - billing unreachable/unconfigured/malformed → `policy: null`, annual
 *     unavailable, plans still canonical baseline (never fabricated);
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
    offerVersion: catalogVersion,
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
 * Resolve the consumer offer version advertised by a served billing catalog.
 * Returns `null` when the catalog names an unregistered offer version or when
 * its consumer plans disagree on which offer they were built from.
 * An older served catalog that omits `offerVersion` reads as the baseline offer.
 */
export function resolveServedOfferVersion(served: ServedBillingCatalog): string | null {
  const candidates = new Set<string>();
  if (typeof served.offerVersion === "string" && served.offerVersion.trim() !== "") {
    candidates.add(served.offerVersion.trim());
  }
  for (const id of FAMILY_PLAN_IDS) {
    const p = served.plans.find((x) => x.id === id);
    const v = typeof p?.offerVersion === "string" ? p.offerVersion.trim() : "";
    if (v) candidates.add(v);
  }
  if (candidates.size === 0) return BASELINE_CONSUMER_OFFER_VERSION;
  if (candidates.size > 1) return null;
  const [version] = candidates;
  return getConsumerOffer(version)?.version ?? null;
}

/**
 * Served plans must agree with the canonical catalog for the served offer
 * version on every customer-visible economic fact we render. Any disagreement
 * is a cross-system drift, which is exactly what this surface exists to make
 * impossible to publish.
 */
export function servedMatchesCanonical(
  served: ServedBillingCatalog,
  local?: readonly MarketingPlan[],
): boolean {
  const servedOfferVersion = resolveServedOfferVersion(served);
  if (!servedOfferVersion) return false;
  const canonical = planCatalogForOffer(servedOfferVersion);
  const idsToCheck: readonly PlanId[] = local ? local.map((p) => p.id) : FAMILY_PLAN_IDS;

  for (const id of idsToCheck) {
    const s = served.plans.find((p) => p.id === id);
    if (!s) return false;
    const expected = canonical[id];
    const localPlan = local?.find((p) => p.id === id);
    const expectedAmount =
      localPlan && (!localPlan.offerVersion || localPlan.offerVersion === servedOfferVersion)
        ? expected.amountCents
        : expected.amountCents;
    if (s.amountCents !== undefined && (s.amountCents ?? null) !== expectedAmount) return false;
    if (s.trialDays !== undefined && s.trialDays !== expected.trialDays) return false;
    if (
      s.requiresPaymentMethodForTrial !== undefined &&
      s.requiresPaymentMethodForTrial !== expected.requiresPaymentMethodForTrial
    ) {
      return false;
    }
    if (s.selfServeCheckout !== undefined && s.selfServeCheckout !== expected.selfServeCheckout) {
      return false;
    }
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
 * annual amount for every paid plan under the served offer AND the signup
 * checkout can charge it.
 */
function annualFromServed(
  flagOn: boolean,
  served: ServedBillingCatalog | null,
  local: readonly MarketingPlan[],
  checkoutIntervals: readonly ("monthly" | "annual")[],
  offerVersion: string,
): boolean {
  if (!flagOn || !served || !checkoutIntervals.includes("annual")) return false;
  return local
    .filter((p) => p.selfServeCheckout && (p.amountCents ?? 0) > 0)
    .every((p) => {
      const s = served.plans.find((x) => x.id === p.id);
      const expected =
        p.id === "pro" || p.id === "premium"
          ? listAmountCentsForPlan(p.id, "annual", offerVersion)
          : null;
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

function toFamilyPlan(
  plan: MarketingPlan,
  annualAvailable: boolean,
  offerVersion: string,
): FamilyPlanVM | null {
  if (!isFamilyPlanId(plan.id)) return null;
  const amountCents = plan.amountCents ?? 0;
  const annualAmountCents =
    annualAvailable && (plan.id === "pro" || plan.id === "premium") && amountCents > 0
      ? listAmountCentsForPlan(plan.id, "annual", offerVersion)
      : null;
  const offersFamilyTrial =
    (plan.id === "pro" || plan.id === "premium") && offerVersion === FAMILY_TRIAL_OFFER_VERSION;
  return {
    id: plan.id,
    name: plan.name,
    amountCents,
    annualAmountCents,
    displayPrice: formatListPrice(amountCents),
    annualDisplayPrice: annualAmountCents === null ? null : formatCents(annualAmountCents),
    trialDays: plan.trialDays,
    requiresCardForTrial: plan.requiresCardForTrial,
    trialPromotable: plan.trialPromotable,
    familyTrial: offersFamilyTrial ? { ...FAMILY_TRIAL } : null,
    trialHref: offersFamilyTrial ? appHostUrl(`/signup?plan=${plan.id}&intent=trial`) : null,
    offerVersion,
    weeklyMinutes: plan.weeklyMinutes,
    coreSubjectCount: plan.coreSubjectCount,
    includedTutorCount: plan.includedTutorCount,
    selectableSubjectLimit: plan.selectableSubjectLimit,
    seats: { ...plan.seats },
    selfServeCheckout: plan.selfServeCheckout,
    featured: plan.id === "pro",
    signupHref: appHostUrl(`/signup?plan=${plan.id}`),
    decision: planDecision(plan.id, { annualAmountCents, offerVersion }),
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
  const read = await readServedBillingCatalog(opts.read);
  const served = read.status === "served" ? read.catalog : null;

  const resolvedOfferVersion = served
    ? resolveServedOfferVersion(served)
    : BASELINE_CONSUMER_OFFER_VERSION;
  if (!resolvedOfferVersion) {
    console.warn("[family-pricing] served billing catalog named an unregistered or conflicting offerVersion — degrading the public pricing surface");
    return degradedVm("catalog_mismatch", BASELINE_CONSUMER_OFFER_VERSION);
  }

  const local = getMarketingPricing(FAMILY_PLAN_IDS, resolvedOfferVersion);
  if (local.degraded || local.plans.length !== FAMILY_PLAN_IDS.length) {
    return degradedVm("catalog_unreadable", local.catalogVersion);
  }

  if (served && !servedMatchesCanonical(served, local.plans)) {
    console.warn("[family-pricing] served billing catalog disagrees with canonical offer catalog — degrading the public pricing surface");
    return degradedVm("catalog_mismatch", local.catalogVersion);
  }

  const annualAvailable = annualFromServed(
    local.annualAvailable,
    served,
    local.plans,
    opts.checkoutIntervals ?? SIGNUP_CHECKOUT_INTERVALS,
    resolvedOfferVersion,
  );
  const { policy, state } = policyFromServed(served);
  const plans = local.plans
    .map((p) => toFamilyPlan(p, annualAvailable, resolvedOfferVersion))
    .filter((p): p is FamilyPlanVM => p !== null);

  return {
    degraded: false,
    degradedReason: null,
    catalogVersion: local.catalogVersion,
    offerVersion: resolvedOfferVersion,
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
