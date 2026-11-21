/**
 * Versioned consumer offers.
 *
 * An OFFER VERSION is an immutable set of commercial terms for the three
 * consumer plans (Free / Pro / Premium): list price, trial, care-team seat
 * caps, the Homework Helper allowance and the parent IEP report cadence.
 * Versions are RETAINED, never edited. A paid learner's rights are read from
 * the version stamped on that learner's purchase
 * (`learner_plan_assignments.plan_version`), so changing what is sold today
 * never changes what an existing family bought.
 *
 * Three rules every reader shares:
 *
 *   1. PAID plans resolve against the STORED version. A stored value this
 *      registry does not know (an older catalog stamp, a blank, a typo) is read
 *      as the baseline offer and reported as unrecognized, so it can be
 *      reconciled against the purchase record. It is never read as the offer
 *      on sale today.
 *   2. FREE is not a purchase. A Free learner (including a lapsed paid plan
 *      floored to Free) resolves against the ACQUISITION version: the offer
 *      the platform currently sells.
 *   3. ENTERPRISE is governed by its contract and never by a consumer offer.
 *
 * The acquisition version is server configuration
 * (`AIVO_CONSUMER_OFFER_VERSION`). It defaults to the baseline offer, so
 * shipping this registry activates no price. Clients never read it from their
 * own bundle: they render the catalog billing-svc serves, which names the
 * offer version it was built from.
 *
 * `PLAN_CATALOG` (plans.ts) remains the BASELINE offer for readers that have
 * not been given a version. New code reads `planDefinitionForOffer`.
 */

import {
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  type CollaborationRole,
  type PlanCollaborationLimits,
  type PlanDefinition,
  type PlanId,
} from "./plans.js";

/** The plans a consumer offer prices. Enterprise is contract-governed. */
export type ConsumerPlanId = Exclude<PlanId, "enterprise">;

export const CONSUMER_PLAN_IDS: readonly ConsumerPlanId[] = ["free", "pro", "premium"];

export function isConsumerPlanId(value: string): value is ConsumerPlanId {
  return value === "free" || value === "pro" || value === "premium";
}

/**
 * How much of a metered capability a plan includes. `unknown` is never a
 * catalog value: it is what a reader reports when it could not resolve the
 * learner's plan, and it must be treated as "do not start" for a limited
 * capability and "do not show" for a gated record.
 */
export type AllowanceState = "unavailable" | "limited" | "unlimited" | "unknown";

/** Homework Helper terms for one plan in one offer. */
export interface HomeworkHelperTerms {
  access: Exclude<AllowanceState, "unknown">;
  /**
   * Active seconds included per subscription month when `access` is
   * `limited`; `null` otherwise.
   */
  monthlyActiveSeconds: number | null;
  /**
   * Whether Homework Helper time is drawn from the weekly regular-learning
   * pool. True only for the baseline offer, where homework tutoring was
   * metered with ordinary tutor time. False wherever the allowance is
   * separate (and wherever the capability is unavailable).
   */
  drawsOnWeeklyLearningPool: boolean;
}

export type ParentIepReportCadence = "none" | "on_demand" | "monthly" | "weekly";

/** Parent IEP progress report + recommendations terms for one plan. */
export interface ParentIepReportTerms {
  /**
   * `unavailable`: no IEP view, report, recommendation, export or
   * notification under the family subscription. `included`: available at
   * `cadence`.
   */
  access: "unavailable" | "included";
  /**
   * `on_demand` is the baseline behavior: the family report routes answer
   * whenever asked and no scheduled bundle is promised. `monthly` and
   * `weekly` promise exactly one bundle per learner per period.
   */
  cadence: ParentIepReportCadence;
}

/** Whether the commercial terms of a paid trial have been confirmed. */
export type TrialTermsStatus = "confirmed" | "pending_commercial_confirmation";

export interface ConsumerOfferPlanTerms {
  /** U.S. monthly list price for ONE learner, in cents. */
  amountCents: number;
  trialDays: number;
  requiresPaymentMethodForTrial: boolean;
  /**
   * `pending_commercial_confirmation` means checkout applies `trialDays` (so
   * the charge date on the checkout page and the receipt agree) but
   * acquisition copy must not promise a trial yet.
   */
  trialTermsStatus: TrialTermsStatus;
  /** Per-learner care-team caps. The primary parent occupies one parent seat. */
  collaborationLimits: PlanCollaborationLimits;
  /** Pooled weekly regular-learning minutes, or `null` for unlimited. */
  weeklyInstructionMinutes: number | null;
  homeworkHelper: HomeworkHelperTerms;
  parentIepReport: ParentIepReportTerms;
}

export interface ConsumerOffer {
  /** Immutable version tag stamped on every purchase made under this offer. */
  version: string;
  /** Short human label for operator tooling and evidence tables. */
  label: string;
  /** Date the terms were approved (ISO 8601). Informational: sale is flag-driven. */
  approvedAt: string;
  plans: Readonly<Record<ConsumerPlanId, ConsumerOfferPlanTerms>>;
}

/**
 * The baseline offer: the terms `PLAN_CATALOG` has carried since
 * 2026-08-15. Every purchase made before a later offer was activated is on
 * this version.
 */
export const BASELINE_CONSUMER_OFFER_VERSION = PLAN_CATALOG_VERSION;

/** The approved U.S. family offer: Pro $119, Premium $149.99, per learner. */
export const FAMILY_OFFER_2026_11_VERSION = "2026-11-21.1";

/** Seconds of Homework Helper included per subscription month on Pro. */
export const PRO_HOMEWORK_HELPER_MONTHLY_SECONDS = 2 * 60 * 60;

function baselineTerms(planId: ConsumerPlanId): ConsumerOfferPlanTerms {
  const p = PLAN_CATALOG[planId];
  return {
    amountCents: p.amountCents ?? 0,
    trialDays: p.trialDays,
    requiresPaymentMethodForTrial: p.requiresPaymentMethodForTrial,
    trialTermsStatus: "confirmed",
    collaborationLimits: { ...p.collaborationLimits },
    weeklyInstructionMinutes: p.weeklyInstructionMinutes,
    // Baseline behavior, preserved for every family that bought it: homework
    // tutoring is available wherever the tutor is, with no monthly meter, and
    // its time is counted with ordinary tutor time (the Free weekly pool).
    homeworkHelper: {
      access: "unlimited",
      monthlyActiveSeconds: null,
      drawsOnWeeklyLearningPool: true,
    },
    // Baseline behavior: the family report routes carry no plan gate and
    // promise no schedule.
    parentIepReport: { access: "included", cadence: "on_demand" },
  };
}

/**
 * Every consumer offer this codebase can interpret, oldest first. Append a
 * new version; never edit one that has been sold.
 */
export const CONSUMER_OFFERS: readonly ConsumerOffer[] = [
  {
    version: BASELINE_CONSUMER_OFFER_VERSION,
    label: "Baseline consumer offer",
    approvedAt: "2026-08-15T00:00:00.000Z",
    plans: {
      free: baselineTerms("free"),
      pro: baselineTerms("pro"),
      premium: baselineTerms("premium"),
    },
  },
  {
    version: FAMILY_OFFER_2026_11_VERSION,
    label: "U.S. family offer, November 2026",
    approvedAt: "2026-11-21T00:00:00.000Z",
    plans: {
      free: {
        amountCents: 0,
        trialDays: 0,
        requiresPaymentMethodForTrial: false,
        trialTermsStatus: "confirmed",
        // Two parents (the primary parent is one of them); no other adult.
        collaborationLimits: { parent: 2, caregiver: 0, therapist: 0, teacher: 0 },
        weeklyInstructionMinutes: 60,
        homeworkHelper: {
          access: "unavailable",
          monthlyActiveSeconds: null,
          drawsOnWeeklyLearningPool: false,
        },
        parentIepReport: { access: "unavailable", cadence: "none" },
      },
      pro: {
        amountCents: 11900,
        // The outgoing plans carry a 14-day trial and checkout keeps applying
        // it, so the charge date stays consistent between checkout and
        // receipt. Whether the new offer is SOLD with a trial is a commercial
        // decision that has not been confirmed.
        trialDays: 14,
        requiresPaymentMethodForTrial: false,
        trialTermsStatus: "pending_commercial_confirmation",
        // Two parents and one caregiver. No family-invited professional.
        collaborationLimits: { parent: 2, caregiver: 1, therapist: 0, teacher: 0 },
        weeklyInstructionMinutes: null,
        homeworkHelper: {
          access: "limited",
          monthlyActiveSeconds: PRO_HOMEWORK_HELPER_MONTHLY_SECONDS,
          drawsOnWeeklyLearningPool: false,
        },
        parentIepReport: { access: "included", cadence: "monthly" },
      },
      premium: {
        amountCents: 14999,
        trialDays: 14,
        requiresPaymentMethodForTrial: false,
        trialTermsStatus: "pending_commercial_confirmation",
        // Two parents, up to three caregivers, one therapist, one optional
        // teacher.
        collaborationLimits: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 },
        weeklyInstructionMinutes: null,
        homeworkHelper: {
          access: "unlimited",
          monthlyActiveSeconds: null,
          drawsOnWeeklyLearningPool: false,
        },
        parentIepReport: { access: "included", cadence: "weekly" },
      },
    },
  },
];

/** Every registered offer version, oldest first. */
export const CONSUMER_OFFER_VERSIONS: readonly string[] = CONSUMER_OFFERS.map((o) => o.version);

/** The registered offer for `version`, or `null` when it is not registered. */
export function getConsumerOffer(version: string | null | undefined): ConsumerOffer | null {
  const v = (version ?? "").trim();
  if (v === "") return null;
  return CONSUMER_OFFERS.find((o) => o.version === v) ?? null;
}

export function isConsumerOfferVersion(version: string | null | undefined): boolean {
  return getConsumerOffer(version) != null;
}

// ── acquisition version (server configuration) ───────────────────────────────

/** Environment variable naming the offer version the platform currently sells. */
export const CONSUMER_OFFER_VERSION_ENV = "AIVO_CONSUMER_OFFER_VERSION";

/**
 * The offer version new purchases are made under.
 *
 * Unset or blank resolves to the baseline offer, so a deployment that has not
 * been configured keeps selling exactly what it sold before. A value that is
 * not a registered version THROWS: a misspelled version must fail the pod at
 * boot rather than price or gate against a guess.
 */
export function resolveAcquisitionOfferVersion(
  env: Record<string, string | undefined> = process.env,
): string {
  const raw = (env[CONSUMER_OFFER_VERSION_ENV] ?? "").trim();
  if (raw === "") return BASELINE_CONSUMER_OFFER_VERSION;
  if (!isConsumerOfferVersion(raw)) {
    throw new Error(
      `${CONSUMER_OFFER_VERSION_ENV}="${raw}" is not a registered consumer offer version ` +
        `(known: ${CONSUMER_OFFER_VERSIONS.join(", ")})`,
    );
  }
  return raw;
}

// ── stored version → terms ──────────────────────────────────────────────────

export type OfferVersionBasis =
  /** The stored stamp names a registered offer. */
  | "stamped"
  /** The stored stamp is blank or unregistered; the baseline offer applies. */
  | "baseline_default"
  /** Free (or a plan floored to Free): the offer on sale applies. */
  | "acquisition";

export interface ResolvedOfferVersion {
  version: string;
  basis: OfferVersionBasis;
  /**
   * True when a PAID plan carried a stamp this registry does not know. The
   * baseline terms apply; the row should be reconciled against its purchase
   * record. Never true for Free or Enterprise.
   */
  needsReconciliation: boolean;
  /** The raw stored value, trimmed (`""` when absent). */
  storedVersion: string;
}

export interface ResolveOfferVersionInput {
  planId: PlanId;
  /** `learner_plan_assignments.plan_version`, or `null` when there is no row. */
  storedVersion: string | null | undefined;
  /**
   * The offer on sale (`resolveAcquisitionOfferVersion`). Defaults to the
   * baseline offer so a reader that was not told keeps today's behavior.
   */
  acquisitionVersion?: string;
}

/**
 * Which offer version governs a learner's plan. See the three rules at the
 * top of this file.
 */
export function resolveOfferVersion(input: ResolveOfferVersionInput): ResolvedOfferVersion {
  const storedVersion = (input.storedVersion ?? "").trim();
  const acquisition =
    getConsumerOffer(input.acquisitionVersion)?.version ?? BASELINE_CONSUMER_OFFER_VERSION;

  if (input.planId === "free") {
    return { version: acquisition, basis: "acquisition", needsReconciliation: false, storedVersion };
  }
  if (input.planId === "enterprise") {
    // Enterprise terms come from the contract. The version is reported for
    // audit only and never selects consumer terms.
    return {
      version: storedVersion === "" ? BASELINE_CONSUMER_OFFER_VERSION : storedVersion,
      basis: "stamped",
      needsReconciliation: false,
      storedVersion,
    };
  }
  const offer = getConsumerOffer(storedVersion);
  if (offer) {
    return { version: offer.version, basis: "stamped", needsReconciliation: false, storedVersion };
  }
  return {
    version: BASELINE_CONSUMER_OFFER_VERSION,
    basis: "baseline_default",
    // A blank stamp on a paid plan is a tenant-level (grandfathered) row or a
    // pre-versioning assignment: baseline by construction, nothing to
    // reconcile. A NON-blank unregistered stamp is the ambiguous case.
    needsReconciliation: storedVersion !== "",
    storedVersion,
  };
}

/**
 * The terms of `planId` under a registered offer version. An unregistered
 * version reads as the baseline offer (never the offer on sale).
 */
export function offerTermsFor(
  planId: ConsumerPlanId,
  version: string | null | undefined,
): ConsumerOfferPlanTerms {
  const offer = getConsumerOffer(version) ?? CONSUMER_OFFERS[0];
  return offer.plans[planId];
}

/**
 * The terms that govern a learner's plan: `resolveOfferVersion` then
 * `offerTermsFor`. Returns `null` for Enterprise, whose terms are the
 * contract's.
 */
export function offerTermsForLearnerPlan(
  input: ResolveOfferVersionInput,
): (ConsumerOfferPlanTerms & { offerVersion: string; basis: OfferVersionBasis }) | null {
  if (!isConsumerPlanId(input.planId)) return null;
  const resolved = resolveOfferVersion(input);
  return {
    ...offerTermsFor(input.planId, resolved.version),
    offerVersion: resolved.version,
    basis: resolved.basis,
  };
}

// ── versioned readers ───────────────────────────────────────────────────────

/**
 * A plan definition as sold under `version`: the baseline definition with the
 * offer's price, trial, seat caps and allowances overlaid, and `version`
 * stamped. Enterprise is returned unchanged.
 */
export function planDefinitionForOffer(
  planId: PlanId,
  version: string | null | undefined,
): PlanDefinition {
  const base = PLAN_CATALOG[planId];
  if (!isConsumerPlanId(planId)) return base;
  const offer = getConsumerOffer(version) ?? CONSUMER_OFFERS[0];
  const terms = offer.plans[planId];
  return {
    ...base,
    version: offer.version,
    amountCents: terms.amountCents,
    trialDays: terms.trialDays,
    requiresPaymentMethodForTrial: terms.requiresPaymentMethodForTrial,
    weeklyInstructionMinutes: terms.weeklyInstructionMinutes,
    collaborationLimits: { ...terms.collaborationLimits },
  };
}

/** The whole catalog as sold under `version`. */
export function planCatalogForOffer(
  version: string | null | undefined,
): Record<PlanId, PlanDefinition> {
  return {
    free: planDefinitionForOffer("free", version),
    pro: planDefinitionForOffer("pro", version),
    premium: planDefinitionForOffer("premium", version),
    enterprise: planDefinitionForOffer("enterprise", version),
  };
}

/**
 * The care-team seat cap for (plan, role) under an offer version. `null` for
 * Enterprise (contract-resolved). An unregistered version reads as baseline.
 */
export function collaborationLimitForOffer(
  planId: PlanId,
  role: CollaborationRole,
  version: string | null | undefined,
): number | null {
  if (!isConsumerPlanId(planId)) return PLAN_CATALOG[planId].collaborationLimits[role];
  return offerTermsFor(planId, version).collaborationLimits[role];
}

/** U.S. monthly list price in cents for a consumer plan under an offer. */
export function listAmountCentsForOffer(
  planId: ConsumerPlanId,
  version: string | null | undefined,
): number {
  return offerTermsFor(planId, version).amountCents;
}

/**
 * Display price for a plan under an offer version. Whole-dollar amounts drop
 * the cents ("$119/learner/month"); others keep them ("$149.99/learner/month").
 * The baseline strings are unchanged ("$39.99/learner/month").
 */
export function displayPriceForOffer(planId: PlanId, version: string | null | undefined): string {
  const def = planDefinitionForOffer(planId, version);
  if (def.pricingModel === "contract") return "Contact sales";
  const cents = def.amountCents ?? 0;
  if (cents === 0) return "$0";
  const dollars = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
  return `$${dollars}/learner/month`;
}

/** One row of an offer-to-offer comparison (the published contract diff). */
export interface OfferDiffRow {
  planId: ConsumerPlanId;
  field: string;
  from: unknown;
  to: unknown;
}

/**
 * Every term that differs between two registered offers. Used to publish the
 * contract diff and by tests that pin exactly what an offer changes.
 */
export function diffConsumerOffers(fromVersion: string, toVersion: string): OfferDiffRow[] {
  const from = getConsumerOffer(fromVersion);
  const to = getConsumerOffer(toVersion);
  if (!from || !to) throw new Error(`unknown offer version in diff: ${fromVersion} → ${toVersion}`);
  const rows: OfferDiffRow[] = [];
  const push = (planId: ConsumerPlanId, field: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) rows.push({ planId, field, from: a, to: b });
  };
  for (const planId of CONSUMER_PLAN_IDS) {
    const a = from.plans[planId];
    const b = to.plans[planId];
    push(planId, "amountCents", a.amountCents, b.amountCents);
    push(planId, "trialDays", a.trialDays, b.trialDays);
    push(planId, "trialTermsStatus", a.trialTermsStatus, b.trialTermsStatus);
    push(planId, "weeklyInstructionMinutes", a.weeklyInstructionMinutes, b.weeklyInstructionMinutes);
    for (const role of ["parent", "caregiver", "therapist", "teacher"] as const) {
      push(
        planId,
        `collaborationLimits.${role}`,
        a.collaborationLimits[role],
        b.collaborationLimits[role],
      );
    }
    push(planId, "homeworkHelper.access", a.homeworkHelper.access, b.homeworkHelper.access);
    push(
      planId,
      "homeworkHelper.monthlyActiveSeconds",
      a.homeworkHelper.monthlyActiveSeconds,
      b.homeworkHelper.monthlyActiveSeconds,
    );
    push(planId, "parentIepReport.access", a.parentIepReport.access, b.parentIepReport.access);
    push(planId, "parentIepReport.cadence", a.parentIepReport.cadence, b.parentIepReport.cadence);
  }
  return rows;
}
