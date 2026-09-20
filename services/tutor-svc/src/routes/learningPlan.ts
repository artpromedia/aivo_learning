/**
 * Learning-plan routes (14-Tutor Agentic Completeness, Prompt 0A §§A/C/6).
 *
 * The pre-session planner, the server-authoritative replan, and the
 * post-session outcome updater for agent sessions:
 *
 *   POST /api/tutor/agent/session/:sessionId/plan     — compose + persist v1
 *   GET  /api/tutor/agent/session/:sessionId/plan     — read latest version
 *   POST /api/tutor/agent/session/:sessionId/replan   — revise (new version)
 *   POST /api/tutor/agent/session/:sessionId/outcome  — outcome record
 *
 * Layering: these routes NEVER call a model. Plans come from the
 * deterministic planner over reviewed packs and signed graphs; revisions
 * come from the replan composer over the pedagogy taxonomy; outcome
 * records aggregate deterministic scorer results. The turn agent stays
 * bounded inside the plan through the existing orchestrator guard chain.
 *
 * Visibility: adults and service callers read the full document
 * (provenance included); learners read the learner-safe projection —
 * stages, goal, and the clinical-language-free "Why this?".
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  lessonShellEvents,
  tutorLearningPlans,
  tutorOutcomeRecords,
  tutorScoringReceipts,
  tutorSessions,
} from "@aivo/db";
import { getSeededPack, type ContentPack } from "@aivo/content-pack";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import {
  type TutorLearningPlanV2,
  type TutorPlanRevision,
  type TutorReplanRequest,
  TUTOR_PLAN_REVISION_REASONS,
} from "@aivo/aivo-intelligence-contracts";
import { getTutorDefinition } from "../modes/registry.js";
import { getTutorAgentProfile } from "../agent/profiles.js";
import { getPedagogyPack } from "../agent/pedagogy/registry.js";
import { getStarterContentPack } from "../content-packs/index.js";
import {
  AdaptiveStateError,
  buildAdaptiveStateV2,
} from "../agent/adaptive-state.js";
import { composeLearningPlan, PlannerError } from "../agent/planner.js";
import { applyPlanRevision, composePlanRevision } from "../agent/replan.js";
import {
  composeOutcomeRecord,
  summarizeMastery,
  OutcomeError,
  type MisconceptionObservationInput,
  type SegmentObservationInput,
} from "../agent/outcome-updater.js";
import type { AgentSessionState } from "../agent/orchestrator.js";
import { isScaffoldAllowedByEnv } from "../lib/learnerContext.js";
import { loadAuthorizedLearner } from "../lib/scope.js";
import { emitTutorAudit } from "../lib/audit.js";

const REVISION_REASONS = new Set<string>(TUTOR_PLAN_REVISION_REASONS);

/** Learner-safe projection of a plan (no provenance, no hypotheses). */
export function learnerPlanView(plan: TutorLearningPlanV2): Record<string, unknown> {
  return {
    planId: plan.planId,
    planVersion: plan.planVersion,
    goal: plan.objective.statement,
    contextAnchor: plan.contextAnchor.label,
    whyThis: plan.whyThis.learnerExplanation,
    stages: plan.segments.map((s) => ({
      segmentId: s.segmentId,
      stage: s.stage,
      responseMethodOptions: s.responseMethodOptions,
    })),
  };
}

function isLearnerCaller(request: FastifyRequest): boolean {
  return (request as { auth?: { role?: string } }).auth?.role === "LEARNER";
}

/** Resolve the content pack a plan composes from, honestly sourced. */
function resolvePlanContentPack(
  tutorKey: string,
  requestedPackId: string | undefined,
  gradeBand: string | undefined,
): { pack: ContentPack; source: string } | null {
  if (requestedPackId) {
    const pack = getSeededPack(requestedPackId);
    return pack ? { pack, source: `seeded:${requestedPackId}` } : null;
  }
  const def = getTutorDefinition(tutorKey);
  for (const ref of def?.defaultContentPackRefs ?? []) {
    const pack = getSeededPack(ref);
    if (pack && (!gradeBand || pack.gradeBand === gradeBand)) {
      return { pack, source: `default:${ref}` };
    }
  }
  const starter = getStarterContentPack(tutorKey);
  if (starter && (!gradeBand || starter.gradeBand === gradeBand)) {
    return { pack: starter, source: "starter" };
  }
  // Grade-mismatched starter is better than nothing ONLY when no band was
  // pinned; a pinned band with no matching pack is an honest refusal.
  if (starter && !gradeBand) return { pack: starter, source: "starter" };
  return null;
}

async function loadAgentSession(db: any, sessionId: string) {
  const [session] = await db
    .select()
    .from(tutorSessions)
    .where(and(eq(tutorSessions.id, sessionId), eq(tutorSessions.sessionType, "agent_lesson")));
  return session ?? null;
}

/** Latest plan version row for a session (any status). */
export async function loadLatestPlanRow(db: any, sessionId: string) {
  const [row] = await db
    .select()
    .from(tutorLearningPlans)
    .where(eq(tutorLearningPlans.sessionId, sessionId))
    .orderBy(desc(tutorLearningPlans.planVersion), desc(tutorLearningPlans.createdAt))
    .limit(1);
  return row ?? null;
}

/** Recent misconception evidence for a learner+tutor (previous sessions). */
async function loadRecentMisconceptions(
  db: any,
  learnerId: string,
  tutorKey: string,
): Promise<Array<{ misconceptionId: string; skillId: string; lastObservedAt: string }>> {
  try {
    const rows = await db
      .select()
      .from(tutorOutcomeRecords)
      .where(
        and(
          eq(tutorOutcomeRecords.learnerId, learnerId),
          eq(tutorOutcomeRecords.tutorKey, tutorKey),
        ),
      )
      .orderBy(desc(tutorOutcomeRecords.createdAt))
      .limit(3);
    const out: Array<{ misconceptionId: string; skillId: string; lastObservedAt: string }> = [];
    for (const row of rows) {
      const doc = row.document as {
        misconceptionEvidence?: Array<{
          misconceptionId: string;
          skillId: string;
          status: string;
          observedAt: string;
        }>;
      };
      for (const m of doc.misconceptionEvidence ?? []) {
        if (m.status === "suspected" || m.status === "confirmed") {
          out.push({
            misconceptionId: m.misconceptionId,
            skillId: m.skillId,
            lastObservedAt: m.observedAt,
          });
        }
      }
    }
    return out.slice(0, 6);
  } catch {
    return [];
  }
}

/** Result of `composeAndPersistPlanForSession` — the route maps these onto
 *  its existing wire responses; the open handler treats non-created outcomes
 *  as best-effort no-ops. PlannerError / AdaptiveStateError still propagate. */
export type PlanComposition =
  | { outcome: "created"; plan: TutorLearningPlanV2 }
  | { outcome: "existing"; plan: TutorLearningPlanV2 }
  | { outcome: "not_plannable"; detail: string }
  | { outcome: "content_unavailable"; detail: string };

/**
 * F06c: the composition core of POST /plan, extracted so the agent open
 * handler can bind a plan server-side (the production web client never
 * calls POST /plan, so without this the turn pedagogy block and the
 * outcome loop never see one). Idempotent per session via the latest-plan
 * guard.
 */
export async function composeAndPersistPlanForSession(
  db: any,
  request: FastifyRequest,
  session: {
    id: string;
    tenantId: string;
    learnerId: string;
    agentState?: unknown;
    brainContext?: unknown;
  },
  body: Record<string, unknown> = {},
): Promise<PlanComposition> {
  const sessionId = session.id;
  const existing = await loadLatestPlanRow(db, sessionId);
  if (existing) {
    return { outcome: "existing", plan: existing.document as unknown as TutorLearningPlanV2 };
  }

  const agentState = (session.agentState ?? null) as AgentSessionState | null;
  const tutorKey = agentState?.tutorKey ?? "";
  const def = getTutorDefinition(tutorKey);
  const pedagogyPack = getPedagogyPack(tutorKey);
  const profile = getTutorAgentProfile(tutorKey);
  if (!def || !pedagogyPack || !profile || !agentState) {
    return {
      outcome: "not_plannable",
      detail: `session tutor "${tutorKey}" is not plannable (no definition/pedagogy pack)`,
    };
  }

  const brainContext = (session.brainContext ?? {}) as Record<string, unknown>;
  const gradeBand =
    (typeof body.gradeBand === "string" && body.gradeBand) ||
    (typeof brainContext.grade_band === "string" ? (brainContext.grade_band as string) : undefined);
  const resolved = resolvePlanContentPack(
    tutorKey,
    typeof body.contentPackId === "string" ? body.contentPackId : undefined,
    gradeBand,
  );
  if (!resolved) {
    return {
      outcome: "content_unavailable",
      detail: `no reviewed content pack available for ${tutorKey}${gradeBand ? ` at grade band ${gradeBand}` : ""}`,
    };
  }

  const adaptiveState = buildAdaptiveStateV2({
    brainContext,
    functioningLevel: agentState.negotiatedLevel as TutorFunctioningLevel,
    def,
    aiPersonalizationConsent: agentState.consent.aiPersonalization,
    recentMisconceptions: await loadRecentMisconceptions(db, session.learnerId, tutorKey),
  });
  const plan = composeLearningPlan({
    tutorKey: tutorKey as never,
    def,
    pedagogyPack,
    contentPack: resolved.pack,
    adaptiveState,
    tenantId: session.tenantId,
    learnerId: session.learnerId,
    tutorProfileVersion: profile.profileVersion,
    objectiveSkillIds: Array.isArray(body.objectiveSkillIds)
      ? (body.objectiveSkillIds as string[]).filter((s) => typeof s === "string").slice(0, 4)
      : undefined,
    allowScaffold: isScaffoldAllowedByEnv(),
  });
  await db.insert(tutorLearningPlans).values({
    planId: plan.planId,
    planVersion: plan.planVersion,
    tenantId: session.tenantId,
    learnerId: session.learnerId,
    sessionId,
    tutorKey,
    status: "active",
    document: plan,
  });
  await emitTutorAudit({
    db,
    request,
    eventType: "TUTOR_LEARNING_PLAN_CREATED",
    tenantId: session.tenantId,
    learnerId: session.learnerId,
    sessionId,
    details: {
      planId: plan.planId,
      contentPackSource: resolved.source,
      pedagogyPackVersion: pedagogyPack.packVersion,
      segments: plan.segments.length,
    },
  });
  return { outcome: "created", plan };
}

export function registerLearningPlanRoutes(app: FastifyInstance, db: any): void {
  // ── POST /plan — compose the pre-session learning plan ────────────────
  app.post("/api/tutor/agent/session/:sessionId/plan", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    if (session.completedAt) return reply.code(409).send({ error: "agent session is closed" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;

    try {
      const result = await composeAndPersistPlanForSession(db, request, session, body);
      if (result.outcome === "not_plannable") {
        return reply.code(409).send({ error: result.detail });
      }
      if (result.outcome === "content_unavailable") {
        return reply.code(409).send({ error: result.detail, code: "CONTENT_UNAVAILABLE" });
      }
      return {
        created: result.outcome === "created",
        plan: isLearnerCaller(request) ? learnerPlanView(result.plan) : result.plan,
      };
    } catch (err) {
      if (err instanceof PlannerError) {
        const status = err.code === "band_not_authored" || err.code === "band_not_declared" ? 409 : 422;
        return reply.code(status).send({ error: err.message, code: err.code });
      }
      if (err instanceof AdaptiveStateError) {
        return reply.code(422).send({ error: err.message, code: "adaptive_state_invalid" });
      }
      throw err;
    }
  });

  // ── GET /plan — read the latest version ───────────────────────────────
  app.get("/api/tutor/agent/session/:sessionId/plan", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;
    const row = await loadLatestPlanRow(db, sessionId);
    if (!row) return reply.code(404).send({ error: "no learning plan for this session" });
    const doc = row.document as unknown as TutorLearningPlanV2;
    return {
      status: row.status,
      plan: isLearnerCaller(request) ? learnerPlanView(doc) : doc,
    };
  });

  // ── POST /replan — server-authoritative revision ──────────────────────
  app.post("/api/tutor/agent/session/:sessionId/replan", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    if (session.completedAt) return reply.code(409).send({ error: "agent session is closed" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;

    const targetSegmentId = typeof body.targetSegmentId === "string" ? body.targetSegmentId : "";
    const reason = typeof body.reason === "string" ? body.reason : "";
    const basePlanVersion = typeof body.basePlanVersion === "number" ? body.basePlanVersion : NaN;
    if (!targetSegmentId || !REVISION_REASONS.has(reason) || !Number.isInteger(basePlanVersion)) {
      return reply.code(400).send({
        error: "targetSegmentId, a known reason, and integer basePlanVersion are required",
      });
    }

    const row = await loadLatestPlanRow(db, sessionId);
    if (!row) return reply.code(404).send({ error: "no learning plan for this session" });
    const plan = row.document as unknown as TutorLearningPlanV2;
    const agentState = (session.agentState ?? null) as AgentSessionState | null;
    const tutorKey = agentState?.tutorKey ?? plan.tutorKey;
    const pedagogyPack = getPedagogyPack(tutorKey);
    const packRef = plan.fallback.contentPackRef;
    const contentPack = getSeededPack(packRef.packId) ?? getStarterContentPack(tutorKey);
    if (!pedagogyPack || !contentPack) {
      return reply.code(409).send({ error: `revision material unavailable for "${tutorKey}"` });
    }

    const replanRequest: TutorReplanRequest = {
      requestId: randomUUID(),
      planId: plan.planId,
      basePlanVersion,
      targetSegmentId,
      reason: reason as TutorReplanRequest["reason"],
      misconceptionId:
        typeof body.misconceptionId === "string" ? body.misconceptionId : undefined,
      requestedBy:
        body.requestedBy === "deterministic_engine" || body.requestedBy === "adult"
          ? body.requestedBy
          : "turn_agent",
    };
    const revision: TutorPlanRevision = composePlanRevision({
      plan,
      request: replanRequest,
      contentPack,
      pedagogyPack,
    });
    if (revision.disposition !== "refused") {
      const revised = applyPlanRevision(plan, revision, replanRequest);
      await db.insert(tutorLearningPlans).values({
        planId: revised.planId,
        planVersion: revised.planVersion,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        tutorKey,
        status: "active",
        document: revised,
        revision,
      });
      await db
        .update(tutorLearningPlans)
        .set({ status: "superseded" })
        .where(
          and(
            eq(tutorLearningPlans.planId, plan.planId),
            eq(tutorLearningPlans.planVersion, plan.planVersion),
          ),
        );
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_LEARNING_PLAN_REVISED",
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        details: {
          planId: plan.planId,
          newPlanVersion: revision.newPlanVersion,
          disposition: revision.disposition,
          reason: replanRequest.reason,
          misconceptionId: replanRequest.misconceptionId ?? null,
        },
      });
    }
    return { revision };
  });

  // ── POST /outcome — post-session outcome record ───────────────────────
  //
  // F13: this route derives ALL correctness evidence server-side. The body
  // carries receipt REFERENCES ({ segmentId, receipt }) that resolve to
  // tutor_scoring_receipts rows or lesson_shell_events answer rows for this
  // exact learner+session, plus optional adult observations from adult
  // callers. Inline client scores (isCorrect / score / hintsUsed) are
  // refused outright, and learners can never certify their own outcomes.
  app.post("/api/tutor/agent/session/:sessionId/outcome", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as Record<string, unknown>;
    if (isLearnerCaller(request)) {
      return reply.code(403).send({
        error: "learners cannot self-certify session outcomes",
        code: "learner_caller_forbidden",
      });
    }
    const session = await loadAgentSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "Agent session not found" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;

    const row = await loadLatestPlanRow(db, sessionId);
    if (!row) return reply.code(404).send({ error: "no learning plan for this session" });
    const plan = row.document as unknown as TutorLearningPlanV2;

    // Idempotency: one outcome record per session.
    const [existing] = await db
      .select()
      .from(tutorOutcomeRecords)
      .where(eq(tutorOutcomeRecords.sessionId, sessionId))
      .limit(1);
    if (existing) {
      return { created: false, outcomeRecordId: existing.id };
    }

    const parsed = parseObservationRefs(body.observations);
    if (!parsed.ok) {
      return reply.code(422).send({ error: parsed.error, code: parsed.code });
    }
    const observations: SegmentObservationInput[] = [];
    for (const ref of parsed.refs) {
      const resolved = await resolveReceiptObservation(db, session, ref);
      if (!resolved) {
        return reply.code(422).send({
          error: "observation receipt could not be verified for this learner/session",
          code: "unverified_observation",
        });
      }
      observations.push(resolved);
    }

    const adultCaller = isAdultObserverCaller(request);
    const adultRaw = Array.isArray(body.adultObservations) ? body.adultObservations : [];
    if (adultRaw.length > 0 && !adultCaller) {
      return reply.code(403).send({
        error: "adult observations require an adult or service caller",
        code: "adult_observation_requires_adult",
      });
    }
    observations.push(...parseAdultObservations(adultRaw));

    const receiptSegments = new Set(parsed.refs.map((r) => r.segmentId));
    const misconceptions = parseMisconceptions(body.misconceptions, plan.tutorKey, {
      adultCaller,
      receiptSegments,
    });
    const supportsUsed = Array.isArray(body.supportsUsed)
      ? (body.supportsUsed as unknown[])
          .filter((s): s is string => typeof s === "string")
          .slice(0, 40)
      : [];

    try {
      const record = composeOutcomeRecord({
        plan,
        sessionId,
        observations,
        misconceptions,
        supportsUsed,
      });
      const anchoredAt = new Date(record.retentionSchedule.anchoredAt ?? Date.now());
      const firstInterval = record.retentionSchedule.intervals[0];
      const nextReviewAt = firstInterval
        ? new Date(anchoredAt.getTime() + firstInterval.afterDays * 24 * 60 * 60 * 1000)
        : null;
      // The idempotency pre-read above is racy by itself: a concurrent
      // close (agentSession.ts) can commit its minimal record between the
      // read and this insert. The unique partial index (migration 0280,
      // tutor_outcome_records_session_uq) enforces one record per session;
      // on conflict this write defers to the surviving row and replays as
      // created:false — the route's existing idempotent contract.
      const [inserted] = await db
        .insert(tutorOutcomeRecords)
        .values({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          sessionId,
          tutorKey: record.tutorKey,
          planId: record.planId,
          planVersion: record.planVersion,
          document: record,
          nextReviewAt,
        })
        .onConflictDoNothing({
          target: tutorOutcomeRecords.sessionId,
          // Arbiter = the PARTIAL unique index; the installed drizzle
          // renders the index predicate through the legacy `where` key.
          where: sql`"session_id" IS NOT NULL`,
        })
        .returning();
      if (!inserted) {
        const [winner] = await db
          .select()
          .from(tutorOutcomeRecords)
          .where(eq(tutorOutcomeRecords.sessionId, sessionId))
          .limit(1);
        return { created: false, outcomeRecordId: winner?.id ?? null };
      }
      await db
        .update(tutorLearningPlans)
        .set({ status: "completed" })
        .where(
          and(
            eq(tutorLearningPlans.planId, plan.planId),
            eq(tutorLearningPlans.planVersion, plan.planVersion),
          ),
        );
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_OUTCOME_RECORD_WRITTEN",
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        details: {
          outcomeRecordId: inserted?.id ?? null,
          planId: record.planId,
          masteryEvidence: record.masteryEvidence.length,
          transferEvidence: record.transferEvidence.length,
          misconceptionEvidence: record.misconceptionEvidence.length,
          receiptBackedObservations: parsed.refs.length,
          adultObservations: adultRaw.length,
        },
      });
      return {
        created: true,
        outcomeRecordId: inserted?.id ?? null,
        masterySummary: summarizeMastery(record, plan),
        nextReviewAt: nextReviewAt?.toISOString() ?? null,
      };
    } catch (err) {
      if (err instanceof OutcomeError) {
        return reply.code(422).send({ error: err.message, code: "outcome_invalid" });
      }
      throw err;
    }
  });
}

/* --------------------------- body parsing ----------------------------- */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Keys whose presence marks a client-scored payload — refused outright,
 *  mirroring learning-svc's CLIENT_MASTERY_REJECTED posture. */
const CLIENT_SCORE_KEYS = ["isCorrect", "correct", "score", "hintsUsed", "scaffoldsUsed"] as const;

export interface ObservationReceiptRef {
  segmentId: string;
  responseMethod?: string;
  receipt:
    | { kind: "surface_submit"; receiptId: string }
    | { kind: "lesson_shell_step"; lessonSessionId: string; stepId: string; clientEventId: string };
}

type ParsedObservationRefs =
  | { ok: true; refs: ObservationReceiptRef[] }
  | {
      ok: false;
      code:
        | "client_scored_observation_rejected"
        | "unverified_observation"
        | "duplicate_receipt_reference";
      error: string;
    };

function parseObservationRefs(raw: unknown): ParsedObservationRefs {
  if (!Array.isArray(raw)) return { ok: true, refs: [] };
  const refs: ObservationReceiptRef[] = [];
  // One receipt backs AT MOST one observation per request: without this, a
  // single genuine correct verdict could be replayed across many segments
  // to inflate independentSuccesses / representations / transfer counts.
  // (Cross-request reuse is structurally closed: a receipt resolves only
  // for its own session, and migration 0280 allows exactly one persisted
  // outcome record per session — a consumed receipt's session replays as
  // created:false before any resolution runs.)
  const seenReceipts = new Set<string>();
  for (const entry of raw.slice(0, 100)) {
    if (entry === null || typeof entry !== "object") {
      return {
        ok: false,
        code: "unverified_observation",
        error: "each observation must be an object with segmentId and receipt",
      };
    }
    const o = entry as Record<string, unknown>;
    for (const key of CLIENT_SCORE_KEYS) {
      if (key in o) {
        return {
          ok: false,
          code: "client_scored_observation_rejected",
          error: `observation carries client-scored field "${key}" — send a scoring receipt reference instead`,
        };
      }
    }
    const receipt = o.receipt as Record<string, unknown> | undefined;
    if (typeof o.segmentId !== "string" || !receipt || typeof receipt !== "object") {
      return {
        ok: false,
        code: "unverified_observation",
        error: "each observation must be an object with segmentId and receipt",
      };
    }
    if (receipt.kind === "surface_submit" && typeof receipt.receiptId === "string") {
      const key = `surface_submit:${receipt.receiptId.toLowerCase()}`;
      if (seenReceipts.has(key)) {
        return {
          ok: false,
          code: "duplicate_receipt_reference",
          error: "each scoring receipt may back at most one observation per request",
        };
      }
      seenReceipts.add(key);
      refs.push({
        segmentId: o.segmentId,
        responseMethod: typeof o.responseMethod === "string" ? o.responseMethod : undefined,
        receipt: { kind: "surface_submit", receiptId: receipt.receiptId },
      });
    } else if (
      receipt.kind === "lesson_shell_step" &&
      typeof receipt.lessonSessionId === "string" &&
      typeof receipt.stepId === "string" &&
      typeof receipt.clientEventId === "string"
    ) {
      const key = `lesson_shell_step:${receipt.lessonSessionId.toLowerCase()}:${receipt.stepId}:${receipt.clientEventId}`;
      if (seenReceipts.has(key)) {
        return {
          ok: false,
          code: "duplicate_receipt_reference",
          error: "each scoring receipt may back at most one observation per request",
        };
      }
      seenReceipts.add(key);
      refs.push({
        segmentId: o.segmentId,
        responseMethod: typeof o.responseMethod === "string" ? o.responseMethod : undefined,
        receipt: {
          kind: "lesson_shell_step",
          lessonSessionId: receipt.lessonSessionId,
          stepId: receipt.stepId,
          clientEventId: receipt.clientEventId,
        },
      });
    } else {
      return {
        ok: false,
        code: "unverified_observation",
        error: "receipt must be { kind: \"surface_submit\", receiptId } or { kind: \"lesson_shell_step\", lessonSessionId, stepId, clientEventId }",
      };
    }
  }
  return { ok: true, refs };
}

/**
 * Resolve one receipt reference to a server-derived observation. Every
 * verdict field (isCorrect, score, digest, observedAt) comes from the
 * server row — never the request body. The WHERE clauses scope by
 * learner/session/tenant and the returned row is re-verified in code, so
 * a foreign or stale receipt resolves to nothing.
 */
async function resolveReceiptObservation(
  db: any,
  session: { id: string; tenantId: string; learnerId: string },
  ref: ObservationReceiptRef,
): Promise<SegmentObservationInput | null> {
  if (ref.receipt.kind === "surface_submit") {
    if (!UUID_RE.test(ref.receipt.receiptId)) return null;
    const [receipt] = await db
      .select()
      .from(tutorScoringReceipts)
      .where(
        and(
          eq(tutorScoringReceipts.id, ref.receipt.receiptId),
          eq(tutorScoringReceipts.sessionId, session.id),
          eq(tutorScoringReceipts.learnerId, session.learnerId),
          eq(tutorScoringReceipts.tenantId, session.tenantId),
        ),
      )
      .limit(1);
    if (
      !receipt ||
      String(receipt.id).toLowerCase() !== ref.receipt.receiptId.toLowerCase() ||
      receipt.sessionId !== session.id ||
      receipt.learnerId !== session.learnerId ||
      receipt.tenantId !== session.tenantId
    ) {
      return null;
    }
    // Segment binding: a receipt that RECORDS which plan segment it scored
    // (surfaceSubmit persists segment_id at verdict time) can only back an
    // observation for that exact segment. Without this, one genuine correct
    // verdict could be re-attributed to any client-chosen segment —
    // including transfer-phase segments — to fabricate mastery breadth.
    if (
      typeof receipt.segmentId === "string" &&
      receipt.segmentId.length > 0 &&
      receipt.segmentId !== ref.segmentId
    ) {
      return null;
    }
    return {
      segmentId: ref.segmentId,
      origin: "deterministic_scorer",
      receiptId: String(receipt.id),
      isCorrect: receipt.correct === true,
      score:
        typeof receipt.score === "number" && receipt.score >= 0 && receipt.score <= 1
          ? receipt.score
          : undefined,
      responseMethod: ref.responseMethod,
      observationDigest: String(receipt.responseDigest ?? "").slice(0, 64) || "unreported",
      observedAt:
        receipt.createdAt instanceof Date
          ? receipt.createdAt.toISOString()
          : new Date(String(receipt.createdAt)).toISOString(),
    };
  }

  // lesson_shell_step: the append-only lesson-shell event log is the
  // receipt (same shared Postgres — the established cross-domain pattern).
  if (!UUID_RE.test(ref.receipt.lessonSessionId)) return null;
  const [event] = await db
    .select()
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, ref.receipt.lessonSessionId),
        eq(lessonShellEvents.stepId, ref.receipt.stepId),
        eq(lessonShellEvents.clientEventId, ref.receipt.clientEventId),
        eq(lessonShellEvents.learnerId, session.learnerId),
        eq(lessonShellEvents.tenantId, session.tenantId),
        inArray(lessonShellEvents.eventType, ["answer_correct", "answer_incorrect"]),
      ),
    )
    .limit(1);
  if (
    !event ||
    event.learnerId !== session.learnerId ||
    event.tenantId !== session.tenantId ||
    (event.eventType !== "answer_correct" && event.eventType !== "answer_incorrect")
  ) {
    return null;
  }
  // Support consumption comes from sibling scaffold rows, not the body.
  const scaffoldRows = (await db
    .select()
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, ref.receipt.lessonSessionId),
        eq(lessonShellEvents.stepId, ref.receipt.stepId),
        eq(lessonShellEvents.learnerId, session.learnerId),
        eq(lessonShellEvents.eventType, "scaffold_applied"),
      ),
    )) as Array<Record<string, unknown>>;
  return {
    segmentId: ref.segmentId,
    origin: "deterministic_scorer",
    receiptId: String(event.id),
    isCorrect: event.eventType === "answer_correct",
    scaffoldsUsed: scaffoldRows.length > 0 ? scaffoldRows.length : undefined,
    responseMethod: ref.responseMethod,
    observationDigest: String(event.id).slice(0, 64),
    observedAt:
      event.createdAt instanceof Date
        ? event.createdAt.toISOString()
        : new Date(String(event.createdAt)).toISOString(),
  };
}

/** Roles whose unscored reports are accepted as adult observations and may
 *  escalate misconception status. LEARNER callers never reach this point. */
const ADULT_OBSERVER_ROLES = new Set([
  "PARENT",
  "TEACHER",
  "ADMIN",
  "DISTRICT_ADMIN",
  "PLATFORM_ADMIN",
  "service",
]);

function isAdultObserverCaller(request: FastifyRequest): boolean {
  const role = (request as { auth?: { role?: string } }).auth?.role;
  return typeof role === "string" && ADULT_OBSERVER_ROLES.has(role);
}

const ADULT_RESULTS = new Set(["demonstrated", "partial", "not_yet"]);

/** Adult observations: a note-free result per segment. Mapped so the
 *  composer derives the same result label; channel is forced supported and
 *  the origin keeps them out of independent mastery counts. */
function parseAdultObservations(raw: unknown[]): SegmentObservationInput[] {
  const out: SegmentObservationInput[] = [];
  for (const entry of raw.slice(0, 40)) {
    if (entry === null || typeof entry !== "object") continue;
    const o = entry as Record<string, unknown>;
    if (typeof o.segmentId !== "string" || !ADULT_RESULTS.has(String(o.result))) continue;
    const result = String(o.result);
    out.push({
      segmentId: o.segmentId,
      origin: "adult_observation",
      isCorrect: result === "demonstrated",
      score: result === "partial" ? 0.5 : undefined,
      responseMethod: typeof o.responseMethod === "string" ? o.responseMethod : undefined,
      observationDigest: "adult_observation",
      observedAt: typeof o.observedAt === "string" ? o.observedAt : new Date().toISOString(),
    });
  }
  return out;
}

function parseMisconceptions(
  raw: unknown,
  tutorKey: string,
  opts: { adultCaller: boolean; receiptSegments: Set<string> },
): MisconceptionObservationInput[] {
  if (!Array.isArray(raw)) return [];
  const out: MisconceptionObservationInput[] = [];
  for (const entry of raw.slice(0, 40)) {
    if (entry === null || typeof entry !== "object") continue;
    const m = entry as Record<string, unknown>;
    if (
      typeof m.misconceptionId !== "string" ||
      !m.misconceptionId.startsWith(`${tutorKey}.`) ||
      typeof m.skillId !== "string"
    ) {
      continue;
    }
    const segmentId = typeof m.segmentId === "string" ? m.segmentId : undefined;
    const receiptBacked = segmentId !== undefined && opts.receiptSegments.has(segmentId);
    // Model-hypothesis ceiling: without an adult caller or a resolved
    // receipt on the same segment, a client cannot escalate past
    // "suspected" — confirmed misconceptions drive remediation planning.
    const escalationAllowed = opts.adultCaller || receiptBacked;
    const requested =
      m.status === "confirmed" || m.status === "remediated" || m.status === "ruled_out"
        ? m.status
        : "suspected";
    const status = escalationAllowed ? requested : "suspected";
    out.push({
      misconceptionId: m.misconceptionId,
      skillId: m.skillId,
      segmentId,
      origin: opts.adultCaller
        ? "adult_observation"
        : receiptBacked
          ? "deterministic_scorer"
          : "model_hypothesis",
      observationDigest:
        typeof m.observationDigest === "string" ? m.observationDigest.slice(0, 64) : "unreported",
      confidence:
        typeof m.confidence === "number" && m.confidence >= 0 && m.confidence <= 1
          ? m.confidence
          : 0.5,
      status,
      observedAt: typeof m.observedAt === "string" ? m.observedAt : new Date().toISOString(),
    });
  }
  return out;
}
