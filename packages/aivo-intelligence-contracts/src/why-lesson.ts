/**
 * WhyLessonDescriptor — the server-assembled "Same goal, different path"
 * decision payload behind the learner Why-This-Lesson panel (web popover /
 * mobile sheet). Clients render it verbatim; there is NO client-side
 * inference (state-matrix.md: state comes from persisted rows or service
 * responses, never color or client guesses).
 *
 * Contract rules (component-contracts.md §3, server-enforced and tested):
 *  - `goalUnchanged` is literally `true` — if the goal were not preserved
 *    there is no descriptor at all. Adaptation changes HOW, never WHICH.
 *  - Learner-safe content only: no diagnostic labels, IEP text, care-team
 *    narrative, raw confidence, model names, provider tokens, or internal
 *    ids may appear in any field.
 *  - Degraded states carry `degraded` and HIDE the goal claim (no goal = no
 *    "goal stayed the same" seam).
 *
 * Zero-dependency module; Zod validation lives in `./schema`.
 */

import type { ExternalProvider } from "./instructional-target.js";

/* --------------------------- Adaptation rows --------------------------- */

export const WHY_LESSON_ADAPTATION_KINDS = [
  "language",
  "chunking",
  "modality",
  "scaffold",
  "response",
  "pacing",
  "support",
] as const;
export type WhyLessonAdaptationKind = (typeof WHY_LESSON_ADAPTATION_KINDS)[number];

export interface WhyLessonAdaptation {
  kind: WhyLessonAdaptationKind;
  /** Derived support description ONLY — never diagnosis/IEP vocabulary. */
  learnerSafeLabel: string;
}

/* ------------------------------ Sub-shapes ------------------------------ */

export interface WhyLessonGoal {
  /** Learner-safe filtered server-side (see `learnerSafeUnitTitle`). */
  unitTitle: string | null;
  objectiveText: string | null;
  /** e.g. "Grade 6 Math · Ms. Rivera's class". */
  classLabel: string | null;
  gradeBand: string | null;
}

export interface WhyLessonAssignmentContext {
  title: string;
  dueAt: string | null;
  provider: ExternalProvider;
  /** Provider deep link — the ONLY place the learner can turn work in. */
  alternateUrl: string | null;
}

export interface WhyLessonHolidayContext {
  planDay: number;
  planLength: number;
  breakName: string;
  /** Literal contract — an unapproved plan never reaches a learner. */
  approvedByParent: true;
}

export const WHY_LESSON_ASK_PATHS = ["teacher", "parent", "none"] as const;
export type WhyLessonAskPath = (typeof WHY_LESSON_ASK_PATHS)[number];

/**
 * Education-contexts §H: the chip/panel's FIRST line adapts to the
 * learner's server-side context — chosen HERE, never client-inferred, and
 * the learner UI never shows curriculum authority, versions, approval
 * chains, or calendars. The fixed second line ("AIVO changed the way it is
 * presented to fit how you learn. The learning goal stayed the same.")
 * renders with every goal claim regardless of kind.
 */
export const WHY_LESSON_CONTEXT_KINDS = [
  "in_school",
  "homeschool",
  "hybrid_school_subject",
  "hybrid_home_subject",
  "independent",
] as const;
export type WhyLessonContextKind = (typeof WHY_LESSON_CONTEXT_KINDS)[number];

export interface WhyLessonDegraded {
  /** A TargetDegradationCode, mapped by the UI through states.* keys. */
  reason: string;
  askPath: WhyLessonAskPath;
}

/* ---------------------------- The descriptor ---------------------------- */

export interface WhyLessonDescriptor {
  goal: WhyLessonGoal;
  adaptations: readonly WhyLessonAdaptation[];
  /**
   * Literal contract: never false. If the goal was not preserved, the server
   * emits NO descriptor (`whyLesson: null`) — a false claim is structurally
   * unrepresentable.
   */
  goalUnchanged: true;
  assignmentContext?: WhyLessonAssignmentContext;
  holidayContext?: WhyLessonHolidayContext;
  /** Resolver vocabulary verbatim (CurriculumTargetSource). */
  source: string;
  /**
   * §H wording context — derived server-side from the learner's canonical
   * schooling mode + the winning source (hybrid splits per subject).
   * Absent when the mode was never captured; clients fall back to the
   * generic heading.
   */
  contextKind?: WhyLessonContextKind;
  /** Freshness instant; omitted when unknown (never guessed, never zero). */
  checkedAt?: string;
  degraded?: WhyLessonDegraded;
}

/* --------------------------- Learner-safe gate -------------------------- */

/**
 * Unit titles must read as learning content — never a file name, address, or
 * blob of admin text. Canonical form of the filter both WhyLessonChip
 * implementations (web + mobile) already pin; server assembly MUST run it
 * before a title enters the descriptor.
 */
export function learnerSafeUnitTitle(unit: unknown): string | null {
  if (typeof unit !== "string") return null;
  const s = unit.trim();
  if (!s || s.length > 80) return null;
  if (s.includes("@")) return null;
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g)$/i.test(s)) return null;
  return s;
}

/**
 * Patterns that must never appear in ANY learner-facing descriptor text.
 * Server assembly rejects (drops the field or the descriptor) on match;
 * tests pin the list. Deliberately coarse — better an honest fallback line
 * than a leaked internal.
 */
export const WHY_LESSON_FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /\biep\b/i,
  /\bdiagnos/i,
  /\bdisorder\b/i,
  /\bconfidence[:=]?\s*\d/i,
  /\b(gpt|claude|gemini|llama|model)[-_ ]?[0-9]/i,
  /\btoken\b/i,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, // raw uuids
  /\bBearer\s+/i,
];

export function isLearnerSafeText(text: string): boolean {
  return WHY_LESSON_FORBIDDEN_PATTERNS.every((p) => !p.test(text));
}
