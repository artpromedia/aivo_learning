/**
 * Scratch pad (web BFF fallback) — serves the same contract as
 * learning-svc's /api/learning/scratch-pad/* routes on the in-app backend
 * (dev, PGlite e2e), sharing exact semantics through @aivo/scratch-pad:
 * registry validation, adaptation resolution, idempotent autosave merge,
 * confidence-aware local recognition (a failed recognition never marks a
 * learner wrong), SVG preview rendering, and count-only analytics payloads.
 * Learner scope via canParticipate; adult access is ledgered in
 * scratch_pad_review_events and audited.
 */
import { and, desc, eq } from "drizzle-orm";
import { createHash, createHmac } from "node:crypto";
import {
  SCRATCH_PAD_MODES,
  SCRATCH_PAD_RECOURSE_OPTIONS,
  SCRATCH_PAD_TEMPLATES,
  applyAutosavePayload,
  buildRecognitionResult,
  canonicalAutosaveDelta,
  computeStrokeStats,
  decideRecognitionOutcome,
  describeSnapshot,
  gradeBandToAgeTier,
  normalizeStrokes,
  recognizeSnapshotLocal,
  renderPreviewSvg,
  resolveAdaptation,
  sanitizeAnalyticsPayload,
  validateStrokes,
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
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { canParticipate } from "../special-needs/service";

const PREVIEW_WIDTH = 640;
const PREVIEW_HEIGHT = 400;
const MAX_HISTORY_LIMIT = 50;

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const text = value.slice(0, maxLength);
  if (/<\s*[a-z!/]/i.test(text)) return "";
  return text;
}

const isAdult = (actor: Actor) => actor.role !== "learner";

async function ledgerReview(
  db: Db,
  actor: Actor,
  session: { id: string; tenantId: string; learnerId: string },
  action: string,
): Promise<void> {
  await db.insert(s.scratchPadReviewEvents).values({
    sessionId: session.id,
    tenantId: session.tenantId,
    learnerId: session.learnerId,
    actorType: actor.role,
    actorId: actor.id,
    action,
  });
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: `scratch_pad_${action}`,
    resource: "learn/scratch-pad",
    subjectId: session.learnerId,
    details: sanitizeAnalyticsPayload({ sessionId: session.id, actorRole: actor.role }),
  });
}

export interface CreateScratchPadInput {
  mode: string;
  template?: string;
  prompt?: string;
  lessonId?: string;
  beatId?: string;
  surfaceId?: string;
  subjectId?: string;
  tutorKey?: string;
  skillId?: string;
  targetStandard?: string;
  expectedEvidence?: string[];
  recognitionPolicy?: string;
  supportLevel?: string;
  gradeBand?: string;
  profile?: Partial<ScratchPadLearnerProfile>;
}

export async function createScratchPadSession(
  db: Db,
  actor: Actor,
  learnerId: string,
  input: CreateScratchPadInput,
): Promise<{ session: s.ScratchPadSessionRow; pageId: string; adaptation: unknown; accessibilityAlternatives: string[] } | { error: string } | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;

  const mode = SCRATCH_PAD_MODES[input.mode as ScratchPadMode];
  if (!mode) return { error: "unknown_mode" };
  const template = (input.template ?? mode.canvasTemplate) as ScratchPadTemplate;
  if (!SCRATCH_PAD_TEMPLATES[template]) return { error: "unknown_template" };
  if (!mode.allowedTemplates.includes(template)) return { error: "template_not_allowed_for_mode" };
  if (input.tutorKey && !mode.tutors.includes(input.tutorKey as (typeof mode.tutors)[number])) {
    return { error: "mode_not_available_for_tutor" };
  }
  const recognitionPolicy = (input.recognitionPolicy ??
    mode.defaultRecognitionPolicy) as ScratchPadRecognitionPolicy;
  if (!["none", "assistive", "scored", "human_review"].includes(recognitionPolicy)) {
    return { error: "invalid_recognition_policy" };
  }

  // Grade band from the learner record when not passed explicitly. Plan tier
  // is deliberately NOT an input — personalization is identical on all plans.
  let gradeBand = input.gradeBand;
  if (!gradeBand) {
    const [learner] = await db
      .select({ grade: s.learners.grade })
      .from(s.learners)
      .where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)))
      .limit(1);
    gradeBand = learner?.grade?.replace(/grade\s*/i, "") ?? "3";
  }
  const profile: ScratchPadLearnerProfile = {
    ageTier: gradeBandToAgeTier(gradeBand),
    ...(input.profile ?? {}),
  };
  const adaptation = resolveAdaptation(profile, mode, SCRATCH_PAD_TEMPLATES[template]);

  const [session] = await db
    .insert(s.scratchPadSessions)
    .values({
      tenantId: actor.tenantId,
      learnerId,
      lessonId: sanitizeText(input.lessonId, 128),
      subjectId: sanitizeText(input.subjectId, 64),
      tutorKey: sanitizeText(input.tutorKey, 32),
      mode: mode.mode,
      template,
      prompt: sanitizeText(input.prompt, 2000),
      status: "active",
      supportLevel: ["high", "moderate", "light", "independent"].includes(input.supportLevel ?? "")
        ? (input.supportLevel as string)
        : "moderate",
      recognitionPolicy,
      skillId: sanitizeText(input.skillId, 128),
      targetStandard: sanitizeText(input.targetStandard, 128),
      adaptationJson: adaptation as unknown as Record<string, unknown>,
      beatId: sanitizeText(input.beatId, 128),
      surfaceId: sanitizeText(input.surfaceId, 128),
      expectedEvidenceJson: Array.isArray(input.expectedEvidence)
        ? input.expectedEvidence.slice(0, 20).map((e) => sanitizeText(e, 200))
        : [],
    })
    .returning();
  const [page] = await db
    .insert(s.scratchPadPages)
    .values({ sessionId: session.id, tenantId: actor.tenantId, pageIndex: 0, strokesJson: [], objectsJson: [] })
    .returning();

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "scratch_pad_session_created",
    resource: "learn/scratch-pad",
    subjectId: learnerId,
    details: sanitizeAnalyticsPayload({ sessionId: session.id, mode: mode.mode, template }),
  });

  return {
    session,
    pageId: page.id,
    adaptation,
    accessibilityAlternatives: mode.accessibilityAlternatives,
  };
}

async function loadSession(db: Db, sessionId: string): Promise<s.ScratchPadSessionRow | null> {
  const [session] = await db
    .select()
    .from(s.scratchPadSessions)
    .where(eq(s.scratchPadSessions.id, sessionId))
    .limit(1);
  if (!session || session.deletedAt) return null;
  return session;
}

export async function getScratchPadSession(db: Db, actor: Actor, sessionId: string) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;

  const pages = await db
    .select()
    .from(s.scratchPadPages)
    .where(eq(s.scratchPadPages.sessionId, sessionId))
    .orderBy(s.scratchPadPages.pageIndex);
  const feedback = await db
    .select()
    .from(s.scratchPadFeedback)
    .where(eq(s.scratchPadFeedback.sessionId, sessionId))
    .orderBy(desc(s.scratchPadFeedback.createdAt));
  const recognition = await db
    .select()
    .from(s.scratchPadRecognitionResults)
    .where(eq(s.scratchPadRecognitionResults.sessionId, sessionId))
    .orderBy(desc(s.scratchPadRecognitionResults.createdAt));

  if (isAdult(actor)) await ledgerReview(db, actor, session, "viewed");

  return {
    session,
    pages,
    feedback,
    recognition: recognition.map((r) => {
      const rj =
        r.resultJson && typeof r.resultJson === "object" && !Array.isArray(r.resultJson)
          ? (r.resultJson as Record<string, unknown>)
          : {};
      const interpretedValue =
        typeof rj.text === "string"
          ? rj.text
          : typeof rj.expression === "string"
            ? rj.expression
            : typeof rj.interpretedValue === "string"
              ? rj.interpretedValue
              : null;
      return {
        id: r.id,
        recognitionType: r.recognitionType,
        confidence: r.confidence,
        confidenceBand: r.confidenceBand,
        requiresHumanReview: r.requiresHumanReview,
        learnerConfirmed: r.learnerConfirmed,
        adultConfirmed: r.adultConfirmed,
        artifactRevision: r.artifactRevision,
        resolutionMode: r.resolutionMode ?? null,
        scoringConstruct: r.scoringConstruct ?? null,
        interpretedValue,
        selectedAnswer: typeof rj.selectedAnswer === "string" ? rj.selectedAnswer : interpretedValue,
        correctionProvenance:
          rj.correctionProvenance && typeof rj.correctionProvenance === "object"
            ? rj.correctionProvenance
            : null,
        createdAt: r.createdAt,
      };
    }),
  };
}

export async function patchScratchPadSession(
  db: Db,
  actor: Actor,
  sessionId: string,
  patch: { status?: string; prompt?: string },
) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;
  const updates: Record<string, unknown> = {};
  if (patch.status != null) {
    const allowed: Record<string, string[]> = {
      active: ["abandoned", "draft"],
      draft: ["active", "abandoned"],
      submitted: ["reviewed", "active"],
      abandoned: ["active"],
      reviewed: [],
    };
    if (!allowed[session.status]?.includes(patch.status)) return { error: "invalid_status_transition" };
    updates.status = patch.status;
  }
  if (patch.prompt != null) updates.prompt = sanitizeText(patch.prompt, 2000);
  if (Object.keys(updates).length === 0) return { error: "nothing_to_update" };
  await db
    .update(s.scratchPadSessions)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(s.scratchPadSessions.id, sessionId));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "scratch_pad_session_updated",
    resource: "learn/scratch-pad",
    subjectId: session.learnerId,
    details: sanitizeAnalyticsPayload({
      sessionId: session.id,
      statusFrom: session.status,
      statusTo: typeof updates.status === "string" ? updates.status : session.status,
      promptChanged: patch.prompt != null,
    }),
  });
  return { updated: true, session: await loadSession(db, sessionId) };
}

export async function autosaveScratchPad(
  db: Db,
  actor: Actor,
  sessionId: string,
  payload: ScratchPadAutosavePayload,
) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;
  if (session.status === "submitted" || session.status === "reviewed") {
    return { error: "session_already_submitted", status: 409 as const };
  }
  if (payload.schemaVersion !== 1 || payload.sessionId !== sessionId) {
    return { error: "invalid_autosave_payload", status: 400 as const };
  }
  if (!Number.isInteger(payload.seq) || payload.seq < 1) {
    return { error: "invalid_seq", status: 400 as const };
  }
  const strokes = normalizeStrokes(Array.isArray(payload.strokes) ? payload.strokes : []);
  const strokeIssues = validateStrokes(strokes);
  if (strokeIssues.length > 0) {
    return { error: "invalid_strokes", status: 422 as const, issues: strokeIssues.slice(0, 5) };
  }

  const normalizedPayload: ScratchPadAutosavePayload = {
    ...payload,
    strokes,
    objects: Array.isArray(payload.objects) ? payload.objects.slice(0, 500) : [],
    removedStrokeIds: Array.isArray(payload.removedStrokeIds)
      ? payload.removedStrokeIds.slice(0, 2000)
      : [],
    removedObjectIds: Array.isArray(payload.removedObjectIds)
      ? payload.removedObjectIds.slice(0, 500)
      : [],
  };
  const payloadDigest = createHash("sha256")
    .update(canonicalAutosaveDelta(normalizedPayload))
    .digest("hex");

  return db.transaction(async (tx) => {
    const [page] = await tx
      .select()
      .from(s.scratchPadPages)
      .where(eq(s.scratchPadPages.id, payload.pageId))
      .limit(1);
    if (!page || page.sessionId !== sessionId) {
      return { error: "page_not_found", status: 404 as const };
    }

    // Idempotency & conflict check: (session, page, seq) ledger row is unique.
    const [existing] = await tx
      .select({
        id: s.scratchPadStrokes.id,
        payloadDigest: s.scratchPadStrokes.payloadDigest,
      })
      .from(s.scratchPadStrokes)
      .where(
        and(
          eq(s.scratchPadStrokes.sessionId, sessionId),
          eq(s.scratchPadStrokes.pageId, payload.pageId),
          eq(s.scratchPadStrokes.seq, payload.seq),
        ),
      )
      .limit(1);
    if (existing) {
      if (existing.payloadDigest && existing.payloadDigest !== payloadDigest) {
        return { error: "autosave_seq_conflict", status: 409 as const };
      }
      const currentStrokes = (page.strokesJson as unknown[]) ?? [];
      const currentObjects = (page.objectsJson as unknown[]) ?? [];
      return {
        applied: false,
        duplicate: true,
        lastSeq: session.lastSeq,
        strokeCount: currentStrokes.length,
        objectCount: currentObjects.length,
        savedAt: new Date().toISOString(),
      };
    }

    const merged = applyAutosavePayload(
      {
        strokes: (page.strokesJson as never[]) ?? [],
        objects: (page.objectsJson as never[]) ?? [],
      },
      normalizedPayload,
    );
    await tx
      .update(s.scratchPadPages)
      .set({ strokesJson: merged.strokes, objectsJson: merged.objects, updatedAt: new Date() })
      .where(eq(s.scratchPadPages.id, payload.pageId));
    await tx.insert(s.scratchPadStrokes).values({
      sessionId,
      pageId: payload.pageId,
      tenantId: session.tenantId,
      seq: payload.seq,
      payloadJson: normalizedPayload as unknown as Record<string, unknown>,
      payloadDigest,
      strokeCount: strokes.length,
    });
    const lastSeq = Math.max(session.lastSeq, payload.seq);
    await tx
      .update(s.scratchPadSessions)
      .set({ lastSeq, updatedAt: new Date() })
      .where(eq(s.scratchPadSessions.id, sessionId));

    return {
      applied: true,
      duplicate: false,
      lastSeq,
      strokeCount: merged.strokes.length,
      objectCount: merged.objects.length,
      savedAt: new Date().toISOString(),
    };
  });
}

async function mergedSnapshot(db: Db, sessionId: string): Promise<ScratchPadCanvasSnapshot> {
  const pages = await db
    .select()
    .from(s.scratchPadPages)
    .where(eq(s.scratchPadPages.sessionId, sessionId))
    .orderBy(s.scratchPadPages.pageIndex);
  return {
    strokes: pages.flatMap((p) => (p.strokesJson as never[]) ?? []),
    objects: pages.flatMap((p) => (p.objectsJson as never[]) ?? []),
  };
}

async function latestArtifactForSession(db: Db, sessionId: string) {
  const [artifact] = await db
    .select()
    .from(s.scratchPadArtifacts)
    .where(eq(s.scratchPadArtifacts.sessionId, sessionId))
    .orderBy(desc(s.scratchPadArtifacts.artifactRevision), desc(s.scratchPadArtifacts.createdAt))
    .limit(1);
  return artifact ?? null;
}

function inferScoringConstructForMode(mode: string): ScratchPadScoringConstruct {
  if (mode === "letter_writing" || mode === "number_writing") {
    return "handwriting_strokes_required";
  }
  return "academic_equivalent";
}

function signWebScratchPadReceipt(input: {
  sessionId: string;
  artifactId: string | null;
  artifactRevision: number;
  recognitionId: string;
  operationId: string;
  authorizedLearnerId: string;
  lessonSessionId: string | null;
  lessonStepId: string | null;
  scoringConstruct: ScratchPadScoringConstruct;
  resolutionMode: ScratchPadRecourseMode;
  selectedAnswer: string | null;
  issuedAt: string;
}): ScratchPadAttemptReceipt {
  const secret =
    process.env.SCRATCH_PAD_RECEIPT_SECRET ??
    process.env.INTERNAL_API_SECRET ??
    "aivo-scratch-pad-receipt-dev-secret";
  const canonical = JSON.stringify([
    input.sessionId,
    input.artifactId ?? "",
    input.artifactRevision,
    input.recognitionId,
    input.operationId,
    input.authorizedLearnerId,
    input.lessonSessionId ?? "",
    input.lessonStepId ?? "",
    input.scoringConstruct,
    input.resolutionMode,
    input.selectedAnswer ?? "",
  ]);
  const receiptDigest = createHmac("sha256", secret).update(canonical).digest("hex");
  return {
    ...input,
    scratchPadSessionId: input.sessionId,
    receiptDigest,
  };
}

async function runRecognition(
  db: Db,
  session: s.ScratchPadSessionRow,
  snapshot: ScratchPadCanvasSnapshot,
  recognitionType: ScratchPadRecognitionType,
  expected?: string | string[],
  artifact?: { id: string; artifactRevision: number } | null,
) {
  const policy = session.recognitionPolicy as ScratchPadRecognitionPolicy;
  const output = recognizeSnapshotLocal({ recognitionType, snapshot, expected });
  const result = buildRecognitionResult({
    recognitionType,
    result: output.result,
    confidence: output.confidence,
    modelVersion: output.modelVersion,
    policy,
  });
  const decision = decideRecognitionOutcome(policy, output.confidence);
  const sanitizedResult = { ...output.result };
  delete sanitizedResult.expected;
  const [row] = await db
    .insert(s.scratchPadRecognitionResults)
    .values({
      sessionId: session.id,
      tenantId: session.tenantId,
      artifactId: artifact?.id ?? null,
      artifactRevision: artifact?.artifactRevision ?? 1,
      lessonSessionId: session.lessonId || null,
      lessonStepId: session.beatId || null,
      scoringConstruct: inferScoringConstructForMode(session.mode),
      recognitionType,
      resultJson: sanitizedResult,
      confidence: result.confidence,
      confidenceBand: result.band,
      modelVersion: output.modelVersion,
      scoringRule: output.scoringRule,
      requiresHumanReview: result.requiresHumanReview,
    })
    .returning();
  return { row, result, decision, output };
}

export async function submitScratchPad(db: Db, actor: Actor, sessionId: string) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;

  const priorArtifact = await latestArtifactForSession(db, sessionId);
  if (session.status === "submitted" || session.status === "reviewed") {
    return {
      submitted: true,
      duplicate: true,
      artifactId: priorArtifact?.id ?? null,
      artifactRevision: priorArtifact?.artifactRevision ?? 1,
    };
  }

  const pages = await db
    .select()
    .from(s.scratchPadPages)
    .where(eq(s.scratchPadPages.sessionId, sessionId))
    .orderBy(s.scratchPadPages.pageIndex);
  const snapshot: ScratchPadCanvasSnapshot = {
    strokes: pages.flatMap((p) => (p.strokesJson as never[]) ?? []),
    objects: pages.flatMap((p) => (p.objectsJson as never[]) ?? []),
  };
  const stats = computeStrokeStats(snapshot.strokes);
  const templateDef = SCRATCH_PAD_TEMPLATES[session.template as ScratchPadTemplate];
  const preview = renderPreviewSvg(snapshot, {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    background: templateDef?.background ?? "plain",
    guideSpacing: templateDef?.guideSpacing,
  });

  const nextRevision = (priorArtifact?.artifactRevision ?? 0) + 1;
  const [artifact] = await db
    .insert(s.scratchPadArtifacts)
    .values({
      sessionId,
      tenantId: session.tenantId,
      artifactRevision: nextRevision,
      vectorJson: {
        version: 1,
        sessionId,
        artifactRevision: nextRevision,
        mode: session.mode,
        template: session.template,
        pages: pages.map((p) => ({ pageIndex: p.pageIndex, strokes: p.strokesJson, objects: p.objectsJson })),
      },
      previewSvg: preview,
      mimeType: "application/json",
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      durationMs: stats.durationMs,
      strokeCount: stats.strokeCount,
      pageCount: pages.length,
    })
    .returning();
  await db
    .update(s.scratchPadSessions)
    .set({ status: "submitted", submittedAt: new Date(), pageCount: pages.length, updatedAt: new Date() })
    .where(eq(s.scratchPadSessions.id, sessionId));

  let recognitionSummary: Record<string, unknown> | null = null;
  const policy = session.recognitionPolicy as ScratchPadRecognitionPolicy;
  const modeDef = SCRATCH_PAD_MODES[session.mode as ScratchPadMode];
  if (policy !== "none" && modeDef?.recognitionEnabled && modeDef.recognitionTypes[0]) {
    const { result, decision } = await runRecognition(
      db,
      session,
      snapshot,
      modeDef.recognitionTypes[0],
      undefined,
      { id: artifact.id, artifactRevision: nextRevision },
    );
    recognitionSummary = {
      recognitionType: modeDef.recognitionTypes[0],
      confidenceBand: result.band,
      requiresHumanReview: result.requiresHumanReview,
      nextStep: decision.nextStep,
      mayMarkIncorrect: decision.mayMarkIncorrect,
      draftRetained: true,
      recourseOptions: decision.nextStep === "accept" ? [] : [...SCRATCH_PAD_RECOURSE_OPTIONS],
    };
  }

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "scratch_pad_submitted",
    resource: "learn/scratch-pad",
    subjectId: session.learnerId,
    details: sanitizeAnalyticsPayload({
      sessionId,
      artifactRevision: nextRevision,
      strokeCount: stats.strokeCount,
      objectCount: snapshot.objects.length,
      mode: session.mode,
    }),
  });
  await publish(db, {
    type: EVENTS.SURFACE_SUBMITTED,
    tenantId: actor.tenantId,
    subjectId: session.learnerId,
    source: "scratch-pad",
    // Counts only — no stroke data or learner content on the event spine.
    payload: sanitizeAnalyticsPayload({
      learnerId: session.learnerId,
      surface: "scratch_pad",
      sessionId,
      artifactRevision: nextRevision,
      mode: session.mode,
      strokeCount: stats.strokeCount,
      objectCount: snapshot.objects.length,
    }),
  });

  return {
    submitted: true,
    duplicate: false,
    artifactId: artifact.id,
    artifactRevision: nextRevision,
    strokeCount: stats.strokeCount,
    objectCount: snapshot.objects.length,
    durationMs: stats.durationMs,
    description: describeSnapshot(snapshot),
    recognition: recognitionSummary,
  };
}

export async function recognizeScratchPad(
  db: Db,
  actor: Actor,
  sessionId: string,
  input: { recognitionType?: string; expected?: string | string[] },
) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;

  const modeDef = SCRATCH_PAD_MODES[session.mode as ScratchPadMode];
  const policy = session.recognitionPolicy as ScratchPadRecognitionPolicy;
  if (!modeDef?.recognitionEnabled || policy === "none") {
    return { error: "recognition_not_enabled_for_session", status: 400 as const };
  }
  const recognitionType = (input.recognitionType ??
    modeDef.recognitionTypes[0]) as ScratchPadRecognitionType;
  if (!modeDef.recognitionTypes.includes(recognitionType)) {
    return { error: "recognition_type_not_supported_by_mode", status: 400 as const };
  }
  const snapshot = await mergedSnapshot(db, sessionId);
  const latestArtifact = await latestArtifactForSession(db, sessionId);
  // Server-authoritative item policy: ignore client-supplied expected when bound to a lesson step.
  const effectiveExpected = session.lessonId ? undefined : input.expected;
  const { row, result, decision, output } = await runRecognition(
    db,
    session,
    snapshot,
    recognitionType,
    effectiveExpected,
    latestArtifact
      ? { id: latestArtifact.id, artifactRevision: latestArtifact.artifactRevision }
      : null,
  );
  const safeResult = { ...output.result };
  delete safeResult.expected;
  return {
    recognitionId: row.id,
    recognitionType,
    confidence: result.confidence,
    confidenceBand: result.band,
    requiresHumanReview: result.requiresHumanReview,
    mayMarkIncorrect: decision.mayMarkIncorrect,
    draftRetained: true,
    recourseOptions: decision.nextStep === "accept" ? [] : [...SCRATCH_PAD_RECOURSE_OPTIONS],
    decision,
    result: safeResult,
  };
}

export async function confirmScratchPadRecognition(
  db: Db,
  actor: Actor,
  sessionId: string,
  recognitionId: string,
  options?: {
    operationId?: string;
    resolutionMode?: ScratchPadRecourseMode;
    correctedValue?: string;
  },
) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;

  const [existing] = await db
    .select()
    .from(s.scratchPadRecognitionResults)
    .where(
      and(
        eq(s.scratchPadRecognitionResults.id, recognitionId),
        eq(s.scratchPadRecognitionResults.sessionId, sessionId),
      ),
    )
    .limit(1);
  if (!existing) return { notFound: true as const };

  const resolutionMode: ScratchPadRecourseMode =
    options?.resolutionMode ?? "confirm_interpreted";
  const correctedValue =
    options?.correctedValue !== undefined ? sanitizeText(options.correctedValue, 500) : undefined;
  const existingResultObj =
    existing.resultJson && typeof existing.resultJson === "object" && !Array.isArray(existing.resultJson)
      ? (existing.resultJson as Record<string, unknown>)
      : {};
  const interpretedValue =
    typeof existingResultObj.text === "string"
      ? existingResultObj.text
      : typeof existingResultObj.expression === "string"
        ? existingResultObj.expression
        : typeof existingResultObj.interpretedValue === "string"
          ? existingResultObj.interpretedValue
          : null;
  const selectedAnswer =
    correctedValue !== undefined && correctedValue.length > 0
      ? correctedValue
      : interpretedValue;

  if (options?.operationId) {
    const [opMatch] = await db
      .select()
      .from(s.scratchPadRecognitionResults)
      .where(
        and(
          eq(s.scratchPadRecognitionResults.sessionId, sessionId),
          eq(s.scratchPadRecognitionResults.operationId, options.operationId),
        ),
      )
      .limit(1);
    if (opMatch) {
      const priorResultObj =
        opMatch.resultJson && typeof opMatch.resultJson === "object" && !Array.isArray(opMatch.resultJson)
          ? (opMatch.resultJson as Record<string, unknown>)
          : {};
      const priorAnswer =
        typeof priorResultObj.selectedAnswer === "string" ? priorResultObj.selectedAnswer : null;
      if (
        opMatch.id !== recognitionId ||
        (opMatch.resolutionMode ?? "confirm_interpreted") !== resolutionMode ||
        (priorAnswer ?? null) !== (selectedAnswer ?? null)
      ) {
        return { error: "operation_conflict", status: 409 as const };
      }
      const latestArtifact = await latestArtifactForSession(db, sessionId);
      const artifactId = opMatch.artifactId ?? latestArtifact?.id ?? null;
      const artifactRevision = opMatch.artifactRevision ?? latestArtifact?.artifactRevision ?? 1;
      const scoringConstruct =
        (opMatch.scoringConstruct as ScratchPadScoringConstruct | null) ??
        inferScoringConstructForMode(session.mode);
      const receipt = signWebScratchPadReceipt({
        sessionId,
        artifactId,
        artifactRevision,
        recognitionId: opMatch.id,
        operationId: options.operationId,
        authorizedLearnerId: session.learnerId,
        lessonSessionId: opMatch.lessonSessionId ?? (session.lessonId || null),
        lessonStepId: opMatch.lessonStepId ?? (session.beatId || null),
        scoringConstruct,
        resolutionMode,
        selectedAnswer,
        issuedAt: new Date().toISOString(),
      });
      return {
        confirmed: true,
        duplicate: true,
        by: actor.role === "learner" ? "learner" : "adult",
        recognitionId: opMatch.id,
        learnerConfirmed: opMatch.learnerConfirmed,
        adultConfirmed: opMatch.adultConfirmed,
        resolutionMode,
        scoringConstruct,
        selectedAnswer,
        receipt,
      };
    }
    if (existing.operationId && existing.operationId !== options.operationId) {
      return { error: "operation_conflict", status: 409 as const };
    }
  }

  const latestArtifact = await latestArtifactForSession(db, sessionId);
  const artifactId = existing.artifactId ?? latestArtifact?.id ?? null;
  const artifactRevision = existing.artifactRevision ?? latestArtifact?.artifactRevision ?? 1;
  const scoringConstruct =
    (existing.scoringConstruct as ScratchPadScoringConstruct | null) ??
    inferScoringConstructForMode(session.mode);
  const effectiveOperationId = options?.operationId ?? existing.operationId ?? `confirm:${recognitionId}`;
  const issuedAt = new Date().toISOString();
  const receipt = signWebScratchPadReceipt({
    sessionId,
    artifactId,
    artifactRevision,
    recognitionId,
    operationId: effectiveOperationId,
    authorizedLearnerId: session.learnerId,
    lessonSessionId: existing.lessonSessionId ?? (session.lessonId || null),
    lessonStepId: existing.lessonStepId ?? (session.beatId || null),
    scoringConstruct,
    resolutionMode,
    selectedAnswer,
    issuedAt,
  });

  const nextResultJson: Record<string, unknown> = {
    ...existingResultObj,
    interpretedValue,
    selectedAnswer,
    correctionProvenance: {
      actorRole: actor.role === "learner" ? "learner" : "adult",
      resolutionMode,
      corrected: correctedValue !== undefined && correctedValue !== interpretedValue,
      confirmedAt: issuedAt,
    },
  };
  delete nextResultJson.expected;

  const rolePatch =
    actor.role === "learner" ? { learnerConfirmed: true } : { adultConfirmed: true };
  const [row] = await db
    .update(s.scratchPadRecognitionResults)
    .set({
      ...rolePatch,
      artifactId,
      artifactRevision,
      operationId: options?.operationId ?? existing.operationId ?? null,
      resolutionMode,
      scoringConstruct,
      receiptDigest: receipt.receiptDigest,
      resultJson: nextResultJson,
    })
    .where(
      and(
        eq(s.scratchPadRecognitionResults.id, recognitionId),
        eq(s.scratchPadRecognitionResults.sessionId, sessionId),
      ),
    )
    .returning();
  if (!row) return { notFound: true as const };
  return {
    confirmed: true,
    duplicate: false,
    by: actor.role === "learner" ? "learner" : "adult",
    recognitionId,
    learnerConfirmed: row.learnerConfirmed,
    adultConfirmed: row.adultConfirmed,
    resolutionMode,
    scoringConstruct,
    selectedAnswer,
    receipt,
  };
}

export async function scratchPadPreview(db: Db, actor: Actor, sessionId: string) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;

  const [artifact] = await db
    .select()
    .from(s.scratchPadArtifacts)
    .where(eq(s.scratchPadArtifacts.sessionId, sessionId))
    .orderBy(desc(s.scratchPadArtifacts.createdAt))
    .limit(1);
  let svg = artifact?.previewSvg ?? "";
  if (!svg) {
    const snapshot = await mergedSnapshot(db, sessionId);
    const templateDef = SCRATCH_PAD_TEMPLATES[session.template as ScratchPadTemplate];
    svg = renderPreviewSvg(snapshot, {
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      background: templateDef?.background ?? "plain",
      guideSpacing: templateDef?.guideSpacing,
    });
  }
  if (isAdult(actor)) await ledgerReview(db, actor, session, "previewed");
  return { svg };
}

export async function scratchPadFeedback(
  db: Db,
  actor: Actor,
  sessionId: string,
  input: { feedbackText?: string; rubric?: Record<string, unknown> },
) {
  const session = await loadSession(db, sessionId);
  if (!session) return { notFound: true as const };
  if (!(await canParticipate(db, actor, session.learnerId))) return null;
  if (actor.role === "learner") return { error: "learners_cannot_post_feedback", status: 403 as const };
  const feedbackText = sanitizeText(input.feedbackText, 4000);
  if (!feedbackText) return { error: "feedbackText required", status: 400 as const };

  const [row] = await db
    .insert(s.scratchPadFeedback)
    .values({
      sessionId,
      tenantId: session.tenantId,
      actorType: actor.role,
      actorId: actor.id,
      feedbackText,
      rubricJson: input.rubric && typeof input.rubric === "object" ? input.rubric : {},
    })
    .returning();
  if (session.status === "submitted") {
    await db
      .update(s.scratchPadSessions)
      .set({ status: "reviewed", updatedAt: new Date() })
      .where(eq(s.scratchPadSessions.id, sessionId));
  }
  await ledgerReview(db, actor, session, "feedback_given");
  return { feedbackId: row.id, actorType: actor.role };
}

export async function scratchPadHistory(db: Db, actor: Actor, learnerId: string, limit = 20) {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  const capped = Math.min(MAX_HISTORY_LIMIT, Math.max(1, limit));
  const sessions = await db
    .select()
    .from(s.scratchPadSessions)
    .where(
      and(
        eq(s.scratchPadSessions.tenantId, actor.tenantId),
        eq(s.scratchPadSessions.learnerId, learnerId),
      ),
    )
    .orderBy(desc(s.scratchPadSessions.createdAt))
    .limit(capped);
  const history = await Promise.all(
    sessions.map(async (session) => {
      const feedback = await db
        .select()
        .from(s.scratchPadFeedback)
        .where(eq(s.scratchPadFeedback.sessionId, session.id))
        .orderBy(desc(s.scratchPadFeedback.createdAt))
        .limit(1);
      const recognition = await db
        .select()
        .from(s.scratchPadRecognitionResults)
        .where(eq(s.scratchPadRecognitionResults.sessionId, session.id))
        .orderBy(desc(s.scratchPadRecognitionResults.createdAt))
        .limit(1);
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
  return { learnerId, history };
}
