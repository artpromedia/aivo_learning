/**
 * AIVO Evidence Program — cohort dimensions and k-anonymity.
 *
 * These six dimensions are the ONLY way learner-experience metrics are ever
 * sliced (EVIDENCE-METRICS-SPEC "Cohort dimensions"). Every value is a coarse,
 * CLOSED enum by construction: the analytics plane can describe a cell as
 * "k-2 · supported · switch · es · android_tablet · school" and nothing finer.
 * Precise age, exact device model, IP-derived geography and free-form profile
 * text are all unrepresentable here, exactly as they are unrepresentable in the
 * event props (apps/web/src/lib/learner-analytics.ts).
 *
 * WHY THESE ARE SERVER-ATTACHED. The wire batch a learner device sends carries
 * NO cohort dimension (learner-analytics.ts has no field for one). The server
 * derives the cohort at intake from the learner's access plan and session
 * capability report and stores it beside the event. A learner device can no
 * more assert its own age band than it can assert its own learner id.
 *
 * WHY safe_unknown EXISTS. Until a learner's baseline finalises, their
 * functioning profile is genuinely unknown. The honest value is `safe_unknown`
 * (HANDOFF §3 / D0), never a guessed `standard`. `safe_unknown` learners are
 * reported as their own cell; they are never silently folded into `standard`,
 * and instructional-usefulness metrics exclude them until classified.
 *
 * NEVER INFER DISABILITY FROM BEHAVIOUR. `profile` is the access-plan
 * functioning level, attached from governed data. It is NEVER derived from
 * behavioural events (help use, break use, error loops). Doing so is a charter
 * violation (EVIDENCE-README rule 1); this module offers no path to it.
 */
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";

/**
 * Age band. Coarse grade bands, NOT ages: the key is deliberately not "age"
 * because "age" is a prohibited event-prop fragment. Mirrors the shipped
 * LEARNER_BANDS of the wire contract and the canonical GRADE_BANDS.
 */
export const AGE_BANDS = ["k2", "g3_5", "g6_8", "g9_12"] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

/**
 * Support / functioning profile. The five governed functioning levels plus the
 * honest `safe_unknown` used before a baseline classifies a learner.
 */
export const SUPPORT_PROFILES = [
  "standard",
  "supported",
  "low_verbal",
  "non_verbal",
  "pre_symbolic",
  "safe_unknown",
] as const;
export type SupportProfile = (typeof SUPPORT_PROFILES)[number];

/** Profiles excluded from instructional-usefulness metrics until classified. */
export const UNCLASSIFIED_PROFILES: readonly SupportProfile[] = ["safe_unknown"];

/**
 * Input method. The assistive-technology and pointer methods a session used,
 * from the session capability report. A superset of the `at` runtime signals
 * plus plain touch / mouse, so accessibility outcomes segment by how a learner
 * actually drove the session.
 */
export const INPUT_METHODS = [
  "touch",
  "mouse",
  "keyboard",
  "switch",
  "voice",
  "aac",
  "eye_gaze",
  "head_pointer",
  "voiceover",
  "talkback",
  "nvda",
  "jaws",
  "magnification",
  "high_contrast",
  "reduced_motion",
  "captions",
] as const;
export type InputMethod = (typeof INPUT_METHODS)[number];

/**
 * Approved reporting locales. Derived from the single canonical registry
 * (@aivo/i18n-contract `SUPPORTED_LOCALES`), never re-declared here — the
 * locale set has exactly one source of truth across the monorepo.
 */
export const REPORT_LOCALES = SUPPORTED_LOCALES;
export type ReportLocale = (typeof REPORT_LOCALES)[number];

/** Device class: platform × form factor, coarse. Never a device fingerprint. */
export const DEVICE_CLASSES = [
  "ios_phone",
  "ios_tablet",
  "android_phone",
  "android_tablet",
  "chromebook",
  "desktop_web",
] as const;
export type DeviceClass = (typeof DEVICE_CLASSES)[number];

/** Deployment context, from tenancy. `school` = district tenant. */
export const LEARNING_CONTEXTS = ["school", "home", "homeschool_flagged"] as const;
export type LearningContext = (typeof LEARNING_CONTEXTS)[number];

/**
 * A full cohort cell: the six-way cross. Metrics compute per cell; the full
 * cross is the quasi-identifier the k-anonymity rule (below) protects.
 */
export interface CohortDimensions {
  ageBand: AgeBand;
  profile: SupportProfile;
  inputMethod: InputMethod;
  locale: ReportLocale;
  deviceClass: DeviceClass;
  context: LearningContext;
}

export const COHORT_DIMENSION_KEYS = [
  "ageBand",
  "profile",
  "inputMethod",
  "locale",
  "deviceClass",
  "context",
] as const;
export type CohortDimensionKey = (typeof COHORT_DIMENSION_KEYS)[number];

const DIMENSION_MEMBERS: Record<CohortDimensionKey, readonly string[]> = {
  ageBand: AGE_BANDS,
  profile: SUPPORT_PROFILES,
  inputMethod: INPUT_METHODS,
  locale: REPORT_LOCALES,
  deviceClass: DEVICE_CLASSES,
  context: LEARNING_CONTEXTS,
};

/** True only when every dimension of `c` is a member of its closed enum. */
export function isValidCohort(c: Partial<CohortDimensions> | null | undefined): c is CohortDimensions {
  if (!c || typeof c !== "object") return false;
  for (const k of COHORT_DIMENSION_KEYS) {
    const v = (c as Record<string, unknown>)[k];
    if (typeof v !== "string" || !DIMENSION_MEMBERS[k].includes(v)) return false;
  }
  return true;
}

/**
 * A stable, order-independent key for a cohort cell. Used to group aggregates.
 * Pipe-joined in fixed dimension order; every value is a closed enum so the key
 * can never carry free text.
 */
export function cohortCellKey(c: CohortDimensions): string {
  return COHORT_DIMENSION_KEYS.map((k) => `${k}=${c[k]}`).join("|");
}

/** Parse a cohort cell key back to its dimensions, or null if malformed. */
export function parseCohortCellKey(key: string): CohortDimensions | null {
  const parts = key.split("|");
  if (parts.length !== COHORT_DIMENSION_KEYS.length) return null;
  const out: Record<string, string> = {};
  for (const p of parts) {
    const eq = p.indexOf("=");
    if (eq <= 0) return null;
    out[p.slice(0, eq)] = p.slice(eq + 1);
  }
  return isValidCohort(out) ? out : null;
}

/* -------------------------------------------------------------------------- */
/*                                k-anonymity                                  */
/* -------------------------------------------------------------------------- */

/**
 * Minimum cell size. A reported cell must be grounded in at least this many
 * DISTINCT learners (EVIDENCE-README rule 4 / EVIDENCE-PRIVACY-POLICY §1).
 * Enforced in the aggregation layer, not per dashboard: no export, screenshot
 * or API response may contain a sub-k cell.
 */
export const K_ANONYMITY_MIN = 10;

/**
 * Minimum weeks of data before a threshold is judged (EVIDENCE-METRICS-SPEC
 * "Minimum evidence"). A cell with fewer weeks is `insufficient-data`, not a
 * green or red verdict.
 */
export const MIN_EVIDENCE_WEEKS = 4;

/** The token a suppressed cell renders as. Never a zero, never a blank. */
export const SUPPRESSED_TOKEN = "‹k" as const; // "‹k"

export type SuppressionState = "ok" | "suppressed";

/**
 * The k-anonymity decision for a cell. A cell is suppressed when it is grounded
 * in fewer than K_ANONYMITY_MIN distinct learners. Crucially, suppression is a
 * property of the LEARNER count, never the event count: 10 000 events from 3
 * learners is still 3 learners and is still suppressed.
 */
export function suppression(distinctLearners: number): SuppressionState {
  return distinctLearners >= K_ANONYMITY_MIN ? "ok" : "suppressed";
}

/**
 * Apply k-suppression to a numeric value. Returns the value when the cell is
 * reportable, and the suppression token otherwise. There is deliberately no
 * overload that returns 0 for a suppressed cell: "missing evidence is never
 * passing evidence" (EVIDENCE-RUBRICS §3).
 */
export function suppressValue(value: number, distinctLearners: number): number | typeof SUPPRESSED_TOKEN {
  return suppression(distinctLearners) === "ok" ? value : SUPPRESSED_TOKEN;
}
