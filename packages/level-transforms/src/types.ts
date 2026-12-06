import type { Activity } from "@aivo/content-pack";

/**
 * Functioning-level content transforms (§9.3 Extract 4–6w).
 *
 * The "functioning level" ladder in `@aivo/brand` (STANDARD → SUPPORTED →
 * LOW_VERBAL → NON_VERBAL → PRE_SYMBOLIC) describes how a learner is
 * expected to access content. The runtime uses these transforms when an
 * activity declares a level but carries no authored variant for it.
 *
 * Each transform is a pure function `Activity → LevelTransformResult`. A
 * transform keeps the authored answer key or returns the
 * `unavailable_at_level` marker; it never invents a choice or a correct
 * answer (CC1).
 *
 * What each level does to an activity with no authored variant:
 *
 *   STANDARD     — render the activity as authored
 *   SUPPORTED    — add cues and extra thinking time; the task is unchanged
 *   LOW_VERBAL   — as SUPPORTED, subtitles on; a scored voice item is
 *                  unavailable (nothing authored lets the learner answer
 *                  without speaking)
 *   NON_VERBAL   — switch access, no speech: a scored choice keeps its
 *                  correct answer and one authored distractor; voice,
 *                  drag-and-drop and matching items are unavailable
 *   PRE_SYMBOLIC — only an activity that is already a single target, or
 *                  asks for no answer, is served, with observational
 *                  scoring; everything else needs an authored variant
 */
export type FunctioningLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";

export const FUNCTIONING_LEVEL_ORDER: readonly FunctioningLevel[] = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
] as const;

/**
 * Returns true if `from` is "stronger / more demanding" than `to` — i.e.
 * `transformDown(from, to, …)` makes sense. STANDARD is the strongest;
 * PRE_SYMBOLIC is the most accessible. Transforms only run downhill.
 */
export function isDownhill(from: FunctioningLevel, to: FunctioningLevel): boolean {
  return FUNCTIONING_LEVEL_ORDER.indexOf(from) < FUNCTIONING_LEVEL_ORDER.indexOf(to);
}

/**
 * The marker a transform returns, in place of an activity, when it cannot
 * adapt the activity to a level honestly (CC1, audit CT4). An honest
 * adaptation keeps the authored answer key: it may drop choices or add
 * cues, but it never invents a question, a choice or a correct answer.
 * Before CC1 the NON_VERBAL transform recast drag-and-drop, matching and
 * voice items as "Yes"/"No" with "Yes" always correct, so a learner who
 * always tapped "Yes" scored 100%.
 *
 * The planner (`@aivo/tutor-runtime`) skips a marked activity and looks
 * for another activity for the same skill.
 */
export const UNAVAILABLE_AT_LEVEL = "unavailable_at_level" as const;

/**
 * Why an activity cannot be adapted to a level.
 *
 *   requires_speech         a voice item; nothing authored lets the learner
 *                           answer another way
 *   requires_dragging       a drag-and-drop item at a switch-access level
 *   requires_matching       a matching item at a switch-access level
 *   needs_authored_variant  the level needs its own authored version of
 *                           this activity (PRE_SYMBOLIC: a choice between
 *                           referents, a voice, drag or matching item, or a
 *                           tap with no target)
 */
export const UNADAPTABLE_REASONS = [
  "requires_speech",
  "requires_dragging",
  "requires_matching",
  "needs_authored_variant",
] as const;
export type UnadaptableReason = (typeof UNADAPTABLE_REASONS)[number];

export interface UnavailableAtLevel {
  kind: typeof UNAVAILABLE_AT_LEVEL;
  activityId: string;
  skillId: string;
  /** The level that was asked for. */
  level: FunctioningLevel;
  reason: UnadaptableReason;
}

/** What a transform returns: the adapted activity, or the marker. */
export type LevelTransformResult = Activity | UnavailableAtLevel;

export function unavailableAtLevel(
  activity: Pick<Activity, "id" | "skillId">,
  level: FunctioningLevel,
  reason: UnadaptableReason,
): UnavailableAtLevel {
  return { kind: UNAVAILABLE_AT_LEVEL, activityId: activity.id, skillId: activity.skillId, level, reason };
}

export function isUnavailableAtLevel(result: LevelTransformResult): result is UnavailableAtLevel {
  return (result as Partial<UnavailableAtLevel>).kind === UNAVAILABLE_AT_LEVEL;
}
