/**
 * Canonical product registry snapshot — the ONLY place in the help center that
 * states plan and tutor facts. Help articles MUST read from here; they must not
 * hardcode plan or tutor data inline (enforced by the integrity gate).
 *
 * Plans (approved product policy — see docs/help-center-audit.md): four
 * customer-facing tiers — **Free, AIVO Pro, AIVO Premium, AIVO Enterprise**.
 * Paid self-serve plans (Pro, Premium) include a **30-day free trial with NO
 * credit card required**. Tutor access scales by tier: Free and Pro include a
 * subset; Premium and Enterprise include all 14 tutors.
 *
 * Prices for Pro/Premium are intentionally NOT hardcoded here — they live on the
 * canonical pricing page (NEXT_PUBLIC_MAIN_SITE_URL/pricing); articles link there
 * for current numbers rather than risk stating a stale price.
 *
 * Validated by drift gates (src/content/registry.drift.test.ts):
 *   • Tutor display data → @aivo/brand TUTORS (names/domains/emoji)
 *   • Tutor entitlements → @aivo/billing-entitlements (the all-tutor tiers
 *     resolve to all 14 SKUs; "enterprise" is the shared anchor)
 *   NOTE: @aivo/billing-entitlements still encodes the prior family/enterprise
 *   tiering and is pending reconciliation to this 4-tier model (tracked
 *   separately); the gate validates the stable anchor + tutor mapping.
 */

export type PlanId = "free" | "pro" | "premium" | "enterprise";

/** How much of the tutor catalogue a tier unlocks. */
export type TutorAccess = "limited" | "selected" | "all";

export interface PlanFacts {
  id: PlanId;
  name: string;
  /** Audience-facing price label. Pro/Premium link to the pricing page for current prices. */
  priceLabel: string;
  /** Marketing tagline. */
  tagline: string;
  /** Self-serve checkout available? Enterprise is contact-sales only. */
  selfServe: boolean;
  /** Trial in days (0 = none / not applicable). Paid plans = 30. */
  trialDays: number;
  /** Does the trial require a payment method? Approved policy: no card required. */
  trialCardRequired: boolean;
  /** Tutor access for this tier. */
  tutorAccess: TutorAccess;
  /** True only for tiers that include all 14 tutors (Premium, Enterprise). */
  includesAllTutors: boolean;
  /** True for tiers with a weekly usage cap (Free). */
  weeklyUsageLimited: boolean;
  features: string[];
}

export const PLAN_REGISTRY: readonly PlanFacts[] = [
  {
    id: "free",
    name: "AIVO Free",
    priceLabel: "Free",
    tagline: "Start learning at no cost, with a weekly usage allowance.",
    selfServe: true,
    trialDays: 0,
    trialCardRequired: false,
    tutorAccess: "limited",
    includesAllTutors: false,
    weeklyUsageLimited: true,
    features: [
      "Free to start — no credit card",
      "A weekly usage allowance",
      "A starter set of tutors and subjects",
      "The personalized Virtual Brain",
      "Upgrade anytime for more access",
    ],
  },
  {
    id: "pro",
    name: "AIVO Pro",
    priceLabel: "See pricing",
    tagline: "More learning time and your choice of additional subjects.",
    selfServe: true,
    trialDays: 30,
    trialCardRequired: false,
    tutorAccess: "selected",
    includesAllTutors: false,
    weeklyUsageLimited: false,
    features: [
      "30-day free trial — no credit card required",
      "More usage than Free",
      "Choose additional subjects (Pro additional-subject selection)",
      "Full Virtual Brain and parent dashboard",
      "Cancel anytime",
    ],
  },
  {
    id: "premium",
    name: "AIVO Premium",
    priceLabel: "See pricing",
    tagline: "Full access to all 14 tutors and subjects.",
    selfServe: true,
    trialDays: 30,
    trialCardRequired: false,
    tutorAccess: "all",
    includesAllTutors: true,
    weeklyUsageLimited: false,
    features: [
      "30-day free trial — no credit card required",
      "All 14 AI tutors included (Premium tutor access)",
      "All subjects unlocked",
      "Full Virtual Brain, parent dashboard, and care-team invitations",
      "Cancel anytime",
    ],
  },
  {
    id: "enterprise",
    name: "AIVO Enterprise",
    priceLabel: "Contact Sales",
    tagline: "For schools and districts — sponsored seats, billed by contract.",
    selfServe: false,
    trialDays: 0,
    trialCardRequired: false,
    tutorAccess: "all",
    includesAllTutors: true,
    weeklyUsageLimited: false,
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
  { key: "sage", name: "Sage", domain: "English Language Arts", emoji: "📚", colorVar: "var(--tutor-sage)" },
  { key: "spark", name: "Spark", domain: "Science", emoji: "🔬", colorVar: "var(--tutor-spark)" },
  { key: "chrono", name: "Chrono", domain: "History & Social Studies", emoji: "🏛️", colorVar: "var(--tutor-chrono)" },
  { key: "pixel", name: "Pixel", domain: "Coding & Computational Thinking", emoji: "💻", colorVar: "var(--tutor-pixel)" },
  { key: "echo", name: "Echo", domain: "Speech & Language Therapy", emoji: "🗣️", colorVar: "var(--tutor-echo)" },
  { key: "harmony", name: "Harmony", domain: "Social-Emotional Learning", emoji: "💜", colorVar: "var(--tutor-harmony)" },
  { key: "atlas", name: "Atlas", domain: "Geography & World Cultures", emoji: "🌍", colorVar: "var(--tutor-atlas)" },
  { key: "cadence", name: "Cadence", domain: "Music & Rhythm", emoji: "🎵", colorVar: "var(--tutor-cadence)" },
  { key: "vigor", name: "Vigor", domain: "Physical Education & Health", emoji: "🏃", colorVar: "var(--tutor-vigor)" },
  { key: "lingua", name: "Lingua", domain: "World Languages", emoji: "🌐", colorVar: "var(--tutor-lingua)" },
  { key: "forge", name: "Forge", domain: "STEM & Engineering", emoji: "⚙️", colorVar: "var(--tutor-forge)" },
  { key: "compass", name: "Compass", domain: "Life Skills & Executive Function", emoji: "🧭", colorVar: "var(--tutor-compass)" },
  { key: "muse", name: "Muse", domain: "Creative Arts & Expression", emoji: "🎨", colorVar: "var(--tutor-muse)" },
] as const;

export const TUTOR_COUNT = TUTOR_REGISTRY.length; // 14
