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
 * Catalog version. Bump when plan economics or inclusions change; the
 * value is stamped onto every `learner_plan_assignments` row so historical
 * assignments remain interpretable after a catalog change.
 */
export const PLAN_CATALOG_VERSION = "2026-06-25.1";

export interface PlanDefinition {
  id: PlanId;
  version: string;
  displayName: string;
  audience: "consumer" | "enterprise";
  currency: "USD" | null;
  amountCents: number | null;
  billingInterval: "month" | null;
  pricingModel: "per_learner" | "contract";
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
  selfServeCheckout: boolean;
  active: boolean;
}

function tutorsForSubjects(subjects: readonly SubjectId[]): TutorKey[] {
  const out = new Set<TutorKey>();
  for (const s of subjects) out.add(getTutorKeyForSubject(s));
  return Array.from(out);
}

export const PLAN_CATALOG: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    version: PLAN_CATALOG_VERSION,
    displayName: "AIVO Free",
    audience: "consumer",
    currency: "USD",
    amountCents: 0,
    billingInterval: null,
    pricingModel: "per_learner",
    coreSubjects: [...CORE_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [...PREMIUM_ONLY_SUBJECT_IDS],
    includedTutors: tutorsForSubjects(CORE_SUBJECT_IDS),
    weeklyInstructionMinutes: 60,
    usagePooling: "all_included_subjects",
    selfServeCheckout: false,
    active: true,
  },
  pro: {
    id: "pro",
    version: PLAN_CATALOG_VERSION,
    displayName: "AIVO Pro",
    audience: "consumer",
    currency: "USD",
    amountCents: 3999,
    billingInterval: "month",
    pricingModel: "per_learner",
    coreSubjects: [...CORE_SUBJECT_IDS],
    selectableSubjectLimit: 2,
    selectableSubjects: [...PRO_SELECTABLE_SUBJECT_IDS],
    premiumOnlySubjects: [...PREMIUM_ONLY_SUBJECT_IDS],
    // Base tutors; selected additional subjects unlock their tutors per learner.
    includedTutors: tutorsForSubjects(CORE_SUBJECT_IDS),
    weeklyInstructionMinutes: null,
    usagePooling: null,
    selfServeCheckout: true,
    active: true,
  },
  premium: {
    id: "premium",
    version: PLAN_CATALOG_VERSION,
    displayName: "AIVO Premium",
    audience: "consumer",
    currency: "USD",
    amountCents: 5999,
    billingInterval: "month",
    pricingModel: "per_learner",
    coreSubjects: [...ALL_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [],
    includedTutors: [...ALL_TUTOR_KEYS],
    weeklyInstructionMinutes: null,
    usagePooling: null,
    selfServeCheckout: true,
    active: true,
  },
  enterprise: {
    id: "enterprise",
    version: PLAN_CATALOG_VERSION,
    displayName: "AIVO Enterprise",
    audience: "enterprise",
    currency: null,
    amountCents: null,
    billingInterval: null,
    pricingModel: "contract",
    // Default contract is all-access; a specific contract may narrow this
    // (see enterprise contract entitlements).
    coreSubjects: [...ALL_SUBJECT_IDS],
    selectableSubjectLimit: 0,
    selectableSubjects: [],
    premiumOnlySubjects: [],
    includedTutors: [...ALL_TUTOR_KEYS],
    weeklyInstructionMinutes: null,
    usagePooling: null,
    selfServeCheckout: false,
    active: true,
  },
};

export const ALL_PLAN_IDS: readonly PlanId[] = ["free", "pro", "premium", "enterprise"];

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
