/**
 * PreK first-lesson probe → assessment-svc observation evidence (audit item
 * B07; K12-5 observation ladder).
 *
 * A lesson-shell session served from a PRE_K-labelled content pack (today:
 * Nova's `math-prek-fall-2026`) carries a server-held PROBE BINDING
 * (`lessonShell.prekObservationProbes`): which steps run an activity whose
 * rubric has the observation-ladder criterion, and which `k12w5-prek-*`
 * skill each one observes. When the session completes, every bound step
 * becomes ONE observation on the four-state ladder, derived ONLY from facts
 * the server already holds:
 *
 *   no outcome for the step            → not_observed   (a state, never a score)
 *   response submitted in partner mode → partner_assisted
 *   result "support" / guided practice → prompted
 *   result "correct" (unsupported)     → independent
 *   result "incorrect"                 → (no ladder record — an incorrect
 *                                         attempt is neither demonstrated nor
 *                                         "not observed"; the ordinary mastery
 *                                         path already records the miss)
 *   unscored kinds (accepted/recorded) → (no record — nothing was observed)
 *
 * The observations ride the completion transaction as outbox rows — one row
 * per observed SKILL, each carrying its steps with per-step idempotency keys
 * (`<sessionId>:step:<stepId>:<skillId>`) — and the existing drain delivers
 * them to assessment-svc's internal intake with service auth. Nothing here
 * moves mastery: the mastery observation path is untouched, and a PreK
 * ladder level is never folded into a brain state or a BKT row.
 */
import { and, eq, inArray } from "drizzle-orm";
import { enqueueAdaptiveEvent, lessonShellEvents } from "@aivo/db";
import { getSeedGraph, PREK_OBSERVATION_LEVELS, type PreKObservationLevel } from "@aivo/skill-graphs";
import type { ContentPack } from "@aivo/content-pack";
import type { AnswerResult, PracticeEvidence, StepOutcome } from "@aivo/lesson-shell";
import type { OutboxDbLike } from "./mastery-signal-emitter.js";

export { PREK_OBSERVATION_LEVELS };
export type { PreKObservationLevel };

/** assessment-svc's internal intake (service token only). */
export const PREK_PROBE_INTAKE_PATH = "/api/assessment/internal/prek-observations";
/** Outbox event type for one (session, skill) batch of probe observations. */
export const PREK_PROBE_EVENT_TYPE = "learning.prek_probe_observations";
/** Outbox audience; `deliverLearningOutboxRow` routes it to ASSESSMENT_SVC_URL. */
export const PREK_PROBE_AUDIENCE = "assessment-svc";
/** The rubric criterion id a PRE_K pack puts on every observation-ladder check. */
export const PREK_OBSERVATION_CRITERION_ID = "observation";
export const PREK_GRAPH_ID_PREFIX = "k12w5-prek-";

export interface PrekProbe {
  /** The lesson-shell step id that ran the activity. */
  stepId: string;
  /** `aivo.<subject>.prek.<slug>` — a skill of a `k12w5-prek-*` graph. */
  skillId: string;
  graphId: string;
  /** The pack activity id (provenance only). */
  activityId: string | null;
  criterionId: string;
}

/** Server-held binding persisted at `lessonShell.prekObservationProbes`. */
export interface PrekProbeBinding {
  contentPackId: string;
  contentPackVersion: string;
  gradeBand: "PRE_K";
  probes: PrekProbe[];
}

/** The binding on a shell session, or null when the session is not a PRE_K probe lesson. */
export function prekProbeBindingOf(shell: { prekObservationProbes?: unknown } | null | undefined): PrekProbeBinding | null {
  const raw = shell?.prekObservationProbes as Partial<PrekProbeBinding> | null | undefined;
  if (!raw || typeof raw !== "object") return null;
  if (raw.gradeBand !== "PRE_K") return null;
  if (typeof raw.contentPackId !== "string" || !raw.contentPackId) return null;
  if (!Array.isArray(raw.probes) || raw.probes.length === 0) return null;
  const probes: PrekProbe[] = [];
  for (const p of raw.probes) {
    if (!p || typeof p !== "object") continue;
    const probe = p as Partial<PrekProbe>;
    if (typeof probe.stepId !== "string" || typeof probe.skillId !== "string" || typeof probe.graphId !== "string") continue;
    if (!probe.graphId.startsWith(PREK_GRAPH_ID_PREFIX)) continue;
    probes.push({
      stepId: probe.stepId,
      skillId: probe.skillId,
      graphId: probe.graphId,
      activityId: typeof probe.activityId === "string" ? probe.activityId : null,
      criterionId: typeof probe.criterionId === "string" ? probe.criterionId : PREK_OBSERVATION_CRITERION_ID,
    });
  }
  if (probes.length === 0) return null;
  return {
    contentPackId: raw.contentPackId,
    contentPackVersion: typeof raw.contentPackVersion === "string" ? raw.contentPackVersion : "",
    gradeBand: "PRE_K",
    probes,
  };
}

/**
 * Pure: build the binding for a shell lesson composed from a PRE_K pack.
 * `stepIdByActivityId` is the composer's map from pack activity id to the
 * lesson-shell step that runs it. Only activities whose rubric carries the
 * observation criterion AND whose skill belongs to one of the pack's
 * `k12w5-prek-*` graphs become probes; a pack that is not PRE_K-labelled,
 * or yields no probe, binds nothing (null).
 */
export function prekProbeBindingFromPack(
  pack: Pick<ContentPack, "id" | "version" | "gradeBand" | "skillGraphRefs" | "activities">,
  stepIdByActivityId: Readonly<Record<string, string>>,
): PrekProbeBinding | null {
  if (pack.gradeBand !== "PRE_K") return null;
  const graphs = pack.skillGraphRefs
    .filter((id) => id.startsWith(PREK_GRAPH_ID_PREFIX))
    .map((id) => getSeedGraph(id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));
  const graphOfSkill = new Map<string, string>();
  for (const g of graphs) for (const s of g.skills) graphOfSkill.set(s.id, g.id);
  const probes: PrekProbe[] = [];
  for (const activity of pack.activities) {
    const criterion = activity.rubric?.criteria.find((c) => c.id === PREK_OBSERVATION_CRITERION_ID);
    if (!criterion) continue;
    const stepId = stepIdByActivityId[activity.id];
    if (!stepId) continue;
    const graphId = graphOfSkill.get(activity.skillId);
    if (!graphId) continue;
    probes.push({ stepId, skillId: activity.skillId, graphId, activityId: activity.id, criterionId: criterion.id });
  }
  if (probes.length === 0) return null;
  return { contentPackId: pack.id, contentPackVersion: pack.version, gradeBand: "PRE_K", probes };
}

/** The server facts one bound step's ladder level is derived from. */
export interface PrekProbeStepFacts {
  /** The step's durable outcome, or null when the session recorded none. */
  outcome: { result: AnswerResult; practice?: PracticeEvidence } | null;
  /** A `response_submitted` event for this step carried `inputMode: "partner"`. */
  partnerAssisted: boolean;
}

/**
 * Pure: the ladder level for one step, or null when no ladder state fits
 * (incorrect attempt, unscored kind). See the module header for the rule.
 */
export function derivePrekProbeLevel(facts: PrekProbeStepFacts): PreKObservationLevel | null {
  if (!facts.outcome) return "not_observed";
  if (facts.partnerAssisted) return "partner_assisted";
  const { result, practice } = facts.outcome;
  if (result === "support" || practice === "guided") return "prompted";
  if (result === "correct") return "independent";
  return null;
}

export interface PrekProbeObservation {
  stepId: string;
  skillId: string;
  graphId: string;
  activityId: string | null;
  level: PreKObservationLevel;
  observedAt: string;
}

/**
 * Pure: every bound step → its observation (steps with no ladder state are
 * left out). `partnerStepIds` are the steps whose submitted response was
 * given in partner mode (server event ledger). `observedAt` is the step's
 * own answer time when it has one, else the completion instant.
 */
export function collectPrekProbeObservations(
  binding: PrekProbeBinding,
  outcomes: readonly StepOutcome[],
  partnerStepIds: ReadonlySet<string>,
  completedAt: Date,
): PrekProbeObservation[] {
  const latestByStep = new Map<string, StepOutcome>();
  for (const o of outcomes) {
    const prev = latestByStep.get(o.stepId);
    if (!prev || Date.parse(o.answeredAt) >= Date.parse(prev.answeredAt)) latestByStep.set(o.stepId, o);
  }
  const out: PrekProbeObservation[] = [];
  const seen = new Set<string>();
  for (const probe of binding.probes) {
    const key = `${probe.stepId}:${probe.skillId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const outcome = latestByStep.get(probe.stepId) ?? null;
    const level = derivePrekProbeLevel({
      outcome: outcome ? { result: outcome.result, practice: outcome.practice } : null,
      partnerAssisted: partnerStepIds.has(probe.stepId),
    });
    if (!level) continue;
    const at = outcome?.answeredAt && !Number.isNaN(Date.parse(outcome.answeredAt)) ? new Date(outcome.answeredAt) : completedAt;
    out.push({
      stepId: probe.stepId,
      skillId: probe.skillId,
      graphId: probe.graphId,
      activityId: probe.activityId,
      level,
      observedAt: at.toISOString(),
    });
  }
  return out;
}

/** Steps of this session whose submitted response was given in partner mode (server ledger). */
export async function loadPartnerAssistedStepIds(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  sessionId: string,
  stepIds: readonly string[],
): Promise<Set<string>> {
  if (stepIds.length === 0) return new Set();
  const rows = (await db
    .select({ stepId: lessonShellEvents.stepId, payload: lessonShellEvents.payload })
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, sessionId),
        eq(lessonShellEvents.eventType, "response_submitted"),
        inArray(lessonShellEvents.stepId, [...stepIds]),
      ),
    )) as Array<{ stepId: string | null; payload: unknown }>;
  const out = new Set<string>();
  for (const r of rows) {
    const mode = (r.payload as { inputMode?: unknown } | null)?.inputMode;
    if (r.stepId && mode === "partner") out.add(r.stepId);
  }
  return out;
}

/** Per-step idempotency key — the intake's unique (tenant, key). */
export function prekProbeObservationKey(sessionId: string, stepId: string, skillId: string): string {
  return `${sessionId}:step:${stepId}:${skillId}`;
}

/** Per-(session, skill) outbox row key. */
export function prekProbeOutboxKey(sessionId: string, skillId: string): string {
  return `prek-probe:${sessionId}:${skillId}`;
}

/** The intake body one outbox row carries (assessment-svc internal contract). */
export interface PrekProbeIntakePayload {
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
 * Replaying the completion (or the reconciler) conflicts away on the row
 * key; a replayed delivery conflicts away on the per-step keys inside
 * assessment-svc. Returns what was enqueued (rows already present count as
 * zero, like every other emitter here).
 */
export async function enqueuePrekProbeObservations(
  db: OutboxDbLike,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    binding: Pick<PrekProbeBinding, "contentPackId" | "contentPackVersion">;
    observations: readonly PrekProbeObservation[];
    correlationId?: string;
  },
): Promise<{ enqueued: number; skillIds: string[]; observations: number }> {
  const bySkill = new Map<string, PrekProbeObservation[]>();
  for (const o of input.observations) {
    const list = bySkill.get(o.skillId) ?? [];
    list.push(o);
    bySkill.set(o.skillId, list);
  }
  let enqueued = 0;
  const skillIds = [...bySkill.keys()].sort();
  for (const skillId of skillIds) {
    const list = bySkill.get(skillId)!;
    const payload: PrekProbeIntakePayload = {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      source: "first_lesson_probe",
      sessionRef: input.sessionId,
      contentPackId: input.binding.contentPackId,
      contentPackVersion: input.binding.contentPackVersion,
      observations: list.map((o) => ({
        skillId: o.skillId,
        level: o.level,
        activityRef: o.stepId,
        observedAt: o.observedAt,
        idempotencyKey: prekProbeObservationKey(input.sessionId, o.stepId, o.skillId),
      })),
    };
    const result = await enqueueAdaptiveEvent(db, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventType: PREK_PROBE_EVENT_TYPE,
      aggregateType: "lesson_session",
      aggregateId: input.sessionId,
      payload: payload as unknown as Record<string, unknown>,
      sourceService: "learning-svc",
      audience: PREK_PROBE_AUDIENCE,
      targetPath: PREK_PROBE_INTAKE_PATH,
      correlationId: input.correlationId,
      idempotencyKey: prekProbeOutboxKey(input.sessionId, skillId),
    });
    if (result.enqueued) enqueued += 1;
  }
  return { enqueued, skillIds, observations: input.observations.length };
}
