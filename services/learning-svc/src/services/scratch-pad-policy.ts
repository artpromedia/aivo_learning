/**
 * G7 Scratch-Pad Item Policy, Answer-Key Protection & Signed Attempt Receipts.
 *
 * Enforces three critical invariants across scratch-pad and lesson-shell routes:
 *  1. Server-authoritative item policy: when a scratch-pad session is bound to
 *     a `lesson_sessions` step, expected answers and `scoringConstruct` come
 *     ONLY from the server-held lesson session (`sessionData.lessonShell`),
 *     never from client-supplied `expected` fields.
 *  2. Answer-key protection: adult and learner review surfaces expose the
 *     submitted work, selected/interpreted answer, and correction provenance
 *     without ever exposing answer keys of subsequent or unattempted steps.
 *  3. Cryptographic binding (`ScratchPadAttemptReceipt`): binds
 *     `(tenantId, learnerId, scratchPadSessionId, recognitionId, artifactId,
 *     artifactRevision, lessonSessionId, lessonStepId, scoringConstruct,
 *     resolutionMode, resolvedAnswer)` via HMAC-SHA256 so `lesson-shell`
 *     `/answer` verifies provenance before recording academic or participation
 *     evidence.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  lessonSessions,
  scratchPadArtifacts,
  scratchPadRecognitionResults,
  scratchPadSessions,
} from "@aivo/db";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import {
  SCRATCH_PAD_MODES,
  type ScratchPadAttemptReceipt,
  type ScratchPadMode,
  type ScratchPadRecourseMode,
  type ScratchPadScoringConstruct,
} from "@aivo/scratch-pad";
import { WORK_MODES, type WorkMode } from "@aivo/lesson-shell";
import type { ScratchPadAnswer } from "@aivo/lesson-shell";

function receiptSecret(): string {
  return (
    process.env.SCRATCH_PAD_RECEIPT_SECRET ||
    internalSenderSecret("INTERNAL_SERVICE_TOKEN") ||
    "aivo-scratch-pad-receipt-dev-v1"
  );
}

export interface ResolvedScratchPadItemPolicy {
  boundToLessonStep: boolean;
  lessonSessionId: string | null;
  lessonStepId: string | null;
  workMode: WorkMode | null;
  scoringConstruct: ScratchPadScoringConstruct;
  /** Server-held expected answer strings for the bound step ONLY (never subsequent steps). */
  serverExpectedAnswers: string[];
}

function extractStepExpectedAnswers(step: Record<string, unknown> | null | undefined): string[] {
  if (!step || typeof step !== "object") return [];
  const out = new Set<string>();
  const add = (val: unknown) => {
    if (typeof val === "string" && val.trim().length > 0) out.add(val.trim());
    else if (typeof val === "number" && Number.isFinite(val)) out.add(String(val));
  };
  if (Array.isArray(step.choices)) {
    for (const c of step.choices as Array<{ t?: unknown; label?: unknown; correct?: boolean }>) {
      if (c && c.correct === true) {
        add(c.t ?? c.label);
      }
    }
  }
  add(step.answer);
  add(step.expected);
  add(step.expectedUtterance);
  if (Array.isArray(step.acceptedAnswers)) {
    for (const a of step.acceptedAnswers) add(a);
  }
  return [...out];
}

export function inferScoringConstruct(
  session: { mode?: string; skillId?: string; targetStandard?: string; adaptationJson?: unknown },
  boundStep?: Record<string, unknown> | null,
): ScratchPadScoringConstruct {
  const adapt = (session.adaptationJson ?? {}) as Record<string, unknown>;
  if (adapt.scoringConstruct === "handwriting_strokes_required") {
    return "handwriting_strokes_required";
  }
  if (adapt.scoringConstruct === "academic_equivalent") {
    return "academic_equivalent";
  }
  if (boundStep) {
    const stepConstruct = String(boundStep.constructId ?? boundStep.skillCode ?? "").toLowerCase();
    if (
      stepConstruct.includes("handwriting") ||
      stepConstruct.includes("letter-formation") ||
      stepConstruct.includes("number-formation")
    ) {
      return "handwriting_strokes_required";
    }
  }
  const modeDef = SCRATCH_PAD_MODES[session.mode as ScratchPadMode];
  if (modeDef?.handwritingPractice) {
    return "handwriting_strokes_required";
  }
  return "academic_equivalent";
}

export async function resolveScratchPadItemPolicy(
  db: any,
  session: {
    id: string;
    tenantId: string;
    learnerId: string;
    lessonId?: string;
    mode: string;
    skillId?: string;
    targetStandard?: string;
    adaptationJson?: unknown;
  },
  activityLinks: Array<{ lessonSessionId?: string; beatId?: string }>,
): Promise<ResolvedScratchPadItemPolicy> {
  const primaryLink = activityLinks[0];
  const candidateLessonSessionId =
    (primaryLink?.lessonSessionId && primaryLink.lessonSessionId.trim()) ||
    (session.lessonId && session.lessonId.trim()) ||
    null;
  const candidateStepId = (primaryLink?.beatId && primaryLink.beatId.trim()) || null;

  if (!db || typeof db.select !== "function" || !candidateLessonSessionId) {
    return {
      boundToLessonStep: false,
      lessonSessionId: candidateLessonSessionId,
      lessonStepId: candidateStepId,
      workMode: null,
      scoringConstruct: inferScoringConstruct(session, null),
      serverExpectedAnswers: [],
    };
  }

  try {
    const [lessonRow] = await db
      .select({
        id: lessonSessions.id,
        learnerId: lessonSessions.learnerId,
        sessionData: lessonSessions.sessionData,
      })
      .from(lessonSessions)
      .where(
        and(
          eq(lessonSessions.id, candidateLessonSessionId),
          eq(lessonSessions.learnerId, session.learnerId),
        ),
      )
      .limit(1);

    if (!lessonRow) {
      return {
        boundToLessonStep: false,
        lessonSessionId: candidateLessonSessionId,
        lessonStepId: candidateStepId,
        workMode: null,
        scoringConstruct: inferScoringConstruct(session, null),
        serverExpectedAnswers: [],
      };
    }

    const shell = ((lessonRow.sessionData as Record<string, unknown> | null)?.lessonShell ??
      null) as {
      lesson?: { steps?: Array<Record<string, unknown>> };
      state?: { stepIndex?: number };
    } | null;
    const steps = Array.isArray(shell?.lesson?.steps) ? shell!.lesson!.steps! : [];
    const activeIndex = typeof shell?.state?.stepIndex === "number" ? shell.state.stepIndex : 0;
    const boundStep = candidateStepId
      ? steps.find((s) => s.id === candidateStepId) ?? null
      : steps[activeIndex] ?? null;
    const resolvedStepId =
      candidateStepId ?? (typeof boundStep?.id === "string" ? boundStep.id : null);

    return {
      boundToLessonStep: Boolean(boundStep),
      lessonSessionId: lessonRow.id,
      lessonStepId: resolvedStepId,
      workMode:
        typeof boundStep?.workMode === "string" &&
        (WORK_MODES as readonly string[]).includes(boundStep.workMode)
          ? (boundStep.workMode as WorkMode)
          : null,
      scoringConstruct: inferScoringConstruct(session, boundStep),
      serverExpectedAnswers: extractStepExpectedAnswers(boundStep),
    };
  } catch {
    return {
      boundToLessonStep: false,
      lessonSessionId: candidateLessonSessionId,
      lessonStepId: candidateStepId,
      workMode: null,
      scoringConstruct: inferScoringConstruct(session, null),
      serverExpectedAnswers: [],
    };
  }
}

export interface ScratchPadReceiptInput {
  tenantId: string;
  learnerId: string;
  scratchPadSessionId: string;
  recognitionId: string;
  artifactId: string | null;
  artifactRevision: number;
  lessonSessionId: string | null;
  lessonStepId: string | null;
  scoringConstruct: ScratchPadScoringConstruct;
  resolutionMode: ScratchPadRecourseMode;
  resolvedAnswer: string | null;
}

export function computeScratchPadReceiptDigest(input: ScratchPadReceiptInput): string {
  const canonical = JSON.stringify({
    v: 1,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    scratchPadSessionId: input.scratchPadSessionId,
    recognitionId: input.recognitionId,
    artifactId: input.artifactId ?? null,
    artifactRevision: input.artifactRevision,
    lessonSessionId: input.lessonSessionId ?? null,
    lessonStepId: input.lessonStepId ?? null,
    scoringConstruct: input.scoringConstruct,
    resolutionMode: input.resolutionMode,
    resolvedAnswer: input.resolvedAnswer ?? null,
  });
  return createHmac("sha256", receiptSecret()).update(canonical).digest("hex");
}

export function issueScratchPadReceipt(input: ScratchPadReceiptInput): ScratchPadAttemptReceipt {
  const receiptDigest = computeScratchPadReceiptDigest(input);
  return {
    scratchPadSessionId: input.scratchPadSessionId,
    recognitionId: input.recognitionId,
    artifactId: input.artifactId ?? null,
    artifactRevision: input.artifactRevision,
    lessonSessionId: input.lessonSessionId ?? null,
    lessonStepId: input.lessonStepId ?? null,
    scoringConstruct: input.scoringConstruct,
    resolutionMode: input.resolutionMode,
    receiptDigest,
    issuedAt: new Date().toISOString(),
  };
}

export function extractInterpretedValue(resultJson: Record<string, unknown> | null | undefined): string | null {
  if (!resultJson || typeof resultJson !== "object") return null;
  for (const key of ["correctedValue", "resolvedAnswer", "text", "recognizedExpression", "value"]) {
    const val = resultJson[key];
    if (typeof val === "string" && val.trim().length > 0) return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }
  return null;
}

/**
 * Safe projection for learner and authorized adult review (`GET /sessions/:sessionId`).
 * Shows interpreted/selected answer and correction provenance while omitting
 * any server-held expected answer keys or subsequent lesson answers.
 */
export function projectRecognitionForReview(r: any): Record<string, unknown> {
  const raw = (r.resultJson ?? {}) as Record<string, unknown>;
  const provenance =
    raw.correctionProvenance && typeof raw.correctionProvenance === "object"
      ? raw.correctionProvenance
      : null;
  return {
    id: r.id,
    recognitionType: r.recognitionType,
    confidence: r.confidence,
    confidenceBand: r.confidenceBand,
    requiresHumanReview: r.requiresHumanReview,
    learnerConfirmed: r.learnerConfirmed,
    adultConfirmed: r.adultConfirmed,
    artifactRevision: r.artifactRevision ?? 1,
    scoringConstruct: r.scoringConstruct ?? null,
    resolutionMode: r.resolutionMode ?? null,
    selectedAnswer: extractInterpretedValue(raw),
    correctionProvenance: provenance,
    createdAt: r.createdAt,
  };
}

export type VerifiedScratchPadReceipt =
  | {
      ok: true;
      scoringConstruct: ScratchPadScoringConstruct;
      resolutionMode: ScratchPadRecourseMode;
      resolvedAnswer: string | null;
      artifactId: string | null;
      artifactRevision: number;
      nonEquivalentFallback: boolean;
    }
  | {
      ok: false;
      status: 400 | 403 | 404 | 409 | 422;
      error: string;
      detail: string;
    };

export async function verifyScratchPadReceiptInDb(
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    lessonSessionId: string;
    stepId: string;
    scratchPad: ScratchPadAnswer;
  },
): Promise<VerifiedScratchPadReceipt> {
  const [spSession] = await tx
    .select()
    .from(scratchPadSessions)
    .where(eq(scratchPadSessions.id, input.scratchPad.scratchPadSessionId))
    .limit(1);
  if (!spSession || spSession.deletedAt) {
    return {
      ok: false,
      status: 404,
      error: "scratch_pad_not_found",
      detail: "Scratch-pad session does not exist.",
    };
  }
  if (spSession.tenantId !== input.tenantId || spSession.learnerId !== input.learnerId) {
    return {
      ok: false,
      status: 403,
      error: "scratch_pad_principal_mismatch",
      detail: "Scratch-pad receipt does not belong to the authenticated learner.",
    };
  }

  const [recRow] = await tx
    .select()
    .from(scratchPadRecognitionResults)
    .where(
      and(
        eq(scratchPadRecognitionResults.id, input.scratchPad.recognitionId),
        eq(scratchPadRecognitionResults.sessionId, spSession.id),
      ),
    )
    .limit(1);
  if (!recRow) {
    return {
      ok: false,
      status: 404,
      error: "scratch_pad_recognition_not_found",
      detail: "Scratch-pad recognition record was not found.",
    };
  }

  if (recRow.lessonSessionId && recRow.lessonSessionId !== input.lessonSessionId) {
    return {
      ok: false,
      status: 409,
      error: "scratch_pad_session_mismatch",
      detail: "Scratch-pad receipt is bound to a different lesson session.",
    };
  }
  if (recRow.lessonStepId && recRow.lessonStepId !== input.stepId) {
    return {
      ok: false,
      status: 409,
      error: "scratch_pad_step_mismatch",
      detail: "Scratch-pad receipt is bound to a different lesson step.",
    };
  }

  const [latestArtifact] = await tx
    .select()
    .from(scratchPadArtifacts)
    .where(eq(scratchPadArtifacts.sessionId, spSession.id))
    .orderBy(desc(scratchPadArtifacts.artifactRevision), desc(scratchPadArtifacts.createdAt))
    .limit(1);

  const currentRevision = latestArtifact?.artifactRevision ?? recRow.artifactRevision ?? 1;
  const recRevision = recRow.artifactRevision ?? 1;
  if (
    recRevision !== currentRevision ||
    (input.scratchPad.artifactRevision !== undefined &&
      input.scratchPad.artifactRevision !== currentRevision)
  ) {
    return {
      ok: false,
      status: 409,
      error: "stale_scratch_pad_artifact_revision",
      detail: "Scratch-pad session was re-opened or updated after this receipt was issued.",
    };
  }

  const scoringConstruct = (recRow.scoringConstruct ??
    inferScoringConstruct(spSession, null)) as ScratchPadScoringConstruct;
  const resolutionMode = (recRow.resolutionMode ?? "recognized") as ScratchPadRecourseMode;
  if (resolutionMode === "rewrite_ink") {
    return {
      ok: false,
      status: 409,
      error: "scratch_pad_rewrite_pending",
      detail: "Learner chose to rewrite ink; await fresh recognition or confirmation.",
    };
  }

  const rawResult = (recRow.resultJson ?? {}) as Record<string, unknown>;
  const resolvedAnswer = extractInterpretedValue(rawResult);
  const expectedDigest = computeScratchPadReceiptDigest({
    tenantId: spSession.tenantId,
    learnerId: spSession.learnerId,
    scratchPadSessionId: spSession.id,
    recognitionId: recRow.id,
    artifactId: recRow.artifactId ?? null,
    artifactRevision: recRevision,
    lessonSessionId: recRow.lessonSessionId ?? null,
    lessonStepId: recRow.lessonStepId ?? null,
    scoringConstruct,
    resolutionMode,
    resolvedAnswer,
  });

  const storedDigest = typeof recRow.receiptDigest === "string" ? recRow.receiptDigest : "";
  const clientDigest = input.scratchPad.receiptDigest;
  const validStored =
    storedDigest.length === 64 &&
    timingSafeEqual(Buffer.from(storedDigest, "hex"), Buffer.from(expectedDigest, "hex"));
  const validClient =
    clientDigest.length === 64 &&
    timingSafeEqual(Buffer.from(clientDigest, "hex"), Buffer.from(expectedDigest, "hex"));

  if (!validStored || !validClient) {
    return {
      ok: false,
      status: 409,
      error: "invalid_scratch_pad_receipt",
      detail: "Scratch-pad receipt signature verification failed.",
    };
  }

  const nonEquivalentFallback =
    scoringConstruct === "handwriting_strokes_required" &&
    (resolutionMode === "typed_fallback" ||
      resolutionMode === "switch_fallback" ||
      resolutionMode === "stated_answer");

  return {
    ok: true,
    scoringConstruct,
    resolutionMode,
    resolvedAnswer,
    artifactId: recRow.artifactId ?? null,
    artifactRevision: recRevision,
    nonEquivalentFallback,
  };
}
