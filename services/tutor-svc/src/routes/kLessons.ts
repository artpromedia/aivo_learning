/**
 * Kindergarten lesson sessions (contracts K2 + K5 and the internal progress
 * feed consumed by K4; docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md).
 *
 *   GET  /api/tutor/k-lessons/eligibility?learnerId=&tutorKey=       — the stage page's switch
 *   POST /api/tutor/k-lessons/open                                    — open a `k_lesson` session + plan, serve the steps
 *   GET  /api/tutor/k-lessons/:sessionId/steps                        — resume (same projection)
 *   POST /api/tutor/k-lessons/:sessionId/steps/:stepId/answer         — server-scored answer, routed next step
 *   PUT  /api/tutor/k-lessons/:sessionId/steps/:stepId/draft          — save the step's unsubmitted work (never scored)
 *   POST /api/tutor/k-lessons/:sessionId/steps/:stepId/draft/withdraw — take the saved draft back
 *   POST /api/tutor/k-lessons/:sessionId/steps/:stepId/skip           — unanswered, never incorrect
 *   POST /api/tutor/k-lessons/:sessionId/complete                     — outcome record (shared PF06 boundary) + close
 *   GET  /api/tutor/k-lessons/:sessionId/receipt                      — outcomes + outbox delivery state
 *   POST /api/tutor/k-lessons/:sessionId/steps/:stepId/photo          — R15: store a kindergarten photo (consent-gated, unscored)
 *   GET  /api/tutor/k-lessons/learners/:learnerId/try-at-home         — K5 (adults)
 *   POST /api/tutor/k-lessons/learners/:learnerId/try-at-home/ack     — K5 (adults, idempotent upsert)
 *   GET  /api/tutor/internal/k-lessons/progress?tenantId=&learnerId=  — service token only (K4)
 *   (adult artifact review, photo list / delete and the signed media read: routes/kArtifacts.ts)
 *
 * A K lesson is deterministic authored content: the open route reuses the
 * agent open's canonical context / level resolution and the real planner on
 * the real resolver, but never the agentic flag or the eval scorecard. The
 * answer key is read exactly once, server-side (`scoreKAnswer`); the
 * projection the learner receives carries no `correct`, `value` or
 * `expectedAnswer`. Nothing here moves mastery: the completion writes the
 * session's outcome record through the same boundary as `POST …/outcome`,
 * and a summative answer is handed to learning-svc's adult rubric review.
 *
 * The answer body is `k-lesson/1`. The original shape (`choiceId`,
 * `placements`, `touchTrace`) is accepted unchanged. A body that names a
 * `responseMode` is the extended shape (`@aivo/lesson-shell`
 * `k-lesson-work.ts`, runtime in lib/k-learner-work.ts): ink, voice or photo
 * work by authorized learner-work/v1 artifact reference, an adult
 * observation, a deferral or an access failure, bound to one attempt key.
 * None of those is scored and none is evidence: the row is stored with no
 * verdict and the receipt says what it is.
 */
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  learners,
  lookupGoverningProfile,
  resolveLearnerAccess,
  tutorKArtifactReviews,
  tutorKPhotos,
  teacherLessonAssignments,
  tutorKStepAnswers,
  tutorKTryAtHomeAcks,
  tutorLearningPlans,
  tutorSessions,
} from "@aivo/db";
import type { ContentPack } from "@aivo/content-pack";
import { getSeededPack } from "@aivo/content-pack";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import type { TutorLearningPlanV2 } from "@aivo/aivo-intelligence-contracts";
import { supportKeyForToken } from "@aivo/pedagogy";
import { refusalForLookup } from "../lib/instructional-context.js";
import {
  canonicalSubjectForTutor,
  negotiateFunctioningLevelDetailed,
  resolveCanonicalTeachingContext,
  selectPlanningBand,
} from "../lib/canonical-context.js";
import { fetchBrainContextDetailed as fetchBrainContextDetailedShared, brainIdentityFrom, type BrainContextFetch } from "../lib/brain.js";
import { getTutorDefinition } from "../modes/registry.js";
import { initialAgentState } from "../agent/orchestrator.js";
import { gateClientGradeOverrides, resolveDeliveryLevel, type DeliveryLevelSource } from "../lib/learnerContext.js";
import { resolveMemoryConsent } from "../lib/personalizationConsent.js";
import {
  composeAndPersistPlanForSession,
  loadLatestPlanRow,
  recordSessionOutcome,
  resolvePinnedContentPackWithCms,
} from "./learningPlan.js";
import { graphsForDefinition, PlannerError } from "../agent/planner.js";
import { AdaptiveStateError } from "../agent/adaptive-state.js";
import { resolveTenantIdForLearner } from "../lib/tenant.js";
import { emitTutorAudit } from "../lib/audit.js";
import { loadAuthorizedLearner } from "../lib/scope.js";
import { checkLearnerSessionAccess, sessionDenialPayload } from "../lib/entitlements.js";
import { readKLessonShellGate, type KLessonShellGate } from "../lib/k-lesson-shell-gates.js";
import { isTutorKey } from "@aivo/billing-entitlements";
import { TUTOR_SKU_TO_KEY } from "./chat.js";
import type { SegmentObservationInput } from "../agent/outcome-updater.js";
import {
  isKFunctioningLevel,
  nextStepAfter,
  projectKSteps,
  responseDigestOf,
  resultFor,
  scoreKAnswer,
  titleSettingPart,
  type KAnswerBody,
  type KFunctioningLevel,
  type KInteraction,
  type KProjection,
  type KServedStep,
  type KStep,
  type KStoredResult,
} from "../lib/k-lesson-steps.js";
import { buildKSummativeReviewPayload, enqueueKSummativeReview, packSubjectKey } from "../lib/k-summative-intake.js";
import { tutorOutboxDeliveryFreshness, type TutorOutboxDeliveryFreshness } from "../lib/outbox-drain.js";
import { tutorRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  kAnswerWorkSchema,
  kDispositionOf,
  kDraftWorkSchema,
  kLearnerWorkValue,
  type KAnswerWork,
  type KDraftWork,
  type KResponseMode,
  type LearnerWorkCaptureMode,
} from "@aivo/lesson-shell/client";
import {
  authorizeKArtifactRef,
  decideKDraftSave,
  draftView,
  httpKSpeechEvalClient,
  kAttemptReceipt,
  kDraftReceipt,
  kLinkTo,
  kPriorMisses,
  kReceiptOfRow,
  kRowIsUnscored,
  kStoredWorkOf,
  kWorkDigest,
  kWorkLedgerOf,
  kWorkLogFields,
  withKWorkLedger,
  type KSavedWork,
  type KSpeechEvalClient,
  type KStoredWork,
  type KWorkContext,
  type KWorkRefusal,
} from "../lib/k-learner-work.js";
import { kPhotoStorageKey, scratchPadKArtifactStore, type KArtifactStore } from "../lib/k-artifact-storage.js";
import {
  K_PHOTO_CONTENT_TYPES,
  declaredKPhotoType,
  kPhotoExpiry,
  kPhotoMaxBytes,
  kPhotoRetentionDays,
  prepareKPhoto,
  resolveKPhotoConsent,
  type KPhotoConsentDecision,
} from "../lib/k-photo.js";
import { registerKArtifactRoutes } from "./kArtifacts.js";

export const K_LESSON_CONTRACT = "k-lesson/1" as const;
export const K_LESSON_SESSION_TYPE = "k_lesson" as const;
const K_BAND = "K";
const TOUCH_TRACE_MAX = 200;
const PLACEMENTS_MAX = 64;

/** ContentPack ResponseMode → contract TutorResponseMethod (mirrors planner RESPONSE_MODE_MAP). */
const RESPONSE_MODE_METHOD: Record<string, string> = {
  verbal: "verbal",
  single_word: "single_word",
  text: "text",
  selection: "selection",
  pointing: "pointing",
  aac_symbol: "aac_symbol",
  eye_gaze: "eye_gaze",
  switch_scan: "switch_scan",
  gesture: "gesture",
  manipulation: "manipulation",
  drawing: "drawing",
};

export interface KLessonRouteDeps {
  /** Brain profile fetch (injected by tests; the production default calls brain-svc). */
  fetchBrainContext?: (learnerId: string) => Promise<BrainContextFetch>;
  /**
   * O3: the lesson shell's gates for this K lesson (injected by tests; the
   * production default reads the baseline row and learning-svc's lesson-shell
   * readiness check, lib/k-lesson-shell-gates.ts).
   */
  lessonShellGate?: (input: { tenantId: string; learnerId: string; tutorKey: string }) => Promise<KLessonShellGate>;
  /**
   * C13: the read a voice artifact reference is verified with (injected by
   * tests; the production default calls speech-eval-svc's internal attempt
   * lookup, lib/k-learner-work.ts).
   */
  speechEvalClient?: KSpeechEvalClient;
  /**
   * R15 / R6: the private store kindergarten photos are written to and
   * artifacts are read from (injected by tests; the production default is
   * the scratch pad's store, lib/k-artifact-storage.ts).
   */
  kArtifactStore?: KArtifactStore;
}

interface KOutcome {
  stepId: string;
  phase: string;
  result: KStoredResult;
  supported: boolean;
}

type AnswerRow = typeof tutorKStepAnswers.$inferSelect;

function isLearnerCaller(request: FastifyRequest): boolean {
  return (request as { auth?: { role?: string } }).auth?.role === "LEARNER";
}

function isServiceCaller(request: FastifyRequest): boolean {
  return (request as { auth?: { role?: string } }).auth?.role === "service";
}

function plannerRefusal(err: unknown, reply: FastifyReply) {
  if (err instanceof PlannerError) {
    const status = err.code === "band_not_authored" || err.code === "band_not_declared" ? 409 : 422;
    return reply.code(status).send({ error: err.message, code: err.code });
  }
  if (err instanceof AdaptiveStateError) {
    return reply.code(422).send({ error: err.message, code: "adaptive_state_invalid" });
  }
  throw err;
}

/* ----------------------------- loaders ------------------------------ */

async function loadKSession(db: any, sessionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  const [session] = await db
    .select()
    .from(tutorSessions)
    .where(and(eq(tutorSessions.id, sessionId), eq(tutorSessions.sessionType, K_LESSON_SESSION_TYPE)));
  return session ?? null;
}

interface LoadedKLesson {
  session: any;
  plan: TutorLearningPlanV2;
  pack: ContentPack;
  level: KFunctioningLevel;
  projection: KProjection;
}

const NON_EVIDENCE_INTERACTIONS = new Set(["draw", "narration"]);
const ASSIGNMENT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type TeacherAssignmentResolution =
  | { ok: true; assignmentId: string; assignmentVersion: number; skillIds: string[] }
  | { ok: false; status: 404 | 409; code: string; body: Record<string, unknown> };

/**
 * G-K1: resolve a learner's `assignmentId` (+ optional `assignmentVersion`)
 * server-side from `teacher_lesson_assignments`, mirroring
 * `learning-svc/src/services/assignment-entry.ts` and `lesson-run-objective.ts`.
 * A client-supplied skill list is never consulted.
 */
async function resolveTeacherAssignmentObjective(
  db: any,
  scope: { tenantId: string; learnerId: string; assignmentId: string; assignmentVersion?: number },
  def: TutorDefinition,
): Promise<TeacherAssignmentResolution> {
  if (!ASSIGNMENT_UUID_RE.test(scope.assignmentId)) {
    return {
      ok: false,
      status: 404,
      code: "assignment_not_found",
      body: { error: "Teacher assignment not found", code: "assignment_not_found" },
    };
  }
  const [assignment] = (await db
    .select()
    .from(teacherLessonAssignments)
    .where(and(eq(teacherLessonAssignments.id, scope.assignmentId), eq(teacherLessonAssignments.tenantId, scope.tenantId)))
    .limit(1)) as Array<typeof teacherLessonAssignments.$inferSelect>;
  if (!assignment) {
    return {
      ok: false,
      status: 404,
      code: "assignment_not_found",
      body: { error: "Teacher assignment not found", code: "assignment_not_found" },
    };
  }
  const cohort = Array.isArray(assignment.learnerIds) ? (assignment.learnerIds as string[]) : [];
  if (!cohort.includes(scope.learnerId)) {
    return {
      ok: false,
      status: 404,
      code: "not_in_cohort",
      body: { error: "Learner is not in the assignment cohort", code: "not_in_cohort" },
    };
  }
  if (assignment.status === "withdrawn") {
    return {
      ok: false,
      status: 409,
      code: "assignment_withdrawn",
      body: { error: "Teacher assignment has been withdrawn", code: "assignment_withdrawn" },
    };
  }
  if (assignment.status !== "active") {
    return {
      ok: false,
      status: 404,
      code: "assignment_not_found",
      body: { error: "Teacher assignment is not active", code: "assignment_not_found" },
    };
  }
  if (typeof scope.assignmentVersion === "number" && scope.assignmentVersion !== assignment.version) {
    return {
      ok: false,
      status: 409,
      code: "assignment_changed",
      body: {
        error: "Teacher assignment version changed",
        code: "assignment_changed",
        currentVersion: assignment.version,
      },
    };
  }
  const snap = (assignment.objectiveSnapshot ?? null) as Record<string, unknown> | null;
  const rawIds = Array.isArray(snap?.skillIds)
    ? snap.skillIds
    : typeof snap?.skillId === "string"
      ? [snap.skillId]
      : typeof snap?.graphSkillId === "string"
        ? [snap.graphSkillId]
        : [];
  const candidates = [
    ...new Set(rawIds.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 200)),
  ].slice(0, 4);
  if (candidates.length === 0) {
    return {
      ok: false,
      status: 409,
      code: "objective_unmapped",
      body: {
        error: "Teacher assignment has no mapped objective skill ids",
        code: "objective_unmapped",
        reason: "no_target_skill",
      },
    };
  }
  const known = new Set(graphsForDefinition(def).flatMap((g) => g.skills.map((sk) => sk.id)));
  const unknown = candidates.filter((id) => !known.has(id));
  if (unknown.length > 0) {
    return {
      ok: false,
      status: 409,
      code: "objective_unmapped",
      body: {
        error: `the assigned objective is outside ${def.id}'s skill graphs (${unknown.join(", ")})`,
        code: "objective_unmapped",
        reason: "skill_not_in_tutor_graphs",
        skillIds: unknown,
      },
    };
  }
  return {
    ok: true,
    assignmentId: assignment.id,
    assignmentVersion: assignment.version,
    skillIds: candidates,
  };
}

/**
 * The plan, its pinned pack and the step projection for a session. `null`
 * when no plan is bound (the open refused) or the pinned content is gone
 * (an explicit recovery, never a substitute pack).
 */
async function loadKLesson(db: any, request: FastifyRequest, session: any): Promise<LoadedKLesson | { error: "no_plan" | "content_unavailable" }> {
  const row = await loadLatestPlanRow(db, session.id);
  if (!row) return { error: "no_plan" };
  const plan = row.document as unknown as TutorLearningPlanV2;
  const pack = await resolvePinnedContentPackWithCms(db, plan.tutorKey, plan.provenance.contentPackRefs[0]);
  if (!pack) return { error: "content_unavailable" };
  const level: KFunctioningLevel = isKFunctioningLevel(session.functioningLevel) ? session.functioningLevel : "STANDARD";
  const projection = projectKSteps(plan, pack, level, session.id);
  if (projection.droppedAssets.length > 0) {
    tutorRouteLog.logger.warn(
      { sessionId: session.id, planId: plan.planId, dropped: projection.droppedAssets },
      "k lesson: assets dropped from the projection (checksum unverified or unknown)",
    );
  }
  return { session, plan, pack, level, projection };
}

async function loadAnswers(db: any, sessionId: string): Promise<AnswerRow[]> {
  return (await db
    .select()
    .from(tutorKStepAnswers)
    .where(eq(tutorKStepAnswers.sessionId, sessionId))
    .orderBy(asc(tutorKStepAnswers.answeredAt), asc(tutorKStepAnswers.attemptNo))) as AnswerRow[];
}

/** The answer rows of this session an adult has reviewed (R15), for the receipts' `review: "reviewed"`. */
async function loadReviewedAnswerIds(db: any, sessionId: string): Promise<ReadonlySet<string>> {
  const rows = (await db
    .select({ answerId: tutorKArtifactReviews.answerId })
    .from(tutorKArtifactReviews)
    .where(eq(tutorKArtifactReviews.sessionId, sessionId))) as Array<{ answerId: string }>;
  return new Set(rows.map((r) => r.answerId));
}

function outcomesOf(rows: AnswerRow[]): KOutcome[] {
  return rows
    .filter((r) => r.result !== "skipped" && !NON_EVIDENCE_INTERACTIONS.has(r.interaction) && !kRowIsUnscored(r))
    .map((r) => ({ stepId: r.stepId, phase: r.phase, result: r.result as KStoredResult, supported: r.supported }));
}

function stepsResponse(loaded: LoadedKLesson, extra: Record<string, unknown> = {}) {
  const { session, plan, projection, level } = loaded;
  const def = getTutorDefinition(plan.tutorKey);
  const skillId = plan.objective.skillIds[0] ?? projection.sequence[0]?.skillId ?? "";
  const skillTitle = plan.objective.statement ?? skillId;
  const steps: KStep[] = projection.steps.map((s) => s.step);
  return {
    contract: K_LESSON_CONTRACT,
    sessionId: session.id,
    planId: plan.planId,
    planVersion: plan.planVersion,
    tutorKey: plan.tutorKey,
    tutorName: def?.persona.name ?? session.tutorName,
    functioningLevel: level,
    planningBand: K_BAND,
    skill: { skillId, title: skillTitle },
    firstStepId: projection.sequence[0]?.step.stepId ?? null,
    steps,
    ...extra,
  };
}

const K_SUPPORTS = ["extra_time", "large_text", "aac", "switch_scan"] as const;
const K_SUPPORT_SET_SCHEMA = { type: "array", items: { type: "string", enum: K_SUPPORTS }, uniqueItems: true, maxItems: K_SUPPORTS.length };
function kSupportProfile(required: readonly string[]) {
  const supports = new Set<string>();
  const unimplemented = new Set<string>();
  for (const label of required) {
    const key = supportKeyForToken(label);
    if (key === "extended_time") supports.add("extra_time");
    else if (key === "switch_access") supports.add("switch_scan");
    else if (key === "large_text" || key === "aac") supports.add(key);
    else unimplemented.add(key ?? label);
  }
  return { required: [...supports], unavailableRequiredCount: unimplemented.size };
}

/* --------------------------- body parsing ---------------------------- */

type ParsedStepBody<W> =
  | { ok: true; taskId: string; taskVersion: number; body: KAnswerBody; work: W | null }
  | { ok: false; error: string; issues?: Array<{ path: string; message: string }> };

/** The keys the extended body adds (`k-lesson-work.ts`). */
const K_WORK_KEYS = ["responseMode", "attemptKey", "artifactRef", "interpretation", "symbolIds", "observation", "captureDenied", "baseRevision"] as const;
const K_BODY_KEYS: ReadonlySet<string> = new Set(["stepId", "taskId", "taskVersion", "choiceId", "placements", "touchTrace", ...K_WORK_KEYS]);

/**
 * The step body: the original fields, and the extended fields when the body
 * names any of them. The original shape is parsed exactly as before. An
 * extended body is strict: a key outside the contract is refused, so raw
 * strokes, an SVG, audio or an image never ride along unnoticed.
 */
function parseStepBody<W>(
  raw: unknown,
  schema: { safeParse(input: unknown): { success: true; data: W } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } } },
): ParsedStepBody<W> {
  const b = (raw ?? {}) as Record<string, unknown>;
  const taskId = typeof b.taskId === "string" ? b.taskId : "";
  const taskVersion = typeof b.taskVersion === "number" && Number.isInteger(b.taskVersion) ? b.taskVersion : NaN;
  if (!taskId || Number.isNaN(taskVersion)) return { ok: false, error: "taskId and taskVersion are required" };
  const body: KAnswerBody = {};
  if (b.choiceId !== undefined && b.choiceId !== null) {
    if (typeof b.choiceId !== "string" || b.choiceId.length > 120) return { ok: false, error: "choiceId must be a short string" };
    body.choiceId = b.choiceId;
  }
  if (b.placements !== undefined && b.placements !== null) {
    if (typeof b.placements !== "object" || Array.isArray(b.placements)) return { ok: false, error: "placements must be an object" };
    const entries = Object.entries(b.placements as Record<string, unknown>);
    if (entries.length > PLACEMENTS_MAX) return { ok: false, error: `placements carries more than ${PLACEMENTS_MAX} entries` };
    const placements: Record<string, string> = {};
    for (const [k, v] of entries) {
      if (typeof v !== "string" || k.length > 120 || v.length > 120) return { ok: false, error: "placements must map item ids to bin ids" };
      placements[k] = v;
    }
    body.placements = placements;
  }
  if (b.touchTrace !== undefined && b.touchTrace !== null) {
    if (!Array.isArray(b.touchTrace)) return { ok: false, error: "touchTrace must be an array" };
    if (b.touchTrace.length > TOUCH_TRACE_MAX) return { ok: false, error: `touchTrace carries more than ${TOUCH_TRACE_MAX} entries` };
    const trace: Array<{ targetId: string; at: number }> = [];
    for (const t of b.touchTrace as unknown[]) {
      const e = t as { targetId?: unknown; at?: unknown };
      if (!e || typeof e.targetId !== "string" || e.targetId.length > 120 || typeof e.at !== "number" || !Number.isFinite(e.at)) {
        return { ok: false, error: "touchTrace entries must be { targetId, at }" };
      }
      trace.push({ targetId: e.targetId, at: Math.max(0, Math.round(e.at)) });
    }
    body.touchTrace = trace;
  }
  const extended: Record<string, unknown> = {};
  for (const key of K_WORK_KEYS) if (b[key] !== undefined) extended[key] = b[key];
  if (Object.keys(extended).length === 0) return { ok: true, taskId, taskVersion, body, work: null };
  const unknownKeys = Object.keys(b).filter((key) => !K_BODY_KEYS.has(key));
  if (unknownKeys.length > 0) {
    return { ok: false, error: "invalid_work", issues: unknownKeys.slice(0, 8).map((key) => ({ path: key.slice(0, 60), message: "not a field of the k-lesson/1 body" })) };
  }
  const parsed = schema.safeParse(extended);
  if (!parsed.success) {
    return { ok: false, error: "invalid_work", issues: parsed.error.issues.slice(0, 8).map((i) => ({ path: i.path.join("."), message: i.message })) };
  }
  return { ok: true, taskId, taskVersion, body, work: parsed.data };
}

const parseAnswerBody = (raw: unknown): ParsedStepBody<KAnswerWork> => parseStepBody<KAnswerWork>(raw, kAnswerWorkSchema);
const parseDraftBody = (raw: unknown): ParsedStepBody<KDraftWork> => parseStepBody<KDraftWork>(raw, kDraftWorkSchema);

/* ---------------------- extended response modes ---------------------- */

/**
 * The response modes each interaction accepts. A choice or a sort is
 * answered as before; a step the service cannot score (`voice`, `draw`) is
 * answered with work by reference, a symbol selection, an adult
 * observation, a deferral or an access failure. Narration asks for no
 * response and takes the original empty body only.
 */
export const K_MODES_BY_INTERACTION: Record<KInteraction, readonly KResponseMode[]> = {
  narration: [],
  multiple_choice: ["choice", "touch", "symbol", "defer"],
  tap: ["choice", "touch", "symbol", "defer"],
  drag_drop: ["placements", "defer"],
  voice: ["voice", "symbol", "observation", "defer", "capture_denied"],
  draw: ["ink", "photo", "symbol", "observation", "defer", "capture_denied"],
};

/** The captures a step can report as unavailable. */
const K_CAPTURES_BY_INTERACTION: Partial<Record<KInteraction, readonly LearnerWorkCaptureMode[]>> = {
  voice: ["voice"],
  draw: ["ink", "photo"],
};

/** Is this mode a response the server scores on this step? */
function isScoredMode(served: KServedStep, mode: KResponseMode): boolean {
  if (mode === "choice" || mode === "touch" || mode === "placements") return true;
  return mode === "symbol" && (served.step.interaction === "multiple_choice" || served.step.interaction === "tap");
}

type KWorkFields = Pick<KAnswerWork, "responseMode" | "artifactRef" | "interpretation" | "symbolIds" | "observation" | "captureDenied">;

/** Does this mode fit this step, and does the body carry the fields the mode needs and no others? */
function workGate(served: KServedStep, body: KAnswerBody, work: KWorkFields, options: { draft: boolean }): KWorkRefusal | null {
  const interaction = served.step.interaction;
  const supportedModes = K_MODES_BY_INTERACTION[interaction] ?? [];
  const unsupported = (): KWorkRefusal => ({
    status: 422,
    body: { error: "work_modality_unsupported", retryable: false, interaction, responseMode: work.responseMode, supportedModes },
  });
  const invalid = (path: string, message: string): KWorkRefusal => ({ status: 400, body: { error: "invalid_work", issues: [{ path, message }] } });
  if (!supportedModes.includes(work.responseMode)) return unsupported();
  if (work.captureDenied && !(K_CAPTURES_BY_INTERACTION[interaction] ?? []).includes(work.captureDenied.mode)) return unsupported();
  if (isScoredMode(served, work.responseMode)) {
    if (work.symbolIds) return invalid("symbolIds", "this step has choices: a symbol selection is a choiceId");
    return null;
  }
  if (body.choiceId !== undefined || body.placements !== undefined || body.touchTrace !== undefined) {
    return invalid(body.choiceId !== undefined ? "choiceId" : body.placements !== undefined ? "placements" : "touchTrace", `not accepted with ${work.responseMode}`);
  }
  if (work.responseMode === "symbol" && !work.symbolIds && !options.draft) return invalid("symbolIds", "symbol needs symbolIds on a step without choices");
  return null;
}

/** The work as it is stored: the body's own fields, and who observed when an adult did. */
function savedWorkOf(body: KAnswerBody, work: KWorkFields, observerRole: string): KSavedWork {
  return {
    responseMode: work.responseMode,
    ...(body.choiceId !== undefined ? { choiceId: body.choiceId } : {}),
    ...(body.placements ? { placements: body.placements } : {}),
    ...(body.touchTrace ? { touchTrace: body.touchTrace } : {}),
    ...(work.symbolIds ? { symbolIds: work.symbolIds } : {}),
    ...(work.artifactRef ? { artifactRef: work.artifactRef, interpretation: work.interpretation ?? { status: "unconfirmed" as const, text: null } } : {}),
    ...(work.observation ? { observation: { level: work.observation.level, observedByRole: observerRole } } : {}),
    ...(work.captureDenied ? { captureDenied: work.captureDenied } : {}),
  };
}

function callerRole(request: FastifyRequest): string {
  const role = (request as { auth?: { role?: unknown } }).auth?.role;
  return typeof role === "string" && role.length > 0 ? role.slice(0, 32) : "unknown";
}

/** A recorded attempt with this key, or a key already used for other work. */
type KAttemptReplay = { kind: "replay"; row: AnswerRow; stored: KStoredWork } | { kind: "key_reused" };

function replayOf(rows: AnswerRow[], stepId: string, attemptKey: string, digest: string): KAttemptReplay | null {
  for (const row of rows) {
    const stored = kStoredWorkOf(row);
    if (!stored || stored.attemptKey !== attemptKey) continue;
    return row.stepId === stepId && row.responseDigest === digest ? { kind: "replay", row, stored } : { kind: "key_reused" };
  }
  return null;
}

/* ------------------------------ writes ------------------------------- */

interface PersistAttemptInput {
  loaded: LoadedKLesson;
  served: KServedStep;
  result: KStoredResult;
  supported: boolean;
  body: KAnswerBody;
  isCorrect: boolean | null;
  correlationId?: string;
}

const isUniqueViolation = (err: unknown): boolean => {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
};

/**
 * The session row, locked for the rest of the transaction. Every K write
 * (an attempt, a skip, a draft) takes it first, so attempt numbers, attempt
 * keys and draft revisions are decided one writer at a time.
 */
async function lockKSession(tx: any, sessionId: string): Promise<{ completedAt: Date | string | null; agentState: unknown } | null> {
  const [row] = await tx
    .select({ completedAt: tutorSessions.completedAt, agentState: tutorSessions.agentState })
    .from(tutorSessions)
    .where(eq(tutorSessions.id, sessionId))
    .for("update");
  return row ?? null;
}

/** The K3 intake row for a scored summative answer, on the answer's transaction. */
async function enqueueSummative(
  tx: any,
  input: { loaded: LoadedKLesson; served: KServedStep; body: KAnswerBody; isCorrect: boolean; answeredAt: Date; attemptNo: number; correlationId?: string },
): Promise<boolean> {
  const { loaded, served } = input;
  const payload = buildKSummativeReviewPayload({
    tenantId: loaded.session.tenantId,
    learnerId: loaded.session.learnerId,
    sessionId: loaded.session.id,
    stepId: served.step.stepId,
    taskVersion: loaded.plan.planVersion,
    pack: loaded.pack,
    activity: served.activity,
    prompt: served.step.prompt,
    response: input.body,
    isCorrect: input.isCorrect,
    answeredAt: input.answeredAt,
    attemptNo: input.attemptNo,
  });
  const enqueued = await enqueueKSummativeReview(tx, payload, input.correlationId);
  return enqueued.enqueued;
}

/**
 * ONE row per attempt (unique on session/step/attempt_no, re-read on a
 * race) and, for a summative, the K3 intake row on the same transaction.
 */
async function persistAttempt(db: any, input: PersistAttemptInput): Promise<{ row: AnswerRow; summativeEnqueued: boolean }> {
  const { loaded, served, body } = input;
  const response = {
    choiceId: body.choiceId ?? null,
    ...(body.placements ? { placements: body.placements } : {}),
    ...(body.touchTrace ? { touchTrace: body.touchTrace } : {}),
  };
  const digest = responseDigestOf(body);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await db.transaction(async (tx: any) => {
        await lockKSession(tx, loaded.session.id);
        const [{ count }] = (await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(tutorKStepAnswers)
          .where(and(eq(tutorKStepAnswers.sessionId, loaded.session.id), eq(tutorKStepAnswers.stepId, served.step.stepId)))) as Array<{ count: number }>;
        const attemptNo = Number(count ?? 0) + 1;
        const [row] = (await tx
          .insert(tutorKStepAnswers)
          .values({
            tenantId: loaded.session.tenantId,
            learnerId: loaded.session.learnerId,
            sessionId: loaded.session.id,
            planId: loaded.plan.planId,
            planVersion: loaded.plan.planVersion,
            stepId: served.step.stepId,
            activityId: served.activity.id,
            contentPackId: loaded.pack.id,
            contentPackVersion: loaded.pack.version,
            skillId: served.skillId,
            phase: served.step.phase,
            interaction: served.step.interaction,
            attemptNo,
            result: input.result,
            supported: input.supported,
            response,
            responseDigest: digest,
          })
          .returning()) as AnswerRow[];
        let summativeEnqueued = false;
        if (served.step.phase === "summative" && input.isCorrect !== null && input.result !== "skipped") {
          summativeEnqueued = await enqueueSummative(tx, {
            loaded,
            served,
            body,
            isCorrect: input.isCorrect,
            answeredAt: new Date(row!.answeredAt),
            attemptNo,
            correlationId: input.correlationId,
          });
        }
        return { row: row!, summativeEnqueued };
      });
    } catch (err) {
      if (isUniqueViolation(err)) continue; // a concurrent attempt took this number
      throw err;
    }
  }
  throw new Error("k lesson: could not allocate an attempt number");
}

interface PersistExtendedInput {
  loaded: LoadedKLesson;
  served: KServedStep;
  ctx: KWorkContext;
  body: KAnswerBody;
  work: KAnswerWork;
  saved: KSavedWork;
  digest: string;
  /** The server verdict of a scored mode; null for every mode the service does not score. */
  isCorrect: boolean | null;
  correlationId?: string;
}

type PersistExtendedResult =
  | { kind: "recorded"; row: AnswerRow; stored: KStoredWork; rows: AnswerRow[]; summativeEnqueued: boolean }
  | KAttemptReplay
  | { kind: "closed" }
  | { kind: "refused"; refusal: KWorkRefusal };

/**
 * One extended attempt, decided under the session row lock:
 *   - the attempt key already names a row: the same work replays it, other
 *     work is `key_reused`. Nothing is written twice;
 *   - `baseRevision`, when given, must be the step's saved draft revision;
 *   - a scored mode is stored with its verdict exactly as the original body
 *     is. Every other mode is stored with `result = 'skipped'` (no verdict)
 *     and `response.work.scored = false`;
 *   - a handed-in response closes the step's draft. A deferral or an access
 *     failure keeps it, so the learner finds the work again on the retry.
 * The receipt is recorded with the row.
 */
async function persistExtendedAttempt(db: any, input: PersistExtendedInput): Promise<PersistExtendedResult> {
  const { loaded, served, ctx, body, work, saved, digest } = input;
  const mode = work.responseMode;
  const scored = input.isCorrect !== null;
  const disposition = kDispositionOf(mode);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await db.transaction(async (tx: any): Promise<PersistExtendedResult> => {
        const locked = await lockKSession(tx, ctx.sessionId);
        if (!locked || locked.completedAt) return { kind: "closed" };
        const rows = await loadAnswers(tx, ctx.sessionId);
        const replay = replayOf(rows, ctx.stepId, work.attemptKey, digest);
        if (replay) return replay;
        const ledger = kWorkLedgerOf(locked.agentState);
        const draft = ledger.drafts[ctx.stepId];
        const stepRows = rows.filter((r) => r.stepId === ctx.stepId).sort((a, b) => a.attemptNo - b.attemptNo);
        const revisedFrom = kLinkTo(stepRows[stepRows.length - 1]);
        if (work.baseRevision !== undefined && work.baseRevision !== (draft?.revision ?? 0)) {
          const reason = work.baseRevision < (draft?.revision ?? 0) ? "newer_revision_saved" : "unknown_base_revision";
          return {
            kind: "refused",
            refusal: {
              status: 409,
              body: {
                error: "draft_conflict",
                retryable: false,
                reasonCode: reason,
                current: draft ? draftView(draft) : null,
                receipt: draft?.work ? kDraftReceipt(ctx, draft, "conflict", reason, revisedFrom) : null,
              },
            },
          };
        }
        const attemptNo = stepRows.reduce((max, r) => Math.max(max, r.attemptNo), 0) + 1;
        const result: KStoredResult = scored ? resultFor(served.step.phase, input.isCorrect === true, served.step.interaction) : "skipped";
        const supported = mode === "observation" ? true : supportedFor(served, rows);
        // An access failure is never a miss and never moves on: the learner stays on the step and answers another way.
        const nextStepId =
          mode === "capture_denied"
            ? ctx.stepId
            : nextStepAfter(loaded.projection, served, result, historyOf([...rows, { stepId: ctx.stepId } as AnswerRow], loaded.projection));
        const now = new Date();
        const receipt = kAttemptReceipt({
          ctx,
          attemptKey: work.attemptKey,
          attemptNo,
          digest,
          draftRevision: work.baseRevision ?? 0,
          revisedFrom,
          responseMode: mode,
          facts: {
            phase: served.step.phase,
            interaction: served.step.interaction,
            result,
            supported,
            priorMisses: kPriorMisses(rows, ctx.stepId),
            disposition,
            keptUnscored: !scored && disposition === "response" && mode !== "observation",
            observation: saved.observation?.level ?? null,
            reviewQueued: scored && served.step.phase === "summative",
          },
          work: saved,
          recordedAt: now,
        });
        const stored: KStoredWork = {
          contractVersion: LEARNER_WORK_CONTRACT_VERSION,
          attemptKey: work.attemptKey,
          responseMode: mode,
          scored,
          draftRevision: work.baseRevision ?? 0,
          value: kLearnerWorkValue(saved),
          observation: saved.observation ?? null,
          wireResult: scored ? result : disposition === "response" ? "recorded" : "skipped",
          nextStepId,
          receipt,
        };
        const [row] = (await tx
          .insert(tutorKStepAnswers)
          .values({
            tenantId: loaded.session.tenantId,
            learnerId: loaded.session.learnerId,
            sessionId: ctx.sessionId,
            planId: loaded.plan.planId,
            planVersion: loaded.plan.planVersion,
            stepId: ctx.stepId,
            activityId: served.activity.id,
            contentPackId: loaded.pack.id,
            contentPackVersion: loaded.pack.version,
            skillId: served.skillId,
            phase: served.step.phase,
            interaction: served.step.interaction,
            attemptNo,
            result,
            supported,
            response: {
              choiceId: body.choiceId ?? null,
              ...(body.placements ? { placements: body.placements } : {}),
              ...(body.touchTrace ? { touchTrace: body.touchTrace } : {}),
              work: stored,
            },
            responseDigest: digest,
            answeredAt: now,
          })
          .returning()) as AnswerRow[];
        let summativeEnqueued = false;
        if (scored && served.step.phase === "summative") {
          summativeEnqueued = await enqueueSummative(tx, {
            loaded,
            served,
            body,
            isCorrect: input.isCorrect === true,
            answeredAt: now,
            attemptNo,
            correlationId: input.correlationId,
          });
        }
        if (disposition === "response" && draft?.work) {
          ledger.drafts[ctx.stepId] = {
            revision: draft.revision,
            savedAt: now.toISOString(),
            taskId: draft.taskId,
            taskVersion: draft.taskVersion,
            closed: { reason: "submitted", at: now.toISOString() },
          };
          await tx.update(tutorSessions).set({ agentState: withKWorkLedger(locked.agentState, ledger) }).where(eq(tutorSessions.id, ctx.sessionId));
        }
        return { kind: "recorded", row: row!, stored, rows: [...rows, row!], summativeEnqueued };
      });
    } catch (err) {
      if (isUniqueViolation(err)) continue; // a concurrent attempt took this number
      throw err;
    }
  }
  throw new Error("k lesson: could not allocate an attempt number");
}

function historyOf(rows: AnswerRow[], projection: KProjection) {
  const servedStepIds = new Set(rows.map((r) => r.stepId));
  const missesByStepId = new Map<string, number>();
  let lastMainStepId: string | null = null;
  for (const r of rows) {
    if (r.result === "incorrect" || r.result === "support") missesByStepId.set(r.stepId, (missesByStepId.get(r.stepId) ?? 0) + 1);
    const served = projection.byId.get(r.stepId);
    if (served && served.order !== null) lastMainStepId = r.stepId;
  }
  return { servedStepIds, lastMainStepId, missesByStepId };
}

/** Supported = guided phase, or a reteach already served for the skill in this session. */
function supportedFor(served: KServedStep, rows: AnswerRow[]): boolean {
  if (served.step.phase === "guided_practice") return true;
  return rows.some((r) => r.skillId === served.skillId && r.phase === "reteach");
}

/* --------------------------- saved work (resume) --------------------------- */

/**
 * The step a resumed session continues at: the server's own routing after
 * the last recorded row (an extended row keeps the step it routed to).
 * Null once the last step was answered; the first step when nothing was.
 */
function resumeStepOf(loaded: LoadedKLesson, rows: AnswerRow[]): string | null {
  const first = loaded.projection.sequence[0]?.step.stepId ?? null;
  const last = rows[rows.length - 1];
  if (!last) return first;
  const stored = kStoredWorkOf(last);
  if (stored) return stored.nextStepId;
  const served = loaded.projection.byId.get(last.stepId);
  if (!served) return first;
  return nextStepAfter(loaded.projection, served, last.result as KStoredResult, historyOf(rows, loaded.projection));
}

/** The latest attempt row of each step. */
function latestByStep(rows: AnswerRow[]): Map<string, AnswerRow> {
  const latest = new Map<string, AnswerRow>();
  for (const row of rows) {
    const seen = latest.get(row.stepId);
    if (!seen || row.attemptNo > seen.attemptNo) latest.set(row.stepId, row);
  }
  return latest;
}

/**
 * The `work` block of the step projection, for an exact resume on any
 * device: where to continue, each step's saved draft with its receipt
 * (`draft`, or `conflict` when it was saved against another task version;
 * a conflicting draft is returned, never applied silently) and the receipt
 * of each step's latest attempt. Read from the session row and the attempt
 * rows; nothing is re-scored.
 */
function workView(loaded: LoadedKLesson, rows: AnswerRow[], reviewed: ReadonlySet<string> = new Set()) {
  const ledger = kWorkLedgerOf(loaded.session.agentState);
  const latest = latestByStep(rows);
  const receipts: Record<string, unknown> = {};
  for (const [stepId, row] of latest) receipts[stepId] = kReceiptOfRow(row, rows, reviewed);
  const drafts: Record<string, unknown> = {};
  for (const [stepId, record] of Object.entries(ledger.drafts)) {
    const served = loaded.projection.byId.get(stepId);
    const stale = !served || record.taskId !== served.activity.id || record.taskVersion !== loaded.plan.planVersion;
    drafts[stepId] = {
      ...draftView(record),
      receipt: record.work
        ? kDraftReceipt({ sessionId: loaded.session.id, stepId }, record, stale ? "conflict" : "draft", stale ? "stale_task_binding" : null, kLinkTo(latest.get(stepId)))
        : null,
    };
  }
  return {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    resumeStepId: resumeStepOf(loaded, rows),
    responseModes: K_MODES_BY_INTERACTION,
    drafts,
    receipts,
  };
}

/** Every attempt's receipt, oldest first (the completion and receipt reads). */
function workReceipts(rows: AnswerRow[], reviewed: ReadonlySet<string> = new Set()) {
  return { contractVersion: LEARNER_WORK_CONTRACT_VERSION, receipts: rows.map((row) => kReceiptOfRow(row, rows, reviewed)) };
}

/* -------------------------- observations (complete) -------------------------- */

function observationsOf(loaded: LoadedKLesson, rows: AnswerRow[]): SegmentObservationInput[] {
  const out: SegmentObservationInput[] = [];
  for (const row of rows) {
    if (row.result === "skipped" || NON_EVIDENCE_INTERACTIONS.has(row.interaction) || kRowIsUnscored(row)) continue;
    const served = loaded.projection.byId.get(row.stepId);
    if (!served) continue;
    const mode = served.responseMode ? RESPONSE_MODE_METHOD[served.responseMode] : undefined;
    out.push({
      segmentId: served.segmentId,
      origin: "deterministic_scorer",
      receiptId: row.id,
      isCorrect: row.result === "correct",
      hintsUsed: row.supported ? 1 : 0,
      scaffoldsUsed: 0,
      ...(mode ? { responseMethod: mode } : {}),
      observationDigest: row.responseDigest,
      observedAt: new Date(row.answeredAt).toISOString(),
      linkage: {
        linkStatus: "verified",
        unverifiedReasons: [],
        activityRef: served.activity.id,
        contentPackRef: { packId: loaded.pack.id, version: loaded.pack.version },
        supportRecord: "server_recorded",
        answerExposed: false,
        receiptKey: `k_step:${row.id}`,
      },
    });
  }
  return out;
}

/* ----------------------- completed K skills (rotation) ---------------------- */

/**
 * K12-7: the skills this learner has COMPLETED a K lesson for with this tutor
 * (skill id → latest completion, epoch ms). A skill counts once a `k_lesson`
 * session whose plan OBJECTIVE was that skill, and which recorded at least
 * one scored (non-skipped) answer on it, was completed. An opened-but-
 * unfinished lesson, one completed without any scored answer, and a single
 * prerequisite-probe answer inside another skill's lesson do not count.
 * Read from tutor-svc's own tables — the answer rows the K4 progress feed
 * reads, and the session's plan. This is exposure bookkeeping for choosing
 * the next lesson; it is not mastery and writes nothing.
 */
export async function loadCompletedKSkills(
  db: any,
  scope: { tenantId: string; learnerId: string; tutorSku: string },
): Promise<Map<string, number>> {
  const sessions = (await db
    .select({ id: tutorSessions.id, completedAt: tutorSessions.completedAt })
    .from(tutorSessions)
    .where(
      and(
        eq(tutorSessions.tenantId, scope.tenantId),
        eq(tutorSessions.learnerId, scope.learnerId),
        eq(tutorSessions.sessionType, K_LESSON_SESSION_TYPE),
        eq(tutorSessions.tutorSku, scope.tutorSku),
        sql`${tutorSessions.completedAt} IS NOT NULL`,
      ),
    )) as Array<{ id: string; completedAt: Date | string | null }>;
  const completedBySession = new Map<string, number>();
  for (const row of sessions) {
    const at = row.completedAt ? new Date(row.completedAt).getTime() : NaN;
    if (Number.isFinite(at)) completedBySession.set(row.id, at);
  }
  const out = new Map<string, number>();
  if (completedBySession.size === 0) return out;
  const plans = (await db
    .select({ sessionId: tutorLearningPlans.sessionId, document: tutorLearningPlans.document })
    .from(tutorLearningPlans)
    .where(inArray(tutorLearningPlans.sessionId, [...completedBySession.keys()]))) as Array<{
    sessionId: string | null;
    document: TutorLearningPlanV2 | null;
  }>;
  const objectiveBySession = new Map<string, Set<string>>();
  for (const plan of plans) {
    if (!plan.sessionId) continue;
    const set = objectiveBySession.get(plan.sessionId) ?? new Set<string>();
    for (const id of plan.document?.objective?.skillIds ?? []) set.add(id);
    objectiveBySession.set(plan.sessionId, set);
  }
  const answers = (await db
    .select({
      sessionId: tutorKStepAnswers.sessionId,
      skillId: tutorKStepAnswers.skillId,
      result: tutorKStepAnswers.result,
      interaction: tutorKStepAnswers.interaction,
      response: tutorKStepAnswers.response,
    })
    .from(tutorKStepAnswers)
    .where(and(eq(tutorKStepAnswers.tenantId, scope.tenantId), eq(tutorKStepAnswers.learnerId, scope.learnerId)))) as Array<{
    sessionId: string;
    skillId: string;
    result: string;
    interaction: string;
    response: unknown;
  }>;
  for (const row of answers) {
    if (row.result === "skipped" || NON_EVIDENCE_INTERACTIONS.has(row.interaction) || kRowIsUnscored(row)) continue;
    const at = completedBySession.get(row.sessionId);
    if (at === undefined || !objectiveBySession.get(row.sessionId)?.has(row.skillId)) continue;
    if ((out.get(row.skillId) ?? -Infinity) < at) out.set(row.skillId, at);
  }
  return out;
}

/* ------------------------------- routes ------------------------------ */

export function registerKLessonRoutes(app: FastifyInstance, db: any, deps: KLessonRouteDeps = {}): void {
  const fetchBrain = deps.fetchBrainContext ?? ((learnerId: string) => fetchBrainContextDetailedShared(learnerId));
  const lessonShellGate = deps.lessonShellGate ?? ((input: { tenantId: string; learnerId: string; tutorKey: string }) => readKLessonShellGate(db, input));
  const speechEvalClient = deps.speechEvalClient ?? httpKSpeechEvalClient();
  const kArtifactStore = deps.kArtifactStore ?? scratchPadKArtifactStore();

  // R15 / R6: a kindergarten photo is posted as the raw image. The parser's
  // cap sits above the configured photo cap so an oversized photo gets the
  // typed 413 `photo_too_large` from the route rather than a parser error.
  if (!app.hasContentTypeParser("image/jpeg")) {
    app.addContentTypeParser(["image/jpeg", "image/png"], { parseAs: "buffer", bodyLimit: kPhotoMaxBytes() + 1024 * 1024 }, (_req, body, done) => done(null, body));
  }
  // R15 owner decision A: the adult review of kept kindergarten artifacts.
  registerKArtifactRoutes(app, db, { store: kArtifactStore, resolvePack: (row) => resolvePackForAnswer(db, row) });

  /**
   * The band resolution the agent open performs (canonical context →
   * planning band), without creating anything. Shared by eligibility and open.
   */
  async function resolveKBand(request: FastifyRequest, reply: FastifyReply, learnerId: string, tutorKey: string, opts: { discoveryGate?: boolean } = {}) {
    const def = getTutorDefinition(tutorKey);
    if (!def) {
      reply.code(404).send({ error: `unknown tutor "${tutorKey}"` });
      return null;
    }
    const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
    if (!authedLearner) return null;
    const tenantId = await resolveTenantIdForLearner(request, db, learnerId);
    if (!tenantId) {
      reply.code(400).send({ error: "Unable to resolve tenantId for learner" });
      return null;
    }
    // Discovery release (open only): no K lesson before discovery is
    // complete. Eligibility is a probe that serves no lesson and stays open.
    if (opts.discoveryGate && (await holdUntilDiscoveryReleased(db, reply, learnerId, tenantId))) return null;
    const governingLookup = await lookupGoverningProfile(db, { tenantId, learnerId });
    const governRefusal = refusalForLookup(governingLookup);
    if (governRefusal) {
      reply.code(governRefusal.status).send(governRefusal.body);
      return null;
    }
    // Server-side entitlement enforcement, as on main's lesson-shell prepare
    // (which the K stage replaces for a K learner) and the agent open: the
    // tutor must be in the learner's EFFECTIVE plan (assignment → tenant
    // subscription → Free) with weekly time left on a metered plan. Service
    // callers are pre-authorized upstream, matching the agent open.
    let access: Awaited<ReturnType<typeof checkLearnerSessionAccess>> = null;
    if (!isServiceCaller(request)) {
      if (!isTutorKey(tutorKey)) {
        reply.code(403).send({ error: `unknown tutor "${tutorKey}"` });
        return null;
      }
      access = await checkLearnerSessionAccess({ db, learnerId, tenantId, tutorKey });
    }
    const brainFetch = await fetchBrain(learnerId);
    const brainContext = (brainFetch.context ?? {}) as Record<string, unknown>;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const trusted = gateClientGradeOverrides(body, isServiceCaller(request));
    const subject = String(def.subjects[0] ?? "math");
    const canonical = await resolveCanonicalTeachingContext(db, {
      tenantId,
      learnerId,
      subject: canonicalSubjectForTutor(tutorKey, def),
      brainFetch: fetchBrain,
      lookup: governingLookup,
      fallbackBrainContext: brainContext,
      enrolledGrade: (authedLearner as { gradeLevel?: string | null }).gradeLevel ?? null,
    });
    const gatedBody: Record<string, unknown> = {
      ...body,
      deliveryLevel: trusted.deliveryLevel ?? undefined,
      gradeBand: trusted.gradeBand ?? undefined,
    };
    const resolved = resolveDeliveryLevel(gatedBody, brainContext, subject);
    const deliveryLevelSource: DeliveryLevelSource =
      trusted.deliveryLevel && resolved.level === trusted.deliveryLevel ? "trusted_service_override" : resolved.source;
    const planningBand = selectPlanningBand({
      trustedOverride: trusted.gradeBand,
      canonical,
      resolvedDeliveryLevel: resolved.level,
    });
    return {
      def,
      authedLearner,
      tenantId,
      brainFetch,
      brainContext,
      canonical,
      trusted,
      deliveryLevel: resolved.level,
      deliveryLevelSource,
      planningBand,
      requiredAccommodations:
        governingLookup.status === "approved" || governingLookup.status === "none_on_file"
          ? [...(governingLookup.requiredAccommodations ?? [])]
          : [],
      isService: isServiceCaller(request),
      access,
    };
  }

  // ── GET /api/tutor/k-lessons/eligibility ─────────────────────────────
  app.get("/api/tutor/k-lessons/eligibility", async (request, reply) => {
    const q = (request.query ?? {}) as Record<string, unknown>;
    const learnerId = typeof q.learnerId === "string" ? q.learnerId : "";
    const tutorKey = typeof q.tutorKey === "string" ? q.tutorKey : "";
    const assignmentId = typeof q.assignmentId === "string" && q.assignmentId.trim() ? q.assignmentId.trim() : undefined;
    const rawVersion =
      typeof q.assignmentVersion === "string" && q.assignmentVersion.trim()
        ? Number(q.assignmentVersion)
        : typeof q.assignmentVersion === "number"
          ? q.assignmentVersion
          : undefined;
    const assignmentVersion = typeof rawVersion === "number" && Number.isInteger(rawVersion) ? rawVersion : undefined;
    if (!learnerId || !tutorKey) return reply.code(400).send({ error: "learnerId and tutorKey required" });
    const resolved = await resolveKBand(request, reply, learnerId, tutorKey);
    if (!resolved) return;
    // A tutor outside the learner's plan is never K-eligible: the stage keeps
    // the lesson shell, which renders its own locked / quota state.
    const entitled = !resolved.access || resolved.access.access.allowed;
    // Main's lesson-shell prepare answers missing_brain (no approved learning
    // brain, or one pending parent approval) before it serves anything; the K
    // stage is only offered once that setup gate is clear, so the shell keeps
    // rendering the setup state otherwise.
    const setupReady = resolved.brainFetch.state === "usable";
    // O3: the lesson shell's own gates (baseline_required) must be clear
    // too. Asked only for a learner the K stage would otherwise be offered
    // to; when they are not clear, or cannot be read, the stage keeps the
    // lesson shell, which states its own gate.
    const kCandidate = entitled && setupReady && resolved.planningBand.band === K_BAND;
    const shellGate = kCandidate
      ? await lessonShellGate({ tenantId: resolved.tenantId, learnerId, tutorKey })
      : null;
    let assignmentGate: string | undefined;
    if (kCandidate && shellGate?.kind === "clear" && assignmentId) {
      const assignmentRes = await resolveTeacherAssignmentObjective(
        db,
        { tenantId: resolved.tenantId, learnerId, assignmentId, assignmentVersion },
        resolved.def,
      );
      if (!assignmentRes.ok) assignmentGate = assignmentRes.code;
    }
    return {
      eligible: kCandidate && shellGate?.kind === "clear" && !assignmentGate,
      ...(shellGate && shellGate.kind !== "clear" ? { lessonShellGate: shellGate.kind } : {}),
      ...(assignmentGate ? { assignmentGate } : {}),
      entitled,
      profileState: resolved.brainFetch.state,
      planningBand: resolved.planningBand.band,
      planningBandSource: resolved.planningBand.source,
    };
  });

  // ── POST /api/tutor/k-lessons/open ───────────────────────────────────
  app.post("/api/tutor/k-lessons/open", async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
    const tutorKey = typeof body.tutorKey === "string" ? body.tutorKey : "";
    if (!learnerId || !tutorKey) return reply.code(400).send({ error: "learnerId and tutorKey required" });
    const resolved = await resolveKBand(request, reply, learnerId, tutorKey, { discoveryGate: true });
    if (!resolved) return;
    const { def, tenantId, brainContext, brainFetch, canonical, planningBand, deliveryLevel, deliveryLevelSource } = resolved;
    if (resolved.access && !resolved.access.access.allowed) {
      return reply.code(403).send(sessionDenialPayload(resolved.access.access));
    }
    // The setup gate main's lesson-shell prepare runs first (missing_brain):
    // no K lesson opens without an approved, readable learning brain.
    if (brainFetch.state !== "usable") {
      return reply.code(409).send({
        error: "the learner's approved learning profile is not available, so no K lesson can be prepared",
        code: "k_setup_required",
        profileState: brainFetch.state,
      });
    }
    if (planningBand.band !== K_BAND) {
      return reply.code(409).send({
        error: "not_k_band",
        planningBand: planningBand.band,
        planningBandSource: planningBand.source,
      });
    }
    // O3: K lessons inherit the lesson shell's gates. The lesson shell's own
    // readiness check decides baseline_required (with its placement-deferral
    // exception); a check that cannot be read refuses, retryably, rather
    // than open a lesson the shell might not serve.
    const shellGate = await lessonShellGate({ tenantId, learnerId, tutorKey });
    if (shellGate.kind === "baseline_required") {
      return reply.code(409).send({
        error: "the learner's Discovery baseline is not complete, so no K lesson can be prepared",
        code: "baseline_required",
      });
    }
    if (shellGate.kind === "unavailable") {
      return reply.code(503).send({
        error: "the lesson shell's readiness check could not be read, so no K lesson can be prepared right now",
        code: "lesson_readiness_unavailable",
        retryable: true,
      });
    }

    const requestedLevel =
      resolved.trusted.functioningLevel ||
      (brainContext as { functioning_level_profile?: { level?: string } }).functioning_level_profile?.level ||
      "STANDARD";
    const negotiation = negotiateFunctioningLevelDetailed(requestedLevel as TutorFunctioningLevel, def, {
      responseModes: canonical.responseModes,
      communicationAccessMode: canonical.communicationAccessMode,
    });
    if (!negotiation.ok || !negotiation.negotiated) {
      if (negotiation.reason === "tutor_declares_no_levels") {
        return reply.code(409).send({ error: `tutor ${def.id} declares no functioning levels` });
      }
      return reply.code(409).send({
        error: `tutor ${def.id} does not support ${negotiation.requested} and no usable non-verbal response method is verified for this learner`,
        code: "functioning_level_unsupported",
        requestedLevel: negotiation.requested,
        nearestSupportedLevel: negotiation.negotiated,
        verifiedResponseMethods: negotiation.usableResponseMethods,
      });
    }
    const negotiated = negotiation.negotiated;
    if (resolved.trusted.gradeBand) (brainContext as Record<string, unknown>).grade_band = resolved.trusted.gradeBand;

    // K12-7 / G-K1: where this lesson's objective comes from.
    //   - SERVICE ASSIGNED: only a service caller may name one (`objectiveSkillIds`),
    //     and only skills in this tutor's own graphs. A learner's or a
    //     parent's body never selects `objectiveSkillIds`: the field is ignored and
    //     recorded as ignored.
    //   - TEACHER ASSIGNED (G-K1): any authorized caller may pass `assignmentId`
    //     (+ optional `assignmentVersion`), which is resolved SERVER-SIDE from
    //     `teacher_lesson_assignments` (membership, active status, version, mapped
    //     objective in this tutor's skill graphs) before anything is created.
    //   - otherwise DERIVED across the exact-K packs, past the skills this
    //     learner already completed a K lesson for (tutor-svc's own answer
    //     rows; the same rows the K4 progress feed reads). Nothing here moves
    //     mastery.
    const requestedObjective = body.objectiveSkillIds;
    let assignedObjective: string[] | null = null;
    let objectiveSource: "service_assigned" | "teacher_assigned" | "derived_k_rotation" = "derived_k_rotation";
    let assignmentMeta: { assignmentId: string; assignmentVersion: number } | null = null;
    const ignoredOverrides = [...resolved.trusted.ignored];
    if (requestedObjective !== undefined) {
      if (!resolved.isService) {
        ignoredOverrides.push("objectiveSkillIds");
      } else {
        const ids = Array.isArray(requestedObjective)
          ? [...new Set(requestedObjective.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 200))].slice(0, 4)
          : [];
        if (ids.length === 0) {
          return reply.code(400).send({ error: "objectiveSkillIds must be a non-empty array of skill ids", code: "objective_invalid" });
        }
        const known = new Set(graphsForDefinition(def).flatMap((g) => g.skills.map((sk) => sk.id)));
        const unknown = ids.filter((id) => !known.has(id));
        if (unknown.length > 0) {
          return reply.code(409).send({
            error: `the assigned objective is outside ${def.id}'s skill graphs (${unknown.join(", ")})`,
            code: "objective_unmapped",
            reason: "skill_not_in_tutor_graphs",
            skillIds: unknown,
          });
        }
        assignedObjective = ids;
        objectiveSource = "service_assigned";
      }
    }
    const assignmentId = typeof body.assignmentId === "string" && body.assignmentId.trim() ? body.assignmentId.trim() : undefined;
    const rawAssignVersion =
      typeof body.assignmentVersion === "number" && Number.isInteger(body.assignmentVersion)
        ? body.assignmentVersion
        : typeof body.assignmentVersion === "string" && body.assignmentVersion.trim() && Number.isInteger(Number(body.assignmentVersion))
          ? Number(body.assignmentVersion)
          : undefined;
    if (!assignedObjective && assignmentId) {
      const assignmentRes = await resolveTeacherAssignmentObjective(
        db,
        { tenantId, learnerId, assignmentId, assignmentVersion: rawAssignVersion },
        def,
      );
      if (!assignmentRes.ok) {
        return reply.code(assignmentRes.status).send(assignmentRes.body);
      }
      assignedObjective = assignmentRes.skillIds;
      objectiveSource = "teacher_assigned";
      assignmentMeta = { assignmentId: assignmentRes.assignmentId, assignmentVersion: assignmentRes.assignmentVersion };
    }
    const tutorSku = TUTOR_KEY_TO_SKU_LOCAL[tutorKey] ?? `AGENT_${tutorKey.toUpperCase()}`;
    const completedAt = assignedObjective ? null : await loadCompletedKSkills(db, { tenantId, learnerId, tutorSku });

    const memoryConsent = await resolveMemoryConsent({ db, tenantId, learnerId });
    const agentState = initialAgentState({
      tutorKey,
      negotiatedLevel: negotiated,
      deliveryLevel,
      lessonRunId: null,
      aiPersonalizationConsent: memoryConsent.allowed,
    });
    const [session] = await db
      .insert(tutorSessions)
      .values({
        tenantId,
        learnerId,
        tutorSku,
        tutorName: def.persona.name,
        sessionType: K_LESSON_SESSION_TYPE,
        functioningLevel: negotiated,
        brainContext,
        ...brainIdentityFrom(brainContext),
        messages: [],
        agentState,
      })
      .returning();

    let composed: Awaited<ReturnType<typeof composeAndPersistPlanForSession>>;
    try {
      composed = await composeAndPersistPlanForSession(db, request, session, {}, {
        planningBand: K_BAND,
        planningBandSource: planningBand.source,
        serverObjective: assignedObjective
          ? { skillIds: assignedObjective, source: objectiveSource === "teacher_assigned" ? "teacher_assigned" : "service_assigned" }
          : null,
        rotation: completedAt ? { completedAt } : null,
      });
    } catch (err) {
      await closeUnplannedSession(session.id);
      return plannerRefusal(err, reply);
    }
    if (composed.outcome === "not_plannable") {
      await closeUnplannedSession(session.id);
      return reply.code(409).send({ error: composed.detail, code: "not_plannable" });
    }
    if (composed.outcome === "content_unavailable") {
      await closeUnplannedSession(session.id);
      return reply.code(409).send({ error: composed.detail, code: "CONTENT_UNAVAILABLE" });
    }
    if (composed.outcome === "objective_unmapped") {
      await closeUnplannedSession(session.id);
      return reply.code(409).send({ error: composed.detail, code: "objective_unmapped", reason: composed.reason });
    }
    const loaded = await loadKLesson(db, request, session);
    if ("error" in loaded) {
      return reply.code(409).send({ error: "the plan's pinned content pack is not available", code: "CONTENT_UNAVAILABLE" });
    }
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_LESSON_OPENED",
      tenantId,
      learnerId,
      sessionId: session.id,
      details: {
        tutorKey,
        planId: loaded.plan.planId,
        planVersion: loaded.plan.planVersion,
        contentPack: `${loaded.pack.id}@${loaded.pack.version}`,
        skillId: loaded.plan.objective.skillIds[0] ?? null,
        functioningLevel: negotiated,
        functioningLevelNegotiation: negotiation.kind,
        profileState: brainFetch.state,
        deliveryLevel,
        deliveryLevelSource,
        planningBand: K_BAND,
        planningBandSource: planningBand.source,
        steps: loaded.projection.sequence.length,
        reteachSteps: loaded.projection.steps.length - loaded.projection.sequence.length,
        objectiveSource,
        ...(assignmentMeta ?? {}),
        ...(ignoredOverrides.length > 0 ? { ignoredClientOverrides: ignoredOverrides } : {}),
      },
    });
    return stepsResponse(loaded, {
      supportProfile: kSupportProfile(resolved.requiredAccommodations),
      work: { ...workView(loaded, []), photoCapture: await photoCaptureView(loaded.session.tenantId, loaded.session.learnerId) },
    });
  });

  async function closeUnplannedSession(sessionId: string): Promise<void> {
    try {
      await db.update(tutorSessions).set({ completedAt: new Date() }).where(eq(tutorSessions.id, sessionId));
    } catch {
      // best-effort: an unplanned session row carries no steps and is never resumable
    }
  }

  /** Session + plan + projection for the learner-facing step routes. */
  async function openLesson(request: FastifyRequest, reply: FastifyReply, sessionId: string, opts: { allowClosed?: boolean } = {}) {
    const session = await loadKSession(db, sessionId);
    if (!session) {
      reply.code(404).send({ error: "K lesson session not found" });
      return null;
    }
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return null;
    // Discovery release for every learner-facing step route (steps, answers,
    // drafts, skips, support evidence, completion and its replay).
    if (await holdUntilDiscoveryReleased(db, reply, session.learnerId, session.tenantId)) return null;
    if (session.completedAt && !opts.allowClosed) {
      reply.code(409).send({ error: "session_closed" });
      return null;
    }
    const loaded = await loadKLesson(db, request, session);
    if ("error" in loaded) {
      reply.code(loaded.error === "no_plan" ? 404 : 409).send({
        error: loaded.error === "no_plan" ? "no learning plan for this session" : "the plan's pinned content pack is not available",
        code: loaded.error === "no_plan" ? "no_plan" : "CONTENT_UNAVAILABLE",
      });
      return null;
    }
    return loaded;
  }

  // ── GET /api/tutor/k-lessons/:sessionId/steps ────────────────────────
  app.get("/api/tutor/k-lessons/:sessionId/steps", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    const lookup = await lookupGoverningProfile(db, { tenantId: loaded.session.tenantId, learnerId: loaded.session.learnerId });
    const refusal = refusalForLookup(lookup);
    if (refusal) return reply.code(refusal.status).send(refusal.body);
    return stepsResponse(loaded, {
      supportProfile: kSupportProfile(
        lookup.status === "approved" || lookup.status === "none_on_file"
          ? [...(lookup.requiredAccommodations ?? [])]
          : [],
      ),
      work: {
        ...workView(loaded, await loadAnswers(db, sessionId), await loadReviewedAnswerIds(db, sessionId)),
        photoCapture: await photoCaptureView(loaded.session.tenantId, loaded.session.learnerId),
      },
    });
  });

  app.post<{
    Params: { sessionId: string; stepId: string };
    Body: { taskVersion: number; requested: string[]; applied: string[]; used: string[]; unavailable: string[]; unresolvedCount: number };
  }>("/api/tutor/k-lessons/:sessionId/steps/:stepId/support-evidence", {
    schema: {
      tags: ["KLessons"],
      operationId: "reportKStepSupportEvidence",
      params: {
        type: "object", required: ["sessionId", "stepId"],
        properties: { sessionId: { type: "string" }, stepId: { type: "string" } },
      },
      body: {
        type: "object", additionalProperties: false,
        required: ["taskVersion", "requested", "applied", "used", "unavailable", "unresolvedCount"],
        properties: {
          taskVersion: { type: "integer", minimum: 1 },
          requested: K_SUPPORT_SET_SCHEMA, applied: K_SUPPORT_SET_SCHEMA, used: K_SUPPORT_SET_SCHEMA, unavailable: K_SUPPORT_SET_SCHEMA,
          unresolvedCount: { type: "integer", minimum: 0 },
        },
      },
      response: { 200: { type: "object", required: ["status"], properties: { status: { const: "recorded" } } } },
    },
  }, async (request, reply) => {
    const { sessionId, stepId } = request.params;
    const { taskVersion, requested, applied, used, unavailable, unresolvedCount } = request.body;
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    if (!loaded.projection.byId.has(stepId)) return reply.code(404).send({ error: "step not found in this lesson" });
    if (taskVersion !== loaded.plan.planVersion) return reply.code(409).send({ error: "SURFACE_TASK_CHANGED" });
    if (requested.some((key) => applied.includes(key) === unavailable.includes(key)) ||
        [...applied, ...unavailable].some((key) => !requested.includes(key)) ||
        used.some((key) => !applied.includes(key))) {
      return reply.code(400).send({ error: "invalid_support_evidence" });
    }
    await emitTutorAudit({
      db, request, eventType: "TUTOR_K_SUPPORT_REPORTED", strict: true,
      tenantId: loaded.session.tenantId, learnerId: loaded.session.learnerId, sessionId,
      details: { stepId, taskVersion, requested, applied, used, unavailable, unresolvedCount, verification: "client_declared" },
    });
    return { status: "recorded" };
  });

  // ── POST /api/tutor/k-lessons/:sessionId/steps/:stepId/answer ────────
  app.post("/api/tutor/k-lessons/:sessionId/steps/:stepId/answer", async (request, reply) => {
    const { sessionId, stepId } = request.params as { sessionId: string; stepId: string };
    const parsed = parseAnswerBody(request.body);
    if (!parsed.ok) return reply.code(400).send({ error: parsed.error, ...(parsed.issues ? { issues: parsed.issues } : {}) });
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    const served = loaded.projection.byId.get(stepId);
    if (!served) return reply.code(404).send({ error: "step not found in this lesson" });
    if (parsed.taskVersion !== loaded.plan.planVersion || parsed.taskId !== served.activity.id) {
      return reply.code(409).send({
        error: "SURFACE_TASK_CHANGED",
        current: { taskId: served.activity.id, taskVersion: loaded.plan.planVersion },
      });
    }
    if (parsed.work) return answerExtended(request, reply, loaded, served, parsed.body, parsed.work);
    const score = scoreKAnswer(served, parsed.body);
    if (!score.ok) {
      return reply.code(score.code === "answer_required" ? 400 : 422).send({ error: score.code, detail: score.detail });
    }
    const rows = await loadAnswers(db, sessionId);
    const result = resultFor(served.step.phase, score.isCorrect, served.step.interaction);
    const supported = supportedFor(served, rows);
    const persisted = await persistAttempt(db, {
      loaded,
      served,
      result,
      supported,
      body: parsed.body,
      isCorrect: served.step.interaction === "draw" ? null : score.isCorrect,
      correlationId: String(request.id ?? ""),
    });
    const nextStepId = nextStepAfter(loaded.projection, served, result, historyOf([...rows, persisted.row], loaded.projection));
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_STEP_ANSWERED",
      tenantId: loaded.session.tenantId,
      learnerId: loaded.session.learnerId,
      sessionId,
      details: {
        stepId,
        activityId: served.activity.id,
        phase: served.step.phase,
        interaction: served.step.interaction,
        attemptNo: persisted.row.attemptNo,
        result,
        supported,
        nextStepId,
        summativeReviewEnqueued: persisted.summativeEnqueued,
      },
    });
    return { result, nextStepId, receipt: kReceiptOfRow(persisted.row, [...rows, persisted.row]) };
  });

  /** The session, step and task version an extended record is bound to. */
  function workContext(loaded: LoadedKLesson, served: KServedStep): KWorkContext {
    return {
      sessionId: loaded.session.id,
      tenantId: loaded.session.tenantId,
      learnerId: loaded.session.learnerId,
      stepId: served.step.stepId,
      taskId: served.activity.id,
      taskVersion: loaded.plan.planVersion,
    };
  }

  /**
   * An adult's observation is recorded for an adult caller only, the rule
   * the K facilitator observation route already applies: a child never
   * reports their own ladder level.
   */
  function observerRefusal(request: FastifyRequest, work: KWorkFields): KWorkRefusal | null {
    if (work.responseMode !== "observation" || !isLearnerCaller(request)) return null;
    return { status: 403, body: { error: "adult_observer_required", retryable: false } };
  }

  /**
   * The extended answer: a response mode, work by artifact reference, an
   * adult observation, a deferral or an access failure, bound to one
   * attempt key. A scored mode is scored exactly as the original body is.
   * Everything else is recorded with no verdict.
   */
  async function answerExtended(request: FastifyRequest, reply: FastifyReply, loaded: LoadedKLesson, served: KServedStep, body: KAnswerBody, work: KAnswerWork) {
    const ctx = workContext(loaded, served);
    const refusal = workGate(served, body, work, { draft: false }) ?? observerRefusal(request, work);
    if (refusal) return reply.code(refusal.status).send(refusal.body);
    let isCorrect: boolean | null = null;
    if (isScoredMode(served, work.responseMode)) {
      const score = scoreKAnswer(served, body);
      if (!score.ok) {
        return reply.code(score.code === "answer_required" ? 400 : 422).send({ error: score.code, detail: score.detail });
      }
      isCorrect = score.isCorrect;
    }
    const saved = savedWorkOf(body, work, callerRole(request));
    const digest = kWorkDigest(saved);
    const reviewedIds = await loadReviewedAnswerIds(db, ctx.sessionId);
    const sendReplay = (replay: KAttemptReplay, rows: AnswerRow[]) => {
      if (replay.kind === "key_reused") return reply.code(409).send({ error: "attempt_key_reused", retryable: false });
      return reply.send({ result: replay.stored.wireResult, nextStepId: replay.stored.nextStepId, receipt: kReceiptOfRow(replay.row, rows, reviewedIds), replayed: true });
    };
    // A retry of a recorded attempt replays it before anything is looked up again.
    const before = await loadAnswers(db, ctx.sessionId);
    const early = replayOf(before, ctx.stepId, work.attemptKey, digest);
    if (early) return sendReplay(early, before);
    if (saved.artifactRef) {
      // An unconfirmed capture is a draft. It is never handed in as the learner's response.
      if (saved.interpretation?.status !== "confirmed") {
        return reply.code(409).send({ error: "work_interpretation_unconfirmed", retryable: false, stepId: ctx.stepId });
      }
      const denied = await authorizeKArtifactRef(db, ctx, saved.artifactRef, { confirmed: true, speechClient: speechEvalClient });
      if (denied) return reply.code(denied.status).send(denied.body);
    }
    const outcome = await persistExtendedAttempt(db, { loaded, served, ctx, body, work, saved, digest, isCorrect, correlationId: String(request.id ?? "") });
    if (outcome.kind === "closed") return reply.code(409).send({ error: "session_closed" });
    if (outcome.kind === "refused") return reply.code(outcome.refusal.status).send(outcome.refusal.body);
    if (outcome.kind !== "recorded") return sendReplay(outcome, await loadAnswers(db, ctx.sessionId));
    const { row, stored } = outcome;
    tutorRouteLog.logger.info(kWorkLogFields(ctx, saved, stored.receipt.work.status), "k lesson: learner work recorded");
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_STEP_ANSWERED",
      tenantId: ctx.tenantId,
      learnerId: ctx.learnerId,
      sessionId: ctx.sessionId,
      details: {
        stepId: ctx.stepId,
        activityId: served.activity.id,
        phase: served.step.phase,
        interaction: served.step.interaction,
        attemptNo: row.attemptNo,
        result: row.result,
        supported: row.supported,
        nextStepId: stored.nextStepId,
        summativeReviewEnqueued: outcome.summativeEnqueued,
        // Modes and statuses only: no artifact id, no digest, no learner content.
        responseMode: stored.responseMode,
        disposition: stored.receipt.disposition,
        workStatus: stored.receipt.work.status,
        countsTowardMastery: stored.receipt.work.countsTowardMastery,
        artifactKind: stored.receipt.artifact?.kind ?? null,
        review: stored.receipt.review,
      },
    });
    return reply.send({ result: stored.wireResult, nextStepId: stored.nextStepId, receipt: stored.receipt, replayed: false });
  }

  // ── PUT /api/tutor/k-lessons/:sessionId/steps/:stepId/draft ──────────
  //
  // Saves the step's unsubmitted work (the latest capture by reference, its
  // confirmation status, a half-made choice) for an exact resume. A draft is
  // never scored, never routes and never counts; its receipt is `draft`.
  app.put("/api/tutor/k-lessons/:sessionId/steps/:stepId/draft", async (request, reply) => {
    const { sessionId, stepId } = request.params as { sessionId: string; stepId: string };
    const parsed = parseDraftBody(request.body);
    if (!parsed.ok) return reply.code(400).send({ error: parsed.error, ...(parsed.issues ? { issues: parsed.issues } : {}) });
    if (!parsed.work) return reply.code(400).send({ error: "invalid_work", issues: [{ path: "responseMode", message: "responseMode and baseRevision are required" }] });
    const work = parsed.work;
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    const served = loaded.projection.byId.get(stepId);
    if (!served) return reply.code(404).send({ error: "step not found in this lesson" });
    if (parsed.taskVersion !== loaded.plan.planVersion || parsed.taskId !== served.activity.id) {
      return reply.code(409).send({
        error: "SURFACE_TASK_CHANGED",
        current: { taskId: served.activity.id, taskVersion: loaded.plan.planVersion },
      });
    }
    const ctx = workContext(loaded, served);
    const refusal = workGate(served, parsed.body, work, { draft: true }) ?? observerRefusal(request, work);
    if (refusal) return reply.code(refusal.status).send(refusal.body);
    const saved = savedWorkOf(parsed.body, work, callerRole(request));
    if (saved.artifactRef) {
      const denied = await authorizeKArtifactRef(db, ctx, saved.artifactRef, { confirmed: saved.interpretation?.status === "confirmed", speechClient: speechEvalClient });
      if (denied) return reply.code(denied.status).send(denied.body);
    }
    const result = await saveDraft(ctx, work.baseRevision, saved);
    if (result === "closed") return reply.code(409).send({ error: "session_closed" });
    if (result.record) tutorRouteLog.logger.info({ ...kWorkLogFields(ctx, saved, "draft"), revision: result.record.revision }, "k lesson: draft saved");
    return reply.code(result.status).send(result.body);
  });

  // ── POST /api/tutor/k-lessons/:sessionId/steps/:stepId/draft/withdraw ─
  //
  // The learner takes the saved draft back. The record keeps its revision
  // and nothing else; attempts already handed in are untouched.
  app.post("/api/tutor/k-lessons/:sessionId/steps/:stepId/draft/withdraw", async (request, reply) => {
    const { sessionId, stepId } = request.params as { sessionId: string; stepId: string };
    const b = (request.body ?? {}) as Record<string, unknown>;
    const baseRevision = typeof b.baseRevision === "number" && Number.isInteger(b.baseRevision) && b.baseRevision >= 0 ? b.baseRevision : null;
    if (typeof b.taskId !== "string" || typeof b.taskVersion !== "number" || baseRevision === null) {
      return reply.code(400).send({ error: "taskId, taskVersion and baseRevision are required" });
    }
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    const served = loaded.projection.byId.get(stepId);
    if (!served) return reply.code(404).send({ error: "step not found in this lesson" });
    if (b.taskVersion !== loaded.plan.planVersion || b.taskId !== served.activity.id) {
      return reply.code(409).send({
        error: "SURFACE_TASK_CHANGED",
        current: { taskId: served.activity.id, taskVersion: loaded.plan.planVersion },
      });
    }
    const ctx = workContext(loaded, served);
    const result = await saveDraft(ctx, baseRevision, null);
    if (result === "closed") return reply.code(409).send({ error: "session_closed" });
    if (result.record) tutorRouteLog.logger.info({ sessionId: ctx.sessionId, stepId: ctx.stepId, revision: result.record.revision }, "k lesson: draft withdrawn");
    return reply.code(result.status).send(result.status === 200 ? { ...result.body, withdrawn: true } : result.body);
  });

  /** One draft save (or a withdrawal, `work: null`) under the session row lock. */
  async function saveDraft(ctx: KWorkContext, baseRevision: number, work: KSavedWork | null) {
    return db.transaction(async (tx: any) => {
      const locked = await lockKSession(tx, ctx.sessionId);
      if (!locked || locked.completedAt) return "closed" as const;
      const ledger = kWorkLedgerOf(locked.agentState);
      const rows = await loadAnswers(tx, ctx.sessionId);
      const result = decideKDraftSave(ctx, {
        stored: ledger.drafts[ctx.stepId],
        baseRevision,
        work,
        revisedFrom: kLinkTo(latestByStep(rows).get(ctx.stepId)),
        now: new Date(),
      });
      if (result.record) {
        ledger.drafts[ctx.stepId] = result.record;
        await tx.update(tutorSessions).set({ agentState: withKWorkLedger(locked.agentState, ledger) }).where(eq(tutorSessions.id, ctx.sessionId));
      }
      return result;
    });
  }

  // ── POST /api/tutor/k-lessons/:sessionId/steps/:stepId/photo ─────────
  //
  // R15 / R6 owner decision B: a kindergarten photo of paper work, on a step
  // that accepts `photo`. The raw image is the body (Content-Type image/jpeg
  // or image/png). In order: the session's own learner (or a guardian or an
  // assigned teacher or therapist holding the device), the discovery hold,
  // an open session, a step that accepts photo, the guardian's
  // `k_photo_capture` consent, then the size and type caps. Metadata is
  // stripped, the bytes go to the scratch pad's private store, and the reply
  // is the artifactRef the learner saves as a draft or hands in. Nothing is
  // scored and the photo is never sent to a model or a third party.
  app.post("/api/tutor/k-lessons/:sessionId/steps/:stepId/photo", {
    schema: {
      tags: ["KLessons"],
      operationId: "captureKLessonPhoto",
      summary: "Store a kindergarten photo of paper work (raw image/jpeg or image/png body; guardian k_photo_capture consent required)",
    },
  }, async (request, reply) => {
    const { sessionId, stepId } = request.params as { sessionId: string; stepId: string };
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    const capturer = await photoCapturer(request, loaded.session.learnerId);
    if (!capturer) return reply.code(403).send({ error: "Forbidden", code: "photo_capture_not_permitted" });
    const served = loaded.projection.byId.get(stepId);
    if (!served) return reply.code(404).send({ error: "step not found in this lesson" });
    const supportedModes = K_MODES_BY_INTERACTION[served.step.interaction] ?? [];
    if (!supportedModes.includes("photo")) {
      return reply.code(422).send({ error: "work_modality_unsupported", retryable: false, interaction: served.step.interaction, responseMode: "photo", supportedModes });
    }
    const tenantId = loaded.session.tenantId as string;
    const learnerId = loaded.session.learnerId as string;
    let consent: KPhotoConsentDecision;
    try {
      consent = await resolveKPhotoConsent(db, { tenantId, subjects: [learnerId, capturer.learnerUserId] });
    } catch {
      return reply.code(503).send({ error: "photo_consent_unavailable", retryable: true });
    }
    if (!consent.granted) {
      // The client shows the step's other options; nothing was read or stored.
      return reply.code(403).send({
        error: "photo_consent_required",
        reason: consent.reason,
        retryable: false,
        supportedModes: supportedModes.filter((m) => m !== "photo"),
      });
    }
    const bytes = Buffer.isBuffer(request.body) ? request.body : null;
    if (!bytes) return reply.code(415).send({ error: "photo_type_unsupported", contentTypes: K_PHOTO_CONTENT_TYPES, retryable: false });
    const prepared = prepareKPhoto({ declaredType: declaredKPhotoType(request.headers["content-type"]), bytes, maxBytes: kPhotoMaxBytes() });
    if ("status" in prepared) return reply.code(prepared.status).send(prepared.body);
    const photoId = randomUUID();
    const storageKey = kPhotoStorageKey(tenantId, learnerId, photoId, prepared.contentType);
    const capturedAt = new Date();
    const expiresAt = kPhotoExpiry(capturedAt);
    try {
      await kArtifactStore.put(storageKey, prepared.body, prepared.contentType);
    } catch {
      return reply.code(503).send({ error: "photo_storage_unavailable", retryable: true });
    }
    try {
      await db.insert(tutorKPhotos).values({
        id: photoId,
        tenantId,
        learnerId,
        sessionId,
        stepId,
        storageKey,
        contentType: prepared.contentType,
        byteSize: prepared.body.length,
        sha256: prepared.sha256,
        width: prepared.width,
        height: prepared.height,
        consentRecordId: consent.consentRecordId,
        capturedByRole: capturer.role,
        capturedAt,
        expiresAt,
      });
    } catch (err) {
      // No row, no object: the bytes written above are removed again.
      await kArtifactStore.delete(storageKey).catch(() => undefined);
      throw err;
    }
    tutorRouteLog.logger.info(
      { sessionId, stepId, contentType: prepared.contentType, byteSize: prepared.body.length, strippedBlocks: prepared.strippedBlocks },
      "k lesson: photo stored",
    );
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_PHOTO_CAPTURED",
      tenantId,
      learnerId,
      sessionId,
      resourceType: "k_photo",
      details: {
        stepId,
        contentType: prepared.contentType,
        byteSize: prepared.body.length,
        strippedBlocks: prepared.strippedBlocks,
        retentionDays: kPhotoRetentionDays(),
        capturedByRole: capturer.role,
      },
    });
    return reply.code(201).send({
      photo: {
        artifactRef: { kind: "photo", artifactId: photoId },
        contentType: prepared.contentType,
        byteSize: prepared.body.length,
        width: prepared.width,
        height: prepared.height,
        capturedAt: capturedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        retentionDays: kPhotoRetentionDays(),
      },
    });
  });

  /**
   * Who may capture a photo for this learner: the learner themself, or a
   * guardian or an assigned teacher or therapist (an adult holding the
   * device). Never a service, an administrator or platform staff.
   */
  async function photoCapturer(request: FastifyRequest, learnerId: string): Promise<{ role: string; learnerUserId: string } | null> {
    const auth = (request as { auth?: { sub?: string; role?: string; tenantId?: string } }).auth ?? {};
    if (!auth.sub || auth.role === "service") return null;
    const decision = await resolveLearnerAccess(db, {
      actorId: auth.sub,
      actorRole: typeof auth.role === "string" ? auth.role.toLowerCase() : undefined,
      actorTenantId: auth.tenantId,
      learnerId,
      learnerSession: true,
    });
    if (!decision.allow || !decision.learner) return null;
    const allowed = ["self", "guardian", "teacher", "therapist"] as const;
    const relationship = allowed.find((r) => decision.relationships.includes(r));
    if (!relationship) return null;
    return { role: relationship === "self" ? "learner" : relationship, learnerUserId: decision.learner.userId };
  }

  /** Whether the photo option can be offered on this learner's draw steps (open and resume). */
  async function photoCaptureView(tenantId: string, learnerId: string) {
    const limits = { contentTypes: K_PHOTO_CONTENT_TYPES, maxBytes: kPhotoMaxBytes(), retentionDays: kPhotoRetentionDays() };
    try {
      const [learner] = await db.select({ userId: learners.userId }).from(learners).where(eq(learners.id, learnerId)).limit(1);
      const consent = await resolveKPhotoConsent(db, { tenantId, subjects: [learnerId, learner?.userId ?? ""] });
      return consent.granted ? { status: "available" as const, ...limits } : { status: "consent_required" as const, reason: consent.reason, ...limits };
    } catch {
      return { status: "unavailable" as const, ...limits };
    }
  }

  // ── POST /api/tutor/k-lessons/:sessionId/steps/:stepId/skip ──────────
  app.post("/api/tutor/k-lessons/:sessionId/steps/:stepId/skip", async (request, reply) => {
    const { sessionId, stepId } = request.params as { sessionId: string; stepId: string };
    const loaded = await openLesson(request, reply, sessionId);
    if (!loaded) return;
    const served = loaded.projection.byId.get(stepId);
    if (!served) return reply.code(404).send({ error: "step not found in this lesson" });
    const rows = await loadAnswers(db, sessionId);
    const persisted = await persistAttempt(db, {
      loaded,
      served,
      result: "skipped",
      supported: supportedFor(served, rows),
      body: {},
      isCorrect: null,
    });
    const nextStepId = nextStepAfter(loaded.projection, served, "skipped", historyOf([...rows, persisted.row], loaded.projection));
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_STEP_SKIPPED",
      tenantId: loaded.session.tenantId,
      learnerId: loaded.session.learnerId,
      sessionId,
      details: { stepId, activityId: served.activity.id, phase: served.step.phase, interaction: served.step.interaction, nextStepId },
    });
    return { nextStepId };
  });

  // ── POST /api/tutor/k-lessons/:sessionId/complete ────────────────────
  app.post("/api/tutor/k-lessons/:sessionId/complete", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await openLesson(request, reply, sessionId, { allowClosed: true });
    if (!loaded) return;
    const rows = await loadAnswers(db, sessionId);
    const observations = observationsOf(loaded, rows);
    const supportsUsed = [...new Set(loaded.projection.sequence.flatMap((s) => s.step.supports))].slice(0, 40);
    const recorded = await recordSessionOutcome(db, request, {
      session: { id: loaded.session.id, tenantId: loaded.session.tenantId, learnerId: loaded.session.learnerId },
      plan: loaded.plan,
      observations,
      misconceptions: [],
      supportsUsed,
      pinnedPack: loaded.pack,
      audit: { receiptBackedObservations: observations.length, adultObservations: 0 },
    });
    if (!recorded.ok) return reply.code(recorded.status).send(recorded.body);
    // The close is decided by the row: of two completions that race, one
    // closes the session and writes the completion audit row.
    const closed = loaded.session.completedAt
      ? []
      : ((await db
          .update(tutorSessions)
          .set({ completedAt: new Date(), durationSeconds: Math.max(0, Math.round((Date.now() - new Date(loaded.session.startedAt).getTime()) / 1000)) })
          .where(and(eq(tutorSessions.id, sessionId), sql`${tutorSessions.completedAt} IS NULL`))
          .returning({ id: tutorSessions.id })) as Array<{ id: string }>);
    if (closed.length > 0) {
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_K_LESSON_COMPLETED",
        tenantId: loaded.session.tenantId,
        learnerId: loaded.session.learnerId,
        sessionId,
        details: {
          planId: loaded.plan.planId,
          outcomeRecordId: recorded.body.outcomeRecordId ?? null,
          answers: rows.length,
          observations: observations.length,
        },
      });
    }
    const delivery = await tutorOutboxDeliveryFreshness(db, sessionId);
    return {
      status: "completed",
      outcomes: outcomesOf(rows),
      delivery: deliveryView(delivery),
      outcomeRecordId: recorded.body.outcomeRecordId ?? null,
      work: workReceipts(rows, await loadReviewedAnswerIds(db, sessionId)),
    };
  });

  // ── GET /api/tutor/k-lessons/:sessionId/receipt ──────────────────────
  app.get("/api/tutor/k-lessons/:sessionId/receipt", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const session = await loadKSession(db, sessionId);
    if (!session) return reply.code(404).send({ error: "K lesson session not found" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, session.learnerId);
    if (!authedLearner) return;
    const rows = await loadAnswers(db, sessionId);
    const delivery = await tutorOutboxDeliveryFreshness(db, sessionId);
    return {
      sessionId,
      status: session.completedAt ? "completed" : "open",
      outcomes: outcomesOf(rows),
      delivery: deliveryView(delivery),
      work: workReceipts(rows, await loadReviewedAnswerIds(db, sessionId)),
    };
  });

  // ── K5: GET /api/tutor/k-lessons/learners/:learnerId/try-at-home ────
  app.get("/api/tutor/k-lessons/learners/:learnerId/try-at-home", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    if (isLearnerCaller(request)) return reply.code(403).send({ error: "Forbidden", code: "adult_only" });
    const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
    if (!authedLearner) return;
    const tenantId = authedLearner.tenantId;
    const transferRows = (await db
      .select()
      .from(tutorKStepAnswers)
      .where(and(eq(tutorKStepAnswers.tenantId, tenantId), eq(tutorKStepAnswers.learnerId, learnerId), eq(tutorKStepAnswers.phase, "transfer")))
      .orderBy(asc(tutorKStepAnswers.answeredAt))) as AnswerRow[];
    const acks = (await db
      .select()
      .from(tutorKTryAtHomeAcks)
      .where(and(eq(tutorKTryAtHomeAcks.tenantId, tenantId), eq(tutorKTryAtHomeAcks.learnerId, learnerId)))) as Array<typeof tutorKTryAtHomeAcks.$inferSelect>;
    const ackByTask = new Map(acks.map((a) => [a.taskId, a]));
    const tasks: Array<{ taskId: string; title: string; body: string; skillId: string; subject: string; acknowledged: { outcome: string; at: string; byRole: string } | null }> = [];
    const seenSkills = new Set<string>();
    for (const row of transferRows) {
      if (seenSkills.has(row.skillId)) continue;
      const pack = await resolvePackForAnswer(db, row);
      if (!pack) continue;
      const activity = pack.activities.find((a) => a.id === row.activityId) ?? pack.activities.find((a) => a.skillId === row.skillId && a.phase === "transfer");
      if (!activity) continue;
      seenSkills.add(row.skillId);
      const taskId = `${pack.id}@${pack.version}:${activity.id}`;
      const ack = ackByTask.get(taskId);
      tasks.push({
        taskId,
        title: titleSettingPart(activity.title),
        body: activity.prompt,
        skillId: row.skillId,
        subject: packSubjectKey(pack),
        acknowledged: ack ? { outcome: ack.outcome, at: new Date(ack.acknowledgedAt).toISOString(), byRole: ack.acknowledgedByRole } : null,
      });
    }
    return { learnerId, tasks };
  });

  // ── K5: POST /api/tutor/k-lessons/learners/:learnerId/try-at-home/ack ─
  app.post("/api/tutor/k-lessons/learners/:learnerId/try-at-home/ack", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    if (isLearnerCaller(request)) return reply.code(403).send({ error: "Forbidden", code: "adult_only" });
    const body = (request.body ?? {}) as Record<string, unknown>;
    const taskId = typeof body.taskId === "string" ? body.taskId.trim() : "";
    const outcome = body.outcome === "tried" || body.outcome === "not_yet" ? body.outcome : null;
    if (!taskId || taskId.length > 240 || !outcome) {
      return reply.code(400).send({ error: "taskId and outcome ('tried' | 'not_yet') are required" });
    }
    const authedLearner = await loadAuthorizedLearner(db, request, reply, learnerId);
    if (!authedLearner) return;
    const auth = (request as { auth?: { sub?: string; role?: string } }).auth ?? {};
    const byUserId = typeof auth.sub === "string" && /^[0-9a-f-]{36}$/i.test(auth.sub) ? auth.sub : null;
    const byRole = typeof auth.role === "string" ? auth.role.slice(0, 32) : "unknown";
    const [existing] = (await db
      .select()
      .from(tutorKTryAtHomeAcks)
      .where(and(eq(tutorKTryAtHomeAcks.tenantId, authedLearner.tenantId), eq(tutorKTryAtHomeAcks.learnerId, learnerId), eq(tutorKTryAtHomeAcks.taskId, taskId)))
      .limit(1)) as Array<typeof tutorKTryAtHomeAcks.$inferSelect>;
    if (existing && existing.outcome === outcome) {
      return { changed: false, taskId, outcome };
    }
    await db
      .insert(tutorKTryAtHomeAcks)
      .values({
        tenantId: authedLearner.tenantId,
        learnerId,
        taskId,
        outcome,
        acknowledgedByUserId: byUserId,
        acknowledgedByRole: byRole,
        acknowledgedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [tutorKTryAtHomeAcks.tenantId, tutorKTryAtHomeAcks.learnerId, tutorKTryAtHomeAcks.taskId],
        set: { outcome, acknowledgedByUserId: byUserId, acknowledgedByRole: byRole, acknowledgedAt: new Date() },
      });
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_K_TRY_AT_HOME_ACK",
      tenantId: authedLearner.tenantId,
      learnerId,
      sessionId: null,
      resourceType: "k_try_at_home_task",
      details: { taskId, outcome, previous: existing?.outcome ?? null },
    });
    return existing ? { changed: true, taskId, outcome, previous: existing.outcome } : { changed: true, taskId, outcome };
  });

  // ── Internal (K4): GET /api/tutor/internal/k-lessons/progress ────────
  app.get("/api/tutor/internal/k-lessons/progress", async (request, reply) => {
    if (!isServiceCaller(request)) {
      return reply.code(403).send({ error: "Forbidden", code: "service_token_required" });
    }
    const q = (request.query ?? {}) as Record<string, unknown>;
    const tenantId = typeof q.tenantId === "string" ? q.tenantId : "";
    const learnerId = typeof q.learnerId === "string" ? q.learnerId : "";
    if (!/^[0-9a-f-]{36}$/i.test(tenantId) || !/^[0-9a-f-]{36}$/i.test(learnerId)) {
      return reply.code(400).send({ error: "tenantId and learnerId (uuid) are required" });
    }
    const [learner] = await db.select({ id: learners.id, tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1);
    if (!learner || learner.tenantId !== tenantId) return reply.code(404).send({ error: "Learner not found" });
    const rows = (await db
      .select()
      .from(tutorKStepAnswers)
      .where(and(eq(tutorKStepAnswers.tenantId, tenantId), eq(tutorKStepAnswers.learnerId, learnerId)))
      .orderBy(asc(tutorKStepAnswers.answeredAt))) as AnswerRow[];
    const planIds = [...new Set(rows.map((r) => r.planId))];
    const tutorKeyByPlan = new Map<string, string>();
    for (const planId of planIds) {
      const [plan] = await db
        .select({ tutorKey: tutorLearningPlans.tutorKey })
        .from(tutorLearningPlans)
        .where(eq(tutorLearningPlans.planId, planId))
        .orderBy(desc(tutorLearningPlans.planVersion))
        .limit(1);
      if (plan?.tutorKey) tutorKeyByPlan.set(planId, plan.tutorKey);
    }
    const bySkill = new Map<string, {
      skillId: string; subject: string; tutorKey: string; independentCount: number; supportedCount: number;
      attempts: number; sessions: Set<string>; lastAnsweredAt: string | null; transferServed: boolean;
    }>();
    const INDEPENDENT_PHASES = new Set(["independent_practice", "transfer", "summative"]);
    for (const row of rows) {
      if (NON_EVIDENCE_INTERACTIONS.has(row.interaction)) continue;
      let entry = bySkill.get(row.skillId);
      if (!entry) {
        const tutorKey = tutorKeyByPlan.get(row.planId) ?? "";
        const pack = getSeededPack(row.contentPackId);
        const subject = pack && pack.version === row.contentPackVersion ? packSubjectKey(pack) : canonicalSubjectForTutor(tutorKey, getTutorDefinition(tutorKey));
        entry = { skillId: row.skillId, subject, tutorKey, independentCount: 0, supportedCount: 0, attempts: 0, sessions: new Set(), lastAnsweredAt: null, transferServed: false };
        bySkill.set(row.skillId, entry);
      }
      entry.sessions.add(row.sessionId);
      if (row.phase === "transfer") entry.transferServed = true;
      if (row.result === "skipped" || kRowIsUnscored(row)) continue;
      entry.attempts += 1;
      const at = new Date(row.answeredAt).toISOString();
      if (!entry.lastAnsweredAt || at > entry.lastAnsweredAt) entry.lastAnsweredAt = at;
      if (row.result === "correct") {
        if (!row.supported && INDEPENDENT_PHASES.has(row.phase)) entry.independentCount += 1;
        else if (row.supported || row.phase === "guided_practice") entry.supportedCount += 1;
      }
    }
    return {
      learnerId,
      skills: [...bySkill.values()].map((e) => ({
        skillId: e.skillId,
        subject: e.subject,
        tutorKey: e.tutorKey,
        independentCount: e.independentCount,
        supportedCount: e.supportedCount,
        attempts: e.attempts,
        sessions: e.sessions.size,
        lastAnsweredAt: e.lastAnsweredAt,
        transferServed: e.transferServed,
      })),
    };
  });
}

/**
 * The pack an answer row was scored against: the plan's pinned ref (id,
 * version, digest and any draft supplement it cited), falling back to the
 * exact seeded (id, version) when the plan row is gone.
 */
async function resolvePackForAnswer(db: any, row: Pick<AnswerRow, "planId" | "planVersion" | "contentPackId" | "contentPackVersion">): Promise<ContentPack | null> {
  const [plan] = await db
    .select({ tutorKey: tutorLearningPlans.tutorKey, document: tutorLearningPlans.document })
    .from(tutorLearningPlans)
    .where(and(eq(tutorLearningPlans.planId, row.planId), eq(tutorLearningPlans.planVersion, row.planVersion)))
    .limit(1);
  const ref = (plan?.document as TutorLearningPlanV2 | undefined)?.provenance?.contentPackRefs?.[0];
  if (plan && ref && ref.packId === row.contentPackId && ref.version === row.contentPackVersion) {
    const pinned = await resolvePinnedContentPackWithCms(db, plan.tutorKey, ref);
    if (pinned) return pinned;
  }
  const seeded = getSeededPack(row.contentPackId);
  if (seeded && seeded.version === row.contentPackVersion) return seeded;
  return resolvePinnedContentPackWithCms(db, plan?.tutorKey ?? "", { packId: row.contentPackId, version: row.contentPackVersion } as never);
}

/** The K screens' `delivery` block (learning-svc's outboxDeliveryFreshness shape, counts only). */
function deliveryView(d: TutorOutboxDeliveryFreshness) {
  return { state: d.state, rows: d.rows, delivered: d.delivered, pending: d.pending, retrying: d.retrying, deadLetter: d.deadLetter };
}

/** tutorKey → SKU, the inverse of chat.ts's TUTOR_SKU_TO_KEY (the agent open keeps its own copy). */
const TUTOR_KEY_TO_SKU_LOCAL: Record<string, string> = Object.fromEntries(
  Object.entries(TUTOR_SKU_TO_KEY as Record<string, string>).map(([sku, key]) => [key, sku]),
);

/* Re-exported for tests. */
export type { KStep, KStoredResult } from "../lib/k-lesson-steps.js";
