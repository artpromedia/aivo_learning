/**
 * Plan + review view models shared by web and mobile.
 *
 * Two content channels, both honest:
 *   · `body`/`title` — REAL authored content composed server-side from lesson
 *     fields (title, byEnd, why, tutor promise) — never invented text;
 *   · `bodyKey`/`titleKey` — chrome copy resolved through the app i18n
 *     catalog (no embedded user-facing English in components).
 *
 * Deliberate deviation from the v3 handoff mirror: review CORRECTNESS is never
 * decided client-side. The server scores a response against the stored check
 * step and returns the outcome (acceptance-matrix negative test: "hidden
 * assessment help" / answer leakage) — so choices here carry no `correct`
 * flag and there is no client outcome mapping.
 */
import type { DataState } from "./index";

export type PlanCardKind =
  | "finished"
  | "resume"
  | "due"
  | "review"
  | "idea"
  | "choice"
  | "build"
  | "reset";

export type ResponseMode = "voice" | "type" | "draw" | "aac" | "blocks" | "camera";

/**
 * Tutor identity as the server resolved it from the tutor registry
 * (@aivo/lesson-shell). `color`/`tint` are CSS color strings; web renders the
 * registry PNG by `id`, mobile falls back to `emoji`. `subjectLabel` is the
 * registry's authored subject display name.
 */
export interface TutorRef {
  id: string;
  name: string;
  emoji: string;
  color: string;
  tint: string;
  subjectLabel: string;
  /** Canonical subject key for localized lookup via `subjectNames`. */
  subjectKey?: string;
}

/** Chrome body keys resolved under `learner.whyThis.bodies.*`. */
export type WhyThisBodyKey =
  | "resumeWhyNow"
  | "reviewToward"
  | "reviewWhyNow"
  | "reviewHelp"
  | "buildWhyNow"
  | "buildHelp"
  | "choiceToward"
  | "choiceWhyNow"
  | "resetToward"
  | "resetWhyNow"
  | "unchangedGoal";

export interface WhyThisSection {
  /** Chrome heading key under `learner.whyThis.*` (toward | whyNow | help | unchanged). */
  headingKey: "toward" | "whyNow" | "help" | "unchanged";
  /** Real authored content (lesson byEnd/why, tutor promise). */
  body?: string;
  /** Chrome copy key when no authored body applies. */
  bodyKey?: WhyThisBodyKey;
  /** ICU params for `bodyKey` (names, day counts — real values only). */
  params?: Record<string, string | number>;
}

export interface EvidenceChipVM {
  label: string;
  tone: "positive" | "early" | "unknown" | "supported";
}

export interface WhyThisChoiceVM {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
}

export interface WhyThisVM {
  sections: WhyThisSection[];
  /** Hidden for the younger age band by server policy (arrives empty). */
  evidence: EvidenceChipVM[];
  /** Empty unless policy allows alternates. */
  choices: WhyThisChoiceVM[];
  /** Chrome footer key under `learner.whyThis.footers.*`. */
  footerKey: "reviewShort" | "planSafe";
  ctaLabelKey: "startNow" | "choose";
}

/** Chrome title keys resolved under `learner.today.titles.*`. */
export type PlanTitleKey =
  | "buildNext"
  | "choicePick"
  | "resetBreak"
  | "discoveryStart"
  | "discoveryContinue"
  | "discoveryWaiting"
  | "discoverySaving";

export interface TodayPlanItemVM {
  id: string;
  kind: PlanCardKind;
  /** Optional: Discovery and tutorless items omit tutor identity. */
  tutor?: TutorRef;
  /** Additive canonical subject key translated on the client via `subjectNames`. */
  subjectKey?: string | null;
  /** Real authored title (lesson/assignment) when one exists… */
  title?: string;
  /** …otherwise a chrome title key resolved from the message catalog. */
  titleKey?: PlanTitleKey;
  titleParams?: Record<string, string | number>;
  /**
   * Minutes this item is expected to take, or null when it cannot be
   * estimated (design pack D02: "unknown estimate/progress render nothing —
   * never 0"). The session estimator used to clamp an ABSENT lesson shell up
   * to a 3-minute floor, so a plan item with no step data presented an
   * invented estimate as fact.
   */
  estMinutes: number | null;
  modes: ResponseMode[];
  required: boolean;
  itemState: "ready" | "completed" | "unavailable";
  whyThis: WhyThisVM | null;
  /** Deep link ("/learner/review/rc_123"); null renders the unavailable path. */
  href: string | null;
}

export interface TodayPlanVM {
  greetingName: string;
  ageBand: "younger" | "older";
  /**
   * Sum of the estimates that are KNOWN. Null when no item carries one, so
   * the greeting can say "some items have no estimate" instead of promising
   * a total it cannot compute. `estMinutesKnownOf` reports the coverage.
   */
  estMinutesTotal: number | null;
  /** How many items the total covers, out of how many are in the plan. */
  estMinutesKnownOf?: { known: number; total: number };
  items: TodayPlanItemVM[];
  planId: string;
  asOf?: string;
  sourceState: DataState;
}

export function planProgress(items: readonly TodayPlanItemVM[]): {
  done: number;
  total: number;
} {
  const total = items.length;
  const done = items.filter((i) => i.itemState === "completed").length;
  return { done, total };
}

export type ReviewOutcome = "remembered" | "almost" | "restored";

export interface ReviewChoiceVM {
  id: string;
  label: string;
  emoji?: string;
}

export interface ReviewCheckVM {
  id: string;
  tutor: TutorRef;
  delayDays: number;
  estMinutes: number;
  prompt: string;
  /** No correctness flags — the server scores the response. */
  choices: ReviewChoiceVM[];
  /** True once this cycle already has a recorded outcome (renders result-only). */
  answered: boolean;
  /** Present only when answered — lets a revisit render the recorded result. */
  outcome?: ReviewOutcome | null;
}

/** Server verdict for one review response — the only source of outcome truth. */
export interface ReviewOutcomeVM {
  outcome: ReviewOutcome;
  /** Deterministic next-review spacing in days (policy-versioned server-side). */
  nextReviewDays: number;
  /** Authored support (hint / another-way) — only returned after an attempt. */
  supportBody: string | null;
  attempt: number;
}

/**
 * Chrome label key for the next-review chip. Buckets, not false precision:
 * the learner sees "about a week", never "in 6.5 days".
 */
export function nextReviewLabelKey(days: number): "nextDays" | "nextWeeks" {
  return days >= 14 ? "nextWeeks" : "nextDays";
}
