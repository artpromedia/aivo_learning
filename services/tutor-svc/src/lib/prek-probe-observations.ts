/**
 * PreK first-lesson probe — tutor-svc producer (audit item B07; K12-5
 * observation ladder).
 *
 * PRE_K-labelled content packs are served through tutor-svc's plan resolver
 * (agent sessions), not through the template-driven lesson shell. This
 * module is the PreK probe producer (learning-svc's dormant lesson-shell
 * producer was removed, O5): when a session's FINAL outcome is recorded against a plan
 * composed from a PRE_K pack, every verified deterministic-scorer
 * observation on a segment whose reviewed activity carries the
 * observation-ladder rubric criterion becomes ONE observation on the
 * four-state ladder, derived only from server-held facts:
 *
 *   partner / partner-assisted response method → partner_assisted
 *   correct with hints or scaffolds consumed     → prompted
 *   correct, unaided                             → independent
 *   incorrect                                    → (no ladder record)
 *   a probe segment with no observation at all   → not_observed (a state, never a score)
 *
 * Adult observations (`origin: adult_observation`) are NOT turned into probe
 * evidence here: an adult records those directly through assessment-svc's
 * adult route, where they are attributed to the adult. Nothing here moves
 * mastery; a ladder level never reaches a brain state or BKT row.
 *
 * The observations ride the outcome transaction as outbox rows — one per
 * observed skill, keyed `prek-probe:<sessionId>:<skillId>` — and the tutor
 * outbox drain delivers them to assessment-svc's internal intake with
 * service auth (per-observation idempotency keys make redelivery a no-op).
 */
import { enqueueAdaptiveEvent } from "@aivo/db";
import { getSeedGraph, PREK_OBSERVATION_LEVELS, type PreKObservationLevel } from "@aivo/skill-graphs";
import type { ContentPack } from "@aivo/content-pack";
import type { TutorLearningPlanV2 } from "@aivo/aivo-intelligence-contracts";
import type { SegmentObservationInput } from "../agent/outcome-updater.js";
import { TUTOR_OUTBOX_SOURCE } from "./lms-activity-event.js";

export { PREK_OBSERVATION_LEVELS };
export type { PreKObservationLevel };

/** assessment-svc's internal intake (service token only). */
export const PREK_PROBE_INTAKE_PATH = "/api/assessment/internal/prek-observations";
/** Outbox audience; `deliverTutorOutboxRow` routes it to ASSESSMENT_SVC_URL. */
export const PREK_PROBE_AUDIENCE = "assessment-svc" as const;
export const PREK_PROBE_EVENT_TYPE = "tutor.prek_probe_observations";
/** The rubric criterion id a PRE_K pack puts on every observation-ladder check. */
export const PREK_OBSERVATION_CRITERION_ID = "observation";
export const PREK_GRAPH_ID_PREFIX = "k12w5-prek-";

const PARTNER_METHODS = new Set(["partner", "partner_assisted", "partner-assisted"]);

export interface PlanPrekProbe {
  segmentId: string;
  activityId: string;
  skillId: string;
  graphId: string;
}

/**
 * Pure: the probe points of a plan composed from a PRE_K pack — every
 * (segment, activity) whose activity carries the observation criterion and
 * whose skill belongs to one of the pack's `k12w5-prek-*` graphs. A pack
 * that is not PRE_K-labelled binds nothing.
 */
export function planPrekProbes(
  plan: Pick<TutorLearningPlanV2, "segments">,
  pack: Pick<ContentPack, "gradeBand" | "skillGraphRefs" | "activities"> | null | undefined,
): PlanPrekProbe[] {
  if (!pack || pack.gradeBand !== "PRE_K") return [];
  const graphOfSkill = new Map<string, string>();
  for (const graphId of pack.skillGraphRefs) {
    if (!graphId.startsWith(PREK_GRAPH_ID_PREFIX)) continue;
    const graph = getSeedGraph(graphId);
    if (!graph) continue;
    for (const skill of graph.skills) graphOfSkill.set(skill.id, graph.id);
  }
  if (graphOfSkill.size === 0) return [];
  const activities = new Map(pack.activities.map((a) => [a.id, a]));
  const probes: PlanPrekProbe[] = [];
  const seen = new Set<string>();
  for (const segment of plan.segments) {
    for (const activityId of segment.activityRefs) {
      const activity = activities.get(activityId);
      if (!activity) continue;
      if (!activity.rubric?.criteria.some((c) => c.id === PREK_OBSERVATION_CRITERION_ID)) continue;
      const graphId = graphOfSkill.get(activity.skillId);
      if (!graphId) continue;
      const key = `${segment.segmentId}:${activity.skillId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      probes.push({ segmentId: segment.segmentId, activityId, skillId: activity.skillId, graphId });
    }
  }
  return probes;
}

/** Pure: the ladder level one verified scorer observation demonstrates, or null. */
export function derivePlanPrekLevel(
  observation: Pick<SegmentObservationInput, "origin" | "isCorrect" | "hintsUsed" | "scaffoldsUsed" | "responseMethod"> | null,
): PreKObservationLevel | null {
  if (!observation) return "not_observed";
  if (observation.origin !== "deterministic_scorer") return null;
  if (observation.responseMethod && PARTNER_METHODS.has(String(observation.responseMethod).toLowerCase())) return "partner_assisted";
  if (!observation.isCorrect) return null;
  if ((observation.hintsUsed ?? 0) > 0 || (observation.scaffoldsUsed ?? 0) > 0) return "prompted";
  return "independent";
}

export interface PlanPrekProbeObservation {
  segmentId: string;
  activityId: string;
  skillId: string;
  graphId: string;
  level: PreKObservationLevel;
  observedAt: string;
}

/**
 * Pure: probe points × the session's observations → ladder observations.
 * Only VERIFIED deterministic-scorer observations count (an observation
 * whose linkage is not verified proves nothing about the segment); a probe
 * segment with no observation at all is `not_observed`.
 */
export function collectPlanPrekProbeObservations(
  probes: readonly PlanPrekProbe[],
  observations: readonly SegmentObservationInput[],
  completedAt: Date,
): PlanPrekProbeObservation[] {
  const bySegment = new Map<string, SegmentObservationInput>();
  for (const o of observations) {
    if (o.origin !== "deterministic_scorer") continue;
    if (o.linkage && o.linkage.linkStatus !== "verified") continue;
    const prev = bySegment.get(o.segmentId);
    if (!prev || Date.parse(o.observedAt) >= Date.parse(prev.observedAt)) bySegment.set(o.segmentId, o);
  }
  const out: PlanPrekProbeObservation[] = [];
  for (const probe of probes) {
    const observation = bySegment.get(probe.segmentId) ?? null;
    const level = derivePlanPrekLevel(observation);
    if (!level) continue;
    const at = observation?.observedAt && !Number.isNaN(Date.parse(observation.observedAt)) ? new Date(observation.observedAt) : completedAt;
    out.push({ ...probe, level, observedAt: at.toISOString() });
  }
  return out;
}

/** Per-observation idempotency key — the intake's unique (tenant, key). */
export function planPrekObservationKey(sessionId: string, segmentId: string, skillId: string): string {
  return `${sessionId}:segment:${segmentId}:${skillId}`;
}
/** Per-(session, skill) outbox row key. */
export function planPrekOutboxKey(sessionId: string, skillId: string): string {
  return `prek-probe:${sessionId}:${skillId}`;
}

/** The intake body one outbox row carries (assessment-svc internal contract). */
export interface PlanPrekProbeIntakePayload {
  tenantId: string;
  learnerId: string;
  source: "first_lesson_probe";
  sessionRef: string;
  contentPackId: string;
  contentPackVersion: string;
  observations: Array<{
    skillId: string;
    level: PreKObservationLevel;
    activityRef: string;
    observedAt: string;
    idempotencyKey: string;
  }>;
}

/**
 * Enqueue ONE outbox row per observed skill on the caller's transaction.
 * A replayed outcome conflicts away on the row key; a redelivery conflicts
 * away on the per-observation keys inside assessment-svc.
 */
export async function enqueuePlanPrekProbeObservations(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    pack: Pick<ContentPack, "id" | "version">;
    observations: readonly PlanPrekProbeObservation[];
    correlationId?: string;
  },
): Promise<{ enqueued: number; skillIds: string[]; observations: number }> {
  const bySkill = new Map<string, PlanPrekProbeObservation[]>();
  for (const o of input.observations) {
    const list = bySkill.get(o.skillId) ?? [];
    list.push(o);
    bySkill.set(o.skillId, list);
  }
  const skillIds = [...bySkill.keys()].sort();
  let enqueued = 0;
  for (const skillId of skillIds) {
    const list = bySkill.get(skillId)!;
    const payload: PlanPrekProbeIntakePayload = {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      source: "first_lesson_probe",
      sessionRef: input.sessionId,
      contentPackId: input.pack.id,
      contentPackVersion: input.pack.version,
      observations: list.map((o) => ({
        skillId: o.skillId,
        level: o.level,
        activityRef: o.activityId,
        observedAt: o.observedAt,
        idempotencyKey: planPrekObservationKey(input.sessionId, o.segmentId, o.skillId),
      })),
    };
    const result = await enqueueAdaptiveEvent(tx, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventType: PREK_PROBE_EVENT_TYPE,
      aggregateType: "tutor_session",
      aggregateId: input.sessionId,
      payload: payload as unknown as Record<string, unknown>,
      sourceService: TUTOR_OUTBOX_SOURCE,
      audience: PREK_PROBE_AUDIENCE,
      targetPath: PREK_PROBE_INTAKE_PATH,
      correlationId: input.correlationId,
      idempotencyKey: planPrekOutboxKey(input.sessionId, skillId),
    });
    if (result.enqueued) enqueued += 1;
  }
  return { enqueued, skillIds, observations: input.observations.length };
}
