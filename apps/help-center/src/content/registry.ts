/**
 * Canonical product registry snapshot — the ONLY place in the help center that
 * states plan and tutor facts. Help articles MUST read from here; they must not
 * hardcode plan or tutor data inline (enforced by the integrity gate).
 *
 * Plans (approved product policy — see docs/help-center-audit.md): four
 * customer-facing tiers — **Free, Aivo Pro, Aivo Premium, Aivo Enterprise**.
 * Eligible households can try **Aivo Pro or Aivo Premium free for 30 days**
 * for one learner with **no card required** (PLAN_CATALOG v2026-11-22.1);
 * the family trial does not auto-renew and returns the learner to Free after
 * 30 days unless the family chooses a separate paid subscription. Provider
 * checkout subscriptions themselves have `trialDays = 0`. Free never needs a
 * card. Tutor access scales by tier: Free and Pro include a subset;
 * Premium and Enterprise include all 14 tutors.
 *
 * Prices, trial policy, weekly minutes, and tutor counts are snapshotted here
 * and pinned to the canonical catalog (@aivo/billing-entitlements
 * PLAN_CATALOG — which now encodes this same 4-tier free/pro/premium/enterprise
 * model) by the drift gate, so a stale number fails CI instead of shipping.
 *
 * Add-ons (approved product policy): independent per-learner subscriptions
 * layered on a base plan — today only **Aivo Focus**. Add-ons are NOT plans:
 * they never appear as a tier, never change learning content, and cancel
 * independently of the base plan. Their facts are snapshotted in
 * ADDON_REGISTRY below and pinned to @aivo/billing-entitlements ADDON_CATALOG
 * by the same drift gate.
 *
 * Validated by drift gates (src/content/__tests__/registry.drift.test.ts):
 *   • Tutor display data → @aivo/brand TUTORS (names/domains/emoji)
 *   • Plan ids, prices, trialDays, familyTrialDays, trialCardRequired, weekly
 *     minutes, and tutor counts → @aivo/billing-entitlements PLAN_CATALOG &
 *     FAMILY_TRIAL (direct equality)
 *   • Add-on ids, prices, trial, eligibility → @aivo/billing-entitlements
 *     ADDON_CATALOG (direct equality)
 */

export type PlanId = "free" | "pro" | "premium" | "enterprise";

/** How much of the tutor catalogue a tier unlocks. */
export type TutorAccess = "limited" | "selected" | "all";

export interface PlanFacts {
  id: PlanId;
  name: string;
  /** Audience-facing price label — pinned to PLAN_CATALOG by the drift gate. */
  priceLabel: string;
  /** Catalog price in cents per learner/month (0 = free, null = contract pricing). */
  priceCents: number | null;
  /** Marketing tagline. */
  tagline: string;
  /** Self-serve signup available? Enterprise is contact-sales only. */
  selfServe: boolean;
  /** Payment-provider introductory trial in days (0 under 2026-11-22.1; family trial is separate). */
  trialDays: number;
  /** Opt-in non-renewing family trial length in days (30 for Pro/Premium; 0 for Free/Enterprise). */
  familyTrialDays: number;
  /**
   * Does the trial require a payment method up front? Approved policy: NO —
   * the 30-day family trial requires no card and never auto-renews. Free never needs one.
   */
  trialCardRequired: boolean;
  /** Tutor access for this tier. */
  tutorAccess: TutorAccess;
  /** True only for tiers that include all 14 tutors (Premium, Enterprise). */
  includesAllTutors: boolean;
  /** Tutors structurally included by the tier (before per-learner selection). */
  includedTutorCount: number;
  /** True for tiers with a weekly usage cap (Free). */
  weeklyUsageLimited: boolean;
  /** Pooled weekly instructional minutes; null = unlimited (or contract-defined). */
  weeklyInstructionMinutes: number | null;
  features: string[];
}

export const PLAN_REGISTRY: readonly PlanFacts[] = [
  {
    id: "free",
    name: "Aivo Free",
    priceLabel: "Free",
    priceCents: 0,
    tagline: "Start learning at no cost, with a weekly usage allowance.",
    selfServe: true,
    trialDays: 0,
    familyTrialDays: 0,
    trialCardRequired: false,
    tutorAccess: "limited",
    includesAllTutors: false,
    includedTutorCount: 2,
    weeklyUsageLimited: true,
    weeklyInstructionMinutes: 60,
    features: [
      "Free to start — no credit card, ever",
      "A weekly usage allowance (60 pooled minutes)",
      "2 tutors: Sage (Reading & Writing) and Nova (Math)",
      "The personalized Virtual Brain",
      "Upgrade anytime for more access",
    ],
  },
  {
    id: "pro",
    name: "Aivo Pro",
    priceLabel: "$119/learner/month",
    priceCents: 11900,
    tagline: "Core plus 2 selected additional subjects, 120 active min/mo AI Homework Helper, and monthly IEP progress reports.",
    selfServe: true,
    trialDays: 0,
    familyTrialDays: 30,
    trialCardRequired: false,
    tutorAccess: "selected",
    includesAllTutors: false,
    includedTutorCount: 2,
    weeklyUsageLimited: false,
    weeklyInstructionMinutes: null,
    features: [
      "Optional 30-day family trial (one learner per eligible household; no card required; does not auto-renew)",
      "Unlimited regular instruction in core Reading, Writing, and Math",
      "Choose 2 additional subjects (Pro additional-subject selection)",
      "AI Homework Helper: 120 active engaged minutes per subscription month",
      "Monthly parent IEP progress report + recommendations",
      "2 parent accounts (including primary) + 1 additional caregiver seat",
      "Aivo Focus add-on sold separately",
    ],
  },
  {
    id: "premium",
    name: "Aivo Premium",
    priceLabel: "$149.99/learner/month",
    priceCents: 14999,
    tagline: "Unlimited AI Homework Helper, all 14 tutors and released family features, weekly IEP reports, and full care-team seats.",
    selfServe: true,
    trialDays: 0,
    familyTrialDays: 30,
    trialCardRequired: false,
    tutorAccess: "all",
    includesAllTutors: true,
    includedTutorCount: 14,
    weeklyUsageLimited: false,
    weeklyInstructionMinutes: null,
    features: [
      "Optional 30-day family trial (one learner per eligible household; no card required; does not auto-renew)",
      "Unlimited AI Homework Helper",
      "All 14 AI tutors and all released family learning features unlocked",
      "Weekly parent IEP progress report + recommendations",
      "2 parent accounts + 3 additional caregivers + 1 therapist + 1 optional teacher seat",
      "Aivo Focus add-on sold separately",
    ],
  },
  {
    id: "enterprise",
    name: "Aivo Enterprise",
    priceLabel: "Contact Sales",
    priceCents: null,
    tagline: "For schools and districts — sponsored seats, billed by contract.",
    selfServe: false,
    trialDays: 0,
    familyTrialDays: 0,
    trialCardRequired: false,
    tutorAccess: "all",
    includesAllTutors: true,
    includedTutorCount: 14,
    weeklyUsageLimited: false,
    weeklyInstructionMinutes: null,
    features: [
      "Schools sponsor learners (Enterprise sponsorship)",
      "All 14 AI tutors included",
      "Schools invite parents and provision learner accounts",
      "Admin dashboard, rostering, SSO/SCIM",
      "IEP tracking and reporting",
      "Research access, priority support, dedicated onboarding",
    ],
  },
] as const;

export const ALL_PLAN_IDS: readonly PlanId[] = PLAN_REGISTRY.map((p) => p.id);

export function getPlan(id: PlanId): PlanFacts {
  const plan = PLAN_REGISTRY.find((p) => p.id === id);
  if (!plan) throw new Error(`Unknown plan: ${id}`);
  return plan;
}

/** Tiers that include the full tutor catalogue. */
export const ALL_TUTOR_PLAN_IDS: readonly PlanId[] = PLAN_REGISTRY.filter((p) => p.includesAllTutors).map((p) => p.id);

/* --------------------------------- Add-ons -------------------------------- */

export type AddOnId = "focus";

/**
 * Facts snapshot for an independent per-learner add-on. Pinned to
 * @aivo/billing-entitlements ADDON_CATALOG by the drift gate — an add-on is
 * never a plan and never changes learning content.
 */
export interface AddOnFacts {
  id: AddOnId;
  name: string;
  /** Audience-facing price label — pinned to ADDON_CATALOG by the drift gate. */
  priceLabel: string;
  /** Catalog price in cents per learner/month. */
  priceCents: number;
  /** Marketing tagline. */
  tagline: string;
  /** Self-serve purchase available? */
  selfServe: boolean;
  /** Trial in days (0 = none — Focus has no trial). */
  trialDays: number;
  /** Base plans a family may combine the add-on with (Enterprise = contract). */
  eligibleBasePlans: readonly PlanId[];
  /** May enterprise contracts include the add-on (contract-resolved)? */
  enterpriseContractEligible: boolean;
  /** Structural guarantee: an add-on never changes learning content. */
  changesLearningContent: false;
  features: string[];
}

export const ADDON_REGISTRY: readonly AddOnFacts[] = [
  {
    id: "focus",
    name: "Aivo Focus",
    priceLabel: "$9.99/learner/month",
    priceCents: 999,
    tagline: "Distraction-free Aivo learning — an optional per-learner add-on.",
    selfServe: true,
    trialDays: 0,
    eligibleBasePlans: ["free", "pro", "premium"],
    enterpriseContractEligible: true,
    changesLearningContent: false,
    features: [
      "Keeps Aivo lessons, homework, and quizzes front and center during a Focus session",
      "Works with Free, Pro, and Premium — the base plan is unchanged",
      "One subscription covers the learner's linked personal devices",
      "Included on the Aivo Pad at no extra charge",
      "No free trial — starts right away; cancel anytime, independently of the base plan",
    ],
  },
] as const;

export const ALL_ADDON_IDS: readonly AddOnId[] = ADDON_REGISTRY.map((a) => a.id);

export function getAddOn(id: AddOnId): AddOnFacts {
  const addOn = ADDON_REGISTRY.find((a) => a.id === id);
  if (!addOn) throw new Error(`Unknown add-on: ${id}`);
  return addOn;
}

/* --------------------------------- Tutors --------------------------------- */

export type TutorKey =
  | "nova" | "sage" | "spark" | "chrono" | "pixel" | "echo" | "harmony"
  | "atlas" | "cadence" | "vigor" | "lingua" | "forge" | "compass" | "muse";

export interface TutorFacts {
  key: TutorKey;
  name: string;
  /** Subject domain — mirrors @aivo/brand TUTORS[key].domain. */
  domain: string;
  emoji: string;
  /** CSS var for the tutor's brand color (defined in globals.css). */
  colorVar: string;
}

/** Snapshot of @aivo/brand TUTORS, validated by the tutor drift gate. */
export const TUTOR_REGISTRY: readonly TutorFacts[] = [
  { key: "nova", name: "Nova", domain: "Mathematics", emoji: "🔢", colorVar: "var(--tutor-nova)" },
  { key: "sage", name: "Sage", domain: "Reading & Writing", emoji: "📚", colorVar: "var(--tutor-sage)" },
  { key: "spark", name: "Spark", domain: "Science", emoji: "🔬", colorVar: "var(--tutor-spark)" },
  { key: "chrono", name: "Chrono", domain: "Social Studies", emoji: "🏛️", colorVar: "var(--tutor-chrono)" },
  { key: "pixel", name: "Pixel", domain: "Coding & Computational Thinking", emoji: "💻", colorVar: "var(--tutor-pixel)" },
  { key: "echo", name: "Echo", domain: "Speech", emoji: "🗣️", colorVar: "var(--tutor-echo)" },
  { key: "harmony", name: "Harmony", domain: "Wellbeing & Reflection (preview)", emoji: "💜", colorVar: "var(--tutor-harmony)" },
  { key: "atlas", name: "Atlas", domain: "Geography & World Cultures", emoji: "🌍", colorVar: "var(--tutor-atlas)" },
  { key: "cadence", name: "Cadence", domain: "Music & Rhythm", emoji: "🎵", colorVar: "var(--tutor-cadence)" },
  { key: "vigor", name: "Vigor", domain: "Physical Education", emoji: "🏃", colorVar: "var(--tutor-vigor)" },
  { key: "lingua", name: "Lingua", domain: "World Languages", emoji: "🌐", colorVar: "var(--tutor-lingua)" },
  { key: "forge", name: "Forge", domain: "Engineering", emoji: "⚙️", colorVar: "var(--tutor-forge)" },
  { key: "compass", name: "Compass", domain: "Executive Function & Life Skills", emoji: "🧭", colorVar: "var(--tutor-compass)" },
  { key: "muse", name: "Muse", domain: "Art", emoji: "🎨", colorVar: "var(--tutor-muse)" },
] as const;

export const TUTOR_COUNT = TUTOR_REGISTRY.length; // 14
