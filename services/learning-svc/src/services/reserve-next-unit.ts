/**
 * CC9 (audit S4): when to fill the reserve ahead for the next unit.
 *
 * When the class's current unit ends within the learner's next three school
 * days, the filler also prepares lessons for the next unit, resolved on that
 * unit's first school day (`on`). Those rows record the day as
 * `reserveCurriculumPin.effectiveOn`; until then they are neither offered nor
 * withdrawn (lesson-reserve.ts).
 *
 * Units come from `curriculum_version_units` of the version the live target
 * pinned, in term and order. The next unit's first school day is the first of
 * the learner's school days (`upcomingSchoolDays`: family rest and offline
 * days, school breaks and terms) after the current unit's last paced day and
 * on or after the next unit's own start, when it has one.
 */
import { sql } from "drizzle-orm";
import { upcomingSchoolDays } from "./lesson-reserve.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** "Within the next three school days" (the prompt's CC9 rule). */
export const NEXT_UNIT_LOOKAHEAD_SCHOOL_DAYS = 3;

export interface NextUnitLookahead {
  nextUnitId: string;
  /** The next unit's first school day (ISO date): the `on` the filler resolves with. */
  on: string;
}

function isoDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return null;
}

/**
 * Pure: given the learner's upcoming school days (today first when it is one)
 * and the two units' pacing, the next unit's first school day, or null when
 * the current unit does not end within the lookahead.
 */
export function nextUnitStartDay(input: {
  schoolDays: readonly string[];
  currentPacingEnd: string | null;
  nextPacingStart: string | null;
  lookaheadDays?: number;
}): string | null {
  const lookahead = input.lookaheadDays ?? NEXT_UNIT_LOOKAHEAD_SCHOOL_DAYS;
  const end = input.currentPacingEnd;
  if (!end) return null;
  const window = input.schoolDays.slice(0, lookahead);
  // The unit must end on one of the next `lookahead` school days: its last
  // day is not before the first of them and comes before the one after.
  if (window.length === 0 || end < window[0]!) return null;
  const after = input.schoolDays[lookahead];
  if (!after || end >= after) return null;
  const start = input.nextPacingStart;
  return input.schoolDays.find((d) => d > end && (!start || d >= start)) ?? null;
}

/**
 * The lookahead for a live pin (version and unit), or null: no pin, a unit
 * with no pacing end, no next unit, or the unit ends later than the
 * lookahead.
 */
export async function nextUnitLookahead(
  db: DbLike,
  input: { learnerId: string; curriculumVersionId: string | null; unitId: string | null; now?: Date },
): Promise<NextUnitLookahead | null> {
  if (!input.curriculumVersionId || !input.unitId) return null;
  const res = await db.execute(sql`
    SELECT id::text AS id, pacing_start, pacing_end
      FROM curriculum_version_units
     WHERE version_id = ${input.curriculumVersionId}::uuid
     ORDER BY term_number NULLS LAST, order_index, id`);
  const units = (Array.isArray(res) ? res : res?.rows ?? []) as Array<{ id: string; pacing_start: unknown; pacing_end: unknown }>;
  const at = units.findIndex((u) => u.id === input.unitId);
  if (at < 0 || at + 1 >= units.length) return null;
  const current = units[at]!;
  const next = units[at + 1]!;
  const currentPacingEnd = isoDate(current.pacing_end);
  if (!currentPacingEnd) return null;
  // Enough school days to reach past a break between the two units.
  const schoolDays = await upcomingSchoolDays(db, input.learnerId, 30, input.now);
  const on = nextUnitStartDay({ schoolDays, currentPacingEnd, nextPacingStart: isoDate(next.pacing_start) });
  return on ? { nextUnitId: next.id, on } : null;
}
