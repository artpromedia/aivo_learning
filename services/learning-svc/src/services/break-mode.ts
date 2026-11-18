/**
 * FX08 / LS-A (IX01-contracts.md §20): Learner home `breakMode` derivation.
 *
 * Resolves the child-safe break state for `GET /api/learning/learners/:learnerId/mission`:
 *   - `onBreak`: calendar truth in the learner's effective calendar timezone
 *     (`breakInEffect(eff, today)` over LEARNER + CLASSROOM + SCHOOL + DISTRICT).
 *   - `breakKind`: `"summer"` for a summer break, `"break"` for any other break,
 *     `null` when `onBreak === false`.
 *   - `upcoming`: `"next_year"` (`summer_bridge`) or `"next_term"` (`holiday_prep`)
 *     ONLY when `holidayPlans` is enabled for the tenant AND brain-svc's
 *     curriculum-context resolver (bounded to 2.5 s) returns an authoritative
 *     `breakTarget` accepted by `breakTargetFrom` with a valid `previewBand`
 *     and at least one non-empty objective text; `null` otherwise.
 *   - Calendar lookup failure returns `null` (so callers withhold class-goal
 *     copy rather than guessing).
 *
 * Strictly closed key set (`LEARNER_BREAK_MODE_KEYS`): no dates, bands, grades,
 * or delivery levels ever leave this module.
 */
import {
  LEARNER_BREAK_MODE_KEYS,
  type BreakModeKind,
  type BreakModeUpcoming,
  type LearnerBreakMode,
} from "@aivo/aivo-intelligence-contracts";
import { breakInEffect, resolveEffectiveCalendar } from "@aivo/db";
import { getTutorShell } from "@aivo/lesson-shell";
import { canonicalSubjectKey } from "@aivo/scoring";
import { isTenantFlagEnabled } from "../lib/tenant-flags.js";
import { learningRouteLog } from "../lib/route-log.js";
import { breakTargetFrom, previewWindowFor, todayInTimezone } from "./holiday-target.js";
import { fetchCurriculumContext } from "./instructional-target.js";

export const BREAK_MODE_RESOLVER_TIMEOUT_MS = 2_500;

export function missionSubjectForTutor(tutorSlug: string | null | undefined): string {
  if (typeof tutorSlug === "string" && tutorSlug.trim()) {
    const shell = getTutorShell(tutorSlug.trim());
    if (shell?.subject) {
      return canonicalSubjectKey(shell.subject) ?? shell.subject;
    }
  }
  return "math";
}

function freezeBreakMode(value: LearnerBreakMode): LearnerBreakMode {
  const shaped: LearnerBreakMode = {
    onBreak: value.onBreak,
    breakKind: value.breakKind,
    upcoming: value.upcoming,
  };
  // Invariant guard: exact key set (`onBreak`, `breakKind`, `upcoming`).
  const keys = Object.keys(shaped);
  if (
    keys.length !== LEARNER_BREAK_MODE_KEYS.length ||
    !LEARNER_BREAK_MODE_KEYS.every((k) => keys.includes(k))
  ) {
    throw new Error("LearnerBreakMode key invariant violated");
  }
  return shaped;
}

export interface ResolveLearnerBreakModeOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  learnerId: string;
  tenantId: string | null | undefined;
  tutorSlug?: string | null;
  subject?: string | null;
  correlationId?: string;
  now?: Date;
  timeoutMs?: number;
}

export async function resolveLearnerBreakMode(
  opts: ResolveLearnerBreakModeOptions,
): Promise<LearnerBreakMode | null> {
  const now = opts.now ?? new Date();
  let eff: Awaited<ReturnType<typeof resolveEffectiveCalendar>>;
  try {
    eff = await resolveEffectiveCalendar(opts.db, opts.learnerId);
  } catch (err) {
    learningRouteLog.logger.warn(
      { event: "mission.break_mode_calendar_failed", learnerId: opts.learnerId, err },
      "effective calendar read failed; returning breakMode: null",
    );
    return null;
  }

  if (!eff) {
    return freezeBreakMode({ onBreak: false, breakKind: null, upcoming: null });
  }

  const today = todayInTimezone(eff.timezone, now);
  const activeBreak = breakInEffect(eff, today);
  if (!activeBreak) {
    return freezeBreakMode({ onBreak: false, breakKind: null, upcoming: null });
  }

  const breakKind: BreakModeKind = activeBreak.kind === "summer" ? "summer" : "break";

  const holidayPlansEnabled = await isTenantFlagEnabled(opts.db, opts.tenantId, "holidayPlans");
  if (!holidayPlansEnabled) {
    return freezeBreakMode({ onBreak: true, breakKind, upcoming: null });
  }

  const subject =
    (typeof opts.subject === "string" && opts.subject.trim()
      ? canonicalSubjectKey(opts.subject.trim()) ?? opts.subject.trim()
      : null) ?? missionSubjectForTutor(opts.tutorSlug);

  let upcoming: BreakModeUpcoming | null = null;
  try {
    const context = await fetchCurriculumContext(
      opts.learnerId,
      subject,
      {
        correlationId: opts.correlationId,
        learnerId: opts.learnerId,
        signal: AbortSignal.timeout(opts.timeoutMs ?? BREAK_MODE_RESOLVER_TIMEOUT_MS),
      },
      today,
    );
    const degraded =
      !context ||
      context.deliveryMode === "degraded_fallback" ||
      context.curriculumSource === "grade_level_fallback" ||
      context.curriculumSource === "degraded_fallback" ||
      context.schoolingMode === "homeschool";
    if (!degraded) {
      const bt = breakTargetFrom(context);
      const window = previewWindowFor(bt, context);
      const hasObjectiveText =
        !!bt &&
        bt.objectives.some((o) => typeof o.text === "string" && o.text.trim().length > 0);
      if (bt && window && hasObjectiveText) {
        upcoming = bt.mode === "summer_bridge" ? "next_year" : "next_term";
      }
    }
  } catch {
    upcoming = null;
  }

  return freezeBreakMode({ onBreak: true, breakKind, upcoming });
}
