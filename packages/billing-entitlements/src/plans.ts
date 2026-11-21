/**
 * Canonical, versioned plan catalog.
 *
 * Replaces the legacy two-tier (`family` / `enterprise`, both all-access)
 * model with the four canonical plans. Prices shown to customers MUST come
 * from this catalog (and the verified Stripe Price); never hardcode
 * prices independently in marketing, web, mobile, email, or
 * checkout.
 */

import {
  CORE_SUBJECT_IDS,
  PREMIUM_ONLY_SUBJECT_IDS,
  PRO_SELECTABLE_SUBJECT_IDS,
  ALL_SUBJECT_IDS,
  getTutorKeyForSubject,
  type SubjectId,
} from "./subjects.js";
import { ALL_TUTOR_KEYS, type TutorKey } from "./tutors.js";

/** Customer-facing plan identifiers. */
export type PlanId = "free" | "pro" | "premium" | "enterprise";

/**
 * Plan identifiers that may appear in the `subscriptions.plan` column from
 * the pre-migration two-tier model. These are normalized — never removed —
 * so existing payers keep their grandfathered access.
 */
export type LegacyPlanId = "family" | "single" | "district" | "school";

/** Anything that can legitimately be stored in `subscriptions.plan`. */
export type StoredPlanId = PlanId | LegacyPlanId;

/** Where a learner's access is sponsored from. */
export type SponsorshipType = "free" | "consumer" | "enterprise";

/**
 * A care-team collaboration role whose per-learner access is governed by
 * plan seats (separate from tutor/subject entitlements). The subscribing or
 * primary parent always occupies the first `parent` seat.
 */
export type CollaborationRole = "parent" | "caregiver" | "therapist" | "teacher";

export const COLLABORATION_ROLES: readonly CollaborationRole[] = [
  "parent",
  "caregiver",
  "therapist",
  "teacher",
];

export function isCollaborationRole(value: string): value is CollaborationRole {
  return (
    value === "parent" ||
    value === "caregiver" ||
    value === "therapist" ||
    value === "teacher"
  );
}

/**
 * Per-learner seat limits for each collaboration role.
 *
 * A number is a hard per-learner cap. `null` means the limit is NOT a fixed
 * number at the catalog layer — it is either explicitly unlimited or must be
 * resolved from a provisioned Enterprise contract. A MISSING/absent value is
 * never interpreted as unlimited; the resolver fails safe (see
 * `resolveLearnerCollaborationEntitlement`).
 */
export interface PlanCollaborationLimits {
  parent: number | null;
  caregiver: number | null;
  therapist: number | null;
  teacher: number | null;
}

/**
 * Catalog version. Bump when plan economics or inclusions change; the
 * value is stamped onto every `learner_plan_assignments` row so historical
 * assignments remain interpretable after a catalog change.
 */
export const US_FAMILY_OFFER_2026_08 = "2026-08-15.1";
export const US_FAMILY_OFFER_2026_11 = "2026-11.1";
export const PLAN_CATALOG_VERSION = US_FAMILY_OFFER_2026_11;
export type OfferVersion = typeof US_FAMILY_OFFER_2026_08 | typeof US_FAMILY_OFFER_2026_11;

export interface PlanDefinition {
  id: PlanId;
  version: string;
  displayName: string;
  audience: "consumer" | "enterprise";
  currency: "USD" | null;
  amountCents: number | null;
  billingInterval: "month" | null;
  pricingModel: "per_learner" | "contract";
  /**
   * Free-trial length in days for self-serve checkout (0 = no trial).
   * This value — not a constant in billing-svc or a BFF route — is the
   * source of truth Stripe Checkout sessions are created from.
   */
  trialDays: number;
  /**
   * Whether a payment method must be collected before the trial starts.
   * Only meaningful when `trialDays > 0`. The card is authorized but NOT
   * charged until the trial converts.
   */
  requiresPaymentMethodForTrial: boolean;
  /**
   * Learners a guardian may enroll while holding this plan.
   *
   * ALWAYS `null` for consumer plans: subscriptions are strictly PER LEARNER.
   * One subscription covers exactly one learner — never two — and a guardian
   * may add any number of learners, each with its own independent
   * subscription (each new learner starts on Free until the guardian buys a
   * plan for that specific learner). Adding a learner is therefore never
   * gated on the plan of any other learner. Enterprise is also `null`:
   * seats are contract-governed, and one seat maps to one learner.
   *
   * The field is retained (rather than removed) so the wire shape stays
   * stable for API clients that read it.
   */
  learnerLimit: number | null;
  /** Always-included subjects (ELA + Mathematics for consumer plans). */
  coreSubjects: SubjectId[];
  /** How many additional subjects the parent may select (Pro = 2). */
  selectableSubjectLimit: number;
  /** The pool the parent may select from (empty unless Pro). */
  selectableSubjects: SubjectId[];
  /** Subjects gated to this-or-higher tier (Speech + SEL). */
  premiumOnlySubjects: SubjectId[];
  /** Tutors structurally included by the plan, before per-learner selection. */
  includedTutors: TutorKey[];
  /** Pooled weekly active-instruction minutes, or `null` for unlimited. */
  weeklyInstructionMinutes: number | null;
  /** null means unlimited; absent on historical/contract plans with no recorded allowance. */
  homeworkHelperMinutesPerMonth?: number | null;
  iepProgressReportCadence?: "none" | "monthly" | "weekly";
  iepReportRecommendations?: boolean;
  /** Discovery precedes Free's regular weekly learning allowance. */
  regularInstructionAfterAssessment?: boolean;
  /** The review does not confirm Pro's regular-instruction allowance. */
  weeklyInstructionPendingConfirmation?: boolean;
  /** How the weekly allowance is pooled. */
  usagePooling: "all_included_subjects" | "per_subject" | null;
  /**
   * Per-learner care-team seat limits (parents, caregivers, therapists,
   * parent-invited teachers). For Enterprise every value is `null` —
   * "resolve from the provisioned contract", never unlimited.
   */
  collaborationLimits: PlanCollaborationLimits;
  selfServeCheckout: boolean;
  active: boolean;
}

function tutorsForSubjects(subjects: readonly SubjectId[]): TutorKey[] {
  const out = new Set<TutorKey>();
  for (const s of subjects) out.add(getTutorKeyForSubject(s));
  return Array.from(out);
}

export const HISTORICAL_PLAN_CATALOG: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    version: US_FAMILY_OFFER_2026_08,
    displayName: "Aivo Free",
    audience: "consumer",
    currency: "USD",
    amountCents: 0,
    billingInterval: null,
    pricingModel: "per_learner",
    trialDays: 0,
    requiresPaymentMethodForTrial: false,
    learnerLimit: null,
    coreSubjects: [...CORE_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [...PREMIUM_ONLY_SUBJECT_IDS],
    includedTutors: tutorsForSubjects(CORE_SUBJECT_IDS),
    weeklyInstructionMinutes: 60,
    usagePooling: "all_included_subjects",
    // Free: only the one primary parent. No caregiver / parent-invited
    // teacher / parent-invited therapist seats.
    collaborationLimits: { parent: 1, caregiver: 0, therapist: 0, teacher: 0 },
    selfServeCheckout: false,
    active: true,
  },
  pro: {
    id: "pro",
    version: US_FAMILY_OFFER_2026_08,
    displayName: "Aivo Pro",
    audience: "consumer",
    currency: "USD",
    amountCents: 3999,
    billingInterval: "month",
    pricingModel: "per_learner",
    trialDays: 14,
    requiresPaymentMethodForTrial: false,
    learnerLimit: null,
    coreSubjects: [...CORE_SUBJECT_IDS],
    selectableSubjectLimit: 2,
    selectableSubjects: [...PRO_SELECTABLE_SUBJECT_IDS],
    premiumOnlySubjects: [...PREMIUM_ONLY_SUBJECT_IDS],
    // Base tutors; selected additional subjects unlock their tutors per learner.
    includedTutors: tutorsForSubjects(CORE_SUBJECT_IDS),
    weeklyInstructionMinutes: null,
    usagePooling: null,
    // Pro: one primary parent (no second guardian), one caregiver, one
    // parent-invited therapist, one parent-invited teacher.
    collaborationLimits: { parent: 1, caregiver: 1, therapist: 1, teacher: 1 },
    selfServeCheckout: true,
    active: true,
  },
  premium: {
    id: "premium",
    version: US_FAMILY_OFFER_2026_08,
    displayName: "Aivo Premium",
    audience: "consumer",
    currency: "USD",
    amountCents: 5999,
    billingInterval: "month",
    pricingModel: "per_learner",
    trialDays: 14,
    requiresPaymentMethodForTrial: false,
    learnerLimit: null,
    coreSubjects: [...ALL_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [],
    includedTutors: [...ALL_TUTOR_KEYS],
    weeklyInstructionMinutes: null,
    usagePooling: null,
    // Premium: primary parent + one additional parent/guardian, and two
    // each of caregivers, parent-invited therapists, parent-invited teachers.
    collaborationLimits: { parent: 2, caregiver: 2, therapist: 2, teacher: 2 },
    selfServeCheckout: true,
    active: true,
  },
  enterprise: {
    id: "enterprise",
    version: US_FAMILY_OFFER_2026_08,
    displayName: "Aivo Enterprise",
    audience: "enterprise",
    currency: null,
    amountCents: null,
    billingInterval: null,
    pricingModel: "contract",
    trialDays: 0,
    requiresPaymentMethodForTrial: false,
    learnerLimit: null,
    // Default contract is all-access; a specific contract may narrow this
    // (see enterprise contract entitlements).
    coreSubjects: [...ALL_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [],
    includedTutors: [...ALL_TUTOR_KEYS],
    weeklyInstructionMinutes: null,
    usagePooling: null,
    // Enterprise: every collaboration limit is contract-resolved. `null`
    // here means "read from the provisioned contract", NOT unlimited — the
    // resolver fails safe (deny) when no contract limit is supplied so a
    // missing provisioning value never silently grants unlimited seats.
    collaborationLimits: { parent: null, caregiver: null, therapist: null, teacher: null },
    selfServeCheckout: false,
    active: true,
  },
};

export const PLAN_CATALOG = {
  free: {
    ...HISTORICAL_PLAN_CATALOG.free,
    version: PLAN_CATALOG_VERSION,
    homeworkHelperMinutesPerMonth: 0,
    iepProgressReportCadence: "none",
    iepReportRecommendations: false,
    regularInstructionAfterAssessment: true,
    collaborationLimits: { parent: 2, caregiver: 0, therapist: 0, teacher: 0 },
  },
  pro: {
    ...HISTORICAL_PLAN_CATALOG.pro,
    version: PLAN_CATALOG_VERSION,
    amountCents: 11900,
    homeworkHelperMinutesPerMonth: 120,
    iepProgressReportCadence: "monthly",
    iepReportRecommendations: true,
    regularInstructionAfterAssessment: false,
    // Preserve the prior null (unlimited) value, pending product confirmation.
    weeklyInstructionMinutes: HISTORICAL_PLAN_CATALOG.pro.weeklyInstructionMinutes,
    weeklyInstructionPendingConfirmation: true,
    collaborationLimits: { parent: 2, caregiver: 1, therapist: 0, teacher: 0 },
  },
  premium: {
    ...HISTORICAL_PLAN_CATALOG.premium,
    version: PLAN_CATALOG_VERSION,
    amountCents: 14999,
    homeworkHelperMinutesPerMonth: null,
    iepProgressReportCadence: "weekly",
    iepReportRecommendations: true,
    regularInstructionAfterAssessment: false,
    collaborationLimits: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 },
  },
  enterprise: { ...HISTORICAL_PLAN_CATALOG.enterprise, version: PLAN_CATALOG_VERSION },
} satisfies Record<PlanId, PlanDefinition>;

export const PLAN_CATALOG_HISTORY: Record<OfferVersion, Record<PlanId, PlanDefinition>> = {
  [US_FAMILY_OFFER_2026_08]: HISTORICAL_PLAN_CATALOG,
  [US_FAMILY_OFFER_2026_11]: PLAN_CATALOG,
};

export function getPlanDefinitionForVersion(id: PlanId, version: string): PlanDefinition {
  if (!Object.hasOwn(PLAN_CATALOG_HISTORY, version)) {
    throw new Error(`Unknown plan offer version: ${version}`);
  }
  return PLAN_CATALOG_HISTORY[version as OfferVersion][id];
}

export const ALL_PLAN_IDS: readonly PlanId[] = ["free", "pro", "premium", "enterprise"];

/**
 * Canonical consumer collaboration limits, in ONE place. Parent web,
 * parent mobile, family-svc, billing-svc, invitation routes, marketing,
 * Help Center, and email templates must all read these (or
 * `getPlanCollaborationLimit`) rather than re-declaring role caps.
 *
 * Enterprise is intentionally absent — its limits are resolved per active
 * provisioned contract (see `EnterpriseCollaborationLimits`).
 */
export const PLAN_COLLABORATION_LIMITS: Record<
  Exclude<PlanId, "enterprise">,
  PlanCollaborationLimits
> = {
  free: PLAN_CATALOG.free.collaborationLimits,
  pro: PLAN_CATALOG.pro.collaborationLimits,
  premium: PLAN_CATALOG.premium.collaborationLimits,
};

/**
 * The catalog seat limit for a (plan, role). Returns `null` for Enterprise
 * (contract-resolved) and for any plan that genuinely models the role as
 * unlimited. A `0` means the role is structurally excluded by the plan.
 */
export function getPlanCollaborationLimit(
  planId: PlanId,
  role: CollaborationRole,
  version: string = PLAN_CATALOG_VERSION,
): number | null {
  return getPlanDefinitionForVersion(planId, version).collaborationLimits[role];
}

export function isPlanId(value: string): value is PlanId {
  return value === "free" || value === "pro" || value === "premium" || value === "enterprise";
}

const LEGACY_PLAN_IDS: ReadonlySet<string> = new Set(["family", "single", "district", "school"]);

export function isLegacyPlanId(value: string): value is LegacyPlanId {
  return LEGACY_PLAN_IDS.has(value);
}

export function isStoredPlanId(value: string): value is StoredPlanId {
  return isPlanId(value) || isLegacyPlanId(value);
}

export function getPlanDefinition(id: PlanId): PlanDefinition {
  return PLAN_CATALOG[id];
}

/** Plans with a self-serve Stripe checkout (Pro and Premium). */
export type SelfServePlanId = Extract<PlanId, "pro" | "premium">;

/** Self-serve Stripe-purchasable plans. */
export function isSelfServePlan(id: PlanId): id is SelfServePlanId {
  return PLAN_CATALOG[id].selfServeCheckout;
}

/**
 * Display price string sourced from the catalog. Never assemble a price
 * string from a hardcoded number elsewhere.
 */
export function getDisplayPrice(id: PlanId): string {
  const p = PLAN_CATALOG[id];
  if (p.pricingModel === "contract") return "Contact sales";
  if (p.amountCents === 0) return "$0";
  const dollars = (p.amountCents! / 100).toFixed(2);
  return `$${dollars}/learner/month`;
}

export interface NormalizedPlan {
  planId: PlanId;
  /** True when a legacy stored value was mapped to a canonical plan. */
  grandfathered: boolean;
  sponsorshipType: SponsorshipType;
}

/**
 * Map a stored `subscriptions.plan` value to a canonical plan.
 *
 * Grandfathering policy (ADR — existing-customer migration):
 *   - legacy `family` / `single` paid customers → **premium-equivalent
 *     all-access** so the tier collapse never silently removes tutors from
 *     a paying learner. They keep their existing Stripe price until an
 *     approved migration.
 *   - legacy `district` / `school` → enterprise.
 *   - unknown / blank stored value → premium-equivalent all-access (never
 *     lock out an existing payer on a typo).
 *
 * A learner with NO subscription row is on Free; callers pass `null`/`""`
 * only for stored paid rows, so the unknown→premium fallback is safe.
 */
export function normalizeStoredPlan(raw: string | null | undefined): NormalizedPlan {
  const value = (raw ?? "").trim().toLowerCase();
  switch (value) {
    case "free":
      return { planId: "free", grandfathered: false, sponsorshipType: "free" };
    case "pro":
      return { planId: "pro", grandfathered: false, sponsorshipType: "consumer" };
    case "premium":
      return { planId: "premium", grandfathered: false, sponsorshipType: "consumer" };
    case "enterprise":
      return { planId: "enterprise", grandfathered: false, sponsorshipType: "enterprise" };
    case "district":
    case "school":
      return { planId: "enterprise", grandfathered: true, sponsorshipType: "enterprise" };
    case "family":
    case "single":
      return { planId: "premium", grandfathered: true, sponsorshipType: "consumer" };
    default:
      return { planId: "premium", grandfathered: true, sponsorshipType: "consumer" };
  }
}
