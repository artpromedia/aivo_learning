/**
 * The served plan catalog, built from an OFFER VERSION.
 *
 * `GET /api/billing/plans` serves the offer ON SALE
 * (`AIVO_CONSUMER_OFFER_VERSION`). Clients render this response; they never
 * decide for themselves which offer is on sale, because that is server
 * configuration a bundled catalog cannot see. Each plan names the
 * `offerVersion` it was built from so a client can pair it with the matching
 * entry of its own bundled registry.
 *
 * The baseline offer serialises exactly as it always has (the same fields,
 * the same prose features), plus additive structured fields. A later offer
 * derives its family-language feature lines from the offer's terms, so the
 * prose can never disagree with what the plan grants.
 */

import { FAMILY_TRIAL, FAMILY_TRIAL_OFFER_VERSION } from "@aivo/billing-entitlements";
import {
  ALL_PLAN_IDS,
  BASELINE_CONSUMER_OFFER_VERSION,
  PLAN_CATALOG,
  displayPriceForOffer,
  getConsumerOffer,
  isConsumerPlanId,
  listAmountCentsForOffer,
  listAmountCentsForPlan,
  normalizeStoredPlan,
  offerTermsFor,
  planDefinitionForOffer,
  type ConsumerOfferPlanTerms,
  type PlanCollaborationLimits,
  type PlanDefinition,
  type PlanId,
} from "@aivo/billing-entitlements";
import {
  acquisitionOfferVersion,
  offerPriceConfigProblems,
  offerPriceConfigured,
  priceEnvForOffer,
  resolveStripePrice,
  type SelfServePlan,
} from "./stripe.js";

/** Homework Helper terms as served to clients. */
export interface ServedHomeworkHelper {
  access: "unavailable" | "limited" | "unlimited";
  monthlyActiveSeconds: number | null;
  /** `monthlyActiveSeconds` in whole minutes, for display. */
  monthlyMinutes: number | null;
  /** True when homework time is counted with regular learning (baseline only). */
  drawsOnWeeklyLearningPool: boolean;
}

/** Parent IEP report terms as served to clients. */
export interface ServedParentIepReport {
  access: "unavailable" | "included";
  cadence: "none" | "on_demand" | "monthly" | "weekly";
}

function count(n: number, singular: string, plural: string = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "2 parents, up to 3 caregivers, 1 therapist and 1 optional teacher". */
export function seatsFeatureLine(limits: PlanCollaborationLimits): string | null {
  const parent = limits.parent ?? 0;
  const caregiver = limits.caregiver ?? 0;
  const therapist = limits.therapist ?? 0;
  const teacher = limits.teacher ?? 0;
  if (parent <= 0) return null;
  if (caregiver + therapist + teacher === 0) {
    return `${count(parent, "parent account")} for one learner`;
  }
  const parts = [count(parent, "parent")];
  if (caregiver === 1) parts.push("1 caregiver");
  else if (caregiver > 1) parts.push(`up to ${caregiver} caregivers`);
  if (therapist > 0) parts.push(count(therapist, "therapist"));
  if (teacher > 0) parts.push(`${teacher} optional ${teacher === 1 ? "teacher" : "teachers"}`);
  return joinList(parts);
}

/** "2 hours of Homework Helper each month" / "Unlimited Homework Helper". */
export function homeworkHelperFeatureLine(terms: ConsumerOfferPlanTerms): string {
  const hh = terms.homeworkHelper;
  if (hh.access === "unavailable") return "Homework Helper is not included";
  if (hh.access === "unlimited") return "Unlimited Homework Helper";
  const seconds = hh.monthlyActiveSeconds ?? 0;
  const amount =
    seconds % 3600 === 0 ? count(seconds / 3600, "hour") : count(Math.round(seconds / 60), "minute");
  return `${amount} of Homework Helper each month`;
}

/** "Weekly parent IEP progress report with recommendations". */
export function parentIepReportFeatureLine(terms: ConsumerOfferPlanTerms): string {
  const r = terms.parentIepReport;
  if (r.access === "unavailable") return "No parent IEP viewing, reports or recommendations";
  if (r.cadence === "weekly") return "Weekly parent IEP progress report with recommendations";
  if (r.cadence === "monthly") {
    return "1 parent IEP progress report with recommendations each month";
  }
  return "Parent progress reports with recommendations";
}

// The trial line is DERIVED from trialDays + requiresPaymentMethodForTrial so
// the served prose can never disagree with the terms Stripe Checkout is
// created from. An offer whose paid-trial terms are still awaiting commercial
// confirmation serves no trial line at all: checkout applies the trial, but
// acquisition copy must not promise it.
function trialFeature(def: PlanDefinition, promotable: boolean): string | null {
  if (def.trialDays <= 0 || !promotable) return null;
  return def.requiresPaymentMethodForTrial
    ? `${def.trialDays}-day free trial (card required, not charged until the trial ends)`
    : `${def.trialDays}-day free trial (no card required)`;
}

function basePlanFeatures(id: PlanId, def: PlanDefinition): string[] {
  switch (id) {
    case "free":
      return [
        "English Language Arts and Mathematics",
        `${def.weeklyInstructionMinutes ?? 0} pooled instructional minutes per learner per week`,
        "Same personalization, accessibility, and curriculum as paid plans",
      ];
    case "pro":
      return [
        "Unlimited English Language Arts and Mathematics",
        `${def.selectableSubjectLimit === 2 ? "Two" : String(def.selectableSubjectLimit)} additional subjects you choose per learner`,
        "Every tutor serving your included subjects",
      ];
    case "premium":
      return [
        "Unlimited access to all supported subjects",
        `All ${def.includedTutors.length} AI tutors, including Speech and SEL`,
      ];
    case "enterprise":
      return [
        "Contract-defined school and district access",
        `All ${def.includedTutors.length} tutors by default; custom tutor/subject packages available`,
        "Seat-based or learner-based billing",
        "Schools invite parents and provision children",
      ];
  }
}

function planFeatures(id: PlanId, def: PlanDefinition, offerVersion: string): string[] {
  const features = basePlanFeatures(id, def);
  if (!isConsumerPlanId(id)) return features;
  const terms = offerTermsFor(id, offerVersion);
  const seats = seatsFeatureLine(terms.collaborationLimits);
  if (seats) features.push(seats);
  features.push(homeworkHelperFeatureLine(terms));
  features.push(parentIepReportFeatureLine(terms));
  const trial = trialFeature(def, terms.trialTermsStatus === "confirmed");
  if (trial) features.push(trial);
  if (offerVersion === FAMILY_TRIAL_OFFER_VERSION && (id === "pro" || id === "premium")) {
    features.push("30-day family trial, then Free unless you subscribe");
  }
  return features;
}

function servedPlan(id: PlanId, offerVersion: string) {
  const def = planDefinitionForOffer(id, offerVersion);
  const terms = isConsumerPlanId(id) ? offerTermsFor(id, offerVersion) : null;
  const selfServe = id === "pro" || id === "premium";
  const homeworkHelper: ServedHomeworkHelper | null = terms
    ? {
        access: terms.homeworkHelper.access,
        monthlyActiveSeconds: terms.homeworkHelper.monthlyActiveSeconds,
        monthlyMinutes:
          terms.homeworkHelper.monthlyActiveSeconds == null
            ? null
            : Math.floor(terms.homeworkHelper.monthlyActiveSeconds / 60),
        drawsOnWeeklyLearningPool: terms.homeworkHelper.drawsOnWeeklyLearningPool,
      }
    : null;
  const parentIepReport: ServedParentIepReport | null = terms
    ? { access: terms.parentIepReport.access, cadence: terms.parentIepReport.cadence }
    : null;
  return {
    id: def.id,
    name: def.displayName,
    version: def.version,
    price: def.amountCents == null ? 0 : def.amountCents / 100,
    amountCents: def.amountCents,
    // Annual per-learner list served as catalog data so no client embeds
    // the annual pricing rule — computed by the ONE canonical helper.
    annualAmountCents:
      selfServe && def.amountCents != null && def.amountCents > 0
        ? listAmountCentsForPlan(id as SelfServePlan, "annual", offerVersion)
        : null,
    currency: def.currency,
    interval: def.billingInterval ?? "none",
    priceLabel: displayPriceForOffer(id, offerVersion),
    pricingModel: def.pricingModel,
    perLearner: def.pricingModel === "per_learner",
    selectableSubjectLimit: def.selectableSubjectLimit,
    selectableSubjects: def.selectableSubjects,
    coreSubjects: def.coreSubjects,
    premiumOnlySubjects: def.premiumOnlySubjects,
    weeklyInstructionMinutes: def.weeklyInstructionMinutes,
    selfServeCheckout: def.selfServeCheckout,
    // Structured trial + card policy + inclusions, so plan cards render
    // real catalog data instead of parsing prose feature strings.
    familyTrial: offerVersion === FAMILY_TRIAL_OFFER_VERSION && (def.id === "pro" || def.id === "premium") ? FAMILY_TRIAL : null,
    trialDays: def.trialDays,
    requiresPaymentMethodForTrial: def.requiresPaymentMethodForTrial,
    learnerLimit: def.learnerLimit,
    includedTutors: def.includedTutors,
    includedTutorCount:
      def.id === "premium" || def.id === "enterprise" ? "all" : def.includedTutors.length,
    collaborationLimits: def.collaborationLimits,
    features: planFeatures(id, def, offerVersion),
    // ── additive, offer-versioned fields ────────────────────────────────
    /** The consumer offer this plan entry was built from. */
    offerVersion,
    /**
     * `confirmed`, or `pending_commercial_confirmation`: checkout applies
     * `trialDays`, but acquisition copy must not promise a trial yet.
     */
    trialTermsStatus: terms?.trialTermsStatus ?? "confirmed",
    /** Whether acquisition copy may advertise the trial. */
    trialPromotable: (terms?.trialTermsStatus ?? "confirmed") === "confirmed" && def.trialDays > 0,
    /** `null` for Enterprise: the contract governs it. */
    homeworkHelper,
    /** `null` for Enterprise: institutional permissions govern it. */
    parentIepReport,
  };
}

export type ServedPlan = ReturnType<typeof servedPlan>;

const servedCatalogCache = new Map<string, ServedPlan[]>();

/** The served plan list for an offer version (the offer on sale by default). */
export function servedPlanCatalog(offerVersion: string = acquisitionOfferVersion()): ServedPlan[] {
  const version = getConsumerOffer(offerVersion)?.version ?? BASELINE_CONSUMER_OFFER_VERSION;
  let plans = servedCatalogCache.get(version);
  if (!plans) {
    plans = ALL_PLAN_IDS.map((id) => servedPlan(id, version));
    servedCatalogCache.set(version, plans);
  }
  return plans;
}

// ── sale readiness ──────────────────────────────────────────────────────────

export interface OfferRailReadiness {
  /** Env var that must hold this rail's Stripe Price. */
  env: string;
  configured: boolean;
}

export interface OfferSaleReadiness {
  offerVersion: string;
  onSale: boolean;
  stripe: Record<SelfServePlan, { monthly: OfferRailReadiness; annual: OfferRailReadiness }>;
  /** Misconfigurations that must be fixed before the offer is sold. */
  problems: string[];
  /** True when every monthly Stripe Price is configured and nothing is misconfigured. */
  readyForMonthlyCheckout: boolean;
}

/**
 * Whether the provider configuration an offer needs is in place. Missing
 * provider setup is an explicit rollout dependency: this is what an operator
 * reads before pointing `AIVO_CONSUMER_OFFER_VERSION` at an offer.
 */
export function offerSaleReadiness(offerVersion: string): OfferSaleReadiness {
  const version = getConsumerOffer(offerVersion)?.version ?? BASELINE_CONSUMER_OFFER_VERSION;
  const rail = (plan: SelfServePlan, interval: "monthly" | "annual"): OfferRailReadiness => ({
    env: priceEnvForOffer(plan, interval, version),
    configured: offerPriceConfigured(plan, interval, version),
  });
  const stripe = {
    pro: { monthly: rail("pro", "monthly"), annual: rail("pro", "annual") },
    premium: { monthly: rail("premium", "monthly"), annual: rail("premium", "annual") },
  };
  const problems = offerPriceConfigProblems();
  return {
    offerVersion: version,
    onSale: version === acquisitionOfferVersion(),
    stripe,
    problems,
    readyForMonthlyCheckout:
      stripe.pro.monthly.configured && stripe.premium.monthly.configured && problems.length === 0,
  };
}

// ── what an existing subscription pays ──────────────────────────────────────

/**
 * The monthly list price a stored subscription row bills, read from its
 * PURCHASE RECORD (the offer of its billed Stripe Price), never from the
 * offer on sale. A row whose Price cannot be mapped reads as baseline.
 * `null` when the plan has no list price (a custom Enterprise contract).
 */
export function monthlyListCentsForSubscription(sub: {
  plan: string | null | undefined;
  stripePriceId?: string | null;
}): number | null {
  const planId = normalizeStoredPlan(sub.plan).planId;
  if (!isConsumerPlanId(planId)) return PLAN_CATALOG[planId].amountCents;
  const offerVersion =
    resolveStripePrice(sub.stripePriceId)?.offerVersion ?? BASELINE_CONSUMER_OFFER_VERSION;
  return listAmountCentsForOffer(planId, offerVersion);
}
