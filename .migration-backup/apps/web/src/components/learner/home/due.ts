/**
 * Due-date reading for the learner home (redesign slice D2, boards 1a/1b).
 *
 * Pure and total. Three rules it exists to enforce:
 *  · a due chip renders ONLY from a real server timestamp. Anything absent or
 *    unparseable answers null, and null renders nothing at all;
 *  · the answer is a calendar-day relation, not a countdown. "Due tomorrow"
 *    is a fact the learner can act on; "4h 12m left" is pressure;
 *  · a deadline that has passed is still just a deadline. The tone is "past",
 *    and the copy the caller picks for it stays calm and non-shaming (the
 *    handoff's banned-vocabulary list rules out the alarm words).
 */

export type DueTone = "today" | "tomorrow" | "later" | "past";

export interface DueDescriptor {
  tone: DueTone;
  /** The parsed deadline, for locale-aware date formatting at the render site. */
  at: Date;
  /** Whole calendar days from today. 0 = today, 1 = tomorrow, negative = passed. */
  daysUntil: number;
}

/** Midnight-anchored day index in the viewer's own timezone. */
function dayIndex(value: Date): number {
  return Math.floor(
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime() / 86_400_000,
  );
}

/**
 * Reads a server due timestamp into a calendar-day relation, or null when the
 * server has no deadline to state.
 */
export function dueDescriptor(
  dueAt: string | null | undefined,
  now: number = Date.now(),
): DueDescriptor | null {
  if (typeof dueAt !== "string" || dueAt.trim() === "") return null;
  const ms = Date.parse(dueAt);
  if (!Number.isFinite(ms)) return null;
  const at = new Date(ms);
  const daysUntil = dayIndex(at) - dayIndex(new Date(now));
  const tone: DueTone =
    daysUntil < 0 ? "past" : daysUntil === 0 ? "today" : daysUntil === 1 ? "tomorrow" : "later";
  return { tone, at, daysUntil };
}

/** The i18n key suffix for a tone. Callers prefix it with their namespace. */
export function dueCopyKey(tone: DueTone): "dueToday" | "dueTomorrow" | "dueOn" | "duePast" {
  switch (tone) {
    case "today":
      return "dueToday";
    case "tomorrow":
      return "dueTomorrow";
    case "past":
      return "duePast";
    default:
      return "dueOn";
  }
}
