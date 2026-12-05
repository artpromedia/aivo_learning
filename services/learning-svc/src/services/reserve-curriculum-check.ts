/**
 * CC9 (audit S4): the live class curriculum a reserve row is checked against
 * before the offline envelope route hands it to a device.
 *
 * The Lesson Shell needs no such check: prepare re-resolves the live target
 * and claims only a row with the exact grounding key. The offline route
 * returned any ready, unexpired row, so a device could keep teaching a unit
 * the class had left. This module resolves the target the way a reserve fill
 * request does (a plain lesson launch: `implicitHolidayItem`, not
 * supplemental) and returns the same pin prepare records on the row
 * (`taughtCurriculumPins`).
 *
 * Returns null when the live curriculum cannot be read: an unknown tutor, the
 * resolver unreachable or switched off (`context` null), or a throw. The
 * caller then keeps the row, which is the pre-CC9 behaviour, rather than
 * emptying a device's offline lessons because a dependency is down.
 */
import { getTutorShell } from "@aivo/lesson-shell";
import { isTutorKey } from "@aivo/billing-entitlements";
import { resolveInstructionalTarget, taughtCurriculumPins } from "./instructional-target.js";
import type { ReserveCurriculumPin } from "./lesson-reserve.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export async function liveReserveCurriculumPin(
  db: DbLike,
  input: { tenantId: string; learnerId: string; tutorSlug: string; correlationId?: string | null },
): Promise<ReserveCurriculumPin | null> {
  if (!isTutorKey(input.tutorSlug)) return null;
  const shell = getTutorShell(input.tutorSlug);
  if (!shell) return null;
  try {
    const bundle = await resolveInstructionalTarget({
      learnerId: input.learnerId,
      subject: shell.subject,
      tenantId: input.tenantId,
      db,
      ctx: { learnerId: input.learnerId, correlationId: input.correlationId ?? undefined },
      implicitHolidayItem: true,
    });
    if (!bundle.context) return null;
    const pins = taughtCurriculumPins(bundle);
    return { curriculumVersionId: pins.curriculumVersionId, unitId: pins.curriculumUnitId };
  } catch {
    return null;
  }
}
