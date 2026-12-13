import { enterpriseFeatureFlags } from "@aivo/feature-flags";
import { FastifyInstance, type FastifyReply } from "fastify";
import { eq, and, desc, ne, or, inArray, isNull, sql } from "drizzle-orm";
import {
  lessonSessions,
  lessonContent,
  gradebookEntries,
  learningPaths,
  learners,
  learnerProfiles,
  brainStates,
  selectGoverningRevision,
  consents,
  tutorServedSurfaces,
  learnerPlanTaskOccurrences,
} from "@aivo/db";
import { deriveCompletionId } from "@aivo/tutor-surface-protocol";
import { canTeach } from "@aivo/db";
import { emitLessonAudit } from "../lib/audit.js";
import { projectionOptionsFor } from "../lib/lesson-projection.js";
import { resolveLearningTenantFlags } from "../lib/tenant-flags.js";
import {
  generateLessonContent,
  getSubjectForTutor,
  fetchPersonalizedTopics,
} from "../services/content-generator.js";
import { buildStagePlan, redactStagePlanForClient, servedSurfaceSpecsFrom } from "../services/stageplan-builder.js";
import { readStoredSupportProfile, supportProfileOrNull } from "../services/learner-support-profile.js";
import { learnerProjectors, type Lesson } from "@aivo/lesson-shell";
import { mergeBeatProgress, type BeatProgress } from "../services/beat-progress.js";
import {
  computeLessonXp,
  computeCompletionQuality,
  type LessonSignals,
} from "../services/scoring.js";
import { canonicalSubjectKey } from "@aivo/scoring";
import { callInternalService, internalServiceHeaders } from "@aivo/security";
import { resolveGradeTargets } from "../services/grade-target.js";
import {
  emitMasterySignals,
  emitMasteryObservationBatch,
  emitMasteryObservations,
  type MasteryMovement,
} from "../services/mastery-signal-emitter.js";
import {
  isObservationContractBody,
  servedContentVersion,
  validateCompletionObservations,
  type CompletionObservationVerdict,
} from "../services/mastery-observation-contract.js";
import {
  LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
  computeObservationEvidenceHash,
} from "@aivo/aivo-intelligence-contracts";
import { findClientMasteryKeys } from "@aivo/aivo-intelligence-contracts/schema";
import { hasInternalServiceToken, matchesInternalServiceToken } from "@aivo/security";
import { resolveModelDelivery } from "../services/mastery-model-client.js";
import { writeMasteryToWebStore } from "../services/web-mastery-writer.js";
import {
  familySubjectKey,
  foldSubjectMastery,
  recordLessonEngagement,
  resolveSessionCorrectness,
  proposeSessionMasteryToBrainState,
  type SessionCorrectness,
} from "../services/completion-rollup.js";
import { resolveTenantId, requireLearnerAccess } from "../lib/tenant.js";
import { activeQuarantinesFor } from "../services/corrections/quarantine.js";
import { offlineCompletionStanding } from "../services/offline/eligibility.js";
import { checkLearnerTutorAccess } from "../lib/entitlements.js";
import {
  resolveSessionAccess,
  reserve as reserveUsage,
  heartbeatUsageForLessonSession,
  completeUsageForLessonSession,
} from "@aivo/entitlement-runtime";
import type { LearnerTutorAccess } from "@aivo/billing-entitlements";
import {
  getTutorKeyForTutorSku,
  getSubjectsForTutor,
  isTutorSku,
  isSubjectId,
  usageWeekKey,
} from "@aivo/billing-entitlements";
import { getRealtimeBus, subjects as busSubjects } from "../realtime/bus.js";
import {
  DegradationTracker,
  buildDegradedResponse,
  failOpen,
  reportDownstreamFailure,
  type DowntreamCallContext,
} from "../lib/downstream.js";
import {
  AUTHORITATIVE_CURRICULUM_SOURCES,
  curriculumProvenanceValues,
  fetchCurriculumContext,
  fetchExternalInstructionalFocus,
  objectiveDetailsFrom,
  resolverSourceStatus,
  selectExternalFocusEntry,
  type ExternalFocusEntry,
  type TeacherTargetProvenance,
} from "../services/instructional-target.js";
import { readTeacherAlignmentPolicy } from "../services/objective-skill-mapping.js";
import { assembleWhyLessonDescriptor } from "../services/why-lesson.js";
import { isTenantFlagEnabled } from "../lib/tenant-flags.js";
import { breakTargetFrom, learnerSessionProvenance } from "../services/holiday-target.js";
import {
  createSessionSchema,
  completeSessionSchema,
  updateGradebookSchema,
  listSessionsSchema,
  getSessionByIdSchema,
  getGradebookSchema,
  getLearningPathSchema,
  initLearningPathSchema,
  refreshLearningPathTopicsSchema,
  advanceLearningPathSchema,
} from "./schemas.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`learning-svc: ${name} must be set in production`);
  return devDefault;
}
const BRAIN_SVC_URL = requireUrl("BRAIN_SVC_URL", "http://localhost:3002");

/** Invert brain-svc's top-level camelCasing so downstream snake_case reads work. */
function normalizeBrainRow(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    out[k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)] = v;
  }
  return out;
}

/** AIVO-P1-11: the typed brain/profile revision identity an instruction
 * record persists — all-null when degraded, never fabricated. */
function brainIdentityFrom(context: Record<string, unknown>) {
  return {
    brainStateId: typeof context.id === "string" ? context.id : null,
    brainVersion: typeof context.version === "number" ? context.version : null,
    brainApprovalStatus: typeof context.approval_status === "string" ? context.approval_status : null,
    profileRevisionId:
      typeof context.learning_profile_revision_id === "string" && context.learning_profile_revision_id
        ? context.learning_profile_revision_id
        : null,
  };
}

async function fetchBrainContext(
  learnerId: string,
  ctx: DowntreamCallContext = {},
): Promise<Record<string, unknown>> {
  const endpoint = "GET /api/brain/:learnerId";
  // brain-svc's GET requires auth (x-service-token or Bearer JWT); without it
  // the call 401'd and the context was always empty → the primary teaching
  // path silently degraded to STANDARD-level, unadapted lessons. And the
  // response is the row with TOP-LEVEL keys camelCased (no `state` wrapper), so
  // normalize back to the snake_case shape the reads below expect.
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const headers: Record<string, string> = {};
  if (token) headers["X-Service-Token"] = token;
  try {
    // AIVO-P1-11: request the APPROVED (teach-gate-passing) revision — the
    // latest-wins default could let a newer, unapproved revision shape a
    // lesson before any human approved it.
    const res = await fetch(`${BRAIN_SVC_URL}/api/brain/${learnerId}?approved=true`, { headers });
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      const row = (data && typeof data.state === "object" && data.state)
        ? (data.state as Record<string, unknown>)
        : data;
      return normalizeBrainRow(row);
    }
    reportDownstreamFailure({
      service: "brain-svc",
      endpoint,
      statusCode: res.status,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? learnerId,
      tracker: ctx.tracker,
    });
  } catch (err) {
    reportDownstreamFailure({
      service: "brain-svc",
      endpoint,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? learnerId,
      err,
      tracker: ctx.tracker,
    });
  }
  return {};
}

// ---- Curriculum-Mode E2E + Classroom Sync focus (syllabus-sync WS4) -----
// The resolver call, focus overlay, provenance-column mapping, and the
// deterministic combination policy live in the ONE shared decision plane
// (services/instructional-target.ts) — the SAME module the primary Adaptive
// Lesson Shell uses, so the two runtimes cannot diverge again.

// ---- Sprint 02 adapter: problem-session ledger -------------------------
// When `AIVO_FEATURE_PROBLEM_SESSION_LEDGER` is on, fire-and-forget create
// a problem session for each generated lesson session, and relay surface
// telemetry onto it. Failures are logged + counted but never fail the
// lesson: the ledger is evidence, not the source of truth.
//
// Every call is SERVICE-authenticated with the canonical internal-service
// contract (@aivo/security callInternalService: x-service-token,
// x-internal-service: learning-svc, x-aivo-audience: problem-session-svc,
// x-tenant-id = the learner's tenant), which problem-session-svc's
// enterprise auth hook resolves to a service identity. The historic bare
// content-type calls were 401'd, so no lesson problem session was ever
// recorded and no telemetry ever reached the ledger.
const PROBLEM_SESSION_SVC_URL = process.env.PROBLEM_SESSION_SVC_URL ?? "http://localhost:3061";
const PROBLEM_SESSION_CALLER = "learning-svc";
const PROBLEM_SESSION_AUDIENCE = "problem-session-svc";
/** Lesson-create record: background (fire-and-forget), single attempt. */
const PROBLEM_SESSION_CREATE_TIMEOUT_MS = 5_000;
/**
 * Telemetry relay: awaited on the learner's beat-capture request, so each
 * hop is bounded tighter and never retried.
 */
const PROBLEM_SESSION_RELAY_TIMEOUT_MS = 2_000;

// ---- Sprint 05 adapter: subject-brain context --------------------------
const SUBJECT_BRAIN_SVC_URL = process.env.SUBJECT_BRAIN_SVC_URL ?? "http://localhost:3064";

function advancedContentGeneratorsEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function fetchSubjectBrainContext(
  input: {
    learnerId: string;
    subject: string;
    topic?: string;
    brainContext: Record<string, unknown>;
    /** Activates learner-specific misconception hypothesis wiring downstream. */
    tenantId?: string;
  },
  ctx: DowntreamCallContext = {},
): Promise<Record<string, unknown> | undefined> {
  if (!advancedContentGeneratorsEnabled()) return undefined;
  const endpoint = "POST /api/subject-brain/context";
  try {
    // subject-brain-svc's enterprise auth hook requires the platform service
    // identity headers; the bare content-type call 401'd on every request
    // (Day-One audit, gap-ledger row 3).
    const res = await fetch(`${SUBJECT_BRAIN_SVC_URL}/api/subject-brain/context`, {
      method: "POST",
      headers: internalServiceHeaders({
        serviceName: "learning-svc",
        audience: "subject-brain-svc",
        ...(input.tenantId ? { tenantId: input.tenantId } : {}),
        ...(ctx.correlationId ? { correlationId: ctx.correlationId } : {}),
      }),
      body: JSON.stringify(input),
    });
    if (res.ok) {
      return (await res.json()) as Record<string, unknown>;
    }
    reportDownstreamFailure({
      service: "subject-brain-svc",
      endpoint,
      statusCode: res.status,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? input.learnerId,
      tracker: ctx.tracker,
    });
  } catch (err) {
    reportDownstreamFailure({
      service: "subject-brain-svc",
      endpoint,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? input.learnerId,
      err,
      tracker: ctx.tracker,
    });
  }
  return undefined;
}

// ---- Sprint 10 adapter: responsible-AI evaluation ----------------------
const RESPONSIBLE_AI_SVC_URL = process.env.RESPONSIBLE_AI_SVC_URL ?? "http://localhost:3071";

function responsibleAiGuardrailsEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function evaluateResponsibleAi(
  input: {
    learnerId: string;
    contextType: "lesson" | "homework" | "chat" | "baseline" | "recommendation";
    inputSummary: string;
    output: unknown;
    requiredSurfaces?: string[];
    learnerProfileSummary?: Record<string, unknown>;
  },
  ctx: DowntreamCallContext = {},
): Promise<{ allowed: boolean; severity: string; recommendedAction: string } | undefined> {
  if (!responsibleAiGuardrailsEnabled()) return undefined;
  const endpoint = "POST /api/responsible-ai/evaluate";
  try {
    const res = await fetch(`${RESPONSIBLE_AI_SVC_URL}/api/responsible-ai/evaluate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, policyMode: "warn" }),
    });
    if (res.ok) {
      return (await res.json()) as {
        allowed: boolean;
        severity: string;
        recommendedAction: string;
      };
    }
    reportDownstreamFailure({
      service: "responsible-ai-svc",
      endpoint,
      statusCode: res.status,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? input.learnerId,
      tracker: ctx.tracker,
    });
  } catch (err) {
    reportDownstreamFailure({
      service: "responsible-ai-svc",
      endpoint,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? input.learnerId,
      err,
      tracker: ctx.tracker,
    });
  }
  return undefined;
}

function problemSessionLedgerEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function recordProblemSessionForLesson(
  input: {
    tenantId: string;
    learnerId: string;
    subject: string;
    sourceSessionId: string;
    tutorSku?: string;
    topic?: string;
  },
  ctx: DowntreamCallContext = {},
): Promise<void> {
  if (!problemSessionLedgerEnabled()) return;
  const endpoint = "POST /api/problem-sessions";
  try {
    const result = await callInternalService({
      serviceName: PROBLEM_SESSION_CALLER,
      audience: PROBLEM_SESSION_AUDIENCE,
      url: `${PROBLEM_SESSION_SVC_URL}/api/problem-sessions`,
      method: "POST",
      tenantId: input.tenantId,
      correlationId: ctx.correlationId,
      idempotencyKey: `lesson-problem-session:${input.sourceSessionId}`,
      timeoutMs: PROBLEM_SESSION_CREATE_TIMEOUT_MS,
      retries: 0,
      body: {
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        subject: input.subject,
        source: "lesson",
        sourceSessionId: input.sourceSessionId,
        tutorSku: input.tutorSku,
        metadata: { topic: input.topic, sourceService: PROBLEM_SESSION_CALLER },
      },
    });
    if (!result.ok) {
      reportDownstreamFailure({
        service: "problem-session-svc",
        endpoint,
        statusCode: result.status ?? undefined,
        correlationId: ctx.correlationId,
        learnerId: ctx.learnerId ?? input.learnerId,
        err: result.status === null ? result.error : undefined,
        tracker: ctx.tracker,
      });
    }
  } catch (err) {
    // Ledger failures still must never break the lesson flow — but they
    // are no longer invisible. Log + count + (optionally) attach to the
    // request's degradation tracker.
    reportDownstreamFailure({
      service: "problem-session-svc",
      endpoint,
      correlationId: ctx.correlationId,
      learnerId: ctx.learnerId ?? input.learnerId,
      err,
      tracker: ctx.tracker,
    });
  }
}

/** Preserve the same opaque 404 as requireLearnerAccess on a tenant change. */
function pathReadFailure(reply: FastifyReply, status: 404 | 503) {
  if (status === 404) return reply.code(404).send({ error: "not_found" });
  return reply.code(503).send({
    error: "Learning could not be opened right now. Please try again.",
    code: "learning_path_verification_unavailable",
    retryable: true,
  });
}

/**
 * Sprint C-12 (ADR 0042) — the EXPLICIT services-side teach gate.
 *
 * Before this, the only thing stopping an unapproved child's learning path from
 * initialising was *sequencing*: brain-svc happened to call init only from
 * inside approve/amend. Any OTHER caller of this internal-token route (a retry,
 * a scheduler, a future integration) would initialise a path for an unapproved
 * child and nothing at teach time would catch it.
 *
 * learning-svc shares the database with brain-svc, so it reads
 * `brain_states.approval_status` directly and refuses unless the status may
 * teach (`{approved, amended}` — the shared `canTeach` predicate from the
 * approval contract). Runs regardless of caller identity, INTERNAL-TOKEN
 * INCLUDED: brain-svc's own approve/amend init calls pass because by then the
 * status is approved/amended. Returns the typed `brain_not_approved` code in
 * parity with web-v2's `createLessonRun`.
 *
 * Only a verified identity can create a path. False means a refusal was sent.
 * After base approval, an unavailable revision or consent read allows only an
 * idempotent lookup of an existing path. A successful empty read still uses
 * the legacy rules below.
 */
async function ensureBrainApprovedForTeaching(
  db: any,
  reply: any,
  learnerId: string,
  tenantId: string,
): Promise<{ brainStateId: string; brainVersion: number | null; brainApprovalStatus: string | null; profileRevisionId: string | null } | false | "verification_unavailable"> {
  // Returns the exact APPROVED revision identity on success (AIVO-P1-11), so
  // the caller records which revision opened the gate — not just that one did.
  let brain: { id: string; version: number | null; approvalStatus: string | null; learningProfileRevisionId: string | null } | undefined;
  try {
    [brain] = await db
      .select({
        id: brainStates.id,
        version: brainStates.version,
        approvalStatus: brainStates.approvalStatus,
        learningProfileRevisionId: brainStates.learningProfileRevisionId,
      })
      .from(brainStates)
      .where(and(eq(brainStates.tenantId, tenantId), eq(brainStates.learnerId, learnerId)))
      .orderBy(desc(brainStates.version));
  } catch {
    // Never log the database message: it can include learner identifiers.
    learningRouteLog.logger.error({ event: "learning.path_approval_unavailable" }, "Path approval lookup failed");
    pathReadFailure(reply, 503);
    return false;
  }
  const status = brain?.approvalStatus ?? null;
  if (!brain || !canTeach(status)) {
    reply.code(403).send({
      error: "Brain profile awaiting parent approval before lesson generation",
      code: "brain_not_approved",
      approvalStatus: status ?? "pending_parent_review",
    });
    return false;
  }

  // WS6 — the approval must still be ABOUT the revision that governs
  // instruction. Reads the newest approved canonical revision and verifies:
  //   1. a withdrawn or out-of-window consent closes the gate. Absence
  //      is legacy, enforced upstream at build time;
  //   2. a stale pin (approval references a superseded revision) closes the
  //      gate — EXCEPT when the newer revision was itself a guardian-decided
  //      recommendation effect, which is designed to flow into the next
  //      lesson without a rebuild;
  //   3. a guardian who requested changes on the governing revision keeps
  //      the gate closed until re-review.
  // A null pin (approval predating pinning) is grandfathered, logged via the
  // refusal-free path — new approvals always pin.
  try {
    // Use the learner tenant resolved by requireLearnerAccess. Onboarding
    // and path init must agree on which approved Discovery revision governs.
    const currentRevision = await selectGoverningRevision(db, { tenantId, learnerId });
    const pinned = brain.learningProfileRevisionId ?? null;
    const guardianDecidedEffect = currentRevision?.revisionReason === "recommendation_effect";
    // Only historical unpinned approvals are grandfathered. A real pin
    // cannot match a missing or out-of-tenant governing revision.
    if (pinned && pinned !== currentRevision?.id && !guardianDecidedEffect) {
      reply.code(403).send({
        error: "Brain approval references a superseded profile revision",
        code: "brain_profile_revision_stale",
        pinnedRevisionId: pinned,
        currentRevisionId: currentRevision?.id ?? null,
        currentProfileVersion: currentRevision?.profileVersion ?? null,
      });
      return false;
    }
    if (currentRevision?.guardianReviewStatus === "changes_requested") {
      reply.code(403).send({
        error: "The guardian requested changes on the governing profile revision",
        code: "guardian_changes_requested",
        currentRevisionId: currentRevision.id,
        currentProfileVersion: currentRevision.profileVersion,
      });
      return false;
    }
    // As in Discovery, a decision may name the learner or the linked user.
    // Resolve that alias only from the authorized tenant. The web forwarder
    // also wrote legacy decisions without a tenant. Newer decisions in a
    // different tenant must never override a local withdrawal or re-grant.
    const [latestConsent] = await db
      .select({
        granted: consents.granted,
        revokedAt: consents.revokedAt,
        effectiveFrom: consents.effectiveFrom,
        effectiveUntil: consents.effectiveUntil,
      })
      .from(consents)
      .where(
        and(
          or(eq(consents.tenantId, tenantId), isNull(consents.tenantId)),
          or(
            eq(consents.subjectId, learnerId),
            eq(consents.subjectId, sql`(
              SELECT ${learners.userId} FROM ${learners}
              WHERE ${learners.id} = ${learnerId} AND ${learners.tenantId} = ${tenantId}
            )`),
          ),
          eq(consents.consentType, "child_data_collection"),
        ),
      )
      .orderBy(desc(consents.createdAt))
      .limit(1);
    // Filter after selecting the latest decision. An expired or future grant
    // must not expose a superseded grant, and a later re-grant must work.
    if (latestConsent) {
      if (latestConsent.granted === false || latestConsent.revokedAt) {
        reply.code(403).send({
          error: "Consent for instruction has been withdrawn",
          code: "consent_withdrawn",
        });
        return false;
      }
      // GL-A3-2 uses an inclusive effectiveFrom and an exclusive effectiveUntil.
      const now = Date.now();
      if (latestConsent.effectiveFrom && new Date(latestConsent.effectiveFrom).getTime() > now) {
        reply.code(403).send({
          error: "Consent for instruction is not yet effective",
          code: "guardian_consent_not_effective",
        });
        return false;
      }
      if (latestConsent.effectiveUntil && new Date(latestConsent.effectiveUntil).getTime() <= now) {
        reply.code(403).send({
          error: "Consent for instruction has expired",
          code: "consent_expired",
        });
        return false;
      }
    }
  } catch {
    learningRouteLog.logger.error({ event: "learning.path_verification_unavailable" }, "Path verification failed");
    return "verification_unavailable";
  }

  return {
    brainStateId: brain.id,
    brainVersion: brain.version ?? null,
    brainApprovalStatus: status,
    profileRevisionId: brain.learningProfileRevisionId ?? null,
  };
}

/**
 * IX03: the stored columns a child's OWN session-list row never carries —
 * the delivery level, the quality gate's grade window and the brain-context
 * snapshot (alignment and delivery levels). Adult rows keep them.
 */
const LEARNER_LIST_HIDDEN_COLUMNS = ["deliveryLevel", "qualityGateResult", "brainContextSnapshot"] as const;

/** IX03: the session-data keys a child's OWN list row never carries — the quality gate's log (a failed general-route row keeps it there). */
const LEARNER_LIST_HIDDEN_DATA = ["qualityGateLog"] as const;

function learnerListSessionData(data: Record<string, unknown>): Record<string, unknown> {
  if (!LEARNER_LIST_HIDDEN_DATA.some((key) => key in data)) return data;
  const out = { ...data };
  for (const key of LEARNER_LIST_HIDDEN_DATA) delete out[key];
  return out;
}

/**
 * IX03: the Lesson Shell fields a child's own list row keeps — the Lesson
 * Shell GET's own field list (tutor, mode, the client projection of the
 * lesson, render profile, durable state, entry). Never the selection: the
 * template id (a generated id names its `-g<band>-d<level>` cell), the
 * adaptation profile (enrolled and target grade), the selection verdict and
 * rationale, the placement probe's band or the graph skill ids.
 */
function learnerListShell(shell: Record<string, unknown>, lesson: unknown): Record<string, unknown> {
  return {
    tutorSlug: shell.tutorSlug ?? null,
    mode: shell.mode ?? null,
    lesson,
    renderProfile: shell.renderProfile ?? null,
    state: shell.state ?? null,
    entry: shell.entry ?? null,
  };
}

/**
 * Where a lesson run's resolved topic came from, as a log line may carry it:
 * the topic itself can be the client's topic (text the learner typed).
 */
export function resolvedTopicSourceOf(
  objectiveTopic: string | null,
  activeUnit: string | null | undefined,
  clientTopic: string | null,
): "objective" | "active_unit" | "client" | "default" {
  if (objectiveTopic != null) return "objective";
  if (activeUnit != null) return "active_unit";
  if (clientTopic != null) return "client";
  return "default";
}

export function registerSessionRoutes(app: FastifyInstance, db: any) {
  /**
   * Fan-out a lesson-session row to every parent SSE subscriber on the
   * `session.coview.<learnerId>` subject. Cross-replica via NATS when
   * configured; in-process EventEmitter otherwise. Best-effort — polling
   * remains the documented fallback when the bus drops a message.
   */
  function publishCoview(
    learnerId: string,
    event: "created" | "updated" | "completed",
    snapshot: Record<string, unknown>,
  ): void {
    void (async () => {
      try {
        const bus = await getRealtimeBus();
        await bus.publish(busSubjects.sessionCoview(learnerId), {
          type: `session.${event}`,
          learnerId,
          session: snapshot,
          at: new Date().toISOString(),
        });
      } catch {
        /* best-effort */
      }
    })();
  }

  app.post("/api/learning/sessions", { schema: createSessionSchema }, async (request, reply) => {
    const body = request.body as {
      learnerId?: string;
      tutorSku?: string;
      topic?: string;
      contentType?: string;
      sessionDate?: string;
      durationMinutes?: number | string;
      supplemental?: boolean;
      taskOccurrenceId?: string;
    };
    const { learnerId, tutorSku, topic, contentType } = body;
    const taskOccurrenceId =
      typeof body.taskOccurrenceId === "string" && body.taskOccurrenceId.trim().length > 0
        ? body.taskOccurrenceId.trim().slice(0, 160)
        : null;
    if (!learnerId || !tutorSku) {
      return reply.code(400).send({ error: "learnerId and tutorSku required" });
    }

    const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
    if (!access) return;
    const tenantId = access.tenantId;

    // Service-to-service callers (homework generation, prefetch jobs)
    // bypass the entitlement gate; user-initiated session starts must
    // pass through it. Therapy session logs are not tutor-gated.
    // AIVO_ALLOW_UNGATED_TUTORS disables tutor gating entirely (dev/test +
    // grandfathered envs) — honoured here so the per-learner gate matches the
    // legacy checkLearnerTutorAccess pass-through it replaced.
    const callerRole = (request as any).auth?.role;
    const allowUngatedTutors =
      String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() === "true";
    // Carried past the gate: when the learner is usage-limited (Free weekly
    // pool) the session opens a reservation after content is ready, and the
    // response carries the quota snapshot for the stage UI.
    let sessionAccess: LearnerTutorAccess | null = null;
    let gatedTutorKey: ReturnType<typeof getTutorKeyForTutorSku> | null = null;
    let gatedSubjectId: string | null = null;
    if (callerRole !== "service" && contentType !== "THERAPY_SESSION" && !allowUngatedTutors) {
      // Per-learner, subject-aware gate: resolves Free (ELA+Math with the
      // weekly pooled quota), Pro selections, Premium/Enterprise, and
      // grandfathered tenants identically to tutor-svc. Falls back to the
      // legacy SKU gate only if the (tutor, subject) can't be resolved.
      const tutorKey = isTutorSku(tutorSku) ? getTutorKeyForTutorSku(tutorSku) : null;
      const bodySubject = (body as { subjectId?: string }).subjectId;
      const subjectId =
        typeof bodySubject === "string" && isSubjectId(bodySubject)
          ? bodySubject
          : tutorKey
            ? (getSubjectsForTutor(tutorKey)[0] ?? null)
            : null;
      if (tutorKey && subjectId) {
        const { access } = await resolveSessionAccess(db, {
          learnerId,
          tenantId,
          tutorKey,
          subjectId,
          requestedAt: new Date(),
        });
        sessionAccess = access;
        gatedTutorKey = tutorKey;
        gatedSubjectId = subjectId;
        if (!access.allowed) {
          return (reply as any).code(403).send({
            error:
              access.denialReason === "quota_exhausted"
                ? "Weekly learning time reached"
                : "Tutor not included in current subscription",
            reason: access.denialReason,
            planId: access.planId,
            remainingSeconds: access.remainingSeconds,
            resetsAt: access.resetsAt,
            recommendedPlanId: access.recommendedPlanId,
            upgradeAction: access.upgradeAction,
          });
        }
      } else {
        const decision = await checkLearnerTutorAccess(db, tenantId, tutorSku);
        if (!decision.entitled) {
          return (reply as any).code(403).send({
            error: "Tutor not included in current subscription",
            requiredSku: decision.requiredSku,
            upgradePath: decision.upgradePath,
            reason: decision.reason,
          });
        }
      }
    }

    // ---- Optional manual-entry fields (Phase 4 backend gap) -------------
    // The web therapist sessions page and mobile (therapist) sessions tab
    // collect a session date and a duration in minutes; honour them on the
    // initial insert so the row reflects when the documented session
    // actually happened, not when the therapist clicked "Log".
    let startedAt: Date | undefined;
    if (typeof body.sessionDate === "string" && body.sessionDate.trim()) {
      const parsed = new Date(body.sessionDate);
      if (!Number.isNaN(parsed.getTime())) startedAt = parsed;
    }
    let durationSeconds = 0;
    if (body.durationMinutes != null) {
      const minutes =
        typeof body.durationMinutes === "string"
          ? parseFloat(body.durationMinutes)
          : body.durationMinutes;
      if (Number.isFinite(minutes) && minutes > 0) {
        // Clamp to a reasonable cap (8 h) so a typo can't poison reports.
        durationSeconds = Math.round(Math.min(minutes, 480) * 60);
      }
    }

    // ---- Manual therapy-session log path (Phase 4 backend gap) ----------
    // The dashboards POST `contentType: "THERAPY_SESSION"` to record a
    // therapist-led session that already happened. That value is not in
    // the `content_type` enum, and there is no AI lesson to generate, so
    // short-circuit: store with the LESSON content-type, mark COMPLETED,
    // stash the original category and notes in `session_data`, and skip
    // the content-generation pipeline entirely.
    if (contentType === "THERAPY_SESSION") {
      // tutorSku follows the `therapy-${category}` convention agreed with
      // the web + mobile therapist sessions screens; strip the prefix to
      // recover the raw category (e.g. "speech", "occupational"). Falls
      // back to "therapy" if the client sent something off-pattern.
      const THERAPY_SKU_PREFIX = "therapy-";
      const subject = tutorSku.startsWith(THERAPY_SKU_PREFIX)
        ? tutorSku.slice(THERAPY_SKU_PREFIX.length)
        : "therapy";
      const sessionTimestamp = startedAt ?? new Date();
      const [session] = await db
        .insert(lessonSessions)
        .values({
          tenantId,
          learnerId,
          tutorSku,
          subject,
          status: "COMPLETED",
          contentType: "LESSON",
          functioningLevel: null,
          sessionData: {
            manualLog: true,
            source: "therapy_session",
            category: subject,
            notes: typeof topic === "string" ? topic : null,
          },
          durationSeconds,
          startedAt: sessionTimestamp,
          completedAt: sessionTimestamp,
        })
        .returning();
      return { sessionId: session.id, status: "COMPLETED" };
    }

    const subject = getSubjectForTutor(tutorSku);
    const tracker = new DegradationTracker();
    const downstreamCtx = {
      tracker,
      correlationId: request.id,
      learnerId,
    } as const;
    const brainContext = await fetchBrainContext(learnerId, downstreamCtx);

    // Sprint 0 — Guardrails: BRAIN_SVC is a critical subsystem. When it
    // is unavailable and the service is not configured to fail open we
    // surface a typed degraded response instead of fabricating a lesson
    // off an empty brain snapshot.
    if (tracker.has("brain-svc") && !failOpen()) {
      return reply
        .code(503)
        .send(buildDegradedResponse(tracker, "Critical downstream subsystem unavailable"));
    }

    const functioningLevel = (brainContext as any).functioning_level_profile?.level || "STANDARD";

    // Resolve the grade target + delivery level for generation. NEVER a
    // hardcoded constant: alignment (enrollment + baseline placement) →
    // learners.grade_level → 422. A wrong-grade lesson is worse than an
    // explicit error.
    const [learnerRow] = await db
      .select({ gradeLevel: learners.gradeLevel, supportProfile: learners.supportProfile })
      .from(learners)
      .where(eq(learners.id, learnerId));
    // CC5 (D1): the support profile decides text length and recall; the
    // legacy level above is read only when the learner has no profile.
    const storedSupportProfile = readStoredSupportProfile(learnerRow?.supportProfile, learnerId);
    if (storedSupportProfile.state === "invalid") {
      learningRouteLog.logger.warn(
        { learnerId, reason: storedSupportProfile.reason },
        "learners.support_profile does not validate; using the legacy presentation",
      );
    }
    const supportProfile = supportProfileOrNull(storedSupportProfile);
    const adultAccommodations = Array.isArray((brainContext as any).active_accommodations)
      ? ((brainContext as any).active_accommodations as unknown[]).filter((a): a is string => typeof a === "string")
      : [];
    const gradeResolution = resolveGradeTargets({
      alignment: (brainContext as any).curriculum_alignment,
      learnerGradeLevel: learnerRow?.gradeLevel ?? null,
      // Wave C (G1): per-subject placement — the subject's own band (when
      // the baseline split it) wins over the global delivery level.
      subject,
    });
    if (!gradeResolution.ok) {
      learningRouteLog.logger.warn(
        { event: "curriculum_alignment.grade_unresolvable", learnerId },
        "no grade band resolvable for learner; refusing to generate at an arbitrary grade",
      );
      return reply.code(422).send({
        error: "grade_unresolvable",
        message:
          "Learner has no resolvable grade level. Set the learner's grade (or curriculum alignment) before starting a lesson session.",
      });
    }
    if (gradeResolution.source !== "alignment") {
      learningRouteLog.logger.warn(
        { event: "curriculum_alignment.missing", learnerId, source: gradeResolution.source },
        "curriculum_alignment incomplete; using fallback grade resolution",
      );
    }

    // P0 — local model link: when the mastery-model flag is on and the model has data for this
    // (learner, subject), the delivery level + adaptive mastery signals come LIVE from mastery-svc
    // instead of the static curriculum_alignment placement. Null → flag off / cold model / svc down
    // → keep the existing grade-target resolution unchanged.
    const modelDelivery = await resolveModelDelivery({
      learnerId,
      subject,
      enrolledBand: gradeResolution.gradeTarget,
    });
    const effectiveDeliveryLevel = modelDelivery?.deliveryLevel ?? gradeResolution.deliveryLevel;
    if (modelDelivery) {
      learningRouteLog.logger.info(
        { event: "mastery_model.delivery", learnerId, subject, deliveryLevel: effectiveDeliveryLevel, trend: modelDelivery.masteryTrend },
        "delivery level sourced from local mastery model",
      );
    }

    // Sprint 05: pull subject-brain context when the flag is on. The result
    // is merged into brainContext so the existing generator pipeline picks
    // it up without behavioral change when the flag is off.
    const subjectBrainContext = await fetchSubjectBrainContext(
      {
        learnerId,
        tenantId,
        subject,
        topic,
        brainContext,
      },
      downstreamCtx,
    );
    const enrichedBrainContext = subjectBrainContext
      ? { ...brainContext, subjectBrain: subjectBrainContext }
      : brainContext;

    // Curriculum-Mode E2E: resolve the effective curriculum context from the
    // shared brain-svc resolver and persist it as provenance on the run.
    const curriculumContext = await fetchCurriculumContext(learnerId, subject, downstreamCtx);
    const provenance = curriculumProvenanceValues(curriculumContext);
    learningRouteLog.logger.info(
      {
        event: "curriculum_context.resolved",
        learnerId,
        subject,
        deliveryMode: provenance.deliveryMode,
        curriculumSource: provenance.curriculumSource,
        degradationReason: (provenance.curriculumProvenance as Record<string, unknown>)
          ?.degradationReason,
      },
      "resolved curriculum context for lesson run",
    );

    // BX08: a break day is any resolver break block (one breakTargetFrom
    // refuses, e.g. a summer bridge without the opt-in, is still not class
    // work). Unless the next term is the class's own published syllabus, the
    // break content is a skill-graph preview from the standards catalogue,
    // not the class's course: the class's course name (the resolver's
    // `course` is still the current assignment's) and unit title never reach
    // generation.
    const rawBreakTarget =
      curriculumContext?.breakTarget && typeof curriculumContext.breakTarget === "object"
        ? (curriculumContext.breakTarget as Record<string, unknown>)
        : null;
    const breakDay = rawBreakTarget !== null;
    const catalogueBreakPreview = breakDay && rawBreakTarget!.nextTermSource !== "teacher_syllabus";

    // GEN-ED Phase 7 — curriculum-grounded topic selection. The published
    // objective/unit drives the topic when an authoritative curriculum
    // resolved; the client topic only wins via the explicit `supplemental`
    // mode, and a supplemental run drops the objective claims it doesn't
    // follow. No authoritative curriculum → legacy behavior unchanged.
    const objectiveDetails = objectiveDetailsFrom(curriculumContext);
    const activeUnit =
      !catalogueBreakPreview && typeof curriculumContext?.activeUnit === "string" && curriculumContext.activeUnit
        ? curriculumContext.activeUnit
        : null;
    const clientTopic = typeof topic === "string" && topic.trim() ? topic : null;
    const authoritative =
      provenance.curriculumSource !== null &&
      AUTHORITATIVE_CURRICULUM_SOURCES.has(provenance.curriculumSource);
    const firstObjective = objectiveDetails.find((o) => o.text !== null) ?? null;
    const objectiveTopic = firstObjective?.text ?? null;
    // BX06 / D-28 (contract G): the learner's teacherAlignment switch, read by
    // the reader the Lesson Shell prepare uses (an unreadable setting counts
    // as off). Off, a teacher-published objective stays visible to adults
    // (`teacherTarget`) but never steers this run: not the topic, not the
    // prompt grounding, no objective pin and no binding verdict — so no class
    // goal reaches the child and the objective-coverage view never counts the
    // lesson as taught. Only a teacher source obeys it (a skill-graph break
    // preview is catalogue content, never the teacher's).
    const teacherSourced =
      provenance.curriculumSource === "teacher_uploaded_plan" && !catalogueBreakPreview;
    const alignmentPolicy = teacherSourced
      ? await readTeacherAlignmentPolicy(db, { tenantId, learnerId })
      : null;
    const teacherAlignmentOff = alignmentPolicy?.teacherAlignment === "off";
    const resolvedTopic =
      objectiveTopic ?? activeUnit ?? clientTopic ?? `Introduction to ${subject}`;
    // For log lines: resolvedTopic falls back to the client's topic (text the
    // learner typed), so only where it came from is logged.
    const resolvedTopicSource = resolvedTopicSourceOf(objectiveTopic, activeUnit, clientTopic);
    const supplementalRun =
      authoritative &&
      body.supplemental === true &&
      clientTopic !== null &&
      clientTopic !== resolvedTopic;

    // Classroom Sync (ADR 0016): approved external classwork may steer the
    // topic ABOVE the resolver's active objective (teacher pin > due-soon >
    // new material — the queue is already priority-ordered), but never above
    // an explicit supplemental exploration the learner asked for, and only
    // while the focus flag is on (focusEnabled). Supplemental external items
    // never steer — the queue marks them provenance.supplemental.
    // As in the Lesson Shell, the overlay never steers a break day (BX08: the
    // break serves the next term's preview, not this term's classwork) or a
    // teacher-plan run whose teacherAlignment is off (BX06 / D-28: approved
    // classwork aligned to the teacher's plan is a teacher target too).
    let externalFocusEntry: ExternalFocusEntry | null = null;
    if (!supplementalRun && !breakDay && !teacherAlignmentOff) {
      const focus = await fetchExternalInstructionalFocus(learnerId, subject, downstreamCtx);
      externalFocusEntry = selectExternalFocusEntry(focus, {});
    }
    const externalFocusRun = externalFocusEntry !== null;

    const lessonTopic = externalFocusRun
      ? externalFocusEntry!.item!.title
      : authoritative && !teacherAlignmentOff
        ? supplementalRun
          ? clientTopic!
          : resolvedTopic
        : (clientTopic ?? `Introduction to ${subject}`);
    // Where the run's topic came from, for log lines. The topic itself can be
    // text the learner typed or a classwork title, so it is never logged.
    const lessonTopicSource = externalFocusRun
      ? "external_focus"
      : lessonTopic === resolvedTopic
        ? "resolved_objective"
        : clientTopic !== null && lessonTopic === clientTopic
          ? "client"
          : "default";
    if (externalFocusRun) {
      learningRouteLog.logger.info(
        {
          event: "curriculum_topic.external_focus_selected",
          learnerId,
          subject,
          lessonTopicSource,
          priorityReason: externalFocusEntry!.priorityReason,
          queueEntryId: externalFocusEntry!.id,
        },
        "classroom-sync run: approved external classwork selected as the instructional focus",
      );
    } else if (teacherAlignmentOff) {
      learningRouteLog.logger.info(
        {
          event: "curriculum_topic.teacher_alignment_off",
          learnerId,
          subject,
          lessonTopicSource,
          teacherAlignmentSource: alignmentPolicy!.teacherAlignmentSource,
        },
        "teacherAlignment off: the teacher's objective stays visible but does not steer this run",
      );
    } else if (authoritative && !supplementalRun && clientTopic !== null && clientTopic !== lessonTopic) {
      learningRouteLog.logger.info(
        { event: "curriculum_topic.client_topic_ignored", learnerId, subject, lessonTopicSource },
        "curriculum-synced run: client topic ignored in favor of the resolved objective (send supplemental:true to explore off-plan)",
      );
    }
    const focusProv = (externalFocusEntry?.provenance ?? {}) as Record<string, unknown>;
    const asStrOrNull = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
    // BX06 / D-28: an alignment-off run keeps the teacher's objective visible
    // to adults, never silently dropped; the learner copy projects it to its
    // steering verdict ({steering: false}), which withholds the class goal.
    const teacherTarget: TeacherTargetProvenance | null = teacherAlignmentOff
      ? {
          visible: true,
          steering: false,
          reason: "teacher_alignment_off",
          source: "resolver",
          objectiveId: firstObjective?.id ?? null,
          objectiveText: firstObjective?.text ?? null,
          mappingStatus: firstObjective?.mappingStatus ?? null,
          skillRefs: [],
          teacherAlignment: alignmentPolicy!.teacherAlignment,
          teacherAlignmentSource: alignmentPolicy!.teacherAlignmentSource,
        }
      : null;
    const resolverProvenance = teacherTarget
      ? { ...provenance.curriculumProvenance, teacherTarget }
      : provenance.curriculumProvenance;
    const curriculumProvenanceBlob = supplementalRun
      ? { ...resolverProvenance, supplementalTopic: true }
      : externalFocusRun
        ? {
            ...resolverProvenance,
            externalFocus: {
              queueEntryId: externalFocusEntry!.id,
              sourceType: externalFocusEntry!.sourceType,
              selectionReason: externalFocusEntry!.priorityReason,
              itemId: externalFocusEntry!.item!.id,
              itemKind: externalFocusEntry!.item!.itemKind,
              alternateUrl: externalFocusEntry!.item!.alternateUrl,
              provider: asStrOrNull(focusProv.provider),
              connectionId: asStrOrNull(focusProv.connectionId),
              externalCourseId: asStrOrNull(focusProv.externalCourseId),
              externalItemId: asStrOrNull(focusProv.externalItemId),
              alignmentId: asStrOrNull(focusProv.alignmentId),
              fingerprint: asStrOrNull(focusProv.fingerprint),
              reviewStatus: asStrOrNull(focusProv.reviewStatus),
            },
          }
        : resolverProvenance;
    // External-focus runs carry the ALIGNMENT's approved curriculum claims
    // (version/unit/objectives the teacher mapped the item to) instead of
    // the resolver's active-unit claims the topic no longer follows.
    const focusObjectiveIds = Array.isArray(focusProv.objectiveIds)
      ? (focusProv.objectiveIds as unknown[]).filter((o): o is string => typeof o === "string")
      : [];

    const [session] = await db
      .insert(lessonSessions)
      .values({
        tenantId,
        learnerId,
        tutorSku,
        subject,
        status: "CONTENT_GENERATING",
        contentType: contentType || "LESSON",
        functioningLevel,
        deliveryLevel: effectiveDeliveryLevel,
        brainContextSnapshot: enrichedBrainContext,
        // AIVO-P1-11: typed, queryable revision provenance.
        ...brainIdentityFrom(brainContext),
        schoolingMode: provenance.schoolingMode,
        deliveryMode: provenance.deliveryMode,
        curriculumSource: provenance.curriculumSource,
        curriculumProvenance: curriculumProvenanceBlob,
        pacingPlanId: provenance.pacingPlanId,
        pacingWeekId: provenance.pacingWeekId,
        effectiveDate: provenance.effectiveDate,
        // A supplemental exploration lesson must not carry published-objective
        // provenance it doesn't follow; an external-focus lesson carries the
        // teacher-approved ALIGNMENT's claims, not the resolver unit's.
        curriculumVersionId: supplementalRun
          ? null
          : externalFocusRun
            ? asStrOrNull(focusProv.curriculumVersionId)
            : provenance.curriculumVersionId,
        curriculumUnitId: supplementalRun
          ? null
          : externalFocusRun
            ? asStrOrNull(focusProv.unitId)
            : provenance.curriculumUnitId,
        // BX06 / D-28: with teacherAlignment off the class objective is
        // visible but did not steer, so no objective is pinned (the Lesson
        // Shell row's rule) and the lesson never counts toward it.
        curriculumObjectiveIds: supplementalRun || teacherAlignmentOff
          ? []
          : externalFocusRun
            ? focusObjectiveIds
            : provenance.curriculumObjectiveIds,
        ...(startedAt ? { startedAt } : {}),
        ...(durationSeconds > 0 ? { durationSeconds } : {}),
        ...(taskOccurrenceId ? { sessionData: { taskOccurrenceId } } : {}),
      })
      .returning();

    if (taskOccurrenceId) {
      const occIsUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskOccurrenceId);
      await db
        .update(learnerPlanTaskOccurrences)
        .set({
          launchedSessionId: session.id,
          state: "in-progress",
          startedAt: sql`coalesce(${learnerPlanTaskOccurrences.startedAt}, now())`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(learnerPlanTaskOccurrences.tenantId, tenantId),
            eq(learnerPlanTaskOccurrences.learnerId, learnerId),
            occIsUuid
              ? eq(learnerPlanTaskOccurrences.id, taskOccurrenceId)
              : eq(learnerPlanTaskOccurrences.slotKey, taskOccurrenceId),
            inArray(learnerPlanTaskOccurrences.state, ["ready", "in-progress"]),
          ),
        );
    }

    // Cross-replica fan-out for parent co-view: a new session row exists.
    // Parents watching `session.coview.<learnerId>` get a push immediately;
    // polling on /api/learning/sessions remains the documented fallback.
    publishCoview(learnerId, "created", {
      id: session.id,
      status: session.status,
      subject: session.subject,
      tutorSku: session.tutorSku,
      startedAt: session.startedAt,
    });

    // Sprint 02: fire-and-forget problem-session ledger record (flag-gated).
    void recordProblemSessionForLesson(
      {
        tenantId,
        learnerId,
        subject,
        sourceSessionId: session.id,
        tutorSku,
        topic: lessonTopic,
      },
      downstreamCtx,
    );

    try {
      // Curriculum grounding for the prompt builder. Withheld on supplemental,
      // external-focus AND teacherAlignment-off runs — instructing the model to
      // teach THE resolver objective while generating for a different topic
      // would poison both (and, alignment off, steer to the teacher's).
      // BX08: a skill-graph break preview names no class course or unit, and
      // is labelled as the catalogue content it is — the jurisdiction's, never
      // the class plan's (`breakTargetForPlanner`'s rule), and never
      // `published` without a version pin (`resolverSourceStatus`).
      const curriculumContextParam =
        curriculumContext && !supplementalRun && !externalFocusRun && !teacherAlignmentOff
          ? {
              curriculumSource: catalogueBreakPreview
                ? "jurisdictional_curriculum"
                : provenance.curriculumSource,
              sourceStatus: resolverSourceStatus(curriculumContext),
              activeUnit,
              activeUnitId:
                !catalogueBreakPreview && typeof curriculumContext.activeUnitId === "string"
                  ? curriculumContext.activeUnitId
                  : null,
              curriculumVersionId: provenance.curriculumVersionId,
              objectives: objectiveDetails.map((o) => ({
                id: o.id,
                text: o.text,
                standardCodes: o.standardCodes,
              })),
              standards: Array.isArray(curriculumContext.standards)
                ? (curriculumContext.standards as unknown[]).filter(
                    (s): s is string => typeof s === "string",
                  )
                : [],
              course:
                !catalogueBreakPreview &&
                typeof (curriculumContext.course as Record<string, unknown> | null)?.name ===
                  "string"
                  ? ((curriculumContext.course as Record<string, unknown>).name as string)
                  : null,
              fallbackUsed: curriculumContext.fallbackUsed === true,
              degradationReason:
                typeof curriculumContext.degradationReason === "string"
                  ? curriculumContext.degradationReason
                  : null,
            }
          : null;
      const generationParams = {
        subject,
        topic: lessonTopic,
        gradeTarget: gradeResolution.gradeTarget,
        deliveryLevel: effectiveDeliveryLevel,
        functioningLevel,
        brainContext: enrichedBrainContext,
        contentType: contentType || "LESSON",
        ...(modelDelivery
          ? { currentMastery: modelDelivery.currentMastery, masteryTrend: modelDelivery.masteryTrend }
          : {}),
        ...(curriculumContextParam ? { curriculumContext: curriculumContextParam } : {}),
      };
      let generated = await generateLessonContent(generationParams);
      // Generation is stochastic: a marginal quality-gate miss (e.g. readability
      // a hair over the grade cap) is usually recoverable by regenerating. Retry
      // once before failing the session so learners aren't dead-ended by one
      // unlucky sample; a persistent failure still 422s below.
      if (!generated.qualityGatePassed) {
        learningRouteLog.logger.warn(
          { sessionId: session.id, subject, qualityScore: generated.qualityScore },
          "lesson content failed quality gate — retrying generation once",
        );
        generated = await generateLessonContent(generationParams);
      }

      // Sprint 10: evaluate the generated content with responsible-AI when
      // the flag is on. We run in `warn` mode so a violation logs and
      // recommends a revise but does NOT block legacy delivery. Switching
      // to `block` mode is a one-line change once the team is ready.
      const raiResult = await evaluateResponsibleAi(
        {
          learnerId,
          contextType: "lesson",
          inputSummary: lessonTopic,
          output: { content: generated.content, subject, topic: lessonTopic },
          requiredSurfaces: (subjectBrainContext as { recommendedSurfaces?: string[] } | undefined)
            ?.recommendedSurfaces,
        },
        downstreamCtx,
      );
      if (raiResult && !raiResult.allowed) {
        learningRouteLog.logger.warn(
          { learnerId, sessionId: session.id, severity: raiResult.severity },
          "responsible-AI flagged generated lesson content",
        );
      }

      await db.insert(lessonContent).values({
        sessionId: session.id,
        contentType: contentType || "LESSON",
        subject,
        topic: lessonTopic,
        gradeTarget: gradeResolution.gradeTarget,
        deliveryLevel: effectiveDeliveryLevel,
        generatedContent: { raw: generated.content },
        qualityScore: generated.qualityScore,
        qualityGateLog: generated.qualityGateLog,
        promptTokens: generated.promptTokens,
        completionTokens: generated.completionTokens,
        modelUsed: generated.model,
      });

      if (!generated.qualityGatePassed) {
        await db
          .update(lessonSessions)
          .set({
            status: "ABANDONED",
            sessionData: {
              error: "Content failed quality gate",
              qualityGateLog: generated.qualityGateLog,
            },
          })
          .where(eq(lessonSessions.id, session.id));
        // IX03: the gate log names the child's level (the readability gate's
        // target grade is derived from the delivery level), so the child's
        // own request gets the refusal without it; the row and adults keep it.
        return reply.code(422).send({
          error: "Content failed quality gate",
          qualityScore: generated.qualityScore,
          ...(access.relationship === "self" ? {} : { qualityGateLog: generated.qualityGateLog }),
        });
      }

      // Curriculum-synced runs must verifiably reference the intended
      // objective before the row keeps its objective claims. Deterministic
      // check (no LLM judge): the topic generated for IS the resolved
      // objective/unit, and the generation request carried the objective text
      // so the prompt could cite it. A failure downgrades the claim
      // (objective ids dropped, validation_failed stamped) instead of
      // shipping false provenance.
      // External-focus runs are validated by their teacher-approved alignment
      // (the review gate), not by the resolver-objective topic check below.
      // An alignment-off run (BX06 / D-28) is not synced to the objective.
      const curriculumSynced =
        authoritative &&
        !supplementalRun &&
        !externalFocusRun &&
        !teacherAlignmentOff &&
        objectiveDetails.some((o) => o.id !== null);
      const groundingValid =
        !curriculumSynced ||
        (lessonTopic === resolvedTopic &&
          curriculumContextParam !== null &&
          curriculumContextParam.objectives.some(
            (o) => o.text !== null && o.text === objectiveTopic,
          ));
      if (!groundingValid) {
        learningRouteLog.logger.warn(
          {
            event: "curriculum_grounding.validation_failed",
            sessionId: session.id,
            learnerId,
            subject,
            lessonTopicSource,
            resolvedTopicSource,
          },
          "generated lesson could not be verified against the resolved objective; dropping objective claim",
        );
      }
      // Copy rule (BX06 / BX08): child copy names the class goal ("Your class
      // is working on …") only on a persisted binding verdict, and this route
      // runs no skill walk to compute one. A curriculum-synced run whose
      // generated lesson passed the check above verifiably targets the
      // resolved class objective, so it records that verdict: bound, by
      // grounded generation. On a break day the resolver's objective is the
      // next term's preview, which may claim the class only when it is the
      // class's own published syllabus (contract §0.7); `breakDay` counts any
      // resolver break block, so a refused one is still not class work. That
      // is the adult record: the learner copy names no class goal on any
      // break day (IX03, `breakDayClassGoalWithheld`). Every other run has
      // no verdict (an alignment-off run never steered to the class
      // objective), so no class goal reaches the child.
      const breakTarget = breakTargetFrom(curriculumContext);
      const groundedObjective =
        curriculumSynced && groundingValid
          ? (objectiveDetails.find((o) => o.text !== null && o.text === objectiveTopic) ?? null)
          : null;
      const persistedProvenanceBlob: Record<string, unknown> = !groundingValid
        ? { ...curriculumProvenanceBlob, curriculumValidation: "validation_failed" }
        : groundedObjective
          ? {
              ...curriculumProvenanceBlob,
              objectiveBinding: {
                state: "bound",
                basis: "grounded_generation",
                reason: null,
                objectiveId: groundedObjective.id,
                objectiveText: groundedObjective.text,
                unitTitle: activeUnit,
                sourceType: provenance.curriculumSource,
                classClaimAllowed: !breakDay || breakTarget?.nextTermSource === "teacher_syllabus",
              },
            }
          : curriculumProvenanceBlob;

      // Structure the generated content into the renderable beat sequence the
      // Tutor Stage runtime needs, and persist it under sessionData.stagePlan so
      // GET /sessions/:id returns real beats (no more EMPTY_STAGE_PLAN fail-close).
      const stagePlan = buildStagePlan(generated.content, {
        subject,
        topic: lessonTopic,
        functioningLevel,
        supportProfile,
        adultAccommodations,
      });

      // F1: a quarantined content version is never served to a NEW session.
      // The refusal names the incident's replacement so the client can ask
      // again; nothing already displayed elsewhere is touched by this gate.
      const servingQuarantines = await activeQuarantinesFor(db, {
        contentVersion: servedContentVersion(stagePlan.beats as unknown[]),
      });
      if (servingQuarantines.length > 0) {
        const q = servingQuarantines[0];
        learningRouteLog.logger.warn(
          { event: "learning.content_quarantined_refused", sessionId: session.id, incidentId: q.incidentId, scopeKind: q.scopeKind },
          "generated content matches an active quarantine; refusing to serve",
        );
        await db
          .update(lessonSessions)
          .set({ status: "ABANDONED", sessionData: { quarantine: { incidentId: q.incidentId, scopeKind: q.scopeKind, scopeValue: q.scopeValue } } })
          .where(eq(lessonSessions.id, session.id));
        return reply.code(409).send({
          error: "content_quarantined",
          reasonCode: "CONTENT_QUARANTINED",
          incidentId: q.incidentId,
          replacementRef: q.replacementRef,
          detail: "this content version is under correction and cannot be served",
        });
      }

      await db
        .update(lessonSessions)
        .set({
          status: "CONTENT_READY",
          sessionData: { stagePlan, ...(supplementalRun ? { supplemental: true } : {}) },
          ...(groundingValid
            ? groundedObjective
              ? { curriculumProvenance: persistedProvenanceBlob }
              : {}
            : { curriculumObjectiveIds: [], curriculumProvenance: persistedProvenanceBlob }),
        })
        .where(eq(lessonSessions.id, session.id));

      // P2 (D02): bind the exact content just served. One
      // tutor_served_surfaces pin per gradable stagePlan surface, scoped to
      // THIS session + beat and the served-content digest, projected to the
      // client as the top-level servedSurfaces map (no second plan, no
      // client-side join). A persistence failure costs pin eligibility only
      // — the lesson still serves, those surfaces stay honestly unpinned and
      // therefore unscored by the pinned-submission consumer.
      let servedSurfaces: Array<{ surfaceId: string; servedSurfaceId: string }> | undefined;
      {
        const surfaceSpecs = servedSurfaceSpecsFrom(stagePlan.beats as unknown[]);
        if (surfaceSpecs.length > 0) {
          try {
            const pinRows = await db
              .insert(tutorServedSurfaces)
              .values(
                surfaceSpecs.map((s) => ({
                  tenantId,
                  learnerId,
                  tutorKey: isTutorSku(tutorSku) ? getTutorKeyForTutorSku(tutorSku) : null,
                  surfaceId: s.surfaceId,
                  scoring: s.scoring,
                  sessionId: session.id,
                  segmentId: s.segmentId,
                  contentVersion: servedContentVersion(stagePlan.beats as unknown[]),
                })),
              )
              .returning({
                id: tutorServedSurfaces.id,
                surfaceId: tutorServedSurfaces.surfaceId,
              });
            servedSurfaces = (pinRows as Array<{ id: string; surfaceId: string }>).map((r) => ({
              surfaceId: r.surfaceId,
              servedSurfaceId: r.id,
            }));
          } catch (err) {
            learningRouteLog.logger.warn(
              { event: "learning.served_surface_persist_failed", sessionId: session.id, err },
              "stage serve pins not persisted — these surfaces mint no scoring receipts",
            );
          }
        }
      }

      // Usage-limited learners (Free weekly pool): open a reservation tied
      // to this lesson session so concurrent devices cannot overspend the
      // 60-minute pool. Beat captures heartbeat time into the ledger and
      // session completion reconciles + releases the remainder.
      let usage: Record<string, unknown> | undefined;
      if (sessionAccess?.allowed && sessionAccess.usageLimited && gatedTutorKey && gatedSubjectId) {
        try {
          const reservation = await reserveUsage(db, {
            learnerId,
            tenantId,
            planId: sessionAccess.planId,
            planVersion: sessionAccess.planVersion,
            subjectId: gatedSubjectId as any,
            tutorKey: gatedTutorKey,
            week: usageWeekKey(new Date()),
            requestedSeconds: 15 * 60,
            sourcePlatform: "learner_app",
            lessonSessionId: session.id,
          });
          usage = {
            usageLimited: true,
            usageSessionId: reservation.sessionId,
            reservedSeconds: reservation.reservedSeconds,
            weeklyLimitSeconds: sessionAccess.weeklyLimitSeconds,
            remainingSeconds: sessionAccess.remainingSeconds,
            resetsAt: sessionAccess.resetsAt,
          };
        } catch (err) {
          learningRouteLog.logger.warn(
            { event: "usage.reserve_failed", learnerId, sessionId: session.id, err },
            "usage reservation failed (session continues unmetered this once)",
          );
        }
      }

      return {
        sessionId: session.id,
        status: "CONTENT_READY",
        content: generated.content,
        // Answer keys stay server-side: the wire plan is the redacted
        // projection; contentVersion is issued over the STORED beats and
        // echoed back verbatim, so grading still binds to what was served.
        stagePlan: redactStagePlanForClient(stagePlan),
        // CC-08: the served-content digest the client echoes on completion
        // (contractVersion "2"); a payload built against other beats is
        // refused as STALE_CONTENT_VERSION.
        contentVersion: servedContentVersion(stagePlan.beats as unknown[]),
        // R07: the RETURNED pin is the ROW's pin, verbatim. The pre-fix
        // response returned the resolver's version even on an external-focus
        // run whose row persisted the ALIGNMENT's version — returned and
        // stored pins must never disagree.
        curriculumVersionId: (session as { curriculumVersionId?: string | null }).curriculumVersionId ?? null,
        qualityScore: generated.qualityScore,
        // GEN-ED Curriculum Alignment: echo the provenance persisted on this
        // run (grounding-failure marker included) so clients can answer
        // "why this lesson?" without a second read — as the learner copy
        // (BX08: no class unit the card would withhold, no break-day level
        // fields); the row keeps the full blob.
        schoolingMode: provenance.schoolingMode,
        curriculumSource: provenance.curriculumSource,
        curriculumProvenance: learnerSessionProvenance(persistedProvenanceBlob),
        // P2 (D02): the serve pins for this session's gradable surfaces —
        // the client joins by REAL surface id and submits pinned.
        ...(servedSurfaces && servedSurfaces.length > 0 ? { servedSurfaces } : {}),
        ...(usage ? { usage } : {}),
        ...(tracker.isDegraded()
          ? { degraded: true as const, degradedSubsystems: tracker.snapshot() }
          : {}),
      };
    } catch (err: any) {
      await db
        .update(lessonSessions)
        .set({ status: "ABANDONED", sessionData: { error: err.message } })
        .where(eq(lessonSessions.id, session.id));
      return reply.code(503).send({ error: "Content generation failed", detail: err.message });
    }
  });

  app.post(
    "/api/learning/sessions/:sessionId/complete",
    { schema: completeSessionSchema },
    async (request, reply) => {
      const { sessionId } = request.params as any;
      const body = (request.body as any) || {};
      const { xpEarned } = body;

      // CC-08: clients submit OBSERVATIONS, never mastery. Any client-mastery
      // key is refused before the session is even read — the closed reason
      // code tells an honest client exactly what to remove.
      const smuggledMasteryKeys = findClientMasteryKeys(body);
      if (smuggledMasteryKeys.length > 0) {
        learningRouteLog.logger.warn(
          { event: "learning.client_mastery_rejected", sessionId, keys: smuggledMasteryKeys },
          "completion body carried client-supplied mastery; refused",
        );
        return reply.code(400).send({
          error: "client_mastery_rejected",
          reasonCode: "CLIENT_MASTERY_REJECTED",
          detail: `mastery is recomputed server-side by the owning services; remove: ${smuggledMasteryKeys.join(",")}`,
        });
      }

      // CC-08: the legacy count-only body (no contractVersion) is DEPRECATED.
      // It can still complete a session for XP/quality, but it carries no
      // server-verifiable evidence, so it never moves mastery (below).
      // AIVO_LEGACY_COMPLETION_COUNTS=deny refuses it outright (target state
      // once every client submits the v2 observation contract).
      const isV2Body = isObservationContractBody(body);
      if (!isV2Body) {
        if (process.env.AIVO_LEGACY_COMPLETION_COUNTS === "deny") {
          learningRouteLog.logger.warn(
            { event: "learning.legacy_completion_body_denied", sessionId },
            "count-only completion body refused (AIVO_LEGACY_COMPLETION_COUNTS=deny)",
          );
          return reply.code(400).send({
            error: "observation_rejected",
            reasonCode: "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED",
            detail: `submit the LessonCompletionObservation contract (contractVersion "${LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION}"); count-only bodies are no longer accepted`,
          });
        }
        learningRouteLog.logger.warn(
          { event: "learning.legacy_completion_body", sessionId },
          "count-only completion body (deprecated): XP/quality only, no mastery movement",
        );
      }

      const [session] = await db
        .select()
        .from(lessonSessions)
        .where(eq(lessonSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });

      const access = await requireLearnerAccess(request, reply, db, session.learnerId, "write");
      if (!access) return;

      // A repeat POST (client retry after a lost response) must not
      // double-count mastery folds, streaks, milestones or badges.
      const alreadyCompleted = session.status === "COMPLETED";
      const sessionDataBefore = (session.sessionData as Record<string, unknown> | null) ?? {};
      const servedPlan = sessionDataBefore.stagePlan as { beats?: unknown[] } | undefined;
      const servedBeats: Array<{ id: string }> = Array.isArray(servedPlan?.beats)
        ? (servedPlan!.beats as Array<{ id: string }>)
        : Array.isArray((sessionDataBefore as any).beats)
          ? ((sessionDataBefore as any).beats as Array<{ id: string }>)
          : [];
      const priorCompletion = (sessionDataBefore.completionObservation ?? null) as
        | { attemptId: string; evidenceHash: string }
        | null;
      const familyKey = familySubjectKey(session.subject);
      const subjectKeyForSkills = canonicalSubjectKey(session.subject);

      // v2 observation contract: adjudicate against the session THIS service
      // served (content version, served items, timings, tamper, replay).
      let verdict: CompletionObservationVerdict | null = null;
      if (isV2Body) {
        verdict = validateCompletionObservations(body, {
          sessionId,
          learnerId: session.learnerId,
          tenantId: session.tenantId,
          status: session.status ?? "IN_PROGRESS",
          startedAt: session.startedAt,
          servedItems: servedBeats as never,
          knownSkillIds: [
            familyKey,
            ...(subjectKeyForSkills ? [subjectKeyForSkills] : []),
            ...(Array.isArray((session as any).curriculumObjectiveIds)
              ? ((session as any).curriculumObjectiveIds as string[])
              : []),
          ],
          curriculumVersionId: (session as any).curriculumVersionId ?? null,
          priorCompletion,
        });
        if (!verdict.ok) {
          learningRouteLog.logger.warn(
            { event: "learning.observation_rejected", sessionId, reasonCode: verdict.reasonCode },
            "completion observations refused",
          );
          return reply.code(verdict.httpStatus).send({
            error: "observation_rejected",
            reasonCode: verdict.reasonCode,
            detail: verdict.detail,
          });
        }
        if (verdict.replay) {
          // Byte-identical replay of the accepted attempt: acknowledge, never re-process.
          return {
            status: "COMPLETED",
            sessionId,
            xpEarned: session.xpEarned ?? 0,
            completionQuality: (sessionDataBefore.completionQuality as number | null) ?? null,
            observation: {
              contractVersion: LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
              attemptId: verdict.payload.attemptId,
              accepted: true,
              replay: true,
              servedGradableItems: verdict.servedGradableItems,
              verifiedItems: verdict.observations.filter((o) => o.verifiable).length,
              unverifiableItems: verdict.observations.filter((o) => !o.verifiable).length,
              clientDisagreements: verdict.observations.filter((o) => o.clientDisagreed).length,
            },
            // E4: the offline outcome recorded with the accepted attempt.
            ...(priorCompletion && (priorCompletion as { offline?: unknown }).offline
              ? { offline: (priorCompletion as { offline?: unknown }).offline }
              : {}),
          };
        }
      }

      // E4: an offline-package session was served at download time; its
      // wall clock since then is not lesson time. Use the observation's own
      // span (0 = unknown for a legacy body) instead.
      const durationSeconds = sessionDataBefore.offlinePackage
        ? verdict?.ok
          ? Math.max(0, Math.floor((Date.parse(verdict.payload.timings.completedAt) - Date.parse(verdict.payload.timings.startedAt)) / 1000))
          : 0
        : Math.floor((Date.now() - session.startedAt.getTime()) / 1000);

      // Reconcile the usage ledger for metered (Free-plan) sessions: commit
      // any un-heartbeated tail (capped by the reservation) and release the
      // unused hold so the weekly pool reflects real time, not estimates.
      if (!alreadyCompleted) {
        try {
          await completeUsageForLessonSession(db, {
            lessonSessionId: sessionId,
            finalActiveSeconds: durationSeconds,
            expectedLearnerId: session.learnerId,
          });
        } catch (err) {
          learningRouteLog.logger.warn(
            { event: "usage.complete_failed", sessionId, err },
            "usage-ledger completion failed (sweeper will reconcile)",
          );
        }
      }

      // MASTERY evidence: ONLY items this server re-graded against the answer
      // keys it served (`verdict.verified`). A legacy count body, an advisory
      // client `correct` on an item without a key (`verdict.reported`) and the
      // beat-progress telemetry cursor are client CLAIMS — they may never
      // move mastery, the fold, the gradebook, the web store or the
      // recommendation/BKT signals. When nothing is server-verifiable the
      // session completes with NO mastery movement (never invented).
      // F1: a session served under a content version that is NOW quarantined
      // completes as SAVED WORK (XP / quality only). Its server-graded items
      // are not forwarded as accepted scoring evidence until the client
      // revalidates against the corrected version — the incident's impact
      // scan still sees the session, so nothing is lost or hidden.
      const servingQuarantine =
        servedBeats.length > 0
          ? (await activeQuarantinesFor(db, { contentVersion: servedContentVersion(servedBeats as unknown[]) }))[0] ?? null
          : null;
      if (servingQuarantine && !alreadyCompleted) {
        learningRouteLog.logger.warn(
          { event: "learning.completion_content_quarantined", sessionId, incidentId: servingQuarantine.incidentId },
          "completion carries evidence against quarantined content; saved as work, not scored",
        );
      }
      // E4: an offline-package session's server-graded evidence counts only
      // while its device grant is still eligible (not revoked / recalled /
      // quarantined / relationship-ended / expired beyond policy). Otherwise
      // it completes exactly like the quarantine path — saved work, not
      // scored — and no observation batch is forwarded to the owner.
      const offlineStanding =
        sessionDataBefore.offlinePackage && !alreadyCompleted
          ? await offlineCompletionStanding(db, session, verdict?.ok ? verdict.payload.timings.completedAt : null)
          : null;
      const offlineHold = offlineStanding !== null && !offlineStanding.eligible;
      const offlineOutcome = offlineStanding
        ? { evidenceState: offlineStanding.eligible ? ("validated" as const) : ("saved_not_scored" as const), reason: offlineStanding.reason }
        : null;
      if (offlineHold) {
        learningRouteLog.logger.warn(
          { event: "learning.completion_offline_grant_ineligible", sessionId, grantId: offlineStanding?.grantId, reason: offlineStanding?.reason },
          "offline completion saved as work, not scored",
        );
      }
      const masteryEvidence: SessionCorrectness | null =
        verdict?.ok && verdict.verified && verdict.verified.attempted > 0 && !servingQuarantine && !offlineHold
          ? {
              correct: verdict.verified.correct,
              attempted: verdict.verified.attempted,
              ratio: verdict.verified.correct / verdict.verified.attempted,
              source: "server_verified",
            }
          : null;
      // ENGAGEMENT counts (XP / completion quality only): verified items →
      // reported items (v2) → legacy body counts → the beat cursor.
      const engagementCounts =
        masteryEvidence ??
        (verdict?.ok && verdict.reported
          ? {
              correct: verdict.reported.correct,
              attempted: verdict.reported.attempted,
              ratio: verdict.reported.correct / verdict.reported.attempted,
              source: "client_reported" as const,
            }
          : resolveSessionCorrectness(
              body,
              sessionDataBefore.beatProgress as
                | { captures?: unknown; correctCount?: unknown }
                | undefined,
            ));
      if (!masteryEvidence && !alreadyCompleted) {
        learningRouteLog.logger.info(
          {
            event: "learning.mastery_not_derived",
            sessionId,
            // "no_server_gradable_items_served": the plan this session served
            // carried no answer key at all (content yielded no verifiable
            // recall item, or a reduced profile skipped keyed checks) — the
            // client could not have moved mastery whatever it sent.
            reason: verdict?.ok
              ? verdict.servedGradableItems === 0
                ? "no_server_gradable_items_served"
                : "no_server_verifiable_items"
              : "legacy_body",
            servedGradableItems: verdict?.ok ? verdict.servedGradableItems : null,
            engagementCountsSource: engagementCounts?.source ?? null,
          },
          "completion carried no server-verifiable evidence; mastery unchanged",
        );
      }

      // Legacy-body duplicate complete: the claim below would find nothing
      // to do — answer with the recorded outcome instead of re-running any
      // effect (a v2 duplicate was already answered by the validator above).
      if (alreadyCompleted) {
        return {
          status: "COMPLETED",
          sessionId,
          xpEarned: session.xpEarned ?? 0,
          completionQuality: (sessionDataBefore.completionQuality as number | null) ?? null,
        };
      }

      // Pre-reads for the recommendation signals (kept OUTSIDE the
      // transaction so the claim's row lock never spans them).
      let signalProfileReads: {
        alignment: Record<string, unknown>;
        baselineCompletedAt: string | undefined;
      } | null = null;
      if (masteryEvidence) {
        const [learnerRow] = await db
          .select({ curriculumAlignment: learners.curriculumAlignment })
          .from(learners)
          .where(eq(learners.id, session.learnerId));
        const [profileRow] = await db
          .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
          .from(learnerProfiles)
          .where(eq(learnerProfiles.learnerId, session.learnerId));
        signalProfileReads = {
          alignment: (learnerRow?.curriculumAlignment ?? {}) as Record<string, unknown>,
          baselineCompletedAt: profileRow?.baselineCompletedAt
            ? new Date(profileRow.baselineCompletedAt).toISOString()
            : undefined,
        };
      }

      const masteryBefore = (session.brainContextSnapshot as any)?.mastery_levels || {};
      const stagePlanTitle = (servedPlan as { title?: unknown } | undefined)?.title;
      const completionSubjectKey = canonicalSubjectKey(session.subject) ?? undefined;
      const completedAtNow = new Date();

      // ---- Atomic completion (F05): the status claim and EVERY same-DB
      // learning effect share ONE transaction. A failure anywhere aborts the
      // claim — the session stays IN_PROGRESS and the client retry redoes
      // everything under the same deterministic idempotency keys. A lost
      // claim race means a concurrent complete committed the effects
      // exactly once; the loser gets the replay response.
      const txOut = await db.transaction(async (tx: any) => {
        const claimedRows = await tx
          .update(lessonSessions)
          .set({ status: "COMPLETED", completedAt: completedAtNow, durationSeconds })
          .where(and(eq(lessonSessions.id, sessionId), ne(lessonSessions.status, "COMPLETED")))
          .returning({ id: lessonSessions.id });
        if (!claimedRows || claimedRows.length === 0) return { claimed: false as const };

        const rawOccId =
          typeof (sessionDataBefore as { taskOccurrenceId?: unknown }).taskOccurrenceId === "string"
            ? (sessionDataBefore as { taskOccurrenceId: string }).taskOccurrenceId.trim()
            : typeof (sessionDataBefore as { offlinePackage?: { taskOccurrenceId?: unknown } }).offlinePackage?.taskOccurrenceId === "string"
              ? ((sessionDataBefore as { offlinePackage: { taskOccurrenceId: string } }).offlinePackage.taskOccurrenceId).trim()
              : "";
        const boundOccurrenceId = rawOccId || null;
        const boundOccIsUuid =
          boundOccurrenceId !== null &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(boundOccurrenceId);
        const occQuery = tx
          .select()
          .from(learnerPlanTaskOccurrences)
          .where(
            and(
              eq(learnerPlanTaskOccurrences.tenantId, session.tenantId),
              eq(learnerPlanTaskOccurrences.learnerId, session.learnerId),
              boundOccurrenceId
                ? or(
                    boundOccIsUuid
                      ? eq(learnerPlanTaskOccurrences.id, boundOccurrenceId)
                      : eq(learnerPlanTaskOccurrences.slotKey, boundOccurrenceId),
                    eq(learnerPlanTaskOccurrences.launchedSessionId, session.id),
                  )
                : eq(learnerPlanTaskOccurrences.launchedSessionId, session.id),
            ),
          );
        const [lockedOcc] = await (
          typeof (occQuery as { for?: unknown }).for === "function"
            ? occQuery.for("update")
            : occQuery
        );
        const occurrenceSettledElsewhere = Boolean(
          lockedOcc &&
            lockedOcc.state === "completed" &&
            lockedOcc.launchedSessionId &&
            lockedOcc.launchedSessionId !== session.id,
        );
        const contentVersionChanged = Boolean(
          sessionDataBefore.offlinePackage &&
            lockedOcc?.contentVersion &&
            verdict?.ok &&
            lockedOcc.contentVersion !== verdict.contentVersion,
        );
        const txOfflineHold = offlineHold || occurrenceSettledElsewhere || contentVersionChanged;
        const txOfflineOutcome = occurrenceSettledElsewhere
          ? ({ evidenceState: "saved_not_scored" as const, reason: "occurrence_already_settled" as const })
          : contentVersionChanged && !offlineHold
            ? ({ evidenceState: "saved_not_scored" as const, reason: "incompatible_content_version" as const })
            : offlineOutcome;
        const txMasteryEvidence = txOfflineHold ? null : masteryEvidence;

        // CC-08: mastery is DERIVED here from the server-verified evidence
        // above and PROPOSED to brain-svc (the owner) as a fold command in
        // the SAME transaction; the derived subject aggregate feeds this
        // service's own projections (gradebook, web mastery store,
        // recommendation signals).
        let effectiveMasteryUpdates: Record<string, number> | undefined;
        let brainFoldCommandKey: string | null = null;
        if (txMasteryEvidence) {
          const fold = await proposeSessionMasteryToBrainState(tx, learningRouteLog.logger, {
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId,
            subject: session.subject,
            topic: typeof stagePlanTitle === "string" ? stagePlanTitle : undefined,
            correctness: txMasteryEvidence,
            observedAt: completedAtNow,
          });
          brainFoldCommandKey = fold?.command.idempotencyKey ?? null;
          // Defensible aggregate: correct/total folded into the subject
          // mastery with the shared EWMA (small learning rate), so the
          // gradebook + web mastery store + recommendation signals see the
          // same movement proposed to the brain.
          effectiveMasteryUpdates = {
            [familyKey]: fold?.subjectAfter ?? foldSubjectMastery(0, txMasteryEvidence.ratio),
          };
        }

        // Compute multi-signal XP + quality unless caller supplied a final xpEarned.
        const masteryDelta = computeMasteryDelta(masteryBefore, effectiveMasteryUpdates ?? {});
        const signals: LessonSignals = {
          durationSeconds,
          functioningLevel: session.functioningLevel || "STANDARD",
          beatsCompleted: body.beatsCompleted,
          beatsTotal: body.beatsTotal,
          // XP / quality signals only — never a mastery input (see above).
          correctAnswers: engagementCounts?.correct ?? body.correctAnswers,
          attemptedAnswers: engagementCounts?.attempted ?? body.attemptedAnswers,
          engagementBeats: body.engagementBeats,
          breaksUsed: body.breaksUsed,
          masteryDelta,
        };
        const computedXp = computeLessonXp(signals);
        const completionQuality = computeCompletionQuality(signals);
        const finalXp = txOfflineHold
          ? 0
          : typeof xpEarned === "number"
            ? xpEarned
            : computedXp;

        const acceptedObservation = verdict?.ok
          ? {
              contractVersion: LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
              attemptId: verdict.payload.attemptId,
              evidenceHash: verdict.payload.evidenceHash,
              contentVersion: verdict.contentVersion,
              acceptedAt: completedAtNow.toISOString(),
              verifiedItems: verdict.observations.filter((o) => o.verifiable).length,
              unverifiableItems: verdict.observations.filter((o) => !o.verifiable).length,
              clientDisagreements: verdict.observations.filter((o) => o.clientDisagreed).length,
              servedGradableItems: verdict.servedGradableItems,
              masteryDerived: txMasteryEvidence !== null,
              correctnessSource: txMasteryEvidence?.source ?? null,
              engagementCountsSource: engagementCounts?.source ?? null,
              ...(servingQuarantine
                ? {
                    quarantined: {
                      incidentId: servingQuarantine.incidentId,
                      savedWorkPolicy: servingQuarantine.savedWorkPolicy,
                      replacementRef: servingQuarantine.replacementRef,
                    },
                  }
                : {}),
              ...(txOfflineOutcome ? { offline: txOfflineOutcome } : {}),
            }
          : null;

        await tx
          .update(lessonSessions)
          .set({
            // Server-derived only; a replay without new evidence keeps the row's value.
            masteryAfter: effectiveMasteryUpdates ?? ((session.masteryAfter as Record<string, number> | null) ?? {}),
            xpEarned: finalXp,
            sessionData: {
              ...sessionDataBefore,
              completionQuality,
              scoringSignals: signals,
              ...(acceptedObservation ? { completionObservation: acceptedObservation } : {}),
            },
          })
          .where(eq(lessonSessions.id, sessionId));

        // CC-08: forward the VALIDATED observation batch to the mastery owner
        // through the transactional outbox. Only server-verifiable items keep a
        // `correct` verdict (the server's, never the client's); the batch is
        // re-hashed so the owner's tamper check binds the graded body.
        let observationBatchEmitted = false;
        // F1: a quarantined content version completes as saved work — its
        // graded items are NOT forwarded as scoring evidence (mastery-svc's
        // intake does not re-check quarantine, so this gate is the only one).
        if (verdict?.ok && !txOfflineHold && !servingQuarantine) {
          const gradedBatchBody = {
            contractVersion: LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
            attemptId: verdict.payload.attemptId,
            sessionId,
            learnerId: session.learnerId,
            tenantId: session.tenantId,
            contentVersion: verdict.contentVersion,
            curriculumVersionId: verdict.payload.curriculumVersionId ?? null,
            ...(verdict.payload.skillGraphVersion
              ? { skillGraphVersion: verdict.payload.skillGraphVersion }
              : {}),
            timings: verdict.payload.timings,
            observations: verdict.observations.map((o) => ({
              itemId: o.itemId,
              ...(o.skillId ? { skillId: o.skillId } : {}),
              responseKind: o.responseKind,
              ...(o.responseKey !== undefined ? { responseKey: o.responseKey } : {}),
              ...(o.verifiable ? { correct: o.serverCorrect === true } : {}),
              responseMs: o.responseMs,
              capturedAt: o.capturedAt,
              ...(o.supported !== undefined ? { supported: o.supported } : {}),
              ...(o.hintsUsed !== undefined ? { hintsUsed: o.hintsUsed } : {}),
            })),
          };
          const emitted = await emitMasteryObservationBatch({
            db: tx,
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId,
            attemptId: verdict.payload.attemptId,
            subject: subjectKeyForSkills ?? familyKey,
            sourceSurface: "lesson_stage",
            batch: {
              ...gradedBatchBody,
              evidenceHash: computeObservationEvidenceHash(gradedBatchBody as never),
              clientEvidenceHash: verdict.payload.evidenceHash,
            },
          });
          observationBatchEmitted = emitted.enqueued;
        }

        const masteryMovements: MasteryMovement[] = [];
        if (effectiveMasteryUpdates) {
          for (const [skill, score] of Object.entries(effectiveMasteryUpdates)) {
            const existing = await tx
              .select()
              .from(gradebookEntries)
              .where(
                and(
                  eq(gradebookEntries.learnerId, session.learnerId),
                  eq(gradebookEntries.skill, skill),
                ),
              );

            masteryMovements.push({
              skillId: skill,
              subjectId: session.subject,
              before: existing.length > 0 ? (existing[0].masteryScore ?? 0) : 0,
              after: score as number,
              // Evidence provenance: which published curriculum this movement
              // was earned against (recorded on the session at create time).
              curriculumVersionId: (session as any).curriculumVersionId ?? null,
              curriculumObjectiveIds: Array.isArray((session as any).curriculumObjectiveIds)
                ? ((session as any).curriculumObjectiveIds as string[])
                : [],
            });

            if (existing.length > 0) {
              await tx
                .update(gradebookEntries)
                .set({
                  masteryScore: score as number,
                  attemptsCount: (existing[0].attemptsCount || 0) + 1,
                  lastAssessedAt: new Date(),
                  trend:
                    (score as number) > (existing[0].masteryScore || 0)
                      ? "improving"
                      : (score as number) < (existing[0].masteryScore || 0)
                        ? "declining"
                        : "stable",
                  updatedAt: new Date(),
                })
                .where(eq(gradebookEntries.id, existing[0].id));
            } else {
              await tx.insert(gradebookEntries).values({
                tenantId: session.tenantId,
                learnerId: session.learnerId,
                subject: session.subject,
                skill,
                masteryScore: score as number,
                attemptsCount: 1,
                lastAssessedAt: new Date(),
              });
            }
          }
        }

        // Sprint 7: land the same evidence in the web mastery store (the one
        // that drives selection, paths, snapshots, recommendations) — same
        // transaction, so a store failure aborts the claim instead of
        // silently dropping the projection.
        if (effectiveMasteryUpdates && Object.keys(effectiveMasteryUpdates).length > 0) {
          await writeMasteryToWebStore(tx, learningRouteLog.logger, {
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            updates: effectiveMasteryUpdates,
          });
        }

        // Sprint 4 + P0: recommendation signals and (flag-gated) BKT
        // observations are durable outbox rows written in the SAME
        // transaction as the claim (ADR 0011 §6). CC-08: when the v2
        // observation batch already carried item-level evidence to the
        // owner, the movement proxy is NOT sent too (no double count).
        if (masteryMovements.length > 0) {
          await emitMasterySignals({
            db: tx,
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId: session.id,
            movements: masteryMovements.map((m) => ({ ...m, subjectKey: completionSubjectKey })),
            currentProfile: {
              deliveryLevel:
                typeof signalProfileReads?.alignment.delivery_level === "string"
                  ? (signalProfileReads.alignment.delivery_level as string)
                  : undefined,
              deliveryLevels:
                signalProfileReads?.alignment.delivery_levels &&
                typeof signalProfileReads.alignment.delivery_levels === "object"
                  ? (signalProfileReads.alignment.delivery_levels as Record<string, string>)
                  : undefined,
              gradeBand:
                typeof signalProfileReads?.alignment.grade_band === "string"
                  ? (signalProfileReads.alignment.grade_band as string)
                  : undefined,
              baselineCompletedAt: signalProfileReads?.baselineCompletedAt,
            },
          });
          if (!observationBatchEmitted) {
            await emitMasteryObservations({
              db: tx,
              tenantId: session.tenantId,
              learnerId: session.learnerId,
              sessionId: session.id,
              movements: masteryMovements.map((m) => ({ ...m, subjectKey: completionSubjectKey })),
            });
          }
        }

        // P1 (learner progress pipeline): streak + daily-activity milestone +
        // badge awards — committed with the claim, so a retry after an abort
        // lands them exactly once instead of never. Suppressed when the bound
        // Today occurrence was already settled or the offline grant is held.
        if (!txOfflineHold && !servingQuarantine) {
          await recordLessonEngagement(tx, learningRouteLog.logger, {
            learnerId: session.learnerId,
            subject: session.subject,
            sessionId: session.id,
          });
        }

        // G2 & G8: Settle bound Today task occurrence once (only when eligible and not already settled elsewhere).
        if (lockedOcc && !occurrenceSettledElsewhere) {
          if (!txOfflineHold && !servingQuarantine) {
            await tx
              .update(learnerPlanTaskOccurrences)
              .set({
                state: "completed",
                launchedSessionId: session.id,
                completionId: deriveCompletionId(session.tenantId, session.learnerId, session.id),
                completedAt: completedAtNow,
                updatedAt: completedAtNow,
              })
              .where(eq(learnerPlanTaskOccurrences.id, lockedOcc.id));
          } else if (lockedOcc.state === "pending-validation") {
            await tx
              .update(learnerPlanTaskOccurrences)
              .set({
                state: "ready",
                offlineGrantId: null,
                updatedAt: completedAtNow,
              })
              .where(eq(learnerPlanTaskOccurrences.id, lockedOcc.id));
          }
        }

        return {
          claimed: true as const,
          finalXp,
          completionQuality,
          masteryDelta,
          effectiveMasteryUpdates,
          brainFoldCommandKey,
          acceptedObservation,
          txOfflineOutcome,
          txMasteryEvidence,
        };
      });

      if (!txOut.claimed) {
        // A concurrent complete won the claim and committed every effect
        // exactly once — answer with the replay shape, never a second run.
        return {
          status: "COMPLETED",
          sessionId,
          xpEarned: session.xpEarned ?? 0,
          completionQuality: (sessionDataBefore.completionQuality as number | null) ?? null,
        };
      }
      const {
        finalXp,
        completionQuality,
        masteryDelta,
        effectiveMasteryUpdates,
        brainFoldCommandKey,
        acceptedObservation,
        txOfflineOutcome,
        txMasteryEvidence,
      } = txOut;

      // Parent co-view fan-out: session moved to COMPLETED. Watching
      // parents get a push so their list flips off the "live" badge
      // without waiting on the 6s poll.
      publishCoview(session.learnerId, "completed", {
        id: session.id,
        status: "COMPLETED",
        subject: session.subject,
        tutorSku: session.tutorSku,
        xpEarned: finalXp,
        completedAt: completedAtNow.toISOString(),
      });

      await emitLessonAudit({
        db,
        request,
        eventType: "LESSON_RUN_COMPLETED",
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId: session.id,
        details: {
          subject: session.subject,
          tutorSku: session.tutorSku,
          durationSeconds,
          xpEarned: finalXp,
          completionQuality,
          masteryDelta,
          masterySkillCount: effectiveMasteryUpdates
            ? Object.keys(effectiveMasteryUpdates).length
            : 0,
          masterySource: "server_derived",
          masteryDerived: effectiveMasteryUpdates !== undefined,
          correctnessSource: txMasteryEvidence?.source ?? null,
          engagementCountsSource: engagementCounts?.source ?? null,
          brainFoldCommandKey,
          observationContract: acceptedObservation
            ? { attemptId: acceptedObservation.attemptId, evidenceHash: acceptedObservation.evidenceHash }
            : null,
        },
      });

      return {
        status: "COMPLETED",
        sessionId,
        xpEarned: finalXp,
        completionQuality,
        ...(verdict?.ok
          ? {
              observation: {
                contractVersion: LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
                attemptId: verdict.payload.attemptId,
                accepted: true,
                replay: false,
                verifiedItems: verdict.observations.filter((o) => o.verifiable).length,
                unverifiableItems: verdict.observations.filter((o) => !o.verifiable).length,
                clientDisagreements: verdict.observations.filter((o) => o.clientDisagreed).length,
                /** How many served items carried an answer key (0 ⇒ nothing was gradable). */
                servedGradableItems: verdict.servedGradableItems,
                /** False when no item was server-verifiable: mastery did not move. */
                masteryDerived: effectiveMasteryUpdates !== undefined,
              },
            }
          : {}),
        // E4 & G8: validated vs saved-not-scored for an offline-package or concurrently settled session.
        ...(txOfflineOutcome ? { offline: txOfflineOutcome } : {}),
      };
    },
  );

  app.post(
    "/api/learning/gradebook/update",
    { schema: updateGradebookSchema },
    async (request, reply) => {
      // Authentication is enforced by the global onRequest hook
      // (registerAuthHook): JWT or x-service-token. Authorization
      // (tenant match) is enforced per-call below via requireLearnerAccess.
      const { learnerId, skill, masteryScore, sessionType, xpEarned } = request.body as any;
      if (!learnerId || !skill) {
        return reply.code(400).send({ error: "learnerId and skill required" });
      }

      // CC-08: gradebook mastery is a projection DERIVED by owning services
      // (tutor-svc homework completion, this service's session completion).
      // A learner/adult token may never set it — only a verified internal
      // service identity (x-internal-service + x-service-token matching the
      // SHARED @aivo/security secret) may call. Fails closed: with no secret
      // configured in production there is no candidate to match, so every
      // caller is refused; the dev fallbacks apply only outside production.
      const internalSvc = request.headers["x-internal-service"];
      const serviceToken = request.headers["x-service-token"];
      const isService =
        typeof internalSvc === "string" &&
        internalSvc.length > 0 &&
        hasInternalServiceToken() &&
        matchesInternalServiceToken(serviceToken);
      if (!isService) {
        learningRouteLog.logger.warn(
          { event: "learning.client_mastery_rejected", route: "gradebook/update", learnerId, skill },
          "gradebook mastery write from a non-service caller refused",
        );
        return reply.code(403).send({
          error: "client_mastery_rejected",
          reasonCode: "CLIENT_MASTERY_REJECTED",
        });
      }

      const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
      if (!access) return;
      const tenantId = access.tenantId;

      const existing = await db
        .select()
        .from(gradebookEntries)
        .where(and(eq(gradebookEntries.learnerId, learnerId), eq(gradebookEntries.skill, skill)));

      if (existing.length > 0) {
        await db
          .update(gradebookEntries)
          .set({
            masteryScore: masteryScore ?? existing[0].masteryScore,
            attemptsCount: (existing[0].attemptsCount || 0) + 1,
            lastAssessedAt: new Date(),
            trend:
              masteryScore > (existing[0].masteryScore || 0)
                ? "improving"
                : masteryScore < (existing[0].masteryScore || 0)
                  ? "declining"
                  : "stable",
            updatedAt: new Date(),
          })
          .where(eq(gradebookEntries.id, existing[0].id));
      } else {
        await db.insert(gradebookEntries).values({
          tenantId,
          learnerId,
          subject: skill.replace("homework_", ""),
          skill,
          masteryScore: masteryScore || 0,
          attemptsCount: 1,
          lastAssessedAt: new Date(),
        });
      }

      return { status: "updated", skill, masteryScore };
    },
  );

  app.get("/api/learning/sessions", { schema: listSessionsSchema }, async (request, reply) => {
    const { learnerId } = request.query as any;
    if (!learnerId) return reply.code(400).send({ error: "learnerId required" });

    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const showWorkTurnIn = (await resolveLearningTenantFlags(db, access.tenantId)).handwritingTurnInV1;

    const sessions = await db
      .select()
      .from(lessonSessions)
      .where(eq(lessonSessions.learnerId, learnerId))
      .orderBy(desc(lessonSessions.startedAt))
      .limit(20);
    // Stored stage plans (F05) and lesson-shell scripts (A06) carry
    // server-held answer keys: redact both from every wire read. The
    // provenance is the learner copy (BX08), as on the single-session read.
    // IX03: the child's OWN read (relationship "self") also loses the level
    // columns and the shell's selection internals (schemas.ts sessionRow is
    // additionalProperties: true, so whatever the row holds reaches the wire).
    const self = access.relationship === "self";
    return sessions.map((stored: Record<string, unknown> & { sessionData: unknown; curriculumProvenance?: unknown }) => {
      const row: Record<string, unknown> = {
        ...stored,
        curriculumProvenance: learnerSessionProvenance(
          (stored.curriculumProvenance as Record<string, unknown> | null) ?? null,
        ),
      };
      if (self) for (const column of LEARNER_LIST_HIDDEN_COLUMNS) delete row[column];
      const storedData = (row.sessionData as Record<string, unknown> | null) ?? null;
      if (!storedData) return row;
      // A general-route row that failed the quality gate keeps the gate log
      // in its session data too (the readability gate's target grade).
      const data = self ? learnerListSessionData(storedData) : storedData;
      const shell = data.lessonShell as
        | (Record<string, unknown> & { lesson?: Lesson; renderProfile?: { reducedChoices?: boolean } })
        | undefined;
      const lesson = shell?.lesson;
      const projected =
        shell && lesson && Array.isArray(lesson.steps)
          ? learnerProjectors(enterpriseFeatureFlags.learnerExperienceV2).lesson(
              lesson,
              projectionOptionsFor(shell.renderProfile, showWorkTurnIn),
            )
          : null;
      const lessonShell = !shell
        ? null
        : self
          ? learnerListShell(shell, projected)
          : projected
            ? { ...shell, lesson: projected }
            : null;
      return {
        ...row,
        sessionData: {
          ...data,
          ...(data.stagePlan ? { stagePlan: redactStagePlanForClient(data.stagePlan) } : {}),
          ...(lessonShell ? { lessonShell } : {}),
        },
      };
    });
  });

  /**
   * Single-session fetch used by the mobile stage runtime and any
   * resume-session UX. The response wraps `sessionData.beats` (or the
   * stagePlan stored at create time) under `stagePlan.beats` so clients
   * can rely on a stable shape regardless of which generator filled
   * the row.
   */
  app.get(
    "/api/learning/sessions/:sessionId",
    { schema: getSessionByIdSchema },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
      if (!row) return reply.code(404).send({ error: "Session not found" });
      const access = await requireLearnerAccess(request, reply, db, row.learnerId);
      if (!access) return;

      const sessionData = (row.sessionData as Record<string, unknown> | null) ?? {};
      const stagePlanFromData =
        (sessionData.stagePlan as { beats?: unknown[] } | undefined) ?? null;
      const beats: unknown[] = Array.isArray(stagePlanFromData?.beats)
        ? (stagePlanFromData!.beats as unknown[])
        : Array.isArray((sessionData as any).beats)
          ? ((sessionData as any).beats as unknown[])
          : [];

      // P2 (D02): project the PERSISTED serve pins recorded when this
      // session's plan was served — never recomputed, never joined client
      // side. A session served before pin persistence simply carries none.
      let servedSurfaces: Array<{ surfaceId: string; servedSurfaceId: string }> = [];
      try {
        const pinRows = await db
          .select({ id: tutorServedSurfaces.id, surfaceId: tutorServedSurfaces.surfaceId })
          .from(tutorServedSurfaces)
          .where(
            and(
              eq(tutorServedSurfaces.sessionId, row.id),
              eq(tutorServedSurfaces.learnerId, row.learnerId),
            ),
          )
          .orderBy(tutorServedSurfaces.createdAt);
        servedSurfaces = (pinRows as Array<{ id: string; surfaceId: string }>).map((r) => ({
          surfaceId: r.surfaceId,
          servedSurfaceId: r.id,
        }));
      } catch (err) {
        learningRouteLog.logger.warn(
          { event: "learning.served_surface_read_failed", sessionId: row.id, err },
          "serve pins unreadable — session returned without servedSurfaces",
        );
      }

      return {
        sessionId: row.id,
        learnerId: row.learnerId,
        tutorSku: row.tutorSku,
        subject: row.subject,
        functioningLevel: row.functioningLevel,
        status: row.status,
        startedAt: row.startedAt?.toISOString?.() ?? null,
        completedAt: row.completedAt?.toISOString?.() ?? null,
        xpEarned: row.xpEarned ?? 0,
        // GEN-ED Curriculum Alignment: expose the PERSISTED run provenance
        // (columns written at create time) so the learner-facing "Why this
        // lesson?" chip reads recorded truth — null when the row has none;
        // nothing is ever synthesized here.
        schoolingMode: row.schoolingMode ?? null,
        curriculumSource: row.curriculumSource ?? null,
        // BX08: the LEARNER copy of it — the chip names no class unit the
        // card withholds and sees no break-day level fields.
        curriculumProvenance: learnerSessionProvenance(
          (row.curriculumProvenance as Record<string, unknown> | null) ?? null,
        ),
        // Server-assembled "Same goal, different path" descriptor (WS3) —
        // built strictly from the persisted columns above; null → the chip
        // renders its legacy single sentence, never a guess.
        whyLesson: assembleWhyLessonDescriptor({
          row: {
            curriculumSource: row.curriculumSource ?? null,
            curriculumProvenance:
              (row.curriculumProvenance as Record<string, unknown> | null) ?? null,
            schoolingMode: row.schoolingMode ?? null,
            deliveryMode: row.deliveryMode ?? null,
            curriculumVersionId: row.curriculumVersionId ?? null,
            startedAt: row.startedAt ?? null,
          },
          whyLessonPanelEnabled: await isTenantFlagEnabled(db, row.tenantId, "whyLessonPanel"),
        }),
        // Keys stay server-side (F05): clients render the redacted beats but
        // echo the contentVersion issued over the STORED beats below.
        stagePlan: { beats: redactStagePlanForClient(beats) },
        // P2 (D02): the serve pins for this session's gradable surfaces.
        ...(servedSurfaces.length > 0 ? { servedSurfaces } : {}),
        // CC-08: served-content digest + curriculum pin for the completion contract.
        contentVersion: servedContentVersion(beats),
        curriculumVersionId: (row as any).curriculumVersionId ?? null,
        beatProgress: (sessionData.beatProgress as Record<string, unknown> | undefined) ?? null,
        // F1: resumed clients learn here whether the served version is under
        // correction and what to do with saved work (contract #f1).
        contentStatus: await (async () => {
          const q = (await activeQuarantinesFor(db, { contentVersion: servedContentVersion(beats) }))[0];
          return q
            ? { serving: false as const, quarantined: true as const, incidentId: q.incidentId, savedWorkPolicy: q.savedWorkPolicy, replacementRef: q.replacementRef }
            : { serving: true as const, quarantined: false as const };
        })(),
      };
    },
  );

  app.get(
    "/api/learning/gradebook/:learnerId",
    { schema: getGradebookSchema },
    async (request, reply) => {
      const { learnerId } = request.params as any;

      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;

      const entries = await db
        .select()
        .from(gradebookEntries)
        .where(eq(gradebookEntries.learnerId, learnerId))
        .orderBy(desc(gradebookEntries.updatedAt));
      return entries;
    },
  );

  app.get(
    "/api/learning/path/:learnerId/:subject",
    { schema: getLearningPathSchema },
    async (request, reply) => {
      const { learnerId, subject } = request.params as any;

      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;

      const [path] = await db
        .select()
        .from(learningPaths)
        .where(and(
          eq(learningPaths.tenantId, access.tenantId),
          eq(learningPaths.learnerId, learnerId),
          eq(learningPaths.subject, subject),
        ));

      if (!path) {
        // GET also initializes missing paths. A read-only relationship can
        // inspect existing work, but cannot authorize this implicit write.
        const writer = await requireLearnerAccess(request, reply, db, learnerId, "write");
        if (!writer) return;
        if (writer.tenantId !== access.tenantId) return pathReadFailure(reply, 404);
        if (await holdUntilDiscoveryReleased(db, reply, writer.tenantId, learnerId)) return;
        const approved = await ensureBrainApprovedForTeaching(db, reply, learnerId, writer.tenantId);
        if (!approved) return;
        if (approved === "verification_unavailable") return pathReadFailure(reply, 503);
        const [newPath] = await db
          .insert(learningPaths)
          .values({
            ...approved,
            tenantId: writer.tenantId,
            learnerId,
            subject,
            topicSequence: getDefaultTopics(subject),
            completedTopics: [],
            masteryMap: {},
          })
          .returning();
        return newPath;
      }

      return path;
    },
  );

  app.post(
    "/api/learning/path/:learnerId/:subject/init",
    { schema: initLearningPathSchema },
    async (request, reply) => {
      const { learnerId, subject } = request.params as any;

      const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
      if (!access) return;
      // Discovery release (owner decision: no learning before discovery is
      // complete): no learning path is opened, refreshed or advanced for a
      // managed learner whose discovery is not approved.
      if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;

      // Sprint C-12 (ADR 0042) — explicit teach gate. No learning path is
      // initialised for a child whose brain profile is not approved/amended,
      // regardless of caller (internal-token included). This is the services
      // half of the cross-stack teach gate proven by the integration test.
      const approved = await ensureBrainApprovedForTeaching(db, reply, learnerId, access.tenantId);
      if (!approved) return;
      // Explicit denials above take precedence, even for a repeat request.
      // If extended verification is unavailable, a scoped, read-only replay
      // is still safe after base approval. An insert always needs all checks.
      try {
        const [existing] = await db
          .select()
          .from(learningPaths)
          .where(and(
            eq(learningPaths.tenantId, access.tenantId),
            eq(learningPaths.learnerId, learnerId),
            eq(learningPaths.subject, subject),
          ));
        if (existing) return { status: "already_exists", path: existing };
      } catch {
        learningRouteLog.logger.error({ event: "learning.path_lookup_unavailable" }, "Path lookup failed");
        return pathReadFailure(reply, 503);
      }
      if (approved === "verification_unavailable") return pathReadFailure(reply, 503);

      // AIVO-P1-11: the path records which approved revision opened the gate.
      const brainIdentity = approved;
      const tenantId = access.tenantId;

      // Insert with static defaults first so we always return something fast.
      const [newPath] = await db
        .insert(learningPaths)
        .values({
          tenantId,
          learnerId,
          subject,
          topicSequence: getDefaultTopics(subject),
          completedTopics: [],
          masteryMap: {},
          ...brainIdentity,
        })
        .returning();

      // Best-effort upgrade to personalized LLM-generated topics.
      const authHeader = request.headers.authorization;
      const personalized = await fetchPersonalizedTopics({
        learnerId,
        subject,
        currentMastery: 0,
        completedTopics: [],
        authHeader,
      });

      if (personalized) {
        const topicNames = personalized.map((t) => t.topic).filter(Boolean);
        if (topicNames.length > 0) {
          const [updated] = await db
            .update(learningPaths)
            .set({ topicSequence: topicNames, updatedAt: new Date() })
            .where(and(eq(learningPaths.tenantId, access.tenantId), eq(learningPaths.id, newPath.id)))
            .returning();
          return { status: "created", path: updated, personalized: true };
        }
      }

      return { status: "created", path: newPath, personalized: false };
    },
  );

  app.post(
    "/api/learning/path/:learnerId/:subject/refresh-topics",
    { schema: refreshLearningPathTopicsSchema },
    async (request, reply) => {
      const { learnerId, subject } = request.params as any;

      const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
      if (!access) return;
      if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;

      const [path] = await db
        .select()
        .from(learningPaths)
        .where(and(
          eq(learningPaths.tenantId, access.tenantId),
          eq(learningPaths.learnerId, learnerId),
          eq(learningPaths.subject, subject),
        ));

      if (!path) {
        return reply.code(404).send({ error: "Learning path not found" });
      }

      const brain = await fetchBrainContext(learnerId, {
        correlationId: request.id,
        learnerId,
      });
      const masteryLevels = ((brain as any).mastery_levels || {}) as Record<string, number>;
      const subjectScores = Object.entries(masteryLevels)
        .filter(([k]) => k.toLowerCase().includes(subject.toLowerCase().split(" ")[0]))
        .map(([, v]) => Number(v) || 0);
      const currentMastery = subjectScores.length
        ? subjectScores.reduce((a, b) => a + b, 0) / subjectScores.length
        : 0;

      const completedTopics = ((path.completedTopics as string[]) || []).slice(-20);
      const personalized = await fetchPersonalizedTopics({
        learnerId,
        subject,
        currentMastery,
        completedTopics,
        authHeader: request.headers.authorization,
      });

      if (!personalized) {
        return reply.code(503).send({
          status: "fallback",
          error: "Could not refresh topics from curriculum engine",
          topicSequence: path.topicSequence,
        });
      }

      const topicNames = personalized.map((t) => t.topic).filter(Boolean);
      const [updated] = await db
        .update(learningPaths)
        .set({ topicSequence: topicNames, updatedAt: new Date() })
        .where(and(eq(learningPaths.tenantId, access.tenantId), eq(learningPaths.id, path.id)))
        .returning();

      return { status: "refreshed", path: updated, topicCount: topicNames.length };
    },
  );

  app.post(
    "/api/learning/path/:learnerId/:subject/advance",
    { schema: advanceLearningPathSchema },
    async (request, reply) => {
      const { learnerId, subject } = request.params as any;

      const access = await requireLearnerAccess(request, reply, db, learnerId, "write");
      if (!access) return;
      if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, learnerId)) return;

      const [path] = await db
        .select()
        .from(learningPaths)
        .where(and(
          eq(learningPaths.tenantId, access.tenantId),
          eq(learningPaths.learnerId, learnerId),
          eq(learningPaths.subject, subject),
        ));

      if (!path) {
        return reply.code(404).send({ error: "Learning path not found" });
      }

      const sequence = (path.topicSequence as string[]) || [];
      const completed = (path.completedTopics as string[]) || [];
      const currentTopic = sequence.find((t) => !completed.includes(t));

      if (!currentTopic) {
        return { status: "path_complete", subject, completedCount: completed.length };
      }

      const brain = await fetchBrainContext(learnerId, {
        correlationId: request.id,
        learnerId,
      });
      const functioningLevel =
        ((brain as any).functioning_level_profile?.level as string) || "STANDARD";
      const threshold = PATH_MASTERY_THRESHOLD;

      const gradebook = await db
        .select()
        .from(gradebookEntries)
        .where(
          and(
            eq(gradebookEntries.tenantId, access.tenantId),
            eq(gradebookEntries.learnerId, learnerId),
            eq(gradebookEntries.skill, currentTopic),
          ),
        );
      const masteryScore = Number(gradebook[0]?.masteryScore) || 0;

      if (masteryScore < threshold) {
        return {
          status: "needs_practice",
          currentTopic,
          masteryScore,
          thresholdRequired: threshold,
          functioningLevel,
        };
      }

      const newCompleted = [...completed, currentTopic];
      const remaining = sequence.filter((t) => !newCompleted.includes(t));
      const nextTopic = remaining[0] || null;

      await db
        .update(learningPaths)
        .set({ completedTopics: newCompleted, currentTopic: nextTopic, updatedAt: new Date() })
        .where(and(eq(learningPaths.tenantId, access.tenantId), eq(learningPaths.id, path.id)));

      // Trigger refresh once the queue is running low (fire-and-forget).
      if (remaining.length <= 3) {
        const authHeader = request.headers.authorization;
        void (async () => {
          try {
            const personalized = await fetchPersonalizedTopics({
              learnerId,
              subject,
              currentMastery: masteryScore,
              completedTopics: newCompleted.slice(-20),
              authHeader,
            });
            if (personalized) {
              const newTopics = personalized.map((t) => t.topic).filter(Boolean);
              const merged = Array.from(new Set([...remaining, ...newTopics]));
              await db
                .update(learningPaths)
                .set({ topicSequence: merged, updatedAt: new Date() })
                .where(and(eq(learningPaths.tenantId, access.tenantId), eq(learningPaths.id, path.id)));
            }
          } catch {}
        })();
      }

      return {
        status: nextTopic ? "advanced" : "path_complete",
        previousTopic: currentTopic,
        nextTopic,
        masteryScore,
        thresholdRequired: threshold,
        functioningLevel,
      };
    },
  );

  // Sprint 02 / 03 relay: receives surface telemetry from the web stage and
  // forwards it to the problem-session ledger. The relay looks up the most
  // recent active problem session for the learner (which the lesson-create
  // adapter recorded) and appends the event there. Flag-gated; no-op when
  // the ledger flag is off.
  app.post("/api/learning/surface-telemetry", async (request, reply) => {
    const body = request.body as {
      learnerId?: string;
      sessionId?: string;
      eventType?: string;
      payload?: Record<string, unknown>;
    } | null;
    if (!body?.learnerId || !body?.eventType) {
      return reply.code(400).send({ error: "learnerId and eventType are required" });
    }

    // Ownership scope: only the learner (or parent/teacher/therapist/admin in
    // the learner's tenant) can post telemetry for this learnerId. Without
    // this, any authenticated user could fabricate telemetry against any
    // learner. requireLearnerAccess refuses on tenant mismatch.
    const access = await requireLearnerAccess(request, reply, db, body.learnerId, "write");
    if (!access) return;
    // When a sessionId is supplied, double-check it belongs to the same
    // learner — otherwise an attacker in the same tenant could attribute
    // events to another learner's session.
    if (body.sessionId) {
      const [sessionRow] = await db
        .select({ learnerId: lessonSessions.learnerId })
        .from(lessonSessions)
        .where(eq(lessonSessions.id, body.sessionId));
      if (sessionRow && sessionRow.learnerId !== body.learnerId) {
        return reply.code(403).send({ error: "Session does not belong to learner" });
      }
    }

    // Persist the beat cursor on every capture (resume + analytics), independent
    // of the problem-session ledger flag below.
    let beatProgress: BeatProgress | undefined;
    let usageStatus:
      | { remainingSeconds: number | null; warningLevel?: string; exhausted?: boolean }
      | undefined;
    if (body.eventType === "beat_capture" && body.sessionId) {
      const [row] = await db
        .select({ sessionData: lessonSessions.sessionData })
        .from(lessonSessions)
        .where(eq(lessonSessions.id, body.sessionId));
      if (row) {
        const sessionData = (row.sessionData as Record<string, unknown> | null) ?? {};
        beatProgress = mergeBeatProgress(
          sessionData.beatProgress as BeatProgress | undefined,
          body.payload as { beatId?: unknown; beatIndex?: unknown; correct?: unknown } | undefined,
          new Date().toISOString(),
        );
        await db
          .update(lessonSessions)
          .set({ sessionData: { ...sessionData, beatProgress } })
          .where(eq(lessonSessions.id, body.sessionId));
      }

      // Server-side usage heartbeat for metered (Free-plan) sessions: the
      // elapsed time since the previous beat moves reserved → committed in
      // the weekly ledger. No client-supplied duration is trusted. The
      // response carries the quota state so the stage can warn at 15/5
      // minutes and end gently at exhaustion.
      try {
        const beat = await heartbeatUsageForLessonSession(db, {
          lessonSessionId: body.sessionId,
          expectedLearnerId: body.learnerId,
        });
        if (beat?.ok && !beat.duplicate) {
          usageStatus = {
            remainingSeconds: beat.remainingSeconds ?? null,
            warningLevel: beat.warningLevel,
            exhausted: beat.exhausted,
          };
        }
      } catch (err) {
        learningRouteLog.logger.warn(
          { event: "usage.heartbeat_failed", sessionId: body.sessionId, err },
          "usage heartbeat failed (non-blocking)",
        );
      }
    }

    // Beat progress is already persisted above; the ledger relay is additive.
    const finish = () =>
      beatProgress
        ? reply.code(200).send({
            accepted: true,
            beatProgress,
            ...(usageStatus ? { usage: usageStatus } : {}),
          })
        : reply.code(204).send();

    // Sprint 02/03 relay → problem-session ledger (flag-gated, best-effort).
    if (!problemSessionLedgerEnabled()) {
      return finish();
    }
    // Service-authenticated (see the adapter note at the top of this file),
    // scoped to the learner's tenant as resolved by requireLearnerAccess.
    const relayCall = {
      serviceName: PROBLEM_SESSION_CALLER,
      audience: PROBLEM_SESSION_AUDIENCE,
      ...(access.tenantId ? { tenantId: access.tenantId } : {}),
      correlationId: request.id,
      timeoutMs: PROBLEM_SESSION_RELAY_TIMEOUT_MS,
      retries: 0,
    };
    try {
      type RecentSession = { id: string; sourceSessionId?: string; status: string };
      const recent = await callInternalService<{ sessions: RecentSession[] }>({
        ...relayCall,
        url: `${PROBLEM_SESSION_SVC_URL}/api/problem-sessions/learner/${encodeURIComponent(
          body.learnerId,
        )}/recent?limit=5`,
        method: "GET",
        parse: (json) => {
          const sessions = (json as { sessions?: unknown } | undefined)?.sessions;
          return { sessions: Array.isArray(sessions) ? (sessions as RecentSession[]) : [] };
        },
      });
      if (!recent.ok) {
        reportDownstreamFailure({
          service: "problem-session-svc",
          endpoint: "GET /api/problem-sessions/learner/:learnerId/recent",
          statusCode: recent.status ?? undefined,
          correlationId: request.id,
          learnerId: body.learnerId,
          err: recent.status === null ? recent.error : undefined,
        });
        return finish();
      }
      const { sessions } = recent.data;
      // Prefer the session whose sourceSessionId matches the lesson session;
      // fall back to the most recent active session.
      const match =
        sessions.find((s) => body.sessionId && s.sourceSessionId === body.sessionId) ??
        sessions.find((s) => s.status === "active");
      if (!match) return finish();
      const appended = await callInternalService({
        ...relayCall,
        url: `${PROBLEM_SESSION_SVC_URL}/api/problem-sessions/${encodeURIComponent(match.id)}/events`,
        method: "POST",
        body: {
          eventType: body.eventType,
          payload: body.payload ?? {},
        },
      });
      if (!appended.ok) {
        reportDownstreamFailure({
          service: "problem-session-svc",
          endpoint: "POST /api/problem-sessions/:id/events",
          statusCode: appended.status ?? undefined,
          correlationId: request.id,
          learnerId: body.learnerId,
          err: appended.status === null ? appended.error : undefined,
        });
      }
      return finish();
    } catch {
      // Telemetry is best-effort.
      return finish();
    }
  });
}

/**
 * CC5 (D1): one mastery threshold for every learner. A communication mode,
 * access method or legacy level never lowers the bar; supports change how a
 * learner shows the skill, not how much of it counts as mastery.
 */
const PATH_MASTERY_THRESHOLD = 0.7;

function computeMasteryDelta(
  before: Record<string, number>,
  after: Record<string, number>,
): number {
  const keys = Object.keys(after);
  if (keys.length === 0) return 0;
  let total = 0;
  for (const k of keys) {
    total += (Number(after[k]) || 0) - (Number(before[k]) || 0);
  }
  return total / keys.length;
}

function getDefaultTopics(subject: string): string[] {
  const topicMap: Record<string, string[]> = {
    Mathematics: [
      "Number Sense",
      "Addition & Subtraction",
      "Multiplication",
      "Division",
      "Fractions",
      "Decimals",
      "Geometry",
      "Measurement",
      "Data & Graphs",
      "Word Problems",
    ],
    "English Language Arts": [
      "Letter Recognition",
      "Phonics",
      "Sight Words",
      "Reading Fluency",
      "Reading Comprehension",
      "Vocabulary",
      "Sentence Structure",
      "Paragraph Writing",
      "Story Writing",
      "Grammar",
    ],
    Science: [
      "Living Things",
      "Plants",
      "Animals",
      "Human Body",
      "Weather",
      "Earth & Space",
      "Matter & Materials",
      "Force & Motion",
      "Energy",
      "Scientific Method",
    ],
    "History & Social Studies": [
      "Community",
      "Maps & Geography",
      "American Symbols",
      "Native Americans",
      "Colonial America",
      "American Revolution",
      "Civil War",
      "20th Century",
      "Government",
      "Citizenship",
    ],
    "Coding & Computer Science": [
      "Sequences",
      "Loops",
      "Conditionals",
      "Variables",
      "Functions",
      "Debugging",
      "Algorithms",
      "Data Structures",
      "Web Basics",
      "Game Design",
    ],
    "Speech & Language": [
      "Articulation",
      "Vocabulary Building",
      "Sentence Formation",
      "Conversation Skills",
      "Listening Comprehension",
      "Pragmatic Language",
      "Narrative Skills",
      "Following Directions",
      "Answering Questions",
      "Social Communication",
    ],
    "Social-Emotional Learning": [
      "Emotion Identification",
      "Self-Regulation",
      "Empathy",
      "Friendship Skills",
      "Conflict Resolution",
      "Growth Mindset",
      "Self-Advocacy",
      "Coping Strategies",
      "Gratitude",
      "Mindfulness",
    ],
  };
  // Renamed brand tutor domains — current sessions store the renamed
  // domain; the authored topic lists above are the same curriculum.
  const renamedDomainTopics: Record<string, string> = {
    "Reading & Writing": "English Language Arts",
    "Social Studies": "History & Social Studies",
  };
  return (
    topicMap[renamedDomainTopics[subject] ?? subject] || [
      "Introduction",
      "Foundations",
      "Core Concepts",
      "Practice",
      "Application",
      "Review",
    ]
  );
}
