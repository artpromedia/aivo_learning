/**
 * Scratch pad routes — the durable learner work-surface API.
 *
 * POST   /api/learning/scratch-pad/sessions                     create (learner scope)
 * GET    /api/learning/scratch-pad/sessions/:sessionId          load (adult reads ledgered)
 * PATCH  /api/learning/scratch-pad/sessions/:sessionId          status transitions
 * POST   /api/learning/scratch-pad/sessions/:sessionId/strokes  autosave delta (idempotent)
 * POST   /api/learning/scratch-pad/sessions/:sessionId/autosave alias of /strokes
 * POST   /api/learning/scratch-pad/sessions/:sessionId/submit   finalize + artifact + preview
 * POST   /api/learning/scratch-pad/sessions/:sessionId/recognize confidence-aware recognition
 * POST   /api/learning/scratch-pad/sessions/:sessionId/confirm  learner/adult confirmation
 * GET    /api/learning/scratch-pad/sessions/:sessionId/preview  authenticated artifact stream
 * POST   /api/learning/scratch-pad/sessions/:sessionId/feedback adult/tutor feedback
 * POST   /api/learning/scratch-pad/sessions/:sessionId/export   svg/json export
 * GET    /api/learning/scratch-pad/sessions/:sessionId/exports/:exportId  stream export
 * GET    /api/learning/scratch-pad/learners/:learnerId/history  session history
 * GET    /api/learning/scratch-pad/lessons/:lessonId            sessions for a lesson
 *
 * Guarantees: relationship-aware learner scope on every route; idempotent
 * autosave/submit; artifacts served only through authenticated streaming
 * (no public URLs); adult access ledgered in scratch_pad_review_events AND
 * the hash-chained audit trail; recognition can never mark a learner wrong
 * on low confidence; analytics payloads carry counts only.
 */
import { FastifyInstance, FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import {
  SCRATCH_PAD_MODES,
  SCRATCH_PAD_TEMPLATES,
  buildRecognitionResult,
  decideRecognitionOutcome,
  describeSnapshot,
  computeStrokeStats,
  gradeBandToAgeTier,
  resolveAdaptation,
  sanitizeAnalyticsPayload,
  validateStrokes,
  renderPreviewSvg,
  type ScratchPadAutosavePayload,
  type ScratchPadCanvasSnapshot,
  type ScratchPadLearnerProfile,
  type ScratchPadMode,
  type ScratchPadRecognitionPolicy,
  type ScratchPadRecognitionType,
  type ScratchPadTemplate,
} from "@aivo/scratch-pad";
import { emitLessonAudit, type LessonRunAuditEventType } from "../lib/audit.js";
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
} from "../lib/scratch-pad-storage.js";
import { recognizeSnapshot } from "../services/scratch-pad-recognizer.js";
import { emitScratchPadMasteryObservation } from "../lib/scratch-pad-mastery.js";
import {
  DrizzleScratchPadStore,
  type ScratchPadStore,
} from "../services/scratch-pad-store.js";

const MAX_HISTORY_LIMIT = 50;
const PREVIEW_WIDTH = 640;
const PREVIEW_HEIGHT = 400;

/**
 * Autosave rate limit: per-session sliding window (writes are cheap but a
 * runaway client must not be able to flood the ledger). 60 saves/min is far
 * above the 4s autosave cadence.
 */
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
  // Bound the map so long-lived processes don't grow without limit.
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
  supportLevel?: string;
  profileVersion?: number;
  accessPlanVersion?: string;
  gradeBand?: string;
  profile?: Partial<ScratchPadLearnerProfile>;
}

/** Boolean correctness from a recognition result, when deterministically known. */
function correctnessFrom(result: Record<string, unknown>): boolean | null {
  if (typeof result.match === "boolean") return result.match;
  if (typeof result.correctness === "boolean") return result.correctness;
  return null;
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const text = value.slice(0, maxLength);
  // Reject markup rather than trying to strip it (protocol rule: plain text).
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
    // Authenticate before distinguishing not-found so session ids can't be
    // enumerated anonymously.
    const access = await requireScratchPadAccess(db, request, reply, "__none__");
    if (access) reply.code(404).send({ error: "session_not_found" });
    return null;
  }
  const access = await requireScratchPadAccess(db, request, reply, session.learnerId);
  if (!access) return null;
  return { session, access };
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
      // Analytics/audit detail payloads carry counts + ids only.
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
    const recognitionPolicy = (body.recognitionPolicy ??
      mode.defaultRecognitionPolicy) as ScratchPadRecognitionPolicy;
    if (!["none", "assistive", "scored", "human_review"].includes(recognitionPolicy)) {
      return reply.code(400).send({ error: "invalid_recognition_policy" });
    }

    // Adaptation resolves from the learner profile ONLY — plan tier is
    // deliberately not an input (equal personalization on every plan).
    const profile: ScratchPadLearnerProfile = {
      ageTier: gradeBandToAgeTier(body.gradeBand),
      ...(body.profile ?? {}),
    };
    const adaptation = resolveAdaptation(profile, mode, SCRATCH_PAD_TEMPLATES[template]);

    const sessionId = randomUUID();
    const pageId = randomUUID();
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
      adaptation: adaptation as unknown as Record<string, unknown>,
      pageId,
      activityLink:
        body.lessonId || body.beatId || body.surfaceId
          ? {
              id: randomUUID(),
              lessonSessionId: sanitizeText(body.lessonSessionId, 128),
              beatId: sanitizeText(body.beatId, 128),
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
  /* Load session (adult reads are ledgered)                           */
  /* ---------------------------------------------------------------- */
  app.get("/api/learning/scratch-pad/sessions/:sessionId", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session, access } = loaded;

    const [pages, feedback, recognition, artifact] = await Promise.all([
      store.getPages(sessionId),
      store.listFeedback(sessionId),
      store.listRecognition(sessionId),
      store.latestArtifact(sessionId),
    ]);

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
      recognition: recognition.map((r: any) => ({
        id: r.id,
        recognitionType: r.recognitionType,
        confidence: r.confidence,
        confidenceBand: r.confidenceBand,
        requiresHumanReview: r.requiresHumanReview,
        learnerConfirmed: r.learnerConfirmed,
        adultConfirmed: r.adultConfirmed,
        createdAt: r.createdAt,
      })),
      artifact: artifact
        ? {
            id: artifact.id,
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
  /* Patch (status transitions)                                        */
  /* ---------------------------------------------------------------- */
  app.patch("/api/learning/scratch-pad/sessions/:sessionId", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { status?: string; prompt?: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session } = loaded;

    const patch: Record<string, unknown> = {};
    if (body.status != null) {
      const allowed: Record<string, string[]> = {
        active: ["abandoned", "draft"],
        draft: ["active", "abandoned"],
        submitted: ["reviewed"],
        abandoned: ["active"],
        reviewed: [],
      };
      if (!allowed[session.status]?.includes(body.status)) {
        return reply.code(409).send({ error: "invalid_status_transition" });
      }
      patch.status = body.status;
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
  /* Autosave (idempotent delta apply)                                 */
  /* ---------------------------------------------------------------- */
  const handleAutosave = async (request: FastifyRequest, reply: any) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session } = loaded;
    if (session.status === "submitted" || session.status === "reviewed") {
      return reply.code(409).send({ error: "session_already_submitted" });
    }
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
    const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
    const strokeIssues = validateStrokes(strokes);
    if (strokeIssues.length > 0) {
      return reply.code(422).send({ error: "invalid_strokes", issues: strokeIssues.slice(0, 5) });
    }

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
      );
      if (result.applied && !result.duplicate) {
        // Audit only applied (non-duplicate) deltas; replays stay silent so
        // the hash chain records each canvas change exactly once.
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
      if ((error as Error).message === "page_not_found") {
        return reply.code(404).send({ error: "page_not_found" });
      }
      throw error;
    }
  };
  app.post("/api/learning/scratch-pad/sessions/:sessionId/strokes", handleAutosave);
  app.post("/api/learning/scratch-pad/sessions/:sessionId/autosave", handleAutosave);

  /* ---------------------------------------------------------------- */
  /* Submit — merge pages, persist artifact + preview, run recognition */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/submit", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session } = loaded;

    // Idempotent: a re-submit returns the existing artifact untouched.
    if (session.status === "submitted" || session.status === "reviewed") {
      const artifact = await store.latestArtifact(sessionId);
      return { submitted: true, duplicate: true, artifactId: artifact?.id ?? null };
    }

    const pages = await store.getPages(sessionId);
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: pages.flatMap((p: any) => (p.strokesJson as any[]) ?? []),
      objects: pages.flatMap((p: any) => (p.objectsJson as any[]) ?? []),
    };
    const stats = computeStrokeStats(snapshot.strokes);
    const templateDef = SCRATCH_PAD_TEMPLATES[session.template as ScratchPadTemplate];

    // Vector artifact (source of truth) + SVG preview (fast review).
    const vectorKey = buildArtifactKey(
      session.tenantId,
      session.learnerId,
      sessionId,
      "vector-v1.json",
    );
    const previewKey = buildArtifactKey(
      session.tenantId,
      session.learnerId,
      sessionId,
      "preview.svg",
    );
    const vectorBody = JSON.stringify({
      version: 1,
      sessionId,
      mode: session.mode,
      template: session.template,
      pages: pages.map((p: any) => ({
        pageIndex: p.pageIndex,
        strokes: p.strokesJson,
        objects: p.objectsJson,
      })),
    });
    const preview = renderPreviewSvg(snapshot, {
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
      storageKey: vectorKey,
      previewStorageKey: previewKey,
      mimeType: "application/json",
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      durationMs: stats.durationMs,
      strokeCount: stats.strokeCount,
      pageCount: pages.length,
      byteSize: stored.byteSize,
    });
    await store.patchSession(sessionId, {
      status: "submitted",
      submittedAt: new Date(),
      pageCount: pages.length,
    });

    // Recognition per session policy — never blocks submission, never marks
    // wrong on low confidence.
    let recognitionSummary: Record<string, unknown> | null = null;
    const policy = session.recognitionPolicy as ScratchPadRecognitionPolicy;
    const modeDef = SCRATCH_PAD_MODES[session.mode as ScratchPadMode];
    if (policy !== "none" && modeDef?.recognitionEnabled && modeDef.recognitionTypes[0]) {
      const recognitionType = modeDef.recognitionTypes[0];
      const output = await recognizeSnapshot({
        recognitionType,
        snapshot,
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
      const decision = decideRecognitionOutcome(policy, output.confidence);
      await store.insertRecognition({
        id: randomUUID(),
        sessionId,
        tenantId: session.tenantId,
        recognitionType,
        resultJson: output.result,
        confidence: result.confidence,
        confidenceBand: result.band,
        modelVersion: output.modelVersion,
        scoringRule: output.scoringRule,
        requiresHumanReview: result.requiresHumanReview,
      });
      recognitionSummary = {
        recognitionType,
        confidenceBand: result.band,
        requiresHumanReview: result.requiresHumanReview,
        nextStep: decision.nextStep,
      };
      await audit(request, "SCRATCH_PAD_RECOGNITION_RUN", session, {
        sessionId,
        recognitionType,
        confidenceBand: result.band,
        requiresHumanReview: result.requiresHumanReview,
      });
    }

    await audit(request, "SCRATCH_PAD_SUBMITTED", session, {
      sessionId,
      strokeCount: stats.strokeCount,
      objectCount: snapshot.objects.length,
      durationMs: stats.durationMs,
      mode: session.mode,
      template: session.template,
    });

    return {
      submitted: true,
      duplicate: false,
      artifactId,
      strokeCount: stats.strokeCount,
      objectCount: snapshot.objects.length,
      durationMs: stats.durationMs,
      description: describeSnapshot(snapshot),
      recognition: recognitionSummary,
    };
  });

  /* ---------------------------------------------------------------- */
  /* Recognize on demand                                               */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/recognize", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { recognitionType?: string; expected?: string | string[] };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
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

    const pages = await store.getPages(sessionId);
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: pages.flatMap((p: any) => (p.strokesJson as any[]) ?? []),
      objects: pages.flatMap((p: any) => (p.objectsJson as any[]) ?? []),
    };
    const output = await recognizeSnapshot({
      recognitionType,
      snapshot,
      expected: body.expected,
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
    const decision = decideRecognitionOutcome(policy, output.confidence);
    const recognitionId = randomUUID();
    await store.insertRecognition({
      id: recognitionId,
      sessionId,
      tenantId: session.tenantId,
      recognitionType,
      resultJson: output.result,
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

    // Mastery evidence: ONLY scored policy + usable outcome + known
    // correctness. Low confidence records nothing (never marks wrong).
    const correctness = correctnessFrom(output.result);
    if (decision.usableForScoring && correctness !== null && session.skillId) {
      void emitScratchPadMasteryObservation({
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        sessionId,
        skillId: session.skillId,
        subjectId: session.subjectId,
        correct: correctness,
      });
    }

    return {
      recognitionId,
      recognitionType,
      confidence: result.confidence,
      confidenceBand: result.band,
      requiresHumanReview: result.requiresHumanReview,
      // The decision the tutor/runtime must respect — mayMarkIncorrect is
      // false everywhere except scored+recognized.
      decision,
      result: output.result,
    };
  });

  /* ---------------------------------------------------------------- */
  /* Confirm recognition (learner self-check / adult confirmation)     */
  /* ---------------------------------------------------------------- */
  app.post("/api/learning/scratch-pad/sessions/:sessionId/confirm", async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { recognitionId?: string };
    const loaded = await loadSessionWithAccess(store, db, request, reply, sessionId);
    if (!loaded) return;
    const { session, access } = loaded;
    if (!body.recognitionId) return reply.code(400).send({ error: "recognitionId required" });
    const confirmed = await store.confirmRecognition(
      body.recognitionId,
      access.relationship === "learner" ? "learner" : "adult",
    );
    if (!confirmed || confirmed.sessionId !== sessionId) {
      return reply.code(404).send({ error: "recognition_not_found" });
    }
    // A human confirmation makes the evidence usable for mastery when the
    // session was set up for scoring.
    const confirmedCorrectness = correctnessFrom(
      (confirmed.resultJson ?? {}) as Record<string, unknown>,
    );
    if (
      session.recognitionPolicy === "scored" &&
      confirmedCorrectness !== null &&
      session.skillId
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
      by: access.relationship === "learner" ? "learner" : "adult",
      scored: session.recognitionPolicy === "scored",
    });
    return {
      confirmed: true,
      by: access.relationship === "learner" ? "learner" : "adult",
      recognitionId: body.recognitionId,
      learnerConfirmed: confirmed.learnerConfirmed,
      adultConfirmed: confirmed.adultConfirmed,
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
      // Draft preview: render live from the current pages so review works
      // before submission too (nothing persisted for drafts).
      const pages = await store.getPages(sessionId);
      const snapshot: ScratchPadCanvasSnapshot = {
        strokes: pages.flatMap((p: any) => (p.strokesJson as any[]) ?? []),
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

    const format = body.format === "json" ? "json" : "svg";
    const pages = await store.getPages(sessionId);
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: pages.flatMap((p: any) => (p.strokesJson as any[]) ?? []),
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
      const { session } = loaded;
      const exportRow = await store.getExport(sessionId, exportId);
      if (!exportRow) return reply.code(404).send({ error: "export_not_found" });
      if (!keyBelongsTo(exportRow.storageKey, session.tenantId, session.learnerId)) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      const object = await getScratchPadObject(exportRow.storageKey);
      if (!object) return reply.code(404).send({ error: "export_not_found" });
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
    // Lesson listing requires a learnerId query to anchor the scope check —
    // lessons alone do not identify a tenant.
    const query = (request.query ?? {}) as { learnerId?: string };
    const access = await requireScratchPadAccess(db, request, reply, query.learnerId);
    if (!access) return;
    const sessions = (await store.listByLesson(access.tenantId, lessonId)).filter(
      (s: any) => s.learnerId === access.learnerId,
    );
    return { lessonId, sessions };
  });
}
