/**
 * Scratch pad routes — the durable learner work-surface API.
 *
 * POST   /api/learning/scratch-pad/sessions                     create (learner scope)
 * GET    /api/learning/scratch-pad/sessions/:sessionId          load (adult reads ledgered)
 * PATCH  /api/learning/scratch-pad/sessions/:sessionId          status transitions (incl. re-open)
 * POST   /api/learning/scratch-pad/sessions/:sessionId/strokes  autosave delta (idempotent + seq-conflict safe)
 * POST   /api/learning/scratch-pad/sessions/:sessionId/autosave alias of /strokes
 * POST   /api/learning/scratch-pad/sessions/:sessionId/submit   finalize + revisioned artifact + preview
 * POST   /api/learning/scratch-pad/sessions/:sessionId/recognize confidence-aware recognition + recourse
 * POST   /api/learning/scratch-pad/sessions/:sessionId/confirm  learner/adult confirmation + recourse + receipt
 * GET    /api/learning/scratch-pad/sessions/:sessionId/preview  authenticated artifact stream
 * POST   /api/learning/scratch-pad/sessions/:sessionId/feedback adult/tutor feedback
 * POST   /api/learning/scratch-pad/sessions/:sessionId/export   svg/json export
 * GET    /api/learning/scratch-pad/sessions/:sessionId/exports/:exportId  stream export
 * GET    /api/learning/scratch-pad/learners/:learnerId/history  session history
 * GET    /api/learning/scratch-pad/lessons/:lessonId            sessions for a lesson
 *
 * Guarantees: relationship-aware learner scope on every route; idempotent
 * transactional autosave/submit; artifacts served only through authenticated
 * streaming (no public URLs); adult access ledgered in scratch_pad_review_events
 * AND the hash-chained audit trail; recognition can never mark a learner wrong
 * on low confidence or unavailable provider; server-held item policy protects
 * answer keys; analytics payloads carry counts only.
 *
 * Discovery release (owner decision: no learning before discovery is
 * complete): create, a re-open or prompt edit (PATCH), autosave, submit,
 * recognize and confirm answer a managed learner whose discovery is not
 * approved 409 { error: "discovery_review_required", state: "missing_brain" }
 * right after authorization — no session, stroke, artifact, recognition
 * (no recognizer call), receipt or mastery observation. Loads, previews,
 * adult feedback, exports, history and the lesson list (reads of work
 * already made) and a stop (abandon) or adult review mark stay open.
 */
import { FastifyInstance, FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import {
  SCRATCH_PAD_MODES,
  SCRATCH_PAD_RECOURSE_OPTIONS,
  SCRATCH_PAD_TEMPLATES,
  buildRecognitionResult,
  decideRecognitionOutcome,
  describeSnapshot,
  computeStrokeStats,
  effectiveInkStrokes,
  gradeBandToAgeTier,
  normalizeStrokes,
  resolveAdaptation,
  resolveScratchPadPolicyForWorkMode,
  sanitizeAnalyticsPayload,
  validateStrokes,
  renderPreviewSvg,
  type ScratchPadAttemptReceipt,
  type ScratchPadAutosavePayload,
  type ScratchPadCanvasSnapshot,
  type ScratchPadLearnerProfile,
  type ScratchPadMode,
  type ScratchPadRecognitionPolicy,
  type ScratchPadRecognitionType,
  type ScratchPadRecourseMode,
  type ScratchPadScoringConstruct,
  type ScratchPadTemplate,
} from "@aivo/scratch-pad";
import { compareTypedMath } from "@aivo/scoring";
import { CONFIRMED_ANSWER_INPUT_MODES } from "@aivo/lesson-shell";
import { emitLessonAudit, type LessonRunAuditEventType } from "../lib/audit.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import {
  isReviewer,
  requireScratchPadAccess,
  type ScratchPadAccess,
} from "../lib/scratch-pad-access.js";
import {
  buildArtifactKey,
  getScratchPadObject,
  keyBelongsTo,
  putScratchPadObject,
  scratchPadStorageMode,
  scratchPadStorageUnconfiguredBody,
  SCRATCH_PAD_STORAGE_UNCONFIGURED_CODE,
} from "../lib/scratch-pad-storage.js";
import { createCounter, createLogger } from "@aivo/observability";
import { recognizeSnapshot } from "../services/scratch-pad-recognizer.js";
import {
  extractInterpretedValue,
  issueScratchPadReceipt,
  projectRecognitionForReview,
  resolveScratchPadItemPolicy,
} from "../services/scratch-pad-policy.js";
import { emitScratchPadMasteryObservation } from "../lib/scratch-pad-mastery.js";
import {
  DrizzleScratchPadStore,
  type ScratchPadStore,
} from "../services/scratch-pad-store.js";
import { loadPageSnapshot } from "../services/scratch-pad-points.js";

const MAX_HISTORY_LIMIT = 50;
const PREVIEW_WIDTH = 640;
const PREVIEW_HEIGHT = 400;

const AUTOSAVE_WINDOW_MS = 60_000;
const AUTOSAVE_MAX_PER_WINDOW = 60;
const autosaveWindows = new Map<string, number[]>();

function autosaveAllowed(sessionId: string): boolean {
  const now = Date.now();
  const window = (autosaveWindows.get(sessionId) ?? []).filter(
    (t) => now - t < AUTOSAVE_WINDOW_MS,
  );
  if (window.length >= AUTOSAVE_MAX_PER_WINDOW) {
    autosaveWindows.set(sessionId, window);
    return false;
  }
  window.push(now);
  autosaveWindows.set(sessionId, window);
  if (autosaveWindows.size > 10_000) {
    const oldest = autosaveWindows.keys().next().value;
    if (oldest) autosaveWindows.delete(oldest);
  }
  return true;
}

interface CreateSessionBody {
  learnerId?: string;
  lessonId?: string;
  lessonSessionId?: string;
  beatId?: string;
  surfaceId?: string;
  subjectId?: string;
  tutorKey?: string;
  mode?: string;
  template?: string;
  prompt?: string;
  skillId?: string;
  targetStandard?: string;
  expectedEvidence?: string[];
  recognitionPolicy?: string;
  scoringConstruct?: ScratchPadScoringConstruct;
  supportLevel?: string;
  profileVersion?: number;
  accessPlanVersion?: string;
  gradeBand?: string;
  profile?: Partial<ScratchPadLearnerProfile>;
}

const ALLOWED_RECOURSE_MODES = new Set<ScratchPadRecourseMode>([
  "confirm_interpreted",
  "stated_answer",
  "correct_text",
  "typed_fallback",
  "switch_fallback",
  "rewrite_ink",
]);

function correctnessFrom(result: Record<string, unknown>): boolean | null {
  if (typeof result.match === "boolean") return result.match;
  if (typeof result.correctness === "boolean") return result.correctness;
  return null;
}

function recognitionDecision(
  policy: ScratchPadRecognitionPolicy,
  confidence: number,
  requiresConfirmation = false,
) {
  const decision = decideRecognitionOutcome(policy, confidence);
  return requiresConfirmation
    ? {
        ...decision,
        usableForScoring: false,
        mayMarkIncorrect: false,
        nextStep: "ask_learner_confirm" as const,
      }
    : decision;
}

function normalizeAnswerToken(v: string): string {
  return v.normalize("NFKC").replace(/[−–]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();
}

function isConfirmedAnswerInputMode(
  value: unknown,
): value is (typeof CONFIRMED_ANSWER_INPUT_MODES)[number] {
  return (
    typeof value === "string" &&
    (CONFIRMED_ANSWER_INPUT_MODES as readonly string[]).includes(value)
  );
}

function evaluateAgainstExpected(
  value: string | null,
  expectedList: string[],
  recognitionType?: ScratchPadRecognitionType,
): boolean | null {
  if (!value || expectedList.length === 0) return null;
  if (recognitionType === "math_expression") {
    const verdict = compareTypedMath(value, expectedList);
    if (verdict.status === "unreadable") return null;
    return verdict.status === "equivalent";
  }
  const target = normalizeAnswerToken(value);
  return expectedList.some((e) => normalizeAnswerToken(e) === target);
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const text = value.slice(0, maxLength);
  if (/<\s*[a-z!/]/i.test(text)) return "";
  return text;
}

async function loadSessionWithAccess(
  store: ScratchPadStore,
  db: any,
  request: FastifyRequest,
  reply: any,
  sessionId: string,
): Promise<{ session: any; access: ScratchPadAccess } | null> {
  const session = await store.getSession(sessionId);
  if (!session) {
    const access = await requireScratchPadAccess(db, request, reply, "__none__");
    if (access) reply.code(404).send({ error: "session_not_found" });
    return null;
  }
  const access = await requireScratchPadAccess(db, request, reply, session.learnerId);
  if (!access) return null;
  return { session, access };
}

const scratchPadLog = createLogger("learning-svc:scratch-pad");

/** INK-03: writes refused because no object storage is configured, by route. */
const scratchPadStorageRefusals = createCounter("learning_svc_scratch_pad_storage_refusals_total", [
  "route",
  "reason",
]);

/**
 * INK-03 (service side): a route that would store turned-in work answers a
 * typed, non-retryable 503 while a production-like process has no bucket,
 * BEFORE it changes any state. It is logged and counted, never a raw 500 from
 * a read-only disk and never a write to this pod's filesystem.
 * Returns true when it answered.
 */
function refuseWhenStorageUnconfigured(
  reply: { status: (code: number) => { send: (body: unknown) => unknown } },
  route: "autosave" | "submit" | "export",
  session: { id: string; tenantId: string },
): boolean {
  if (scratchPadStorageMode() !== "unconfigured") return false;
  scratchPadStorageRefusals.increment(1, { route, reason: SCRATCH_PAD_STORAGE_UNCONFIGURED_CODE });
  scratchPadLog.error(
    { route, session_id: session.id, tenant_id: session.tenantId, code: SCRATCH_PAD_STORAGE_UNCONFIGURED_CODE },
    "scratch_pad_storage_unconfigured",
  );
  reply.status(503).send(scratchPadStorageUnconfiguredBody());
  return true;
}

async function resolveScratchPadPages(
  pages: any[],
  session: { id: string; tenantId: string; learnerId: string },
): Promise<any[]> {
  return Promise.all(
    pages.map(async (page) => {
      const snapshot = await loadPageSnapshot({
        ...page,
        sessionId: session.id,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
      });
      return {
        ...page,
        strokesJson: snapshot.strokes,
        objectsJson: snapshot.objects,
      };
    }),
  );
}

async function resolveScratchPadPagesOrRespond(
  reply: any,
  pages: any[],
  session: { id: string; tenantId: string; learnerId: string },
): Promise<any[] | null> {
  try {
    return await resolveScratchPadPages(pages, session);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "scratch_pad_points_unavailable" ||
        error.message === "scratch_object_scope_unverified")
    ) {
      reply.code(503).send({ error: "scratch_pad_points_unavailable" });
      return null;
    }
    throw error;
  }
}

export function registerScratchPadRoutes(
  app: FastifyInstance,
  db: any,
  options?: { store?: ScratchPadStore },
): void {
  const store: ScratchPadStore = options?.store ?? new DrizzleScratchPadStore(db);

  const audit = async (
    request: FastifyRequest,
    eventType: LessonRunAuditEventType,
    session: { id: string; tenantId: string; learnerId: string },
    details: Record<string, unknown>,
  ) => {
    await emitLessonAudit({
      db,
      request,
      eventType,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      sessionId: session.id,
      details: sanitizeAnalyticsPayload(details as Record<string, unknown>),
    });
  };

  /* ---------------------------------------------------------------- */
  /* Create session                                                    */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions", async (request, reply) => {
    const body = (request.body ?? {}) as CreateSessionBody;
    const access = await requireScratchPadAccess(db, request, reply, body.learnerId);
    if (!access) return;
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, access.learnerId)) return;

    const mode = SCRATCH_PAD_MODES[body.mode as ScratchPadMode];
    if (!mode) return reply.code(400).send({ error: "unknown_mode" });
    const template = (body.template ?? mode.canvasTemplate) as ScratchPadTemplate;
    if (!SCRATCH_PAD_TEMPLATES[template]) {
      return reply.code(400).send({ error: "unknown_template" });
    }
    if (!mode.allowedTemplates.includes(template)) {
      return reply.code(400).send({ error: "template_not_allowed_for_mode" });
    }
    if (body.tutorKey && !mode.tutors.includes(body.tutorKey as any)) {
      return reply.code(400).send({ error: "mode_not_available_for_tutor" });
    }
    let recognitionPolicy = (body.recognitionPolicy ??
      mode.defaultRecognitionPolicy) as ScratchPadRecognitionPolicy;

    const profile: ScratchPadLearnerProfile = {
      ageTier: gradeBandToAgeTier(body.gradeBand),
      ...(body.profile ?? {}),
    };
    const adaptation = resolveAdaptation(profile, mode, SCRATCH_PAD_TEMPLATES[template]);
    const adaptationWithConstruct: Record<string, unknown> = {
      ...(adaptation as unknown as Record<string, unknown>),
      ...(body.scoringConstruct === "academic_equivalent" ||
      body.scoringConstruct === "handwriting_strokes_required"
        ? { scoringConstruct: body.scoringConstruct }
        : {}),
    };

    const sessionId = randomUUID();
    const pageId = randomUUID();
    const lessonSessionId = sanitizeText(body.lessonSessionId, 128);
    const beatId = sanitizeText(body.beatId, 128);
    if ((lessonSessionId || body.lessonId) && beatId) {
      const itemPolicy = await resolveScratchPadItemPolicy(
        db,
        {
          id: sessionId,
          tenantId: access.tenantId,
          learnerId: access.learnerId,
          lessonId: sanitizeText(body.lessonId, 128),
          mode: mode.mode,
          skillId: sanitizeText(body.skillId, 128),
          targetStandard: sanitizeText(body.targetStandard, 128),
          adaptationJson: adaptationWithConstruct,
        },
        [{ lessonSessionId: lessonSessionId ?? undefined, beatId }],
      );
      if (itemPolicy.boundToLessonStep) {
        recognitionPolicy = resolveScratchPadPolicyForWorkMode(
          itemPolicy.workMode,
          mode.defaultRecognitionPolicy,
          mode.recognitionEnabled,
        );
      }
    }
    if (!["none", "assistive", "scored", "human_review"].includes(recognitionPolicy)) {
      return reply.code(400).send({ error: "invalid_recognition_policy" });
    }
    const session = await store.createSession({
      id: sessionId,
      tenantId: access.tenantId,
      learnerId: access.learnerId,
      lessonId: sanitizeText(body.lessonId, 128),
      subjectId: sanitizeText(body.subjectId, 64),
      tutorKey: sanitizeText(body.tutorKey, 32),
      mode: mode.mode,
      template,
      prompt: sanitizeText(body.prompt, 2000),
      supportLevel: ["high", "moderate", "light", "independent"].includes(
        body.supportLevel ?? "",
      )
        ? (body.supportLevel as string)
        : "moderate",
      recognitionPolicy,
      skillId: sanitizeText(body.skillId, 128),
      targetStandard: sanitizeText(body.targetStandard, 128),
      profileVersion: Number.isFinite(body.profileVersion) ? Number(body.profileVersion) : 0,
      accessPlanVersion: sanitizeText(body.accessPlanVersion, 64),
      adaptation: adaptationWithConstruct,
      pageId,
      activityLink:
        body.lessonId || body.lessonSessionId || body.beatId || body.surfaceId
          ? {
              id: randomUUID(),
              lessonSessionId,
              beatId,
              surfaceId: sanitizeText(body.surfaceId, 128),
              expectedEvidence: Array.isArray(body.expectedEvidence)
                ? body.expectedEvidence.slice(0, 20).map((e) => sanitizeText(e, 200))
                : [],
            }
          : undefined,
    });

    await audit(request, "SCRATCH_PAD_SESSION_CREATED", session, {
      sessionId,
      mode: mode.mode,
      template,
      tutorKey: session.tutorKey,
      lessonId: session.lessonId,
    });

    return reply.code(201).send({
      session,
      pageId,
      adaptation,
      accessibilityAlternatives: mode.accessibilityAlternatives,
      tools: adaptation.visibleTools,
    });
  });

  /* ---------------------------------------------------------------- */
  /* Load session (adult reads are ledgered; answer keys protected)    */
  /* ---------------------------------------------------------------- */
  app.get("/api/learning/scratch-pad/sessions/:sessionId", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session, access } = loaded;

    const [storedPages, feedback, recognition, artifact] = await Promise.all([
      store.getPages(sessionId),
      store.listFeedback(sessionId),
      store.listRecognition(sessionId),
      store.latestArtifact(sessionId),
    ]);
    const pages = await resolveScratchPadPagesOrRespond(reply, storedPages, session);
    if (!pages) return;

    if (isReviewer(access)) {
      await store.insertReviewEvent({
        id: randomUUID(),
        sessionId,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        actorType: access.relationship,
        actorId: access.actorId,
        action: "viewed",
      });
      await audit(request, "SCRATCH_PAD_REVIEW_ACCESSED", session, {
        sessionId,
        actorRole: access.relationship,
        action: "viewed",
      });
    }

    return {
      session,
      pages,
      feedback,
      recognition: recognition.map((r: any) => projectRecognitionForReview(r)),
      artifact: artifact
        ? {
            id: artifact.id,
            artifactRevision: artifact.artifactRevision ?? 1,
            mimeType: artifact.mimeType,
            width: artifact.width,
            height: artifact.height,
            strokeCount: artifact.strokeCount,
            pageCount: artifact.pageCount,
            createdAt: artifact.createdAt,
          }
        : null,
    };
  });

  /* ---------------------------------------------------------------- */
  /* Patch (status transitions, including submitted -> active re-open) */
  /* ---------------------------------------------------------------- */
  app.patch("/api/learning/scratch-pad/sessions/:sessionId", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { status?: string; prompt?: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session } = loaded;
    // Discovery release: only a stop (abandon) or the adult review mark stays open.
    const stopOrReview = body.prompt == null && (body.status === "abandoned" || body.status === "reviewed");
    if (!stopOrReview && (await holdUntilDiscoveryReleased(db, reply, loaded.access.tenantId, loaded.access.learnerId))) return;

    const patch: Record<string, unknown> = {};
    if (body.status != null) {
      const allowed: Record<string, string[]> = {
        active: ["abandoned", "draft"],
        draft: ["active", "abandoned"],
        submitted: ["reviewed", "active"],
        abandoned: ["active"],
        reviewed: [],
      };
      if (!allowed[session.status]?.includes(body.status)) {
        return reply.code(409).send({ error: "invalid_status_transition" });
      }
      patch.status = body.status;
      if (session.status === "submitted" && body.status === "active") {
        patch.submittedAt = null;
      }
    }
    if (body.prompt != null) patch.prompt = sanitizeText(body.prompt, 2000);
    if (Object.keys(patch).length === 0) {
      return reply.code(400).send({ error: "nothing_to_update" });
    }
    await store.patchSession(sessionId, patch);
    await audit(request, "SCRATCH_PAD_SESSION_UPDATED", session, {
      statusFrom: session.status,
      statusTo: typeof patch.status === "string" ? patch.status : session.status,
      promptChanged: body.prompt != null,
    });
    return { updated: true, session: await store.getSession(sessionId) };
  });

  /* ---------------------------------------------------------------- */
  /* Autosave (idempotent + seq-conflict safe transactional apply)     */
  /* ---------------------------------------------------------------- */
  const handleAutosave = async (request: FastifyRequest, reply: any) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    if (await holdUntilDiscoveryReleased(db, reply, loaded.access.tenantId, loaded.access.learnerId)) return;
    const { session } = loaded;
    if (session.status === "submitted" || session.status === "reviewed") {
      return reply.code(409).send({ error: "session_already_submitted" });
    }
    if (refuseWhenStorageUnconfigured(reply, "autosave", session)) return;
    if (!autosaveAllowed(sessionId)) {
      return reply.code(429).send({ error: "autosave_rate_limited" });
    }

    const payload = (request.body ?? {}) as ScratchPadAutosavePayload;
    if (payload.schemaVersion !== 1 || payload.sessionId !== sessionId) {
      return reply.code(400).send({ error: "invalid_autosave_payload" });
    }
    if (!Number.isInteger(payload.seq) || payload.seq < 1) {
      return reply.code(400).send({ error: "invalid_seq" });
    }
    const rawStrokes = Array.isArray(payload.strokes) ? payload.strokes : [];
    const strokes = normalizeStrokes(rawStrokes);
    const strokeIssues = validateStrokes(strokes);
    if (strokeIssues.length > 0) {
      return reply.code(422).send({ error: "invalid_strokes", issues: strokeIssues.slice(0, 5) });
    }

    const simulateMidWriteFailure =
      process.env.AIVO_ALLOW_TEST_FAULT_INJECTION === "1" &&
      request.headers["x-aivo-test-fault"] === "autosave_mid_write";

    try {
      const result = await store.applyAutosave(
        session,
        {
          ...payload,
          strokes,
          objects: Array.isArray(payload.objects) ? payload.objects.slice(0, 500) : [],
          removedStrokeIds: Array.isArray(payload.removedStrokeIds)
            ? payload.removedStrokeIds.slice(0, 2000)
            : [],
          removedObjectIds: Array.isArray(payload.removedObjectIds)
            ? payload.removedObjectIds.slice(0, 500)
            : [],
        },
        randomUUID(),
        simulateMidWriteFailure ? { simulateMidWriteFailure: true } : undefined,
      );
      if (result.applied && !result.duplicate) {
        await audit(request, "SCRATCH_PAD_AUTOSAVED", session, {
          seq: payload.seq,
          strokeCount: result.strokeCount,
          objectCount: result.objectCount,
        });
      }
      return {
        applied: result.applied,
        duplicate: result.duplicate,
        lastSeq: result.lastSeq,
        strokeCount: result.strokeCount,
        objectCount: result.objectCount,
        savedAt: new Date().toISOString(),
      };
    } catch (error) {
      const msg = (error as Error).message;
      if (msg === "page_not_found") {
        return reply.code(404).send({ error: "page_not_found" });
      }
      if (msg === "autosave_seq_conflict") {
        return reply.code(409).send({ error: "autosave_seq_conflict" });
      }
      if (msg === "simulated_autosave_crash") {
        return reply.code(503).send({ error: "autosave_interrupted", retryable: true });
      }
      if (
        msg === "scratch_pad_points_unavailable" ||
        msg === "scratch_object_scope_unverified"
      ) {
        return reply.code(503).send({ error: "scratch_pad_points_unavailable" });
      }
      throw error;
    }
  };
  app.post("/api/learning/scratch-pad/sessions/:sessionId/strokes", handleAutosave);
  app.post("/api/learning/scratch-pad/sessions/:sessionId/autosave", handleAutosave);

  /* ---------------------------------------------------------------- */
  /* Submit — merge pages, persist revisioned artifact + preview       */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/submit", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    // Discovery release, before the duplicate replay and any artifact.
    if (await holdUntilDiscoveryReleased(db, reply, loaded.access.tenantId, loaded.access.learnerId)) return;
    const { session } = loaded;

    if (session.status === "submitted" || session.status === "reviewed") {
      const artifact = await store.latestArtifact(sessionId);
      return {
        submitted: true,
        duplicate: true,
        artifactId: artifact?.id ?? null,
        artifactRevision: artifact?.artifactRevision ?? 1,
      };
    }

    // INK-03: nothing below runs without a store. The session stays `active`
    // with its strokes, so the same submit succeeds once storage is configured.
    if (refuseWhenStorageUnconfigured(reply, "submit", session)) return;

    const [storedPages, links, priorArtifact] = await Promise.all([
      store.getPages(sessionId),
      store.getActivityLinks(sessionId),
      store.latestArtifact(sessionId),
    ]);
    const pages = await resolveScratchPadPagesOrRespond(reply, storedPages, session);
    if (!pages) return;
    const artifactRevision = (priorArtifact?.artifactRevision ?? 0) + 1;
    const rawSnapshot: ScratchPadCanvasSnapshot = {
      strokes: pages.flatMap((p: any) => (p.strokesJson as any[]) ?? []),
      objects: pages.flatMap((p: any) => (p.objectsJson as any[]) ?? []),
    };
    const renderSnapshot: ScratchPadCanvasSnapshot = {
      strokes: effectiveInkStrokes(rawSnapshot.strokes),
      objects: rawSnapshot.objects,
    };
    const stats = computeStrokeStats(rawSnapshot.strokes);
    const activeInkCount = renderSnapshot.strokes.length;
    const templateDef = SCRATCH_PAD_TEMPLATES[session.template as ScratchPadTemplate];

    const vectorSuffix = artifactRevision === 1 ? "vector-v1.json" : `vector-r${artifactRevision}.json`;
    const previewSuffix = artifactRevision === 1 ? "preview.svg" : `preview-r${artifactRevision}.svg`;
    const vectorKey = buildArtifactKey(
      session.tenantId,
      session.learnerId,
      sessionId,
      vectorSuffix,
    );
    const previewKey = buildArtifactKey(
      session.tenantId,
      session.learnerId,
      sessionId,
      previewSuffix,
    );
    const vectorBody = JSON.stringify({
      version: 1,
      artifactRevision,
      sessionId,
      mode: session.mode,
      template: session.template,
      pages: pages.map((p: any) => ({
        pageIndex: p.pageIndex,
        strokes: p.strokesJson,
        objects: p.objectsJson,
      })),
    });
    const preview = renderPreviewSvg(renderSnapshot, {
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      background: templateDef?.background ?? "plain",
      guideSpacing: templateDef?.guideSpacing,
    });
    const stored = await putScratchPadObject(vectorKey, vectorBody, "application/json");
    await putScratchPadObject(previewKey, preview, "image/svg+xml");

    const artifactId = randomUUID();
    await store.insertArtifact({
      id: artifactId,
      sessionId,
      tenantId: session.tenantId,
      artifactRevision,
      storageKey: vectorKey,
      previewStorageKey: previewKey,
      mimeType: "application/json",
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      durationMs: stats.durationMs,
      strokeCount: activeInkCount,
      pageCount: pages.length,
      byteSize: stored.byteSize,
    });
    await store.patchSession(sessionId, {
      status: "submitted",
      submittedAt: new Date(),
      pageCount: pages.length,
    });

    let recognitionSummary: Record<string, unknown> | null = null;
    let issuedReceipt: ScratchPadAttemptReceipt | null = null;
    const policy = session.recognitionPolicy as ScratchPadRecognitionPolicy;
    const modeDef = SCRATCH_PAD_MODES[session.mode as ScratchPadMode];
    if (policy !== "none" && modeDef?.recognitionEnabled && modeDef.recognitionTypes[0]) {
      const policyInfo = await resolveScratchPadItemPolicy(db, session, links);
      const recognitionType = modeDef.recognitionTypes[0];
      const output = await recognizeSnapshot({
        recognitionType,
        snapshot: rawSnapshot,
        expected:
          policyInfo.boundToLessonStep && policyInfo.serverExpectedAnswers.length > 0
            ? policyInfo.serverExpectedAnswers
            : undefined,
        learnerId: session.learnerId,
        subjectId: session.subjectId,
        prompt: session.prompt,
      });
      const result = buildRecognitionResult({
        recognitionType,
        result: output.result,
        confidence: output.confidence,
        modelVersion: output.modelVersion,
        policy,
      });
      const confidenceBand = output.providerUnavailable ? "unavailable" : result.band;
      const decision = recognitionDecision(
        policy,
        output.confidence,
        output.requiresConfirmation,
      );
      const recognitionId = randomUUID();
      const interpretedValue = extractInterpretedValue(output.result);
      if (decision.usableForScoring && confidenceBand === "recognized") {
        issuedReceipt = issueScratchPadReceipt({
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          scratchPadSessionId: sessionId,
          recognitionId,
          artifactId,
          artifactRevision,
          lessonSessionId: policyInfo.lessonSessionId,
          lessonStepId: policyInfo.lessonStepId,
          scoringConstruct: policyInfo.scoringConstruct,
          resolutionMode: "recognized",
          resolvedAnswer: interpretedValue,
        });
      }
      const submitResultJson: Record<string, unknown> = { ...output.result };
      if (policyInfo.boundToLessonStep) {
        delete submitResultJson.expected;
      }
      await store.insertRecognition({
        id: recognitionId,
        sessionId,
        tenantId: session.tenantId,
        artifactId,
        artifactRevision,
        lessonSessionId: policyInfo.lessonSessionId,
        lessonStepId: policyInfo.lessonStepId,
        scoringConstruct: policyInfo.scoringConstruct,
        resolutionMode: issuedReceipt ? "recognized" : null,
        receiptDigest: issuedReceipt?.receiptDigest ?? null,
        recognitionType,
        resultJson: submitResultJson,
        confidence: result.confidence,
        confidenceBand,
        modelVersion: output.modelVersion,
        scoringRule: output.scoringRule,
        requiresHumanReview: result.requiresHumanReview,
      });
      recognitionSummary = {
        recognitionId,
        recognitionType,
        confidenceBand,
        requiresHumanReview: result.requiresHumanReview,
        nextStep: decision.nextStep,
        scoringConstruct: policyInfo.scoringConstruct,
        interpretedValue,
        providerUnavailable: Boolean(output.providerUnavailable),
        ...(result.band !== "recognized" || output.requiresConfirmation
          ? { recourseOptions: [...SCRATCH_PAD_RECOURSE_OPTIONS] }
          : {}),
      };
      await audit(request, "SCRATCH_PAD_RECOGNITION_RUN", session, {
        sessionId,
        recognitionType,
        confidenceBand,
        requiresHumanReview: result.requiresHumanReview,
      });
    }

    await audit(request, "SCRATCH_PAD_SUBMITTED", session, {
      sessionId,
      strokeCount: activeInkCount,
      objectCount: rawSnapshot.objects.length,
      durationMs: stats.durationMs,
      mode: session.mode,
      template: session.template,
    });

    return {
      submitted: true,
      duplicate: false,
      artifactId,
      artifactRevision,
      strokeCount: activeInkCount,
      objectCount: rawSnapshot.objects.length,
      durationMs: stats.durationMs,
      description: describeSnapshot(renderSnapshot),
      recognition: recognitionSummary,
      ...(issuedReceipt ? { receipt: issuedReceipt } : {}),
    };
  });

  /* ---------------------------------------------------------------- */
  /* Recognize on demand                                               */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/recognize", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as {
      recognitionType?: string;
      expected?: string | string[];
      operationId?: string;
    };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    // Discovery release, before any recognizer call or replay.
    if (await holdUntilDiscoveryReleased(db, reply, loaded.access.tenantId, loaded.access.learnerId)) return;
    const { session } = loaded;

    const modeDef = SCRATCH_PAD_MODES[session.mode as ScratchPadMode];
    const policy = session.recognitionPolicy as ScratchPadRecognitionPolicy;
    if (!modeDef?.recognitionEnabled || policy === "none") {
      return reply.code(400).send({ error: "recognition_not_enabled_for_session" });
    }
    const recognitionType = (body.recognitionType ??
      modeDef.recognitionTypes[0]) as ScratchPadRecognitionType;
    if (!modeDef.recognitionTypes.includes(recognitionType)) {
      return reply.code(400).send({ error: "recognition_type_not_supported_by_mode" });
    }

    const opId = sanitizeText(body.operationId, 128) || null;
    if (opId) {
      const existingOp = await store.findRecognitionByOperation(sessionId, opId);
      if (existingOp) {
        if (existingOp.recognitionType !== recognitionType) {
          return reply.code(409).send({ error: "operation_conflict" });
        }
        const rawRes = (existingOp.resultJson ?? {}) as Record<string, unknown>;
        const isProposal =
          existingOp.scoringRule === "owned_reader_proposal_requires_confirmation";
        const decision = recognitionDecision(policy, existingOp.confidence, isProposal);
        return {
          recognitionId: existingOp.id,
          duplicate: true,
          recognitionType: existingOp.recognitionType,
          confidence: existingOp.confidence,
          confidenceBand: existingOp.confidenceBand,
          requiresHumanReview: existingOp.requiresHumanReview,
          scoringConstruct: existingOp.scoringConstruct ?? null,
          interpretedValue: extractInterpretedValue(rawRes),
          decision,
          result: rawRes,
          ...(existingOp.confidenceBand !== "recognized" || isProposal
            ? {
                draftRetained: true,
                recourseOptions: [...SCRATCH_PAD_RECOURSE_OPTIONS],
              }
            : {}),
        };
      }
    }

    const [storedPages, links, latestArtifact] = await Promise.all([
      store.getPages(sessionId),
      store.getActivityLinks(sessionId),
      store.latestArtifact(sessionId),
    ]);
    const pages = await resolveScratchPadPagesOrRespond(reply, storedPages, session);
    if (!pages) return;
    const policyInfo = await resolveScratchPadItemPolicy(db, session, links);
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: pages.flatMap((p: any) => (p.strokesJson as any[]) ?? []),
      objects: pages.flatMap((p: any) => (p.objectsJson as any[]) ?? []),
    };

    // G7: Server-authoritative item policy — never let a client override a
    // bound lesson step's expected answer key.
    const authoritativeExpected = policyInfo.boundToLessonStep
      ? policyInfo.serverExpectedAnswers
      : body.expected;

    const output = await recognizeSnapshot({
      recognitionType,
      snapshot,
      expected: authoritativeExpected,
      learnerId: session.learnerId,
      subjectId: session.subjectId,
      prompt: session.prompt,
    });
    const result = buildRecognitionResult({
      recognitionType,
      result: output.result,
      confidence: output.confidence,
      modelVersion: output.modelVersion,
      policy,
    });
    const decision = recognitionDecision(
      policy,
      output.confidence,
      output.requiresConfirmation,
    );
    const recognitionId = randomUUID();
    const artifactRevision = latestArtifact?.artifactRevision ?? 1;
    const interpretedValue = extractInterpretedValue(output.result);

    // Protect server answer keys: never echo serverExpectedAnswers into resultJson.
    const sanitizedResultJson: Record<string, unknown> = {
      ...output.result,
      ...(policyInfo.boundToLessonStep && Array.isArray(authoritativeExpected)
        ? { policySource: "lesson_step_server_held" }
        : {}),
    };
    if (policyInfo.boundToLessonStep) {
      delete sanitizedResultJson.expected;
    }

    let receipt: ScratchPadAttemptReceipt | null = null;
    if (decision.usableForScoring && result.band === "recognized") {
      receipt = issueScratchPadReceipt({
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        scratchPadSessionId: sessionId,
        recognitionId,
        artifactId: latestArtifact?.id ?? null,
        artifactRevision,
        lessonSessionId: policyInfo.lessonSessionId,
        lessonStepId: policyInfo.lessonStepId,
        scoringConstruct: policyInfo.scoringConstruct,
        resolutionMode: "recognized",
        resolvedAnswer: interpretedValue,
      });
    }

    await store.insertRecognition({
      id: recognitionId,
      sessionId,
      tenantId: session.tenantId,
      artifactId: latestArtifact?.id ?? null,
      artifactRevision,
      lessonSessionId: policyInfo.lessonSessionId,
      lessonStepId: policyInfo.lessonStepId,
      operationId: opId,
      scoringConstruct: policyInfo.scoringConstruct,
      resolutionMode: receipt ? "recognized" : null,
      receiptDigest: receipt?.receiptDigest ?? null,
      recognitionType,
      resultJson: sanitizedResultJson,
      confidence: result.confidence,
      confidenceBand: result.band,
      modelVersion: output.modelVersion,
      scoringRule: output.scoringRule,
      requiresHumanReview: result.requiresHumanReview,
    });
    await audit(request, "SCRATCH_PAD_RECOGNITION_RUN", session, {
      sessionId,
      recognitionType,
      confidenceBand: result.band,
      requiresHumanReview: result.requiresHumanReview,
    });

    const correctness = correctnessFrom(output.result);
    if (
      decision.usableForScoring &&
      correctness !== null &&
      session.skillId &&
      !policyInfo.boundToLessonStep
    ) {
      void emitScratchPadMasteryObservation({
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        skillId: session.skillId,
        subjectId: session.subjectId,
        correct: correctness,
      });
    }

    const needsRecourse =
      result.band !== "recognized" ||
      Boolean(output.providerUnavailable) ||
      Boolean(output.requiresConfirmation);

    return {
      recognitionId,
      recognitionType,
      confidence: result.confidence,
      confidenceBand: result.band,
      requiresHumanReview: result.requiresHumanReview,
      scoringConstruct: policyInfo.scoringConstruct,
      interpretedValue,
      providerUnavailable: Boolean(output.providerUnavailable),
      draftRetained: needsRecourse,
      ...(needsRecourse ? { recourseOptions: [...SCRATCH_PAD_RECOURSE_OPTIONS] } : {}),
      ...(receipt ? { receipt } : {}),
      decision,
      result: sanitizedResultJson,
    };
  });

  /* ---------------------------------------------------------------- */
  /* Confirm recognition / apply recourse + issue signed receipt       */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/confirm", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as {
      recognitionId?: string;
      operationId?: string;
      resolutionMode?: string;
      correctedValue?: string;
      inputMode?: string;
    };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    // Discovery release, before the receipt, scoring and mastery observation.
    if (await holdUntilDiscoveryReleased(db, reply, loaded.access.tenantId, loaded.access.learnerId)) return;
    const { session, access } = loaded;
    if (!body.recognitionId) return reply.code(400).send({ error: "recognitionId required" });

    const requestedMode = (body.resolutionMode ?? "confirm_interpreted") as ScratchPadRecourseMode;
    if (!ALLOWED_RECOURSE_MODES.has(requestedMode)) {
      return reply.code(400).send({ error: "invalid_resolution_mode" });
    }
    if (
      requestedMode === "stated_answer" &&
      !isConfirmedAnswerInputMode(body.inputMode)
    ) {
      return reply.code(400).send({ error: "inputMode required for stated_answer" });
    }
    if (
      body.inputMode !== undefined &&
      !isConfirmedAnswerInputMode(body.inputMode)
    ) {
      return reply.code(400).send({ error: "invalid_input_mode" });
    }
    const confirmedInputMode = isConfirmedAnswerInputMode(body.inputMode)
      ? body.inputMode
      : undefined;

    const targetRec = await store.getRecognition(body.recognitionId);
    if (!targetRec || targetRec.sessionId !== sessionId) {
      return reply.code(404).send({ error: "recognition_not_found" });
    }

    const sanitizedCorrection =
      body.correctedValue !== undefined ? sanitizeText(body.correctedValue, 500) : null;
    if (
      (requestedMode === "correct_text" ||
        requestedMode === "typed_fallback" ||
        requestedMode === "switch_fallback" ||
        requestedMode === "stated_answer") &&
      !sanitizedCorrection
    ) {
      return reply.code(400).send({ error: "correctedValue required for recourse mode" });
    }

    const priorResultJson = (targetRec.resultJson ?? {}) as Record<string, unknown>;
    const priorInterpreted = extractInterpretedValue(priorResultJson);
    const resolvedAnswer =
      requestedMode === "confirm_interpreted"
        ? sanitizedCorrection || priorInterpreted
        : requestedMode === "rewrite_ink"
          ? null
          : sanitizedCorrection;

    const opId = sanitizeText(body.operationId, 128) || null;
    const by = access.relationship === "learner" ? "learner" : "adult";

    if (opId) {
      const existingOp = await store.findRecognitionByOperation(sessionId, opId);
      if (existingOp) {
        const existingResolved = extractInterpretedValue(
          (existingOp.resultJson ?? {}) as Record<string, unknown>,
        );
        const existingInputMode = (
          (existingOp.resultJson ?? {}) as Record<string, unknown>
        ).confirmedInputMode;
        if (
          existingOp.id !== body.recognitionId ||
          existingOp.resolutionMode !== requestedMode ||
          existingResolved !== resolvedAnswer ||
          existingInputMode !== confirmedInputMode
        ) {
          return reply.code(409).send({ error: "operation_conflict" });
        }
        return {
          confirmed: true,
          duplicate: true,
          by,
          recognitionId: existingOp.id,
          learnerConfirmed: existingOp.learnerConfirmed,
          adultConfirmed: existingOp.adultConfirmed,
          resolutionMode: existingOp.resolutionMode,
          scoringConstruct: existingOp.scoringConstruct,
          selectedAnswer: existingResolved,
          ...(existingOp.receiptDigest
            ? {
                receipt: {
                  scratchPadSessionId: sessionId,
                  recognitionId: existingOp.id,
                  artifactId: existingOp.artifactId ?? null,
                  artifactRevision: existingOp.artifactRevision ?? 1,
                  lessonSessionId: existingOp.lessonSessionId ?? null,
                  lessonStepId: existingOp.lessonStepId ?? null,
                  scoringConstruct: existingOp.scoringConstruct ?? "academic_equivalent",
                  resolutionMode: existingOp.resolutionMode ?? requestedMode,
                  receiptDigest: existingOp.receiptDigest,
                  issuedAt: new Date(existingOp.createdAt ?? Date.now()).toISOString(),
                },
              }
            : {}),
        };
      }
    }

    // Reject conflicting resolution on an already-resolved recognition row with a different mode/answer.
    if (
      targetRec.resolutionMode &&
      targetRec.resolutionMode !== "recognized" &&
      (targetRec.resolutionMode !== requestedMode || priorInterpreted !== resolvedAnswer)
    ) {
      return reply.code(409).send({ error: "conflicting_resolution" });
    }

    const [links, latestArtifact] = await Promise.all([
      store.getActivityLinks(sessionId),
      store.latestArtifact(sessionId),
    ]);
    const policyInfo = await resolveScratchPadItemPolicy(db, session, links);
    const artifactRevision = latestArtifact?.artifactRevision ?? targetRec.artifactRevision ?? 1;

    if (requestedMode === "rewrite_ink") {
      if (session.status === "submitted") {
        await store.patchSession(sessionId, { status: "active", submittedAt: null });
      }
      const updated = await store.confirmRecognition(body.recognitionId, by, {
        operationId: opId,
        artifactId: latestArtifact?.id ?? null,
        artifactRevision,
        lessonSessionId: policyInfo.lessonSessionId,
        lessonStepId: policyInfo.lessonStepId,
        scoringConstruct: policyInfo.scoringConstruct,
        resolutionMode: "rewrite_ink",
        receiptDigest: null,
        resultJson: {
          ...priorResultJson,
          ...(confirmedInputMode ? { confirmedInputMode } : {}),
          correctionProvenance: {
            resolutionMode: "rewrite_ink",
            confirmedBy: by,
            actorRole: access.relationship,
            operationId: opId,
            resolvedAt: new Date().toISOString(),
            ...(confirmedInputMode ? { inputMode: confirmedInputMode } : {}),
          },
        },
      });
      return {
        confirmed: true,
        reopenedForRewrite: true,
        by,
        recognitionId: body.recognitionId,
        learnerConfirmed: updated?.learnerConfirmed ?? false,
        adultConfirmed: updated?.adultConfirmed ?? false,
        resolutionMode: "rewrite_ink",
        scoringConstruct: policyInfo.scoringConstruct,
      };
    }

    const mathBound =
      policyInfo.boundToLessonStep &&
      targetRec.recognitionType === "math_expression" &&
      policyInfo.scoringConstruct === "academic_equivalent";
    const evaluatedMatch = policyInfo.boundToLessonStep
      ? evaluateAgainstExpected(
          resolvedAnswer,
          policyInfo.serverExpectedAnswers,
          mathBound ? "math_expression" : undefined,
        )
      : correctnessFrom(priorResultJson);

    const nonEquivalentFallback =
      policyInfo.scoringConstruct === "handwriting_strokes_required" &&
      (requestedMode === "typed_fallback" ||
        requestedMode === "switch_fallback" ||
        requestedMode === "stated_answer");

    const receipt = issueScratchPadReceipt({
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      scratchPadSessionId: sessionId,
      recognitionId: body.recognitionId,
      artifactId: latestArtifact?.id ?? null,
      artifactRevision,
      lessonSessionId: policyInfo.lessonSessionId,
      lessonStepId: policyInfo.lessonStepId,
      scoringConstruct: policyInfo.scoringConstruct,
      resolutionMode: requestedMode,
      resolvedAnswer,
    });

    const nextResultJson: Record<string, unknown> = {
      ...priorResultJson,
      ...(resolvedAnswer !== null ? { resolvedAnswer, correctedValue: resolvedAnswer } : {}),
      ...(confirmedInputMode ? { confirmedInputMode } : {}),
      ...(evaluatedMatch !== null || mathBound ? { match: evaluatedMatch } : {}),
      participationOnly: nonEquivalentFallback,
      correctionProvenance: {
        resolutionMode: requestedMode,
        confirmedBy: by,
        actorRole: access.relationship,
        operationId: opId,
        resolvedAt: new Date().toISOString(),
        ...(confirmedInputMode ? { inputMode: confirmedInputMode } : {}),
      },
    };

    const confirmed = await store.confirmRecognition(body.recognitionId, by, {
      operationId: opId,
      artifactId: latestArtifact?.id ?? null,
      artifactRevision,
      lessonSessionId: policyInfo.lessonSessionId,
      lessonStepId: policyInfo.lessonStepId,
      scoringConstruct: policyInfo.scoringConstruct,
      resolutionMode: requestedMode,
      receiptDigest: receipt.receiptDigest,
      resultJson: nextResultJson,
    });
    if (!confirmed || confirmed.sessionId !== sessionId) {
      return reply.code(404).send({ error: "recognition_not_found" });
    }

    if (isReviewer(access)) {
      await store.insertReviewEvent({
        id: randomUUID(),
        sessionId,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        actorType: access.relationship,
        actorId: access.actorId,
        action: "confirmed_answer",
      });
    }

    const confirmedCorrectness = correctnessFrom(nextResultJson);
    if (
      session.recognitionPolicy === "scored" &&
      confirmedCorrectness !== null &&
      session.skillId &&
      !nonEquivalentFallback &&
      !policyInfo.boundToLessonStep
    ) {
      void emitScratchPadMasteryObservation({
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        skillId: session.skillId,
        subjectId: session.subjectId,
        correct: confirmedCorrectness,
      });
    }
    await audit(request, "SCRATCH_PAD_RECOGNITION_CONFIRMED", session, {
      recognitionId: body.recognitionId,
      by,
      scored: session.recognitionPolicy === "scored" && !nonEquivalentFallback,
    });
    return {
      confirmed: true,
      duplicate: false,
      by,
      recognitionId: body.recognitionId,
      learnerConfirmed: confirmed.learnerConfirmed,
      adultConfirmed: confirmed.adultConfirmed,
      resolutionMode: requestedMode,
      scoringConstruct: policyInfo.scoringConstruct,
      participationOnly: nonEquivalentFallback,
      selectedAnswer: resolvedAnswer,
      receipt,
    };
  });

  /* ---------------------------------------------------------------- */
  /* Preview stream (authenticated, ledgered)                          */
  /* ---------------------------------------------------------------- */
  app.get("/api/learning/scratch-pad/sessions/:sessionId/preview", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session, access } = loaded;

    const artifact = await store.latestArtifact(sessionId);
    let key = artifact?.previewStorageKey || "";
    let object = key ? await getScratchPadObject(key) : null;
    if (!object) {
      const storedPages = await store.getPages(sessionId);
      const pages = await resolveScratchPadPagesOrRespond(reply, storedPages, session);
      if (!pages) return;
      const snapshot: ScratchPadCanvasSnapshot = {
        strokes: effectiveInkStrokes(pages.flatMap((p: any) => (p.strokesJson as any[]) ?? [])),
        objects: pages.flatMap((p: any) => (p.objectsJson as any[]) ?? []),
      };
      const templateDef = SCRATCH_PAD_TEMPLATES[session.template as ScratchPadTemplate];
      object = {
        body: Buffer.from(
          renderPreviewSvg(snapshot, {
            width: PREVIEW_WIDTH,
            height: PREVIEW_HEIGHT,
            background: templateDef?.background ?? "plain",
            guideSpacing: templateDef?.guideSpacing,
          }),
          "utf8",
        ),
        contentType: "image/svg+xml",
      };
      key = "";
    } else if (!keyBelongsTo(key, session.tenantId, session.learnerId)) {
      return reply.code(403).send({ error: "Forbidden" });
    }

    if (isReviewer(access)) {
      await store.insertReviewEvent({
        id: randomUUID(),
        sessionId,
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        actorType: access.relationship,
        actorId: access.actorId,
        action: "previewed",
      });
    }

    reply.header("content-type", object.contentType);
    reply.header("cache-control", "private, no-store");
    return reply.send(object.body);
  });

  /* ---------------------------------------------------------------- */
  /* Feedback (adults + tutor service)                                 */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/feedback", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as {
      feedbackText?: string;
      rubric?: Record<string, unknown>;
      actorType?: string;
    };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session, access } = loaded;

    if (access.relationship === "learner") {
      return reply.code(403).send({ error: "learners_cannot_post_feedback" });
    }
    const feedbackText = sanitizeText(body.feedbackText, 4000);
    if (!feedbackText) return reply.code(400).send({ error: "feedbackText required" });

    const actorType =
      access.relationship === "service"
        ? sanitizeText(body.actorType, 32) || "tutor"
        : access.relationship;
    const feedbackId = randomUUID();
    await store.insertFeedback({
      id: feedbackId,
      sessionId,
      tenantId: session.tenantId,
      actorType,
      actorId: access.actorId,
      feedbackText,
      rubricJson:
        body.rubric && typeof body.rubric === "object" ? body.rubric : {},
    });
    if (session.status === "submitted") {
      await store.patchSession(sessionId, { status: "reviewed" });
    }
    await store.insertReviewEvent({
      id: randomUUID(),
      sessionId,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      actorType,
      actorId: access.actorId,
      action: "feedback_given",
    });
    await audit(request, "SCRATCH_PAD_FEEDBACK_GIVEN", session, {
      sessionId,
      actorRole: actorType,
    });
    return reply.code(201).send({ feedbackId, actorType });
  });

  /* ---------------------------------------------------------------- */
  /* Export                                                            */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/export", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { format?: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session, access } = loaded;

    // INK-03: an export is a stored object too.
    if (refuseWhenStorageUnconfigured(reply, "export", session)) return;

    const format = body.format === "json" ? "json" : "svg";
    const storedPages = await store.getPages(sessionId);
    const pages = await resolveScratchPadPagesOrRespond(reply, storedPages, session);
    if (!pages) return;
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: effectiveInkStrokes(pages.flatMap((p: any) => (p.strokesJson as any[]) ?? [])),
      objects: pages.flatMap((p: any) => (p.objectsJson as any[]) ?? []),
    };
    const exportId = randomUUID();
    const key = buildArtifactKey(
      session.tenantId,
      session.learnerId,
      sessionId,
      `export-${exportId}.${format}`,
    );
    if (format === "json") {
      await putScratchPadObject(
        key,
        JSON.stringify({ version: 1, sessionId, pages }),
        "application/json",
      );
    } else {
      const templateDef = SCRATCH_PAD_TEMPLATES[session.template as ScratchPadTemplate];
      await putScratchPadObject(
        key,
        renderPreviewSvg(snapshot, {
          width: PREVIEW_WIDTH * 2,
          height: PREVIEW_HEIGHT * 2,
          background: templateDef?.background ?? "plain",
          guideSpacing: templateDef?.guideSpacing,
        }),
        "image/svg+xml",
      );
    }
    await store.insertExport({
      id: exportId,
      sessionId,
      tenantId: session.tenantId,
      format,
      storageKey: key,
      requestedBy: access.actorId,
      requestedByRole: access.relationship,
    });
    await store.insertReviewEvent({
      id: randomUUID(),
      sessionId,
      tenantId: session.tenantId,
      learnerId: session.learnerId,
      actorType: access.relationship,
      actorId: access.actorId,
      action: "exported",
    });
    await audit(request, "SCRATCH_PAD_EXPORTED", session, {
      sessionId,
      exportFormat: format,
      actorRole: access.relationship,
    });
    return reply.code(201).send({ exportId, format });
  });

  app.get(
    "/api/learning/scratch-pad/sessions/:sessionId/exports/:exportId",
    async (request, reply) => {
      const { sessionId, exportId } = request.params as {
        sessionId: string;
        exportId: string;
      };
      const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
      if (!loaded) return;
      const { session, access } = loaded;
      const exportRow = await store.getExport(sessionId, exportId);
      if (!exportRow) return reply.code(404).send({ error: "export_not_found" });
      if (!keyBelongsTo(exportRow.storageKey, session.tenantId, session.learnerId)) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      const object = await getScratchPadObject(exportRow.storageKey);
      if (!object) return reply.code(404).send({ error: "export_not_found" });
      if (isReviewer(access)) {
        await store.insertReviewEvent({
          id: randomUUID(),
          sessionId,
          tenantId: session.tenantId,
          learnerId: session.learnerId,
          actorType: access.relationship,
          actorId: access.actorId,
          action: "export_downloaded",
        });
        await audit(request, "SCRATCH_PAD_REVIEW_ACCESSED", session, {
          sessionId,
          actorRole: access.relationship,
          action: "export_downloaded",
        });
      }
      reply.header("content-type", object.contentType);
      reply.header("cache-control", "private, no-store");
      return reply.send(object.body);
    },
  );

  /* ---------------------------------------------------------------- */
  /* History + lesson listing                                          */
  /* ---------------------------------------------------------------- */
  app.get("/api/learning/scratch-pad/learners/:learnerId/history", async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const query = (request.query ?? {}) as { limit?: string };
    const access = await requireScratchPadAccess(db, request, reply, learnerId);
    if (!access) return;
    const limit = Math.min(
      MAX_HISTORY_LIMIT,
      Math.max(1, Number.parseInt(query.limit ?? "20", 10) || 20),
    );
    const sessions = await store.listHistory(access.tenantId, access.learnerId, limit);
    const history = await Promise.all(
      sessions.map(async (session: any) => {
        const [feedback, recognition] = await Promise.all([
          store.listFeedback(session.id),
          store.listRecognition(session.id),
        ]);
        return {
          session,
          feedbackCount: feedback.length,
          latestFeedback: feedback[0]
            ? {
                actorType: feedback[0].actorType,
                feedbackText: feedback[0].feedbackText,
                createdAt: feedback[0].createdAt,
              }
            : null,
          recognitionSummary: recognition[0]
            ? {
                confidenceBand: recognition[0].confidenceBand,
                requiresHumanReview: recognition[0].requiresHumanReview,
              }
            : null,
        };
      }),
    );
    if (isReviewer(access) && sessions.length > 0) {
      await audit(request, "SCRATCH_PAD_REVIEW_ACCESSED", sessions[0], {
        actorRole: access.relationship,
        action: "history_listed",
      });
    }
    return { learnerId: access.learnerId, history };
  });

  app.get("/api/learning/scratch-pad/lessons/:lessonId", async (request, reply) => {
    const { lessonId } = request.params as { lessonId: string };
    const query = (request.query ?? {}) as { learnerId?: string };
    const access = await requireScratchPadAccess(db, request, reply, query.learnerId);
    if (!access) return;
    const sessions = (await store.listByLesson(access.tenantId, lessonId)).filter(
      (s: any) => s.learnerId === access.learnerId,
    );
    return { lessonId, sessions };
  });
}
