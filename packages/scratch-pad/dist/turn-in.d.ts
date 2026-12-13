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
import type { ScratchPadAttemptReceipt, ScratchPadAutosavePayload, ScratchPadObject, ScratchPadRecourseMode, ScratchPadStroke, ScratchPadWorkMode } from "./types.js";
export type ScratchPadConfirmResolutionMode = Exclude<ScratchPadRecourseMode, "recognized">;
export interface ScratchPadTurnInClient {
    createSession: (input: {
        learnerId: string;
        lessonSessionId: string;
        stepId?: string;
        workMode: "show_work" | "answer_by_ink";
        prompt?: string;
    }) => Promise<{
        sessionId: string;
        pageId: string;
    } | null>;
    autosave: (sessionId: string, payload: ScratchPadAutosavePayload) => Promise<{
        accepted: boolean;
    }>;
    submit: (sessionId: string) => Promise<{
        submitted: boolean;
        artifactId?: string | null;
        artifactRevision?: number;
        recognitionId?: string | null;
        receipt?: ScratchPadAttemptReceipt | null;
    }>;
    confirm: (sessionId: string, recognitionId: string, opts: {
        resolutionMode: ScratchPadConfirmResolutionMode;
        correctedValue: string;
        operationId: string;
    }) => Promise<{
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
export declare function canOfferScratchPadTurnIn(workMode: ScratchPadWorkMode | undefined, turnInEnabled: boolean | undefined): workMode is "show_work" | "answer_by_ink";
/**
 * Convert CanvasInk or native sheet strokes (carrying canonical HW-AG1-1 point
 * metadata) into validated `ScratchPadStroke[]` ready for autosave.
 */
export declare function convertInkStrokesToScratchPadStrokes(strokes: ReadonlyArray<{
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
}>, nowIso?: string): ScratchPadStroke[];
export declare function createScratchPadTurnInController(config: {
    learnerId: string;
    lessonSessionId: string;
    stepId?: string;
    workMode: ScratchPadWorkMode;
    turnInEnabled: boolean;
    prompt?: string;
    client: ScratchPadTurnInClient;
    clock?: () => string;
}): {
    readonly pendingSeq: number | null;
    readonly sessionId: string | null;
    uploadWork: (strokes: ScratchPadStroke[], objects?: ScratchPadObject[]) => Promise<TurnInUploadOutcome>;
    retryPendingAutosave: () => Promise<boolean>;
    confirmStatedAnswer: (confirmedAnswer: string, inputMode: "type" | "switch" | "aac") => Promise<TurnInConfirmOutcome>;
};
//# sourceMappingURL=turn-in.d.ts.map