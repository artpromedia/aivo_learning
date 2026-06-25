/**
 * Canonical product registry snapshot — the ONLY place in the help center that
 * states plan and tutor facts. Help articles MUST read from here; they must not
 * hardcode plan or tutor data inline (enforced by content-check.ts).
 *
 * This snapshot is validated against the AIVO sources of truth by drift gates
 * (src/content/registry.drift.test.ts), which import the real packages:
 *   • Plans / entitlements → @aivo/billing-entitlements  (ALL_PLAN_IDS, tutor SKUs)
 *   • Tutor display data    → @aivo/brand                 (TUTORS)
 *   • Price / trial copy    → services/billing-svc PLAN_CATALOG (B2C $39.99/mo,
 *                             30-day card-required trial; B2B "Contact Sales")
 *
 * IMPORTANT product-accuracy note (see docs/help-center-audit.md): the canonical
 * billing model has exactly TWO customer-facing tiers — `family` and `enterprise`
 * — both of which include all 14 tutors. There is no separate "Free", "Pro", or
 * "Premium" tier in the implementation, and the family trial REQUIRES a card
 * (it is not "no credit card required"). All billing content here reflects that.
 */

export type PlanId = "family" | "enterprise";

export interface PlanFacts {
  id: PlanId;
  name: string;
  /** Audience-facing price label (mirrors billing-svc PLAN_CATALOG.priceLabel). */
  priceLabel: string;
  /** Marketing tagline. */
  tagline: string;
  /** Self-serve checkout available? Enterprise is contact-sales only. */
  selfServe: boolean;
  /** Trial in days (0 = none). Family = 30, card required. */
  trialDays: number;
  /** Does the trial require a payment method? Family = true. */
  trialCardRequired: boolean;
  /** Every current tier includes all 14 tutors. */
  includesAllTutors: boolean;
  features: string[];
}

/** Snapshot of services/billing-svc PLAN_CATALOG, validated by the billing drift gate. */
export const PLAN_REGISTRY: readonly PlanFacts[] = [
  {
    id: "family",
    name: "Family",
    priceLabel: "$39.99/mo per child",
    tagline: "For parents and homeschool families — full access, billed per child.",
    selfServe: true,
    trialDays: 30,
    trialCardRequired: true,
    includesAllTutors: true,
    features: [
      "$39.99/mo per child",
      "30-day free trial (card required, not charged until the trial ends)",
      "All 14 AI tutors included",
      "Full Virtual Brain (brain clone)",
      "Parent dashboard and care-team invitations",
      "Cancel anytime",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    priceLabel: "Contact Sales",
    tagline: "For schools and districts — pooled seats, billed by contract.",
    selfServe: false,
    trialDays: 0,
    trialCardRequired: false,
    includesAllTutors: true,
    features: [
      "Unlimited learners (seats pooled by contract)",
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
