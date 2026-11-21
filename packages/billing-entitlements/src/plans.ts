/**
 * Canonical, versioned plan catalog.
 *
 * Replaces the legacy two-tier (`family` / `enterprise`, both all-access)
 * model with the four canonical plans. Prices shown to customers MUST come
 * from this catalog (and the verified Stripe Price); never hardcode
 * `$39.99` / `$59.99` independently in marketing, web, mobile, email, or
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
 * Legacy catalog version retained for grandfathered historical subscriptions.
 * Historical assignments stamped with this version MUST continue resolving
 * their contracted price, care-team seats, and entitlements until an explicit
 * voluntary plan change occurs.
 */
export const LEGACY_PLAN_CATALOG_VERSION = "2026-08-15.1" as const;

/**
 * Active catalog version for new family purchases and voluntary plan switches.
 * Stamped onto every `learner_plan_assignments` and `billing_price_snapshots`
 * row so historical and new offers coexist safely.
 */
export const PLAN_CATALOG_VERSION = "2026-11-20.1" as const;

export type KnownPlanCatalogVersion =
  | typeof LEGACY_PLAN_CATALOG_VERSION
  | typeof PLAN_CATALOG_VERSION;

export const KNOWN_PLAN_CATALOG_VERSIONS: readonly KnownPlanCatalogVersion[] = [
  LEGACY_PLAN_CATALOG_VERSION,
  PLAN_CATALOG_VERSION,
];

/**
 * Discriminated Homework Helper allowance semantics. Separate from regular
 * instruction (`weeklyInstructionMinutes`) so Pro's 120 active minutes/month
 * Homework Helper quota never blocks regular subject lessons.
 */
export type HomeworkAllowanceKind =
  | "monthly_active_minutes"
  | "unlimited"
  | "unavailable"
  | "unknown"
  | "contract";

export type HomeworkSubjectScope =
  | "core_subjects"
  | "plan_included_subjects"
  | "all_available_subjects"
  | "contract";

export interface PlanHomeworkAllowance {
  kind: HomeworkAllowanceKind;
  /** Active engaged minutes per subscription month (`null` = unlimited or contract). */
  activeMinutesPerMonth: number | null;
  /** Period reset anchor (`subscription_month` = provider calendar-month anchor). */
  anchor: "subscription_month" | null;
  /** Overlapping active sessions across devices for one learner count once. */
  overlapPolicy: "deduplicate_per_learner";
  /** Unfinished work is always saved when the monthly allowance is reached. */
  preservesUnfinishedWork: true;
  /** Subjects eligible for Homework Helper under this plan. */
  subjectScope: HomeworkSubjectScope;
}

/**
 * Discriminated parent IEP progress report + recommendations bundle cadence.
 * Explicitly distinct from school/district IDEA report-card schedules: family
 * reports supplement an official school IEP and never trigger a school release,
 * amendment, or signature.
 */
export type IepReportCadenceKind =
  | "monthly"
  | "weekly"
  | "unavailable"
  | "unknown"
  | "contract";

export interface PlanIepReportCadence {
  kind: IepReportCadenceKind;
  /** Whether the scheduled parent bundle includes recommendations alongside progress evidence. */
  bundleIncludesRecommendations: boolean;
  /** Delivery anchor (`subscription_month` for Pro; `seven_day_period` for Premium). */
  deliveryAnchor: "subscription_month" | "seven_day_period" | null;
  /** Weekly plans deliver a fifth bundle when five weekly due dates fall in a calendar month. */
  allowsFifthDeliveryInCalendarMonth: boolean;
  /** Always true for consumer family reports: never replaces or amends an official school IEP. */
  supplementsOfficialIep: true;
}

export type IncludedFamilyFeatureScope =
  | "free_core"
  | "pro_legacy_2026_08"
  | "premium_legacy_2026_08"
  | "pro_released_family_features"
  | "all_released_family_learning_features"
  | "enterprise_contract";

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
  /** How the weekly allowance is pooled. */
  usagePooling: "all_included_subjects" | "per_subject" | null;
  /**
   * Per-learner care-team seat limits (parents, caregivers, therapists,
   * parent-invited teachers). For Enterprise every value is `null` —
   * "resolve from the provisioned contract", never unlimited.
   */
  collaborationLimits: PlanCollaborationLimits;
  /** Roles whose included family seat is explicitly optional (e.g. teacher on Premium). */
  optionalCollaborationRoles: readonly CollaborationRole[];
  /** Separate AI Homework Helper allowance (distinct from regular instruction). */
  homeworkAllowance: PlanHomeworkAllowance;
  /** Automated parent-facing IEP progress report + recommendations bundle cadence. */
  iepReportCadence: PlanIepReportCadence;
  /** Scoped description of released family learning features included in the offer. */
  includedFamilyFeatureScope: IncludedFamilyFeatureScope;
  /** Explicit flag indicating whether the separate Focus add-on is bundled. */
  focusIncluded: boolean;
  selfServeCheckout: boolean;
  active: boolean;
}

function tutorsForSubjects(subjects: readonly SubjectId[]): TutorKey[] {
  const out = new Set<TutorKey>();
  for (const s of subjects) out.add(getTutorKeyForSubject(s));
  return Array.from(out);
}

/**
 * Legacy 2026-08-15.1 catalog retained intact so historical subscribers keep
 * their contracted price ($39.99 Pro / $59.99 Premium), care-team seat caps
 * (including Pro's 1 therapist/1 teacher and Premium's 2 teachers/2 therapists),
 * and homework access until an explicit voluntary switch.
 */
const PLAN_CATALOG_2026_08_15: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    version: LEGACY_PLAN_CATALOG_VERSION,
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
    collaborationLimits: { parent: 1, caregiver: 0, therapist: 0, teacher: 0 },
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "unavailable",
      activeMinutesPerMonth: 0,
      anchor: null,
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "core_subjects",
    },
    iepReportCadence: {
      kind: "unavailable",
      bundleIncludesRecommendations: false,
      deliveryAnchor: null,
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "free_core",
    focusIncluded: false,
    selfServeCheckout: false,
    active: true,
  },
  pro: {
    id: "pro",
    version: LEGACY_PLAN_CATALOG_VERSION,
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
    includedTutors: tutorsForSubjects(CORE_SUBJECT_IDS),
    weeklyInstructionMinutes: null,
    usagePooling: null,
    collaborationLimits: { parent: 1, caregiver: 1, therapist: 1, teacher: 1 },
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "unlimited",
      activeMinutesPerMonth: null,
      anchor: "subscription_month",
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "plan_included_subjects",
    },
    iepReportCadence: {
      kind: "unavailable",
      bundleIncludesRecommendations: false,
      deliveryAnchor: null,
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "pro_legacy_2026_08",
    focusIncluded: false,
    selfServeCheckout: true,
    active: false,
  },
  premium: {
    id: "premium",
    version: LEGACY_PLAN_CATALOG_VERSION,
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
    collaborationLimits: { parent: 2, caregiver: 2, therapist: 2, teacher: 2 },
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "unlimited",
      activeMinutesPerMonth: null,
      anchor: "subscription_month",
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "all_available_subjects",
    },
    iepReportCadence: {
      kind: "unavailable",
      bundleIncludesRecommendations: false,
      deliveryAnchor: null,
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "premium_legacy_2026_08",
    focusIncluded: false,
    selfServeCheckout: true,
    active: false,
  },
  enterprise: {
    id: "enterprise",
    version: LEGACY_PLAN_CATALOG_VERSION,
    displayName: "Aivo Enterprise",
    audience: "enterprise",
    currency: null,
    amountCents: null,
    billingInterval: null,
    pricingModel: "contract",
    trialDays: 0,
    requiresPaymentMethodForTrial: false,
    learnerLimit: null,
    coreSubjects: [...ALL_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [],
    includedTutors: [...ALL_TUTOR_KEYS],
    weeklyInstructionMinutes: null,
    usagePooling: null,
    collaborationLimits: { parent: null, caregiver: null, therapist: null, teacher: null },
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "contract",
      activeMinutesPerMonth: null,
      anchor: null,
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "contract",
    },
    iepReportCadence: {
      kind: "contract",
      bundleIncludesRecommendations: true,
      deliveryAnchor: null,
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "enterprise_contract",
    focusIncluded: false,
    selfServeCheckout: false,
    active: true,
  },
};

/**
 * Active 2026-11-20.1 family offer:
 *   - Aivo Pro: $119.00/learner/mo (11900 cents), 2 parents (incl. primary),
 *     1 caregiver, 0 therapist/teacher family seats, 120 active min/month
 *     AI Homework Helper, monthly IEP progress report + recommendations,
 *     unlimited regular instruction in core + 2 selected subjects.
 *   - Aivo Premium: $149.99/learner/mo (14999 cents), 2 parents (incl. primary),
 *     3 caregivers total, 1 therapist, 1 optional teacher, unlimited AI
 *     Homework Helper, weekly IEP progress report + recommendations (including
 *     a 5th delivery when due), unlimited released family learning features.
 */
const PLAN_CATALOG_2026_11_20: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    version: PLAN_CATALOG_VERSION,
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
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "unavailable",
      activeMinutesPerMonth: 0,
      anchor: null,
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "core_subjects",
    },
    iepReportCadence: {
      kind: "unavailable",
      bundleIncludesRecommendations: false,
      deliveryAnchor: null,
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "free_core",
    focusIncluded: false,
    selfServeCheckout: false,
    active: true,
  },
  pro: {
    id: "pro",
    version: PLAN_CATALOG_VERSION,
    displayName: "Aivo Pro",
    audience: "consumer",
    currency: "USD",
    amountCents: 11900,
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
    // Pro (2026-11-20.1): 2 parents (including primary), 1 caregiver,
    // 0 family-invited therapists, 0 family-invited teachers.
    collaborationLimits: { parent: 2, caregiver: 1, therapist: 0, teacher: 0 },
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "monthly_active_minutes",
      activeMinutesPerMonth: 120,
      anchor: "subscription_month",
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "plan_included_subjects",
    },
    iepReportCadence: {
      kind: "monthly",
      bundleIncludesRecommendations: true,
      deliveryAnchor: "subscription_month",
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "pro_released_family_features",
    focusIncluded: false,
    selfServeCheckout: true,
    active: true,
  },
  premium: {
    id: "premium",
    version: PLAN_CATALOG_VERSION,
    displayName: "Aivo Premium",
    audience: "consumer",
    currency: "USD",
    amountCents: 14999,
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
    // Premium (2026-11-20.1): 2 parents (including primary), 3 caregivers total,
    // 1 family-invited therapist, 1 optional family-invited teacher.
    collaborationLimits: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 },
    optionalCollaborationRoles: ["teacher"],
    homeworkAllowance: {
      kind: "unlimited",
      activeMinutesPerMonth: null,
      anchor: "subscription_month",
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "all_available_subjects",
    },
    iepReportCadence: {
      kind: "weekly",
      bundleIncludesRecommendations: true,
      deliveryAnchor: "seven_day_period",
      allowsFifthDeliveryInCalendarMonth: true,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "all_released_family_learning_features",
    focusIncluded: false,
    selfServeCheckout: true,
    active: true,
  },
  enterprise: {
    id: "enterprise",
    version: PLAN_CATALOG_VERSION,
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
    optionalCollaborationRoles: [],
    homeworkAllowance: {
      kind: "contract",
      activeMinutesPerMonth: null,
      anchor: null,
      overlapPolicy: "deduplicate_per_learner",
      preservesUnfinishedWork: true,
      subjectScope: "contract",
    },
    iepReportCadence: {
      kind: "contract",
      bundleIncludesRecommendations: true,
      deliveryAnchor: null,
      allowsFifthDeliveryInCalendarMonth: false,
      supplementsOfficialIep: true,
    },
    includedFamilyFeatureScope: "enterprise_contract",
    focusIncluded: false,
    selfServeCheckout: false,
    active: true,
  },
};

/**
 * Versioned plan catalog registry. Every historical version ever sold MUST
 * remain here so stored `plan_version` values resolve their exact contracted
 * price, collaboration caps, homework allowance, and report cadence.
 */
export const PLAN_CATALOG_VERSIONS: Readonly<
  Record<KnownPlanCatalogVersion, Readonly<Record<PlanId, PlanDefinition>>>
> = {
  [LEGACY_PLAN_CATALOG_VERSION]: PLAN_CATALOG_2026_08_15,
  [PLAN_CATALOG_VERSION]: PLAN_CATALOG_2026_11_20,
};

/** Active new-customer plan catalog. */
export const PLAN_CATALOG: Record<PlanId, PlanDefinition> = PLAN_CATALOG_2026_11_20;

export const ALL_PLAN_IDS: readonly PlanId[] = ["free", "pro", "premium", "enterprise"];

export function isKnownPlanCatalogVersion(
  version: string | null | undefined,
): version is KnownPlanCatalogVersion {
  if (!version) return false;
  return Object.prototype.hasOwnProperty.call(PLAN_CATALOG_VERSIONS, version);
}

export function isLegacyPlanVersion(version: string | null | undefined): boolean {
  return Boolean(version && isKnownPlanCatalogVersion(version) && version !== PLAN_CATALOG_VERSION);
}

/**
 * Resolve a catalog map for a specific `planVersion`. Returns `null` when
 * `planVersion` is supplied but unrecognized so strict checkout/quote paths
 * can reject unknown or stale offer versions.
 */
export function getPlanCatalogForVersion(
  planVersion?: string | null,
): Readonly<Record<PlanId, PlanDefinition>> | null {
  if (!planVersion) return PLAN_CATALOG;
  if (!isKnownPlanCatalogVersion(planVersion)) return null;
  return PLAN_CATALOG_VERSIONS[planVersion];
}

/**
 * Canonical consumer collaboration limits for the active offer, in ONE place.
 * Callers resolving historical learner assignments MUST pass `planVersion` to
 * `getPlanCollaborationLimit(planId, role, planVersion)`.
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
 * The catalog seat limit for a `(planId, role, planVersion?)`. Returns `null`
 * for Enterprise (contract-resolved) and for any plan that genuinely models
 * the role as unlimited. A `0` means the role is structurally excluded by the
 * plan version.
 */
export function getPlanCollaborationLimit(
  planId: PlanId,
  role: CollaborationRole,
  planVersion?: string | null,
): number | null {
  return getPlanDefinition(planId, planVersion).collaborationLimits[role];
}

export function getPlanHomeworkAllowance(
  planId: PlanId,
  planVersion?: string | null,
): PlanHomeworkAllowance {
  return getPlanDefinition(planId, planVersion).homeworkAllowance;
}

export function getPlanIepReportCadence(
  planId: PlanId,
  planVersion?: string | null,
): PlanIepReportCadence {
  return getPlanDefinition(planId, planVersion).iepReportCadence;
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

/**
 * Resolve a plan definition for `id` and optional `planVersion`. When a known
 * historical `planVersion` is provided, returns that version's exact
 * definition so existing subscribers keep their contracted economics and
 * entitlements. Unknown versions fall back to the active catalog (call
 * `getPlanDefinitionStrict` when rejecting stale/unknown offers).
 */
export function getPlanDefinition(
  id: PlanId,
  planVersion?: string | null,
): PlanDefinition {
  const catalog = getPlanCatalogForVersion(planVersion);
  return (catalog ?? PLAN_CATALOG)[id];
}

/**
 * Strict version-checked lookup returning `null` if `planVersion` is unknown.
 */
export function getPlanDefinitionStrict(
  id: PlanId,
  planVersion?: string | null,
): PlanDefinition | null {
  const catalog = getPlanCatalogForVersion(planVersion);
  return catalog ? catalog[id] : null;
}

/** Plans with a self-serve Stripe checkout (Pro and Premium). */
export type SelfServePlanId = Extract<PlanId, "pro" | "premium">;

/** Self-serve Stripe-purchasable plans. */
export function isSelfServePlan(id: PlanId): id is SelfServePlanId {
  return PLAN_CATALOG[id].selfServeCheckout;
}

/**
 * Display price string sourced from the catalog (optionally version-scoped).
 * Never assemble a price string from a hardcoded number elsewhere.
 */
export function getDisplayPrice(id: PlanId, planVersion?: string | null): string {
  const p = getPlanDefinition(id, planVersion);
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
