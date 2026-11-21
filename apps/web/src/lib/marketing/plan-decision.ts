import {
  ALL_SUBJECT_IDS,
  ALL_TUTOR_KEYS,
  BASELINE_CONSUMER_OFFER_VERSION,
  getTutorKeyForSubject,
  offerTermsFor,
  planDefinitionForOffer,
} from "@aivo/billing-entitlements";
import type { FamilyPlanId } from "./family-pricing-types";

/**
 * One comparable set of decision fields per family plan (UX pack 2026-10-19,
 * M-2): price and billing period, how the plan starts, included instruction,
 * subject and tutor reach, collaboration allowance and material restrictions.
 *
 * Every field is DERIVED from the canonical offer registry (`planDefinitionForOffer`
 * / `offerTermsFor`) — nothing is typed here — and every value the catalog leaves
 * open is an explicit state, never a guess: weekly instruction is either a stated
 * cap or `unlimited` (the catalog's `null`), and a collaboration cap the catalog
 * does not define is `null` (unknown — never "unlimited"). Pure; client islands
 * may share it.
 */

export type PlanRestriction =
  /** Instruction time is capped per week (pooled across the plan's subjects). */
  | "weekly_time_cap"
  /** Only the always-included core subjects; no additional subjects can be chosen. */
  | "core_subjects_only"
  /** A limited number of additional subjects is chosen per learner. */
  | "subject_choice_limited"
  /** Some catalog subjects (e.g. speech, SEL) are available only on a higher plan. */
  | "premium_subjects_excluded"
  /** No caregiver, teacher or therapist can be invited. */
  | "no_care_team_seats";

export interface PlanCharge {
  kind: "free" | "recurring";
  /** Per-learner list price in minor units (0 for free). */
  amountCents: number;
  currency: "USD";
  /** The billing period checkout charges; null for a free plan. */
  interval: "month" | null;
  /** Every family plan is priced per learner. */
  perLearner: true;
  /** Trial before the first charge; null when there is none. */
  trial: { days: number; cardRequired: boolean } | null;
  /**
   * Annual per-learner price — ONLY when annual is offered AND completable in
   * the signup journey (see SIGNUP_CHECKOUT_INTERVALS); otherwise null.
   */
  annualAmountCents: number | null;
}

export interface PlanDecisionVM {
  charge: PlanCharge;
  /** How the plan is started from the signup journey. */
  start: "free_activation" | "checkout";
  instruction:
    | { kind: "weekly_cap"; minutesPerWeek: number; pooledAcrossSubjects: boolean }
    | { kind: "unlimited" };
  /** AI Homework Helper allowance per subscription month. */
  homeworkAllowance:
    | { kind: "not_included" }
    | { kind: "monthly_cap"; minutesPerMonth: number }
    | { kind: "unlimited" };
  /** Automated parent IEP progress report + recommendations delivery cadence. */
  iepReportCadence: "none" | "monthly" | "weekly";
  subjects: {
    /** Subjects included without choosing. */
    included: number;
    /** How many more the guardian may choose per learner (0 = none). */
    chooseUpTo: number;
    /** How many subjects that choice is made from. */
    chooseFrom: number;
    /** Catalog subjects this plan cannot reach at all. */
    excluded: number;
    catalogTotal: number;
  };
  tutors: {
    /** Tutors included before any choice. */
    included: number;
    /** Most tutors a learner can reach with every allowed choice made. */
    upToWithChoices: number;
    catalogTotal: number;
  };
  /** Per-role invitable seats; null = not defined by the catalog (never "unlimited"). */
  collaboration: { parent: number | null; caregiver: number | null; therapist: number | null; teacher: number | null };
  /** Care-team roles explicitly marked optional (e.g. teacher on Premium). */
  optionalCollaborationRoles: readonly string[];
  /** Whether Aivo Focus add-on is bundled in the base plan (always false). */
  focusIncluded: boolean;
  restrictions: PlanRestriction[];
}

/** Build the decision fields for one family plan from the canonical offer registry. */
export function planDecision(
  id: FamilyPlanId,
  opts: { annualAmountCents: number | null; offerVersion?: string },
): PlanDecisionVM {
  const version = opts.offerVersion ?? BASELINE_CONSUMER_OFFER_VERSION;
  const def = planDefinitionForOffer(id, version);
  const terms = offerTermsFor(id, version);
  const amountCents = def.amountCents ?? 0;
  const free = amountCents === 0;

  const includedTutors = new Set(def.includedTutors);
  const choosableTutors = new Set(
    def.selectableSubjects.map((s) => getTutorKeyForSubject(s)).filter((t) => !includedTutors.has(t)),
  );
  const upToWithChoices = includedTutors.size + Math.min(def.selectableSubjectLimit, choosableTutors.size);

  const seats = { ...def.collaborationLimits };
  const restrictions: PlanRestriction[] = [];
  if (def.weeklyInstructionMinutes !== null) restrictions.push("weekly_time_cap");
  if (def.selectableSubjectLimit === 0 && def.coreSubjects.length < ALL_SUBJECT_IDS.length) restrictions.push("core_subjects_only");
  if (def.selectableSubjectLimit > 0) restrictions.push("subject_choice_limited");
  if (def.premiumOnlySubjects.length > 0) restrictions.push("premium_subjects_excluded");
  if (seats.caregiver === 0 && seats.therapist === 0 && seats.teacher === 0) restrictions.push("no_care_team_seats");

  const reachable = new Set([...def.coreSubjects, ...def.selectableSubjects]);
  const homeworkAllowance: PlanDecisionVM["homeworkAllowance"] =
    terms.homeworkHelper.access === "unlimited"
      ? { kind: "unlimited" }
      : terms.homeworkHelper.access === "limited"
        ? {
            kind: "monthly_cap",
            minutesPerMonth: Math.floor((terms.homeworkHelper.monthlyActiveSeconds ?? 7200) / 60),
          }
        : { kind: "not_included" };

  const iepReportCadence: PlanDecisionVM["iepReportCadence"] =
    terms.parentIepReport.cadence === "weekly"
      ? "weekly"
      : terms.parentIepReport.cadence === "monthly"
        ? "monthly"
        : "none";

  const optionalCollaborationRoles =
    id === "premium" && (seats.teacher ?? 0) > 0 ? ["teacher"] : [];

  return {
    charge: {
      kind: free ? "free" : "recurring",
      amountCents,
      currency: "USD",
      interval: free ? null : def.billingInterval,
      perLearner: true,
      trial: def.trialDays > 0 ? { days: def.trialDays, cardRequired: def.requiresPaymentMethodForTrial } : null,
      annualAmountCents: free ? null : opts.annualAmountCents,
    },
    start: def.selfServeCheckout ? "checkout" : "free_activation",
    instruction:
      def.weeklyInstructionMinutes === null
        ? { kind: "unlimited" }
        : {
            kind: "weekly_cap",
            minutesPerWeek: def.weeklyInstructionMinutes,
            pooledAcrossSubjects: def.usagePooling === "all_included_subjects",
          },
    homeworkAllowance,
    iepReportCadence,
    subjects: {
      included: def.coreSubjects.length,
      chooseUpTo: def.selectableSubjectLimit,
      chooseFrom: def.selectableSubjects.length,
      excluded: ALL_SUBJECT_IDS.length - reachable.size,
      catalogTotal: ALL_SUBJECT_IDS.length,
    },
    tutors: {
      included: includedTutors.size,
      upToWithChoices,
      catalogTotal: ALL_TUTOR_KEYS.length,
    },
    collaboration: seats,
    optionalCollaborationRoles,
    focusIncluded: false,
    restrictions,
  };
}
