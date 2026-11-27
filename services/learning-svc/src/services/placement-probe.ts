/**
 * BX02 item 5 — placement probe for subjects the baseline could not measure.
 *
 * A tutor whose subject's placement status is `insufficient_items` or
 * `not_measured` (the bank had no items for it) is NOT blocked behind the
 * baseline: its first lesson serves as a PLACEMENT PROBE — the learner works
 * the tutor's nearest entry lesson at or below their enrolled band, the serve
 * is labelled honestly (`lessonGoal.kind: "probe"`, typed `placementProbe`
 * payload), and the completion proposes the resulting band for consent
 * (J4 / D2): a pending `placement_probe_pending[subjectKey]` marker on the
 * learner plus an outbox request that becomes a recommendation-svc placement
 * recommendation, decided under the D3 approver rule. Only an approval writes
 * `delivery_levels[subjectKey]` (status `provisional`, source `placement_probe`).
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
import { OWNER_COMMAND_TARGETS, enqueueAdaptiveEvent, enqueueOwnerCommand, learners } from "@aivo/db";
import { GRADE_BANDS, gradeBandIndex, normalizeGradeBand, parseGradeSpan } from "@aivo/scoring";

export const PLACEMENT_PROBE_SOURCE = "placement_probe" as const;
export const PLACEMENT_PROBE_MIN_GRADED = 3;
export const PLACEMENT_CONSENT_PATH = "/api/recommendations/internal/placement-consent";
const PLACEMENT_PROBE_CONSENT_EVENT = "learning.placement_probe_consent_requested";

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
  // A probe already waiting for consent is not served again.
  const pending =
    alignment.placement_probe_pending && typeof alignment.placement_probe_pending === "object"
      ? (alignment.placement_probe_pending as Record<string, unknown>)
      : null;
  if (pending?.[subjectKey]) return null;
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
 * Propose the probe's band for consent (J4 / D2). Records
 * `placement_probe_pending[subjectKey]` on the learner (so the probe is not
 * re-served while it waits) and enqueues the recommendation-svc placement
 * consent request in the same transaction. The band itself is written only
 * when an approver accepts the recommendation. A θ-measured, provisional or
 * approved band is never touched: only insufficient/not_measured slots.
 */
export async function applyPlacementProbeResult(
  tx: any,
  log: { info: (o: object, m?: string) => void; warn: (o: object, m?: string) => void },
  opts: { learnerId: string; subjectKey: string; band: string; sessionId: string },
): Promise<boolean> {
  const [learner] = await tx
    .select({ id: learners.id, tenantId: learners.tenantId, curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(eq(learners.id, opts.learnerId))
    .limit(1);
  if (!learner) return false;
  const alignment =
    learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
      ? { ...(learner.curriculumAlignment as Record<string, unknown>) }
      : {};
  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {};
  const statuses = obj(alignment.delivery_levels_status);
  const reason = statuses[opts.subjectKey];
  if (reason !== "insufficient_items" && reason !== "not_measured") return false;
  const levels = obj(alignment.delivery_levels);
  const currentBand = typeof levels[opts.subjectKey] === "string" ? (levels[opts.subjectKey] as string) : null;
  const requestedAt = new Date().toISOString();
  const pending = obj(alignment.placement_probe_pending);
  pending[opts.subjectKey] = { band: opts.band, sessionId: opts.sessionId, requestedAt };
  await tx
    .update(learners)
    .set({ curriculumAlignment: { ...alignment, placement_probe_pending: pending }, updatedAt: new Date() })
    .where(eq(learners.id, opts.learnerId));
  // J4.2 single writer: the brain-state mirror of the marker goes through
  // brain-svc's inbox (same tx as the learner write); only the marker key
  // is merged — the band is not written.
  await enqueueOwnerCommand(tx, {
    target: OWNER_COMMAND_TARGETS.brainStateCommands,
    commandType: "brain.recommendation_effect.apply",
    tenantId: learner.tenantId,
    learnerId: opts.learnerId,
    sourceService: "learning-svc",
    sourceEventId: opts.sessionId,
    observedAt: new Date(requestedAt),
    payload: {
      recommendationType: "placement_probe_pending",
      effects: [{ kind: "merge", field: "curriculumAlignment", patch: { placement_probe_pending: pending } }],
    },
    idempotencyKey: `placement_probe_pending:${opts.sessionId}:${opts.subjectKey}`,
  });
  await enqueueAdaptiveEvent(tx, {
    tenantId: learner.tenantId,
    learnerId: opts.learnerId,
    eventType: PLACEMENT_PROBE_CONSENT_EVENT,
    aggregateType: "lesson_session",
    aggregateId: opts.sessionId,
    payload: {
      learnerId: opts.learnerId,
      tenantId: learner.tenantId,
      probe: { subjectKey: opts.subjectKey, band: opts.band, currentBand, reason, sessionId: opts.sessionId },
    },
    sourceService: "learning-svc",
    audience: "recommendation-svc",
    targetPath: PLACEMENT_CONSENT_PATH,
    idempotencyKey: `placement_probe_consent:${opts.sessionId}:${opts.subjectKey}`,
  });
  log.info(
    { event: "placement_probe.consent_requested", learnerId: opts.learnerId, subjectKey: opts.subjectKey, band: opts.band, sessionId: opts.sessionId },
    "placement probe proposed the subject's starting band for consent (source placement_probe)",
  );
  return true;
}
