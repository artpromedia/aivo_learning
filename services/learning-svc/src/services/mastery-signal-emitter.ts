import { durableEventFrame, publishDurableEvent, type DurableEventConnect } from "./durable-events.js";
/**
 * Mastery-signal emission to recommendation-svc + mastery-svc (ADR 0011
 * Phase 1/8 — durable, authenticated, never fire-and-forget).
 *
 * State-changing evidence hops are TRANSACTIONAL-OUTBOX rows: the emitters
 * enqueue into adaptive_event_outbox (same database as the session state)
 * and the fleet-safe drain worker (index.ts) delivers with the canonical
 * internal service client — signed service identity, audience, tenant
 * scope, correlation/idempotency headers, response.ok inspection, bounded
 * retry, dead-letter. A recommendation-svc outage delays candidates; it
 * can no longer silently sever the evidence pipeline.
 */
import {
  callInternalService,
  type ServiceCallResult,
} from "@aivo/security";
import { enqueueAdaptiveEvent, type OutboxDeliveryRow } from "@aivo/db";
import { emitLessonLmsActivityEvent, type LessonLmsContext } from "./lms-activity-event.js";

const RECOMMENDATION_SVC_URL = process.env.RECOMMENDATION_SVC_URL ?? "http://localhost:3066";
const MASTERY_SVC_URL = process.env.MASTERY_SVC_URL ?? "http://localhost:3067";
// CC-08: brain-svc is the owner of brain_states; its command inbox is an
// outbox audience like the other two (same default as lesson-shell.ts).
const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL ?? "http://localhost:3002";
// BX04: engagement-svc consumes lesson.completed and owns the XP award.
const ENGAGEMENT_SVC_URL = process.env.ENGAGEMENT_SVC_URL ?? "http://localhost:3008";
/**
 * B07: assessment-svc owns PreK observation evidence and its internal
 * intake. learning-svc's own PreK probe producer was removed (O5: nothing
 * wrote its binding; tutor-svc's producer serves PRE_K packs); the route
 * stays so any row addressed to assessment-svc is still delivered. Read per
 * delivery so a reconfigured pod routes without a restart; the dev default
 * is assessment-svc's local port.
 */
export function assessmentSvcBaseUrl(): string | null {
  const configured = process.env.ASSESSMENT_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3012";
}
const SERVICE_NAME = "learning-svc";

/**
 * IX04: integration-svc's LMS activity intake. Read per delivery (not at
 * module load) so a reconfigured pod routes without a restart. Production
 * FAILS CLOSED when unset — the row dead-letters as unroutable (visible in
 * the backlog), never silently posts to a localhost default; development
 * falls back to the local port.
 */
export function integrationSvcBaseUrl(): string | null {
  const configured = process.env.INTEGRATION_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3068";
}

/** Structural slice of the Drizzle handle used for outbox enqueue. */
export interface OutboxDbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

/** P0 local-model rollout flag. OFF (default) → the model sink is dormant and nothing changes. */
export function masteryModelEnabled(): boolean {
  const v = String(process.env.AIVO_MASTERY_MODEL_ENABLED ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on" || v === "enabled";
}

export function profileRecommendationsV2Enabled(): boolean {
  const raw = process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2;
  // Sprint 5: the v2 recommendation loop is the system of record — default
  // ON when unset; set the env var to 0/false/off to explicitly disable.
  if (!raw) return true;
  const v = String(raw).trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no" || v === "off");
}

import { masteryLevelFromScore } from "@aivo/scoring";
import { alignmentWithGovernedPlacements } from "./adaptive-lesson-planner.js";

// Canonical bucketing — single source of truth in @aivo/scoring (Sprint 7).
export { masteryLevelFromScore };

/**
 * WS1.5: Build the ramp's `currentProfile` from the SAME governed placement
 * overlay (`alignmentWithGovernedPlacements`) that the lesson planner serves
 * from — never from raw `learners.curriculum_alignment` alone.
 */
export function buildRampCurrentProfile(args: {
  rawAlignment: unknown;
  academicPlacements: Parameters<typeof alignmentWithGovernedPlacements>[1];
  learnerGradeLevel?: string | null;
  baselineCompletedAt?: string;
}): {
  gradeBand?: string;
  deliveryLevel?: string;
  deliveryLevels?: Record<string, string>;
  baselineCompletedAt?: string;
} {
  const effective = (alignmentWithGovernedPlacements(
    args.rawAlignment,
    args.academicPlacements,
  ) ?? {}) as Record<string, unknown>;

  const deliveryLevelsRaw =
    effective.delivery_levels && typeof effective.delivery_levels === "object"
      ? (effective.delivery_levels as Record<string, unknown>)
      : null;
  const deliveryLevels: Record<string, string> = {};
  if (deliveryLevelsRaw) {
    for (const [k, v] of Object.entries(deliveryLevelsRaw)) {
      if (typeof v === "string" && v.trim()) {
        deliveryLevels[k] = v;
      }
    }
  }

  return {
    gradeBand:
      typeof effective.grade_band === "string"
        ? effective.grade_band
        : (args.learnerGradeLevel ?? undefined),
    deliveryLevel:
      typeof effective.delivery_level === "string" ? effective.delivery_level : undefined,
    ...(Object.keys(deliveryLevels).length > 0 ? { deliveryLevels } : {}),
    ...(args.baselineCompletedAt ? { baselineCompletedAt: args.baselineCompletedAt } : {}),
  };
}

export interface MasteryMovement {
  skillId: string;
  subjectId: string;
  /**
   * Canonical subject key (Wave C, G1 — `@aivo/scoring`
   * `canonicalSubjectKey`). Lets the recommendation generator scope
   * upward delivery-level candidates to the subject's OWN band and the
   * apply path write `delivery_levels[subjectKey]` instead of the
   * global level. Optional for emitters that predate the split.
   */
  subjectKey?: string;
  /** WS1.4: Grade band of the skill assessed (from the skill graph). */
  skillGradeBand?: string;
  /** Learner's operational delivery band when this evidence was earned. */
  deliveryBand?: string;
  before: number;
  after: number;
  /** Confidence of the recorded per-skill evidence, when available. */
  confidence?: number;
  /**
   * GEN-ED Curriculum Alignment (ADR 0013): the PUBLISHED curriculum this
   * evidence was earned against, when the session was curriculum-synced.
   * Recommendation candidates can then reference real objective ids instead
   * of free-form topic strings; absent for fallback/supplemental runs.
   */
  curriculumVersionId?: string | null;
  curriculumObjectiveIds?: string[];
  /**
   * Explicit IEP goal/skill-graph linkage (IMPLEMENTATION_REPORT.md
   * follow-up #5 — mirrors `@aivo/events` `GoalSkillLinks`). This mastery
   * movement is ALREADY keyed by `skillId`/`subjectId`, but neither is a
   * skill-graph identity by itself — this service has no `skillGraphId`
   * concept today, so the emitter NEVER derives one from `skillId`/
   * `subjectId`/`subjectKey` text. A caller that independently knows the
   * skill-graph pairing (e.g. a skill originating from a skill-graph-backed
   * curriculum objective) may attach it explicitly; every other caller
   * leaves this absent, which is the correct, honest default.
   */
  skillRefs?: { skillGraphId: string; skillId: string }[];
}

export function buildMasterySignals(movements: MasteryMovement[]): Array<{
  source: "lesson";
  metric: "mastery_signal";
  value: number;
  summary: string;
  metadata: Record<string, unknown>;
}> {
  return movements.map((m) => {
    const gradeCtx =
      m.skillGradeBand && m.deliveryBand
        ? { skillGradeBand: m.skillGradeBand, deliveryBand: m.deliveryBand }
        : undefined;
    return {
      source: "lesson" as const,
      metric: "mastery_signal" as const,
      value: m.after,
      summary: `Mastery moved ${(m.before * 100).toFixed(0)}% → ${(m.after * 100).toFixed(0)}% on ${m.skillId}.`,
      metadata: {
        skillId: m.skillId,
        subjectId: m.subjectId,
        ...(m.subjectKey ? { subjectKey: m.subjectKey } : {}),
        ...(m.skillGradeBand ? { skillGradeBand: m.skillGradeBand } : {}),
        before: m.before,
        after: m.after,
        ...masteryConfidenceMetadata(m.confidence),
        levelBefore: masteryLevelFromScore(m.before, gradeCtx),
        levelAfter: masteryLevelFromScore(m.after, gradeCtx),
        ...(m.curriculumVersionId ? { curriculumVersionId: m.curriculumVersionId } : {}),
        ...(m.curriculumObjectiveIds?.length
          ? { curriculumObjectiveIds: m.curriculumObjectiveIds }
          : {}),
        // Additive + optional (follow-up #5): present only when the caller
        // supplied explicit skill-graph refs for this movement.
        ...(m.skillRefs?.length ? { goalLinks: { skillRefs: m.skillRefs } } : {}),
      },
    };
  });
}

/**
 * Current-state peers for single-skill lessons (Phase 3, G1). A lesson
 * usually moves ONE skill, but the upward rule needs >= 3 distinct skills
 * sustained on-grade in a subject. Snapshot signals carry the subject's
 * OTHER known-strong skills alongside the real movement so sustained
 * mastery is visible; the generator excludes them from rebaseline/stall
 * math (kind: "snapshot" carries no movement).
 */
export interface MasterySnapshot {
  skillId: string;
  /** Current mastery score 0..1. */
  score: number;
  /** Confidence attached to the completed session that supplied this score. */
  confidence?: number;
  /** WS1.4: Grade band of the snapshot skill (from the skill graph). */
  skillGradeBand?: string;
}

function masteryConfidenceMetadata(confidence: number | undefined): { confidence?: number } {
  return typeof confidence === "number" && Number.isFinite(confidence) && confidence >= 0 && confidence <= 1
    ? { confidence }
    : {};
}

export function buildSnapshotSignals(
  snapshots: MasterySnapshot[],
  subject: { subjectId: string; subjectKey?: string; deliveryBand?: string },
): Array<{
  source: "lesson";
  metric: "mastery_signal";
  value: number;
  summary: string;
  metadata: Record<string, unknown>;
}> {
  return snapshots.map((s) => {
    const gradeCtx =
      s.skillGradeBand && subject.deliveryBand
        ? { skillGradeBand: s.skillGradeBand, deliveryBand: subject.deliveryBand }
        : undefined;
    return {
      source: "lesson" as const,
      metric: "mastery_signal" as const,
      value: s.score,
      summary: `Current mastery ${(s.score * 100).toFixed(0)}% on ${s.skillId} (snapshot).`,
      metadata: {
        kind: "snapshot",
        skillId: s.skillId,
        subjectId: subject.subjectId,
        ...(subject.subjectKey ? { subjectKey: subject.subjectKey } : {}),
        ...(s.skillGradeBand ? { skillGradeBand: s.skillGradeBand } : {}),
        before: s.score,
        after: s.score,
        ...masteryConfidenceMetadata(s.confidence),
        levelBefore: masteryLevelFromScore(s.score, gradeCtx),
        levelAfter: masteryLevelFromScore(s.score, gradeCtx),
      },
    };
  });
}

export async function emitMasterySignals(input: {
  /** Drizzle handle for the transactional outbox enqueue. */
  db: OutboxDbLike;
  tenantId: string;
  learnerId: string;
  /** Session id anchoring the idempotency key (one batch per completion). */
  sessionId?: string;
  movements: MasteryMovement[];
  /** Movements for recommendations before IEP-only refs are added. */
  recommendationMovements?: MasteryMovement[];
  /** Known-strong peer skills in the same subject (see buildSnapshotSignals). */
  snapshots?: MasterySnapshot[];
  currentProfile?: {
    deliveryLevel?: string;
    /** Per-subject bands from curriculum_alignment.delivery_levels (Wave C). */
    deliveryLevels?: Record<string, string>;
    gradeBand?: string;
    baselineCompletedAt?: string;
  };
  correlationId?: string;
}): Promise<void> {
  if (!profileRecommendationsV2Enabled()) return;
  if (input.movements.length === 0) return;
  const subjectRef = {
    subjectId: input.movements[0]!.subjectId,
    subjectKey: input.movements[0]!.subjectKey,
  };
  const idempotencyAnchor = input.sessionId ?? `${input.learnerId}:${Date.now()}`;
  await enqueueAdaptiveEvent(input.db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    eventType: "learning.mastery_signals",
    aggregateType: "lesson_session",
    aggregateId: input.sessionId,
    payload: {
      learnerId: input.learnerId,
      tenantId: input.tenantId,
      signals: [
        ...buildMasterySignals(input.recommendationMovements ?? input.movements),
        ...buildSnapshotSignals(input.snapshots ?? [], subjectRef),
      ],
      currentProfile: input.currentProfile ?? {},
    },
    sourceService: SERVICE_NAME,
    audience: "recommendation-svc",
    targetPath: "/api/recommendations/candidates",
    correlationId: input.correlationId,
    idempotencyKey: `mastery-signals:${idempotencyAnchor}`,
  });

  // IEP-01 / IEP-10: Completion paths provide refs from exact serving-graph
  // membership. When present, enqueue `brain.mastery.updated` for `iep-svc`
  // with probability metadata so consumers do not treat a 0..1 BKT estimate
  // as a native percent/frequency/duration measurement.
  const occurredAt = new Date().toISOString();
  for (const m of input.movements) {
    if (!m.skillRefs?.length) continue;
    const iepKey = `mastery-updated:${idempotencyAnchor}:${m.skillId}`;
    await enqueueAdaptiveEvent(input.db, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventType: "brain.mastery.updated",
      aggregateType: "lesson_session",
      aggregateId: input.sessionId,
      payload: {
        eventType: "brain.mastery.updated",
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        idempotencyKey: iepKey,
        occurredAt,
        payload: {
          skill: m.skillId,
          subject: m.subjectKey ?? m.subjectId,
          previousScore: m.before,
          newScore: m.after,
          scale: "probability_0_1",
          unit: "mastery_probability",
          channel: "supported",
          supportDetail: "model_mastery_probability",
          goalLinks: { skillRefs: m.skillRefs },
        },
      },
      sourceService: SERVICE_NAME,
      audience: "iep-svc",
      targetPath: "/api/iep/internal/events",
      correlationId: input.correlationId,
      idempotencyKey: iepKey,
    });
  }
}

/**
 * BX04 — the ONE lesson-completion reward event. Enqueued in the SAME
 * transaction as the completion claim (durable, exactly-once through the
 * engagement-svc idempotency on sessionId), and optionally delivered
 * synchronously right after commit so the completion response can echo the
 * award (`deliverLessonCompletedNow`); the drain worker's later delivery of
 * the same row answers alreadyAwarded and changes nothing.
 */
export interface LessonCompletedEventPayload {
  completionId?: string;
  masteryStatus?: "mastered" | "practice-completed" | "pending";
  evidenceOutcome?:
    | "mastered"
    | "progress"
    | "retained_learning"
    | "supported_practice"
    | "access_barrier"
    | "prerequisite_built"
    | "participation_only"
    | "pending_evidence";
  objectiveId?: string | null;
  targetSkillIds?: string[];
  contentVersion?: string | null;
  policyVersion?: string | null;
  taskOccurrenceId?: string | null;
  sessionId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string | null;
  subjectKey: string | null;
  mode: "lesson" | "homework";
  independentCorrect: number;
  supportedSteps: number;
  graphSkillIds: string[];
  firstTimeSkill: boolean;
  servedRole: string | null;
  deliveryBand: string | null;
  gradeBand: string | null;
  stars: number;
}

export async function emitLessonCompletedEvent(input: {
  db: OutboxDbLike;
  payload: LessonCompletedEventPayload;
  correlationId?: string;
  /**
   * IX04 — optional LMS provenance the completion route knows (completion
   * instant, curriculum unit, the LMS assignment the session started from).
   * Absent → the LMS event still carries tutor + graph skills + mastery.
   */
  lms?: LessonLmsContext;
}): Promise<void> {
  await enqueueAdaptiveEvent(input.db, {
    tenantId: input.payload.tenantId,
    learnerId: input.payload.learnerId,
    eventType: "learning.lesson_completed",
    aggregateType: "lesson_session",
    aggregateId: input.payload.sessionId,
    payload: input.payload as unknown as Record<string, unknown>,
    sourceService: SERVICE_NAME,
    audience: "engagement-svc",
    targetPath: "/api/engagement/internal/lesson-completed",
    correlationId: input.correlationId,
    idempotencyKey: `lesson-completed:${input.payload.sessionId}`,
  });
  // IX04: the LMS activity event — a SECOND outbox row on the same handle
  // (the completion transaction), built from an explicit allowlist: only
  // the identity/activity fields of the payload above are read; its bands,
  // counts and stars never reach an LMS. The integration-svc intake matches
  // it to the teacher's assignment; unassigned work posts nothing.
  await emitLessonLmsActivityEvent(
    input.db,
    {
      sessionId: input.payload.sessionId,
      tenantId: input.payload.tenantId,
      learnerId: input.payload.learnerId,
      tutorSlug: input.payload.tutorSlug,
      mode: input.payload.mode,
      graphSkillIds: input.payload.graphSkillIds,
    },
    { ...(input.lms ?? {}), correlationId: input.correlationId },
  );
}

/**
 * Best-effort synchronous award echo (after the completion committed): one
 * authenticated call to the same idempotent endpoint the outbox targets. A
 * failure returns null — the response carries no rewards block and the drain
 * worker still lands the durable award.
 *
 * ONE attempt with a short bound, on purpose (launch red-team review,
 * confirmed P2): this call sits inside the learner-facing completion
 * response, and the client defaults (3 attempts × 5 s) blocked completion
 * ~15 s whenever engagement-svc was down — for an echo whose durable
 * delivery the outbox already guarantees. When the drain worker won the race
 * the endpoint replays idempotently and echoes the ORIGINAL award
 * (engagement-svc replay fix), so the learner still sees their real XP.
 */
export async function deliverLessonCompletedNow(
  payload: LessonCompletedEventPayload,
  correlationId?: string,
): Promise<Record<string, unknown> | null> {
  const result: ServiceCallResult<{ rewards?: Record<string, unknown>; recognitionGrant?: unknown }> =
    await callInternalService({
      serviceName: SERVICE_NAME,
      audience: "engagement-svc",
      url: `${ENGAGEMENT_SVC_URL}/api/engagement/internal/lesson-completed`,
      tenantId: payload.tenantId,
      correlationId,
      idempotencyKey: `lesson-completed:${payload.sessionId}`,
      body: payload,
      timeoutMs: 2000,
      retries: 0,
    });
  if (!result.ok) return null;
  return result.data ?? null;
}

export function iepSvcBaseUrl(): string | null {
  const configured = process.env.IEP_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3075";
}

/**
 * Drain-worker delivery for learning-svc outbox rows: authenticated
 * internal call with response inspection. 5xx/429/network → retryable;
 * other non-2xx → dead-letter (visible in the backlog metric, never
 * swallowed). `opts.connect` injects the broker connection for tests.
 */
export async function deliverLearningOutboxRow(
  row: OutboxDeliveryRow,
  opts: {
    connect?: DurableEventConnect;
    /** B11: transport injection for the drain proofs (a failing fetch → the row retries). */
    fetchImpl?: typeof fetch;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<{ ok: true } | { ok: false; error: string; retryable: boolean }> {
  const transport = { ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}), ...(opts.sleep ? { sleep: opts.sleep } : {}) };
  // Bus-only rows (audience "jetstream:<subject>", e.g. the mandatory
  // lesson.source_served provenance events — ADR 0014 Decision 6, and the
  // P8 whole-learner safety escalation on the web spine's own subject —
  // whole-learner-safety.ts): require a persisted JetStream PubAck. Missing
  // streams/brokers/acks retry through the existing outbox; a realtime
  // fan-out is not durable delivery. The frame is the web spine's envelope
  // (durableEventFrame) so a row on an `aivo.events.<type>` subject is
  // consumed by the web BFF's durable consumers as is.
  if (row.audience.startsWith("jetstream:")) {
    const subject = row.audience.slice("jetstream:".length);
    if (!subject) {
      return { ok: false, error: "jetstream audience without a subject", retryable: false };
    }
    try {
      await publishDurableEvent(subject, durableEventFrame(row), row.idempotencyKey, opts.connect);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    }
  }
  // B04: comms-svc deliveries use the x-internal-key envelope its internal
  // routes verify (the same contract assessment-svc's baseline-readiness
  // producer uses) — not callInternalService's x-service-token.
  if (row.audience === "comms-svc") {
    const commsUrl = process.env.COMMS_SVC_URL;
    if (!commsUrl) return { ok: false, error: "comms_svc_url_unset", retryable: true };
    if (!row.targetPath) return { ok: false, error: "missing_target_path", retryable: false };
    const key = process.env.INTERNAL_SERVICE_KEY ?? process.env.INTERNAL_SERVICE_TOKEN;
    if (!key) return { ok: false, error: "internal_service_key_unset", retryable: true };
    try {
      const res = await fetch(`${commsUrl}${row.targetPath}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-key": key },
        body: JSON.stringify({
          eventType: row.eventType,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          idempotencyKey: row.idempotencyKey,
          payload: row.payload,
        }),
      });
      if (!res.ok) return { ok: false, error: `comms_http_${res.status}`, retryable: true };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), retryable: true };
    }
  }
  const baseUrl =
    row.audience === "recommendation-svc"
      ? RECOMMENDATION_SVC_URL
      : row.audience === "mastery-svc"
        ? MASTERY_SVC_URL
        : row.audience === "brain-svc"
          ? BRAIN_SVC_URL
          : row.audience === "engagement-svc"
            ? ENGAGEMENT_SVC_URL
            : row.audience === "integration-svc"
              ? integrationSvcBaseUrl()
              : row.audience === "iep-svc"
                ? iepSvcBaseUrl()
                : row.audience === "assessment-svc"
                  ? assessmentSvcBaseUrl()
                  : row.audience === "subject-brain-svc"
                    ? process.env.SUBJECT_BRAIN_SVC_URL?.trim().replace(/\/+$/, "")
                    : null;
  if (!baseUrl || !row.targetPath) {
    return {
      ok: false,
      error: `unroutable_audience:${row.audience}`,
      retryable: row.audience === "iep-svc" || (row.audience === "subject-brain-svc" && Boolean(row.targetPath)),
    };
  }
  if (row.eventType === "learning.mastery_observations") {
    // One batch row → one /observe call per observation (idempotent via
    // event_id server-side; a partial failure retries the whole batch).
    const observations = (row.payload.observations ?? []) as Array<Record<string, unknown>>;
    for (const observation of observations) {
      const result: ServiceCallResult<unknown> = await callInternalService({
        serviceName: SERVICE_NAME,
        audience: "mastery-svc",
        url: `${baseUrl}${row.targetPath}`,
        tenantId: row.tenantId ?? undefined,
        correlationId: row.correlationId ?? undefined,
        causationId: row.causationId ?? undefined,
        idempotencyKey: `${row.idempotencyKey}:${String(observation.event_id ?? "")}`,
        body: observation,
        ...transport,
      });
      if (!result.ok) {
        return { ok: false, error: `${result.error}`, retryable: outboxDeliveryRetryable(result) };
      }
    }
    return { ok: true };
  }
  const result = await callInternalService({
    serviceName: SERVICE_NAME,
    audience: row.audience,
    url: `${baseUrl}${row.targetPath}`,
    tenantId: row.tenantId ?? undefined,
    correlationId: row.correlationId ?? undefined,
    causationId: row.causationId ?? undefined,
    idempotencyKey: row.idempotencyKey,
    body: row.payload,
    ...transport,
  });
  if (result.ok) return { ok: true };
  return {
    ok: false,
    error: result.error,
    // IX04 → B11: a durable evidence hop must survive ANY transient failure
    // of its owner — callInternalService only flags 429/502/503/504, so an
    // owner 500 (a DB blip inside mastery-svc's /observe, engagement-svc's
    // award, the LMS intake) would otherwise dead-letter the completion's
    // mastery/XP/grade permanently on its first attempt. The outbox's
    // bounded backoff (maxAttempts) still caps the retries; other 4xx
    // (auth, validation) are producer/config faults and stay dead letters.
    retryable: outboxDeliveryRetryable(result),
  };
}

/**
 * Retry class for a failed HTTP outbox delivery: network failure (no
 * status), any 5xx, 408 and 429 retry; every other 4xx (400 invalid body,
 * 401, 422 forbidden_field) is a producer/config fault and dead-letters,
 * visibly. Introduced for the LMS intake (IX04); B11 applies it to every
 * HTTP audience of the completion path.
 */
export function outboxDeliveryRetryable(result: { status: number | null; retryable: boolean }): boolean {
  if (result.status === null) return true;
  return result.status >= 500 || result.status === 408 || result.status === 429 || result.retryable;
}

/** IX04 name kept for its callers and tests. */
export const lmsIntakeRetryable = outboxDeliveryRetryable;

/** One graded shell step — the item-level signal BKT is designed to consume. */
export interface StepObservation {
  /** Shell step id; keys the idempotent event_id per (session, step). */
  stepId: string;
  /** Skill the step exercises (step.skillCode). */
  skillId: string;
  /** True only for an unaided correct answer ("support" = needed the answer shown). */
  correct: boolean;
  /** True when the answer came from solve-together (supported attempt). */
  supported?: boolean;
  /** Item-bank evidence (§A): item id/version + scorer version. */
  itemId?: string;
  itemVersion?: number;
  scorerVersion?: string;
  /** Override the default lesson_step source (e.g. "adult_review"). */
  source?: string;
  /** Extra evidence metadata merged into the observation payload. */
  meta?: Record<string, unknown>;
  /**
   * B04: explicit evidence identity for this observation. Default is the
   * per-(session, step) id a lesson completion uses; an adult review passes
   * its review-scoped id so a later re-review (where policy permits) is
   * distinct evidence and never silently collapses onto the lesson's row.
   */
  eventId?: string;
}

/**
 * Upstream closed-loop sink (P0): feed the lesson's graded answers into the local
 * knowledge-tracing model (mastery-svc) so the brain improves as the learner improves — and does so
 * EVERY session, fixing the audit's "brain_states.mastery_levels lags" gap.
 *
 * Preferred signal: one observation per graded shell step (`steps`), carrying TRUE item-level
 * correctness — what BKT's P(slip)/P(guess) parameters are actually calibrated for. When a caller
 * has no step outcomes (legacy sessions route), each movement degrades to one subject-level
 * observation whose binary signal is "did this skill hold or improve this session" (after ≥ before).
 *
 * Flag-gated on AIVO_MASTERY_MODEL_ENABLED and fire-and-forget: when off, or on any error, the lesson
 * flow is completely unaffected. `event_id` is stable per (session, step|skill) so an at-least-once
 * retry of the completion is idempotent at the model.
 */
export async function emitMasteryObservations(input: {
  /** Drizzle handle for the transactional outbox enqueue. */
  db: OutboxDbLike;
  tenantId: string;
  learnerId: string;
  sessionId?: string;
  movements: MasteryMovement[];
  /** Graded shell steps (item-level correctness). When present, these replace the movement proxy. */
  steps?: StepObservation[];
  /** Canonical subject key for the step observations. */
  subject?: string;
  correlationId?: string;
  /**
   * B04: scopes the outbox row's idempotency key below the session. The
   * lesson completion emits ONE batch per session (no scope); an adult
   * review emits one batch per REVIEW, so two reviewed responses in the
   * same session both reach mastery and a replay of one review deduplicates
   * on its own key instead of being swallowed by the other's
   * (`onConflictDoNothing` on idempotency_key).
   */
  idempotencyScope?: string;
}): Promise<{ enqueued: boolean; id?: string }> {
  if (!masteryModelEnabled()) return { enqueued: false };
  const stamp = input.sessionId ?? "nosession";

  const observations: Array<Record<string, unknown>> =
    input.steps && input.steps.length > 0
      ? input.steps.map((s) => ({
          learner_id: input.learnerId,
          tenant_id: input.tenantId,
          skill_id: s.skillId,
          subject: input.subject,
          correct: s.correct,
          // Supported attempts are marked so the model (and any future
          // analysis) can distinguish "not known" from "known with help".
          source: s.source ?? (s.supported ? "lesson_step_supported" : "lesson_step"),
          supported: s.supported === true,
          ...(s.itemId ? { item_id: s.itemId, item_version: s.itemVersion, scorer_version: s.scorerVersion } : {}),
          ...(s.meta ?? {}),
          event_id: s.eventId ?? `${stamp}:step:${s.stepId}`,
        }))
      : input.movements.map((m) => ({
          learner_id: input.learnerId,
          tenant_id: input.tenantId,
          skill_id: m.skillId,
          subject: m.subjectKey ?? m.subjectId,
          correct: m.after >= m.before,
          source: "lesson",
          supported: false,
          event_id: `${stamp}:${m.skillId}`,
        }));
  if (observations.length === 0) return { enqueued: false };
  const scope = input.idempotencyScope ? `:${input.idempotencyScope}` : "";
  return enqueueAdaptiveEvent(input.db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    eventType: "learning.mastery_observations",
    aggregateType: "lesson_session",
    aggregateId: input.sessionId,
    payload: { observations },
    sourceService: SERVICE_NAME,
    audience: "mastery-svc",
    targetPath: "/api/mastery/observe",
    correlationId: input.correlationId,
    idempotencyKey: `mastery-observations:${stamp}:${input.learnerId}${scope}`,
  });
}

/**
 * CC-08: forward one VALIDATED completion observation batch to the owner's
 * versioned intake (`POST /api/mastery/observations/intake`). One outbox
 * row → one authenticated call; mastery-svc adjudicates the whole batch
 * (idempotent on `<session>:<attempt>`, tamper-evident on the evidence
 * hash) and applies each server-verifiable item through its own BKT/DKT
 * path. Unverifiable items are carried for the intake ledger but never
 * move the model (the owner drops them too). Flag-gated like the legacy
 * observation sink: when the local model is off, nothing is sent.
 */
export async function emitMasteryObservationBatch(input: {
  db: OutboxDbLike;
  tenantId: string;
  learnerId: string;
  sessionId: string;
  attemptId: string;
  subject?: string;
  sourceSurface?: string;
  batch: Record<string, unknown>;
  correlationId?: string;
}): Promise<{ enqueued: boolean; id?: string }> {
  if (!masteryModelEnabled()) return { enqueued: false };
  return enqueueAdaptiveEvent(input.db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    eventType: "learning.mastery_observation_batch",
    aggregateType: "lesson_session",
    aggregateId: input.sessionId,
    payload: {
      ...input.batch,
      learnerId: input.learnerId,
      tenantId: input.tenantId,
      sessionId: input.sessionId,
      attemptId: input.attemptId,
      ...(input.subject ? { subject: input.subject } : {}),
      sourceService: SERVICE_NAME,
      ...(input.sourceSurface ? { sourceSurface: input.sourceSurface } : {}),
    },
    sourceService: SERVICE_NAME,
    audience: "mastery-svc",
    targetPath: "/api/mastery/observations/intake",
    correlationId: input.correlationId,
    idempotencyKey: `mastery-observation-batch:${input.sessionId}:${input.attemptId}`,
  });
}
