/**
 * HW-AG1-3: Shared show_work / answer_by_ink turn-in controller (LJ-D6).
 *
 * Rules enforced here:
 *  - Rule H6: `scratch` and `none` steps NEVER upload strokes (zero network calls).
 *  - Rule H7: Turn-in is offered ONLY when the server switch (`turnInEnabled`) is on.
 *  - Idempotent retry: an autosave failure keeps the pending payload with the
 *    exact same `seq` for retry against the server's (session,page,seq) ledger.
 *  - Non-blocking: upload failures or offline state NEVER block submitting the
 *    learner's stated answer.
 *  - Rule H1: Zero stroke coordinates are logged or emitted in telemetry.
 */
import type {
  ScratchPadAttemptReceipt,
  ScratchPadAutosavePayload,
  ScratchPadObject,
  ScratchPadPoint,
  ScratchPadRecourseMode,
  ScratchPadStroke,
  ScratchPadWorkMode,
} from "./types.js";
import {
  buildAutosavePayload,
  initialAutosaveCursor,
  type AutosaveCursor,
} from "./autosave.js";
import { initialCanvasState, type CanvasState } from "./canvas-reducer.js";
import { simplifyPoints, MAX_POINTS_PER_STROKE, MAX_STROKES_PER_PAGE } from "./stroke-model.js";

export type ScratchPadConfirmResolutionMode = Exclude<ScratchPadRecourseMode, "recognized">;

export interface ScratchPadTurnInClient {
  createSession: (input: {
    learnerId: string;
    lessonSessionId: string;
    stepId?: string;
    workMode: "show_work" | "answer_by_ink";
    prompt?: string;
  }) => Promise<{ sessionId: string; pageId: string } | null>;
  autosave: (
    sessionId: string,
    payload: ScratchPadAutosavePayload,
  ) => Promise<{ accepted: boolean }>;
  submit: (sessionId: string) => Promise<{
    submitted: boolean;
    artifactId?: string | null;
    artifactRevision?: number;
    recognitionId?: string | null;
    receipt?: ScratchPadAttemptReceipt | null;
  }>;
  confirm: (
    sessionId: string,
    recognitionId: string,
    opts: {
      resolutionMode: ScratchPadConfirmResolutionMode;
      correctedValue: string;
      operationId: string;
    },
  ) => Promise<{
    confirmed: boolean;
    receipt?: ScratchPadAttemptReceipt | null;
  }>;
}

export interface TurnInUploadOutcome {
  ok: boolean;
  sessionId: string | null;
  artifactId: string | null;
  artifactRevision: number | null;
  recognitionId: string | null;
  receipt: ScratchPadAttemptReceipt | null;
  retryable: boolean;
  pendingSeq: number | null;
}

export interface TurnInConfirmOutcome {
  ok: true;
  confirmedAnswer: string;
  inputMode: "type" | "switch" | "aac";
  scratchPadSessionId: string | null;
  scratchPadReceipt: ScratchPadAttemptReceipt | null;
  uploadDeferred: boolean;
}

/**
 * Pure policy gate: Turn-in is offered ONLY on `show_work` / `answer_by_ink`
 * steps when the server turn-in switch is enabled.
 */
export function canOfferScratchPadTurnIn(
  workMode: ScratchPadWorkMode | undefined,
  turnInEnabled: boolean | undefined,
): workMode is "show_work" | "answer_by_ink" {
  return turnInEnabled === true && (workMode === "show_work" || workMode === "answer_by_ink");
}

/**
 * Convert CanvasInk or native sheet strokes (carrying canonical HW-AG1-1 point
 * metadata) into validated `ScratchPadStroke[]` ready for autosave.
 */
export function convertInkStrokesToScratchPadStrokes(
  strokes: ReadonlyArray<{
    id?: string;
    color?: string;
    points?: ReadonlyArray<{
      x: number;
      y: number;
      t?: number;
      pressure?: number;
      tiltX?: number;
      tiltY?: number;
      pointerType?: "touch" | "pen" | "mouse";
    }>;
  }>,
  nowIso: string = new Date().toISOString(),
): ScratchPadStroke[] {
  const out: ScratchPadStroke[] = [];
  for (let i = 0; i < strokes.length && out.length < MAX_STROKES_PER_PAGE; i++) {
    const raw = strokes[i];
    const pts = raw.points ?? [];
    if (pts.length === 0) continue;
    const mapped: ScratchPadPoint[] = pts.slice(0, MAX_POINTS_PER_STROKE).map((p, idx) => ({
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      t: typeof p.t === "number" && Number.isFinite(p.t) ? Math.max(0, Math.round(p.t)) : idx * 16,
      pointerType: p.pointerType ?? "mouse",
      ...(typeof p.pressure === "number" && p.pressure >= 0 && p.pressure <= 1
        ? { pressure: p.pressure }
        : {}),
      ...(typeof p.tiltX === "number" && Number.isFinite(p.tiltX) ? { tiltX: p.tiltX } : {}),
      ...(typeof p.tiltY === "number" && Number.isFinite(p.tiltY) ? { tiltY: p.tiltY } : {}),
    }));
    const color =
      raw.color === "secondary"
        ? "#0D9488"
        : raw.color && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw.color)
          ? raw.color
          : "#7C3AED";
    out.push({
      id: raw.id || `ink-${i + 1}`,
      tool: "pen",
      color,
      width: 4,
      points: simplifyPoints(mapped, 1.5),
      createdAt: nowIso,
    });
  }
  return out;
}

export function createScratchPadTurnInController(config: {
  learnerId: string;
  lessonSessionId: string;
  stepId?: string;
  workMode: ScratchPadWorkMode;
  turnInEnabled: boolean;
  prompt?: string;
  client: ScratchPadTurnInClient;
  clock?: () => string;
}) {
  let sessionId: string | null = null;
  let pageId: string | null = null;
  let cursor: AutosaveCursor = initialAutosaveCursor();
  let pendingPayload: ScratchPadAutosavePayload | null = null;
  let lastRecognitionId: string | null = null;
  let lastReceipt: ScratchPadAttemptReceipt | null = null;
  let lastArtifactId: string | null = null;
  let lastArtifactRevision: number | null = null;
  let uploadFailed = false;
  let opCounter = 0;

  const nowIso = () => (config.clock ? config.clock() : new Date().toISOString());

  async function retryPendingAutosave(): Promise<boolean> {
    if (!pendingPayload || !sessionId) return true;
    try {
      const res = await config.client.autosave(sessionId, pendingPayload);
      if (!res.accepted) return false;
      pendingPayload = null;
      uploadFailed = false;
      return true;
    } catch {
      return false;
    }
  }

  async function uploadWork(
    strokes: ScratchPadStroke[],
    objects: ScratchPadObject[] = [],
  ): Promise<TurnInUploadOutcome> {
    if (!canOfferScratchPadTurnIn(config.workMode, config.turnInEnabled)) {
      return {
        ok: false,
        sessionId: null,
        artifactId: null,
        artifactRevision: null,
        recognitionId: null,
        receipt: null,
        retryable: false,
        pendingSeq: null,
      };
    }

    try {
      if (!sessionId || !pageId) {
        const created = await config.client.createSession({
          learnerId: config.learnerId,
          lessonSessionId: config.lessonSessionId,
          stepId: config.stepId,
          workMode: config.workMode,
          prompt: config.prompt,
        });
        if (!created?.sessionId || !created.pageId) {
          uploadFailed = true;
          return {
            ok: false,
            sessionId: null,
            artifactId: null,
            artifactRevision: null,
            recognitionId: null,
            receipt: null,
            retryable: true,
            pendingSeq: pendingPayload?.seq ?? cursor.seq,
          };
        }
        sessionId = created.sessionId;
        pageId = created.pageId;
      }

      // First flush any previously failed autosave with its exact same seq.
      if (pendingPayload) {
        const retried = await retryPendingAutosave();
        if (!retried) {
          uploadFailed = true;
          return {
            ok: false,
            sessionId,
            artifactId: lastArtifactId,
            artifactRevision: lastArtifactRevision,
            recognitionId: lastRecognitionId,
            receipt: lastReceipt,
            retryable: true,
            pendingSeq: pendingPayload.seq,
          };
        }
      }

      const canvasState: CanvasState = {
        ...initialCanvasState(),
        strokes,
        objects,
      };
      const built = buildAutosavePayload({
        sessionId,
        pageId,
        state: canvasState,
        cursor,
        clientClock: nowIso(),
      });
      if (!built.clean && built.payload) {
        cursor = built.nextCursor;
        pendingPayload = built.payload;
        const saved = await config.client.autosave(sessionId, built.payload);
        if (!saved.accepted) {
          uploadFailed = true;
          return {
            ok: false,
            sessionId,
            artifactId: lastArtifactId,
            artifactRevision: lastArtifactRevision,
            recognitionId: lastRecognitionId,
            receipt: lastReceipt,
            retryable: true,
            pendingSeq: pendingPayload.seq,
          };
        }
        pendingPayload = null;
      }

      const submitted = await config.client.submit(sessionId);
      if (!submitted.submitted) {
        uploadFailed = true;
        return {
          ok: false,
          sessionId,
          artifactId: lastArtifactId,
          artifactRevision: lastArtifactRevision,
          recognitionId: lastRecognitionId,
          receipt: lastReceipt,
          retryable: true,
          pendingSeq: pendingPayload?.seq ?? null,
        };
      }

      uploadFailed = false;
      lastArtifactId = submitted.artifactId ?? null;
      lastArtifactRevision = submitted.artifactRevision ?? 1;
      lastRecognitionId = submitted.recognitionId ?? null;
      lastReceipt = submitted.receipt ?? null;

      return {
        ok: true,
        sessionId,
        artifactId: lastArtifactId,
        artifactRevision: lastArtifactRevision,
        recognitionId: lastRecognitionId,
        receipt: lastReceipt,
        retryable: false,
        pendingSeq: null,
      };
    } catch {
      uploadFailed = true;
      return {
        ok: false,
        sessionId,
        artifactId: lastArtifactId,
        artifactRevision: lastArtifactRevision,
        recognitionId: lastRecognitionId,
        receipt: lastReceipt,
        retryable: true,
        pendingSeq: pendingPayload?.seq ?? cursor.seq,
      };
    }
  }

  async function confirmStatedAnswer(
    confirmedAnswer: string,
    inputMode: "type" | "switch" | "aac",
  ): Promise<TurnInConfirmOutcome> {
    const trimmed = confirmedAnswer.trim();
    const resolutionMode: ScratchPadConfirmResolutionMode =
      inputMode === "switch" || inputMode === "aac" ? "switch_fallback" : "typed_fallback";

    if (uploadFailed || !sessionId) {
      return {
        ok: true,
        confirmedAnswer: trimmed,
        inputMode,
        scratchPadSessionId: sessionId,
        scratchPadReceipt: null,
        uploadDeferred: true,
      };
    }

    if (lastRecognitionId) {
      opCounter += 1;
      try {
        const confirmed = await config.client.confirm(sessionId, lastRecognitionId, {
          resolutionMode,
          correctedValue: trimmed,
          operationId: `turnin:${sessionId}:${opCounter}`,
        });
        if (confirmed.confirmed) {
          lastReceipt = confirmed.receipt ?? lastReceipt;
          return {
            ok: true,
            confirmedAnswer: trimmed,
            inputMode,
            scratchPadSessionId: sessionId,
            scratchPadReceipt: lastReceipt,
            uploadDeferred: false,
          };
        }
      } catch {
        // Confirm failed transiently — never block the learner's answer.
      }
      return {
        ok: true,
        confirmedAnswer: trimmed,
        inputMode,
        scratchPadSessionId: sessionId,
        scratchPadReceipt: lastReceipt,
        uploadDeferred: true,
      };
    }

    return {
      ok: true,
      confirmedAnswer: trimmed,
      inputMode,
      scratchPadSessionId: sessionId,
      scratchPadReceipt: lastReceipt,
      uploadDeferred: false,
    };
  }

  return {
    get pendingSeq(): number | null {
      return pendingPayload?.seq ?? null;
    },
    get sessionId(): string | null {
      return sessionId;
    },
    uploadWork,
    retryPendingAutosave,
    confirmStatedAnswer,
  };
}
