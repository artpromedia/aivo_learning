/**
 * BX02 item 5 — placement probe for subjects the baseline could not measure.
 *
 * A tutor whose subject's placement status is `insufficient_items` or
 * `not_measured` (the bank had no items for it) is NOT blocked behind the
 * baseline: its first lesson serves as a PLACEMENT PROBE — the learner works
 * the tutor's nearest entry lesson at or below their enrolled band, the serve
 * is labelled honestly (`lessonGoal.kind: "probe"`, typed `placementProbe`
 * payload), and the completion writes the resulting band to
 * `delivery_levels[subjectKey]` with source `placement_probe`.
 *
 * The band rule is deliberately coarse and SAYS SO (provisional, pending
 * psychometric sign-off — the probe is 3–6 graded template items, not an IRT
 * run): with the served template's grade span [lo, hi],
 *   accuracy ≥ 0.8 → hi      (comfortable at the top of the span)
 *   accuracy ≥ 0.5 → lo      (working at the span's floor)
 *   otherwise      → lo − 1  (one band below; floor K)
 * clamped to [K, enrolled]. One probe, one coarse level, honestly labelled —
 * strictly better than the silent enrolled-grade default it replaces.
 */
import { eq, sql } from "drizzle-orm";
import { brainStates, learners } from "@aivo/db";
import { GRADE_BANDS, gradeBandIndex, normalizeGradeBand, parseGradeSpan } from "@aivo/scoring";

export const PLACEMENT_PROBE_SOURCE = "placement_probe" as const;
export const PLACEMENT_PROBE_MIN_GRADED = 3;

export type PlacementProbeReason = "insufficient_items" | "not_measured";

export interface PlacementProbeContext {
  subjectKey: string;
  reason: PlacementProbeReason;
}

/**
 * The probe context for a prepare, or null when the subject needs no probe:
 * a probe runs only when the alignment's status map SAYS the subject's band
 * is an enrolled-grade backfill. Absent status map (pre-BX02 learners) → no
 * probe (their delivery_levels never carried backfills).
 */
export function placementProbeFor(
  alignment: Record<string, unknown>,
  subjectKey: string | null,
  mode: "lesson" | "homework",
): PlacementProbeContext | null {
  if (mode !== "lesson" || !subjectKey) return null;
  const statuses =
    alignment.delivery_levels_status && typeof alignment.delivery_levels_status === "object"
      ? (alignment.delivery_levels_status as Record<string, unknown>)
      : null;
  const status = statuses?.[subjectKey];
  if (status === "insufficient_items" || status === "not_measured") {
    return { subjectKey, reason: status };
  }
  return null;
}

/**
 * The band the tutor's own catalogue can probe at: the highest template span
 * floor at or below the enrolled band (else the lowest available), so the
 * B23 grade guard serves the nearest entry lesson instead of refusing.
 */
export function probeDeliveryLevel(
  templateGradeBands: ReadonlyArray<string | undefined>,
  enrolledBand: string | null,
): string | null {
  const enrolledIdx = (() => {
    const b = normalizeGradeBand(enrolledBand);
    return b ? gradeBandIndex(b) : null;
  })();
  const floors = templateGradeBands
    .map((span) => parseGradeSpan(span))
    .filter((s): s is NonNullable<ReturnType<typeof parseGradeSpan>> => s !== null)
    .map((s) => s.lo);
  if (floors.length === 0) return null;
  const atOrBelow = enrolledIdx === null ? floors : floors.filter((lo) => lo <= enrolledIdx);
  const pick = (atOrBelow.length > 0 ? Math.max(...atOrBelow) : Math.min(...floors));
  return GRADE_BANDS[Math.max(0, Math.min(pick, GRADE_BANDS.length - 1))] ?? null;
}

/** The coarse probe band from a completed probe session. Pure. */
export function probeBandFromAccuracy(opts: {
  independentCorrect: number;
  independentAttempted: number;
  templateGradeBand: string | undefined;
  enrolledBand: string | null;
  hasAccessBarrierOrDeclinedAid?: boolean;
}): string | null {
  if (opts.hasAccessBarrierOrDeclinedAid) return null;
  if (opts.independentAttempted < PLACEMENT_PROBE_MIN_GRADED) return null;
  const span = parseGradeSpan(opts.templateGradeBand);
  if (!span) return null;
  const accuracy = opts.independentCorrect / opts.independentAttempted;
  const raw = accuracy >= 0.8 ? span.hi : accuracy >= 0.5 ? span.lo : span.lo - 1;
  const enrolledIdx = (() => {
    const b = normalizeGradeBand(opts.enrolledBand);
    return b ? gradeBandIndex(b) : GRADE_BANDS.length - 1;
  })();
  const idx = Math.max(0, Math.min(raw, enrolledIdx));
  return GRADE_BANDS[idx] ?? null;
}

/**
 * Persist the probe's band: `delivery_levels[subjectKey]` on the learners row
 * AND the latest brain state (the same dual write the baseline finalizer and
 * the recommendation apply path use), status flipped to `placed`, source
 * labelled `placement_probe` so no reader mistakes it for an IRT placement.
 */
export async function applyPlacementProbeResult(
  tx: any,
  log: { info: (o: object, m?: string) => void; warn: (o: object, m?: string) => void },
  opts: { learnerId: string; subjectKey: string; band: string; sessionId: string },
): Promise<boolean> {
  const [learner] = await tx
    .select({ id: learners.id, curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(eq(learners.id, opts.learnerId))
    .limit(1);
  if (!learner) return false;
  const alignment =
    learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
      ? { ...(learner.curriculumAlignment as Record<string, unknown>) }
      : {};
  const levels =
    alignment.delivery_levels && typeof alignment.delivery_levels === "object"
      ? { ...(alignment.delivery_levels as Record<string, unknown>) }
      : {};
  const statuses =
    alignment.delivery_levels_status && typeof alignment.delivery_levels_status === "object"
      ? { ...(alignment.delivery_levels_status as Record<string, unknown>) }
      : {};
  const reasons =
    alignment.delivery_levels_reason && typeof alignment.delivery_levels_reason === "object"
      ? { ...(alignment.delivery_levels_reason as Record<string, unknown>) }
      : {};
  const sources =
    alignment.delivery_levels_source_by_subject &&
    typeof alignment.delivery_levels_source_by_subject === "object"
      ? { ...(alignment.delivery_levels_source_by_subject as Record<string, unknown>) }
      : {};
  // A θ-measured, provisional, deferred, or parent-approved band must never be
  // overwritten by a probe: the probe only fills insufficient/not_measured slots.
  if (statuses[opts.subjectKey] !== "insufficient_items" && statuses[opts.subjectKey] !== "not_measured") {
    return false;
  }
  levels[opts.subjectKey] = opts.band;
  statuses[opts.subjectKey] = "provisional";
  reasons[opts.subjectKey] = PLACEMENT_PROBE_SOURCE;
  sources[opts.subjectKey] = PLACEMENT_PROBE_SOURCE;
  const next = {
    ...alignment,
    delivery_levels: levels,
    delivery_levels_status: statuses,
    delivery_levels_reason: reasons,
    delivery_levels_source_by_subject: sources,
    delivery_levels_updated_at: new Date().toISOString(),
  };
  await tx.update(learners).set({ curriculumAlignment: next, updatedAt: new Date() }).where(eq(learners.id, opts.learnerId));
  await tx
    .update(brainStates)
    .set({ curriculumAlignment: next, updatedAt: new Date() })
    .where(
      eq(
        brainStates.id,
        sql`(SELECT id FROM brain_states WHERE learner_id = ${opts.learnerId} ORDER BY version DESC, created_at DESC LIMIT 1)`,
      ),
    );
  log.info(
    { event: "placement_probe.band_written", learnerId: opts.learnerId, subjectKey: opts.subjectKey, band: opts.band, sessionId: opts.sessionId },
    "placement probe wrote the subject's starting band (source placement_probe)",
  );
  return true;
}
