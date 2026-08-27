import { FastifyInstance } from "fastify";
import { eq, and, desc } from "drizzle-orm";
import { lessonSessions, lessonContent, gradebookEntries, learningPaths, learners, learnerProfiles, brainStates, learnerAdaptiveProfiles, consents } from "@aivo/db";
import { canTeach } from "@aivo/db";
import { emitLessonAudit } from "../lib/audit.js";
import {
  generateLessonContent,
  getSubjectForTutor,
  fetchPersonalizedTopics,
} from "../services/content-generator.js";
import { buildStagePlan } from "../services/stageplan-builder.js";
import { mergeBeatProgress, type BeatProgress } from "../services/beat-progress.js";
import {
  computeLessonXp,
  computeCompletionQuality,
  type LessonSignals,
} from "../services/scoring.js";
import { canonicalSubjectKey } from "@aivo/scoring";
import { internalServiceHeaders } from "@aivo/security";
import { resolveGradeTargets } from "../services/grade-target.js";
import { emitMasterySignals, emitMasteryObservations, type MasteryMovement } from "../services/mastery-signal-emitter.js";
import { resolveModelDelivery } from "../services/mastery-model-client.js";
import { writeMasteryToWebStore } from "../services/web-mastery-writer.js";
import {
  familySubjectKey,
  foldSubjectMastery,
  recordLessonEngagement,
  resolveSessionCorrectness,
  writeSessionMasteryToBrainState,
} from "../services/completion-rollup.js";
import { resolveTenantId, requireLearnerAccess } from "../lib/tenant.js";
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

// ---- Curriculum-Mode E2E: shared curriculum-context resolver -----------
// Every lesson run resolves its curriculum context from the ONE server-side
// resolver in brain-svc (schooling mode × calendar state × source precedence)
// instead of this service re-deriving curriculum on its own. The resolved
// context is persisted as provenance on the lesson_sessions row so "why this
// lesson / which curriculum / grade+term / mode" is answerable later. Failure
// is non-fatal: the lesson still generates, but provenance records the gap.
async function fetchCurriculumContext(
  learnerId: string,
  subject: string,
  ctx: DowntreamCallContext = {},
): Promise<Record<string, unknown> | null> {
  const endpoint = "GET /api/brain/:learnerId/curriculum-context";
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const headers: Record<string, string> = {};
  if (token) headers["X-Service-Token"] = token;
  try {
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?subject=${encodeURIComponent(subject)}`,
      { headers },
    );
    if (res.ok) {
      return (await res.json()) as Record<string, unknown>;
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
  return null;
}

// ---- Classroom Sync (ADR 0016): external instructional-focus overlay ----
// The published-curriculum resolver above stays authoritative for WHAT the
// curriculum is; integration-svc's internal focus route serves the OVERLAY —
// approved external classwork (teacher pin > due-soon > new material) that
// may shape the next session while AIVO_FEATURE_CLASSROOM_SYNC_FOCUS is on.
// Failure or an empty list degrades to the resolver alone; this call can
// never invent authority (focusEnabled: false ends the story).
const INTEGRATION_SVC_URL = process.env.INTEGRATION_SVC_URL ?? "http://localhost:3068";

interface ExternalFocusEntry {
  id: string;
  sourceType: string;
  priority: number;
  priorityReason: string;
  state: string;
  dueAt: string | null;
  item: { id: string; title: string; itemKind: string; alternateUrl: string | null } | null;
  provenance: Record<string, unknown>;
}

async function fetchExternalInstructionalFocus(
  learnerId: string,
  subject: string,
  ctx: DowntreamCallContext = {},
): Promise<{ focusEnabled: boolean; entries: ExternalFocusEntry[] } | null> {
  const endpoint = "GET /api/internal/classroom-sync/learners/:learnerId/instructional-focus";
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) return null; // No service identity → no overlay, never a guess.
  try {
    const res = await fetch(
      `${INTEGRATION_SVC_URL}/api/internal/classroom-sync/learners/${encodeURIComponent(learnerId)}/instructional-focus?subject=${encodeURIComponent(subject)}`,
      { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(2_500) },
    );
    if (res.ok) return (await res.json()) as { focusEnabled: boolean; entries: ExternalFocusEntry[] };
    // 404/503 = integration-svc absent or dark — a normal degraded state,
    // only unexpected statuses are worth a downstream-failure report.
    if (res.status !== 404 && res.status !== 503) {
      reportDownstreamFailure({
        service: "integration-svc",
        endpoint,
        statusCode: res.status,
        correlationId: ctx.correlationId,
        learnerId: ctx.learnerId ?? learnerId,
        tracker: ctx.tracker,
      });
    }
  } catch {
    // Timeout/unreachable: overlay silently absent; resolver truth stands.
  }
  return null;
}

/**
 * Map a resolved curriculum context onto the lesson_sessions provenance
 * columns. Always returns a writable object — when the resolver is
 * unreachable we still stamp a `degraded_fallback`/`resolver_unavailable`
 * provenance so the run is never silently un-attributed.
 */
function curriculumProvenanceValues(
  context: Record<string, unknown> | null,
): {
  schoolingMode: string | null;
  deliveryMode: string;
  curriculumSource: string | null;
  curriculumProvenance: Record<string, unknown>;
  pacingPlanId: string | null;
  pacingWeekId: string | null;
  effectiveDate: string | null;
  curriculumVersionId: string | null;
  curriculumUnitId: string | null;
  curriculumObjectiveIds: string[];
} {
  if (!context) {
    return {
      schoolingMode: null,
      deliveryMode: "degraded_fallback",
      curriculumSource: "grade_level_fallback",
      curriculumProvenance: { degradationReason: "resolver_unavailable" },
      pacingPlanId: null,
      pacingWeekId: null,
      effectiveDate: null,
      curriculumVersionId: null,
      curriculumUnitId: null,
      curriculumObjectiveIds: [],
    };
  }
  const prov = (context.provenance as Record<string, unknown> | undefined) ?? {};
  const asStr = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
  // GEN-ED Curriculum Alignment: pin the exact PUBLISHED curriculum consumed.
  // The resolver's provenance ids win; objectiveDetails ids are the fallback
  // when an older resolver omits provenance.objectiveIds entirely.
  const provObjectiveIds = Array.isArray(prov.objectiveIds)
    ? (prov.objectiveIds as unknown[]).filter((v): v is string => typeof v === "string" && v !== "")
    : null;
  return {
    schoolingMode: asStr(context.schoolingMode),
    deliveryMode: asStr(context.deliveryMode) ?? "degraded_fallback",
    curriculumSource: asStr(context.curriculumSource),
    curriculumProvenance: prov,
    pacingPlanId: asStr(prov.pacingPlanId),
    pacingWeekId: asStr(prov.pacingWeekId),
    effectiveDate: asStr(prov.effectiveDate),
    curriculumVersionId: asStr(context.curriculumVersionId) ?? asStr(prov.curriculumVersionId),
    curriculumUnitId: asStr(prov.unitId) ?? asStr(context.activeUnitId),
    curriculumObjectiveIds:
      provObjectiveIds ??
      objectiveDetailsFrom(context)
        .map((o) => o.id)
        .filter((id): id is string => id !== null),
  };
}

// ---- GEN-ED Curriculum Alignment (Phase 7): curriculum-grounded topic -----
// Sources that carry an authoritative curriculum-synced published plan. When
// one resolves, the lesson topic comes from the published objective/unit; a
// client-chosen topic may only override it via the explicit `supplemental`
// mode — and a supplemental run must not claim the published-objective
// provenance it does not follow.
const AUTHORITATIVE_CURRICULUM_SOURCES = new Set([
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
]);

type ObjectiveDetail = { id: string | null; text: string | null; standardCodes: string[] };

function objectiveDetailsFrom(context: Record<string, unknown> | null): ObjectiveDetail[] {
  if (!context || !Array.isArray(context.objectiveDetails)) return [];
  return (context.objectiveDetails as unknown[])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .map((o) => ({
      id: typeof o.id === "string" && o.id ? o.id : null,
      text: typeof o.text === "string" && o.text ? o.text : null,
      standardCodes: Array.isArray(o.standardCodes)
        ? (o.standardCodes as unknown[]).filter((c): c is string => typeof c === "string")
        : [],
    }));
}

// ---- Sprint 02 adapter: problem-session ledger -------------------------
// When `AIVO_FEATURE_PROBLEM_SESSION_LEDGER` is on, fire-and-forget create
// a problem session for each generated lesson session. Errors are
// swallowed: the ledger is evidence, not the source of truth.
const PROBLEM_SESSION_SVC_URL = process.env.PROBLEM_SESSION_SVC_URL ?? "http://localhost:3061";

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
    const res = await fetch(`${PROBLEM_SESSION_SVC_URL}/api/problem-sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        subject: input.subject,
        source: "lesson",
        sourceSessionId: input.sourceSessionId,
        tutorSku: input.tutorSku,
        metadata: { topic: input.topic, sourceService: "learning-svc" },
      }),
    });
    if (!res.ok) {
      reportDownstreamFailure({
        service: "problem-session-svc",
        endpoint,
        statusCode: res.status,
        correlationId: ctx.correlationId,
        learnerId: ctx.learnerId ?? input.learnerId,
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
 * Returns true to proceed, or false after sending a 403 (caller must `return`).
 * Fail-closed: a missing brain row is "not approved".
 */
async function ensureBrainApprovedForTeaching(
  db: any,
  reply: any,
  learnerId: string,
): Promise<{ brainStateId: string; brainVersion: number | null; brainApprovalStatus: string | null; profileRevisionId: string | null } | false> {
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
      .where(eq(brainStates.learnerId, learnerId))
      .orderBy(desc(brainStates.version));
  } catch {
    brain = undefined;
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
  //   1. consent revocation closes the gate (an explicit granted=false on a
  //      teaching-relevant consent — absence is legacy, enforced upstream at
  //      build time);
  //   2. a stale pin (approval references a superseded revision) closes the
  //      gate — EXCEPT when the newer revision was itself a guardian-decided
  //      recommendation effect, which is designed to flow into the next
  //      lesson without a rebuild;
  //   3. a guardian who requested changes on the governing revision keeps
  //      the gate closed until re-review.
  // A null pin (approval predating pinning) is grandfathered, logged via the
  // refusal-free path — new approvals always pin.
  try {
    const [currentRevision] = await db
      .select({
        id: learnerAdaptiveProfiles.id,
        profileVersion: learnerAdaptiveProfiles.profileVersion,
        revisionReason: learnerAdaptiveProfiles.revisionReason,
        guardianReviewStatus: learnerAdaptiveProfiles.guardianReviewStatus,
      })
      .from(learnerAdaptiveProfiles)
      .where(
        and(
          eq(learnerAdaptiveProfiles.learnerId, learnerId),
          eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
        ),
      )
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    if (currentRevision) {
      const pinned = brain.learningProfileRevisionId ?? null;
      const guardianDecidedEffect = currentRevision.revisionReason === "recommendation_effect";
      if (pinned && pinned !== currentRevision.id && !guardianDecidedEffect) {
        reply.code(403).send({
          error: "Brain approval references a superseded profile revision",
          code: "brain_profile_revision_stale",
          pinnedRevisionId: pinned,
          currentRevisionId: currentRevision.id,
          currentProfileVersion: currentRevision.profileVersion,
        });
        return false;
      }
      if (currentRevision.guardianReviewStatus === "changes_requested") {
        reply.code(403).send({
          error: "The guardian requested changes on the governing profile revision",
          code: "guardian_changes_requested",
          currentRevisionId: currentRevision.id,
          currentProfileVersion: currentRevision.profileVersion,
        });
        return false;
      }
    }
    const [revokedConsent] = await db
      .select({ id: consents.id })
      .from(consents)
      .where(
        and(
          eq(consents.subjectId, learnerId),
          eq(consents.granted, false),
          eq(consents.consentType, "child_data_collection"),
        ),
      )
      .orderBy(desc(consents.createdAt))
      .limit(1);
    if (revokedConsent) {
      // Only the LATEST decision for the purpose counts — a re-grant after a
      // revocation reopens the gate.
      const [latestConsent] = await db
        .select({ granted: consents.granted })
        .from(consents)
        .where(
          and(eq(consents.subjectId, learnerId), eq(consents.consentType, "child_data_collection")),
        )
        .orderBy(desc(consents.createdAt))
        .limit(1);
      if (latestConsent && latestConsent.granted === false) {
        reply.code(403).send({
          error: "Consent for instruction has been withdrawn",
          code: "consent_withdrawn",
        });
        return false;
      }
    }
  } catch {
    // The verification reads failed (schema drift in a partial deployment):
    // the base approval gate above already passed; the extended checks are
    // additive and must not turn an infrastructure read error into a hard
    // outage for every learner. The refusals above only ever fire on
    // POSITIVE evidence of staleness/withdrawal.
  }

  return {
    brainStateId: brain.id,
    brainVersion: brain.version ?? null,
    brainApprovalStatus: status,
    profileRevisionId: brain.learningProfileRevisionId ?? null,
  };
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
    };
    const { learnerId, tutorSku, topic, contentType } = body;
    if (!learnerId || !tutorSku) {
      return reply.code(400).send({ error: "learnerId and tutorSku required" });
    }

    const access = await requireLearnerAccess(request, reply, db, learnerId);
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
      .select({ gradeLevel: learners.gradeLevel })
      .from(learners)
      .where(eq(learners.id, learnerId));
    const gradeResolution = resolveGradeTargets({
      alignment: (brainContext as any).curriculum_alignment,
      learnerGradeLevel: learnerRow?.gradeLevel ?? null,
      // Wave C (G1): per-subject placement — the subject's own band (when
      // the baseline split it) wins over the global delivery level.
      subject,
    });
    if (!gradeResolution.ok) {
      request.log.warn(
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
      request.log.warn(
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
      request.log.info(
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
    request.log.info(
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

    // GEN-ED Phase 7 — curriculum-grounded topic selection. The published
    // objective/unit drives the topic when an authoritative curriculum
    // resolved; the client topic only wins via the explicit `supplemental`
    // mode, and a supplemental run drops the objective claims it doesn't
    // follow. No authoritative curriculum → legacy behavior unchanged.
    const objectiveDetails = objectiveDetailsFrom(curriculumContext);
    const activeUnit =
      typeof curriculumContext?.activeUnit === "string" && curriculumContext.activeUnit
        ? curriculumContext.activeUnit
        : null;
    const clientTopic = typeof topic === "string" && topic.trim() ? topic : null;
    const authoritative =
      provenance.curriculumSource !== null &&
      AUTHORITATIVE_CURRICULUM_SOURCES.has(provenance.curriculumSource);
    const objectiveTopic = objectiveDetails.find((o) => o.text !== null)?.text ?? null;
    const resolvedTopic =
      objectiveTopic ?? activeUnit ?? clientTopic ?? `Introduction to ${subject}`;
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
    let externalFocusEntry: ExternalFocusEntry | null = null;
    if (!supplementalRun) {
      const focus = await fetchExternalInstructionalFocus(learnerId, subject, downstreamCtx);
      if (focus?.focusEnabled) {
        externalFocusEntry =
          focus.entries.find(
            (entry) =>
              entry.provenance?.supplemental !== true &&
              typeof entry.item?.title === "string" &&
              entry.item.title.length > 0,
          ) ?? null;
      }
    }
    const externalFocusRun = externalFocusEntry !== null;

    const lessonTopic = externalFocusRun
      ? externalFocusEntry!.item!.title
      : authoritative
        ? supplementalRun
          ? clientTopic!
          : resolvedTopic
        : (clientTopic ?? `Introduction to ${subject}`);
    if (externalFocusRun) {
      request.log.info(
        {
          event: "curriculum_topic.external_focus_selected",
          learnerId,
          subject,
          lessonTopic,
          priorityReason: externalFocusEntry!.priorityReason,
          queueEntryId: externalFocusEntry!.id,
        },
        "classroom-sync run: approved external classwork selected as the instructional focus",
      );
    } else if (authoritative && !supplementalRun && clientTopic !== null && clientTopic !== lessonTopic) {
      request.log.info(
        { event: "curriculum_topic.client_topic_ignored", learnerId, subject, lessonTopic },
        "curriculum-synced run: client topic ignored in favor of the resolved objective (send supplemental:true to explore off-plan)",
      );
    }
    const focusProv = (externalFocusEntry?.provenance ?? {}) as Record<string, unknown>;
    const asStrOrNull = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
    const curriculumProvenanceBlob = supplementalRun
      ? { ...provenance.curriculumProvenance, supplementalTopic: true }
      : externalFocusRun
        ? {
            ...provenance.curriculumProvenance,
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
        : provenance.curriculumProvenance;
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
        curriculumObjectiveIds: supplementalRun
          ? []
          : externalFocusRun
            ? focusObjectiveIds
            : provenance.curriculumObjectiveIds,
        ...(startedAt ? { startedAt } : {}),
        ...(durationSeconds > 0 ? { durationSeconds } : {}),
      })
      .returning();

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
      // Curriculum grounding for the prompt builder. Withheld on supplemental
      // AND external-focus runs — instructing the model to teach THE resolver
      // objective while generating for a different topic would poison both.
      const curriculumContextParam =
        curriculumContext && !supplementalRun && !externalFocusRun
          ? {
              curriculumSource: provenance.curriculumSource,
              sourceStatus:
                typeof curriculumContext.sourceStatus === "string"
                  ? curriculumContext.sourceStatus
                  : null,
              activeUnit,
              activeUnitId:
                typeof curriculumContext.activeUnitId === "string"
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
        app.log.warn(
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
        app.log.warn(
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
        return reply.code(422).send({
          error: "Content failed quality gate",
          qualityScore: generated.qualityScore,
          qualityGateLog: generated.qualityGateLog,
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
      const curriculumSynced =
        authoritative && !supplementalRun && !externalFocusRun && objectiveDetails.some((o) => o.id !== null);
      const groundingValid =
        !curriculumSynced ||
        (lessonTopic === resolvedTopic &&
          curriculumContextParam !== null &&
          curriculumContextParam.objectives.some(
            (o) => o.text !== null && o.text === objectiveTopic,
          ));
      if (!groundingValid) {
        request.log.warn(
          {
            event: "curriculum_grounding.validation_failed",
            sessionId: session.id,
            learnerId,
            subject,
            lessonTopic,
            resolvedTopic,
          },
          "generated lesson could not be verified against the resolved objective; dropping objective claim",
        );
      }

      // Structure the generated content into the renderable beat sequence the
      // Tutor Stage runtime needs, and persist it under sessionData.stagePlan so
      // GET /sessions/:id returns real beats (no more EMPTY_STAGE_PLAN fail-close).
      const stagePlan = buildStagePlan(generated.content, {
        subject,
        topic: lessonTopic,
        functioningLevel,
      });

      await db
        .update(lessonSessions)
        .set({
          status: "CONTENT_READY",
          sessionData: { stagePlan, ...(supplementalRun ? { supplemental: true } : {}) },
          ...(groundingValid
            ? {}
            : {
                curriculumObjectiveIds: [],
                curriculumProvenance: {
                  ...curriculumProvenanceBlob,
                  curriculumValidation: "validation_failed",
                },
              }),
        })
        .where(eq(lessonSessions.id, session.id));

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
          request.log.warn(
            { event: "usage.reserve_failed", learnerId, sessionId: session.id, err: String(err) },
            "usage reservation failed (session continues unmetered this once)",
          );
        }
      }

      return {
        sessionId: session.id,
        status: "CONTENT_READY",
        content: generated.content,
        stagePlan,
        qualityScore: generated.qualityScore,
        // GEN-ED Curriculum Alignment: echo the provenance persisted on this
        // run (exactly what the row records — grounding-failure marker
        // included) so clients can answer "why this lesson?" without a
        // second read.
        schoolingMode: provenance.schoolingMode,
        curriculumSource: provenance.curriculumSource,
        curriculumProvenance: groundingValid
          ? curriculumProvenanceBlob
          : { ...curriculumProvenanceBlob, curriculumValidation: "validation_failed" },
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
      const { masteryUpdates, xpEarned } = body;

      const [session] = await db
        .select()
        .from(lessonSessions)
        .where(eq(lessonSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });

      const access = await requireLearnerAccess(request, reply, db, session.learnerId);
      if (!access) return;

      // A repeat POST (client retry after a lost response) must not
      // double-count mastery folds, streaks, milestones or badges.
      const alreadyCompleted = session.status === "COMPLETED";

      const durationSeconds = Math.floor((Date.now() - session.startedAt.getTime()) / 1000);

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
          request.log.warn(
            { event: "usage.complete_failed", sessionId, err: String(err) },
            "usage-ledger completion failed (sweeper will reconcile)",
          );
        }
      }

      // Compute multi-signal XP + quality unless caller supplied a final xpEarned.
      const masteryBefore = (session.brainContextSnapshot as any)?.mastery_levels || {};
      const masteryDelta = computeMasteryDelta(masteryBefore, masteryUpdates || {});
      const signals: LessonSignals = {
        durationSeconds,
        functioningLevel: session.functioningLevel || "STANDARD",
        beatsCompleted: body.beatsCompleted,
        beatsTotal: body.beatsTotal,
        correctAnswers: body.correctAnswers,
        attemptedAnswers: body.attemptedAnswers,
        engagementBeats: body.engagementBeats,
        breaksUsed: body.breaksUsed,
        masteryDelta,
      };
      const computedXp = computeLessonXp(signals);
      const completionQuality = computeCompletionQuality(signals);
      const finalXp = typeof xpEarned === "number" ? xpEarned : computedXp;

      await db
        .update(lessonSessions)
        .set({
          status: "COMPLETED",
          masteryAfter: masteryUpdates || {},
          xpEarned: finalXp,
          completedAt: new Date(),
          durationSeconds,
          sessionData: {
            ...((session.sessionData as any) || {}),
            completionQuality,
            scoringSignals: signals,
          },
        })
        .where(eq(lessonSessions.id, sessionId));

      // Parent co-view fan-out: session moved to COMPLETED. Watching
      // parents get a push so their list flips off the "live" badge
      // without waiting on the 6s poll.
      publishCoview(session.learnerId, "completed", {
        id: session.id,
        status: "COMPLETED",
        subject: session.subject,
        tutorSku: session.tutorSku,
        xpEarned: finalXp,
        completedAt: new Date().toISOString(),
      });

      // P1 (learner progress pipeline): the web tutor stage completes with
      // only beat counts, so nothing reached the stores the parent + teacher
      // dashboards read. Resolve the session's REAL correctness evidence
      // (explicit counts, else the beatProgress cursor persisted on every
      // capture) and roll it up server-side: fold it into
      // brain_states.masteryLevels (the family mastery read) and derive a
      // defensible subject aggregate for the gradebook when the caller
      // supplied no masteryUpdates. Guarded by alreadyCompleted so a client
      // retry cannot double-fold the same evidence.
      const correctness = resolveSessionCorrectness(
        body,
        ((session.sessionData as Record<string, unknown> | null) ?? {}).beatProgress as
          | { captures?: unknown; correctCount?: unknown }
          | undefined,
      );
      let effectiveMasteryUpdates: Record<string, number> | undefined =
        masteryUpdates && Object.keys(masteryUpdates).length > 0
          ? (masteryUpdates as Record<string, number>)
          : undefined;
      if (!alreadyCompleted && correctness) {
        const familyKey = familySubjectKey(session.subject);
        const stagePlanTitle = (
          (session.sessionData as Record<string, unknown> | null)?.stagePlan as
            | { title?: unknown }
            | undefined
        )?.title;
        let derivedAfter: number | null = null;
        try {
          const fold = await writeSessionMasteryToBrainState(db, request.log, {
            learnerId: session.learnerId,
            subject: session.subject,
            topic: typeof stagePlanTitle === "string" ? stagePlanTitle : undefined,
            correctness,
          });
          derivedAfter = fold?.subjectAfter ?? null;
        } catch (err) {
          request.log.warn(
            {
              event: "completion_rollup.mastery_failed",
              learnerId: session.learnerId,
              err: err instanceof Error ? err.message : String(err),
            },
            "brain-state mastery fold failed (non-fatal)",
          );
        }
        if (!effectiveMasteryUpdates) {
          // Defensible aggregate: correct/total folded into the subject
          // mastery with the shared EWMA (small learning rate), so the
          // gradebook + web mastery store + recommendation signals see the
          // same movement the brain state recorded.
          effectiveMasteryUpdates = {
            [familyKey]: derivedAfter ?? foldSubjectMastery(0, correctness.ratio),
          };
        }
      }

      const masteryMovements: MasteryMovement[] = [];
      if (effectiveMasteryUpdates) {
        for (const [skill, score] of Object.entries(effectiveMasteryUpdates)) {
          const existing = await db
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
            await db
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
            await db.insert(gradebookEntries).values({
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
      // that drives selection, paths, snapshots, recommendations). Resilient
      // — a mastery-store failure must never fail session completion.
      if (effectiveMasteryUpdates && Object.keys(effectiveMasteryUpdates).length > 0) {
        try {
          await writeMasteryToWebStore(db, request.log, {
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            updates: effectiveMasteryUpdates,
          });
        } catch (err) {
          request.log.warn(
            {
              event: "web_mastery.write_failed",
              learnerId: session.learnerId,
              err: err instanceof Error ? err.message : String(err),
            },
            "web mastery store write failed (non-fatal)",
          );
        }
      }

      // Sprint 4: feed the recommendation loop (upward delivery-level +
      // rebaseline rules) with per-skill mastery movement. Fire-and-forget.
      if (masteryMovements.length > 0) {
        void (async () => {
          const [learnerRow] = await db
            .select({ curriculumAlignment: learners.curriculumAlignment })
            .from(learners)
            .where(eq(learners.id, session.learnerId));
          const [profileRow] = await db
            .select({ baselineCompletedAt: learnerProfiles.baselineCompletedAt })
            .from(learnerProfiles)
            .where(eq(learnerProfiles.learnerId, session.learnerId));
          const alignment = (learnerRow?.curriculumAlignment ?? {}) as Record<string, unknown>;
          // Wave C (G1): tag every movement with the session subject's
          // canonical key so progression candidates + applies are
          // subject-scoped, and pass the per-subject band map through.
          const subjectKey = canonicalSubjectKey(session.subject) ?? undefined;
          await emitMasterySignals({
            db,
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId: session.id,
            movements: masteryMovements.map((m) => ({ ...m, subjectKey })),
            currentProfile: {
              deliveryLevel:
                typeof alignment.delivery_level === "string" ? alignment.delivery_level : undefined,
              deliveryLevels:
                alignment.delivery_levels && typeof alignment.delivery_levels === "object"
                  ? (alignment.delivery_levels as Record<string, string>)
                  : undefined,
              gradeBand:
                typeof alignment.grade_band === "string" ? alignment.grade_band : undefined,
              baselineCompletedAt: profileRow?.baselineCompletedAt
                ? new Date(profileRow.baselineCompletedAt).toISOString()
                : undefined,
            },
          });
          // P0 — close the loop into the local model: the same per-skill movements become BKT
          // observations (durable outbox; flag-gated).
          await emitMasteryObservations({
            db,
            tenantId: session.tenantId,
            learnerId: session.learnerId,
            sessionId: session.id,
            movements: masteryMovements.map((m) => ({ ...m, subjectKey })),
          });
        })().catch((err) => {
          request.log.error(
            { err: err instanceof Error ? err.message : String(err), sessionId: session.id },
            "[sessions] evidence outbox enqueue failed",
          );
        });
      }

      // P1 (learner progress pipeline): streak + daily-activity milestone +
      // badge awards — the rows the parent home engagement KPIs and the
      // learner rewards page read. Non-fatal: an engagement-store failure
      // never fails session completion.
      if (!alreadyCompleted) {
        try {
          await recordLessonEngagement(db, request.log, {
            learnerId: session.learnerId,
            subject: session.subject,
            sessionId: session.id,
          });
        } catch (err) {
          request.log.warn(
            {
              event: "completion_rollup.engagement_failed",
              learnerId: session.learnerId,
              err: err instanceof Error ? err.message : String(err),
            },
            "lesson engagement rollup failed (non-fatal)",
          );
        }
      }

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
        },
      });

      return { status: "COMPLETED", sessionId, xpEarned: finalXp, completionQuality };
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

      const access = await requireLearnerAccess(request, reply, db, learnerId);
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

    const sessions = await db
      .select()
      .from(lessonSessions)
      .where(eq(lessonSessions.learnerId, learnerId))
      .orderBy(desc(lessonSessions.startedAt))
      .limit(20);
    return sessions;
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
        curriculumProvenance:
          (row.curriculumProvenance as Record<string, unknown> | null) ?? null,
        stagePlan: { beats },
        beatProgress: (sessionData.beatProgress as Record<string, unknown> | undefined) ?? null,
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
        .where(and(eq(learningPaths.learnerId, learnerId), eq(learningPaths.subject, subject)));

      if (!path) {
        const [newPath] = await db
          .insert(learningPaths)
          .values({
            tenantId: access.tenantId,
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

      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;

      // Sprint C-12 (ADR 0042) — explicit teach gate. No learning path is
      // initialised for a child whose brain profile is not approved/amended,
      // regardless of caller (internal-token included). This is the services
      // half of the cross-stack teach gate proven by the integration test.
      const approved = await ensureBrainApprovedForTeaching(db, reply, learnerId);
      if (!approved) return;
      // AIVO-P1-11: the path records which approved revision opened the gate.
      const brainIdentity = approved;

      const [existing] = await db
        .select()
        .from(learningPaths)
        .where(and(eq(learningPaths.learnerId, learnerId), eq(learningPaths.subject, subject)));

      if (existing) {
        return { status: "already_exists", path: existing };
      }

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
            .where(eq(learningPaths.id, newPath.id))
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

      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;

      const [path] = await db
        .select()
        .from(learningPaths)
        .where(and(eq(learningPaths.learnerId, learnerId), eq(learningPaths.subject, subject)));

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
        .where(eq(learningPaths.id, path.id))
        .returning();

      return { status: "refreshed", path: updated, topicCount: topicNames.length };
    },
  );

  app.post(
    "/api/learning/path/:learnerId/:subject/advance",
    { schema: advanceLearningPathSchema },
    async (request, reply) => {
      const { learnerId, subject } = request.params as any;

      const access = await requireLearnerAccess(request, reply, db, learnerId);
      if (!access) return;

      const [path] = await db
        .select()
        .from(learningPaths)
        .where(and(eq(learningPaths.learnerId, learnerId), eq(learningPaths.subject, subject)));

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
      const threshold = MASTERY_THRESHOLDS[functioningLevel] ?? MASTERY_THRESHOLDS.STANDARD;

      const gradebook = await db
        .select()
        .from(gradebookEntries)
        .where(
          and(eq(gradebookEntries.learnerId, learnerId), eq(gradebookEntries.skill, currentTopic)),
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
        .where(eq(learningPaths.id, path.id));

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
                .where(eq(learningPaths.id, path.id));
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
    const access = await requireLearnerAccess(request, reply, db, body.learnerId);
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
        request.log.warn(
          { event: "usage.heartbeat_failed", sessionId: body.sessionId, err: String(err) },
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
    try {
      const recentRes = await fetch(
        `${PROBLEM_SESSION_SVC_URL}/api/problem-sessions/learner/${encodeURIComponent(
          body.learnerId,
        )}/recent?limit=5`,
      );
      if (!recentRes.ok) return finish();
      const { sessions = [] } = (await recentRes.json()) as {
        sessions: Array<{ id: string; sourceSessionId?: string; status: string }>;
      };
      // Prefer the session whose sourceSessionId matches the lesson session;
      // fall back to the most recent active session.
      const match =
        sessions.find((s) => body.sessionId && s.sourceSessionId === body.sessionId) ??
        sessions.find((s) => s.status === "active");
      if (!match) return finish();
      await fetch(
        `${PROBLEM_SESSION_SVC_URL}/api/problem-sessions/${encodeURIComponent(match.id)}/events`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            eventType: body.eventType,
            payload: body.payload ?? {},
          }),
        },
      );
      return finish();
    } catch {
      // Telemetry is best-effort.
      return finish();
    }
  });
}

const MASTERY_THRESHOLDS: Record<string, number> = {
  STANDARD: 0.7,
  SUPPORTED: 0.6,
  LOW_VERBAL: 0.5,
  NON_VERBAL: 0.4,
  PRE_SYMBOLIC: 0.3,
};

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
