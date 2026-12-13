/**
 * HW-AG1-3: Shared turn-in controller unit tests —
 *   - show_work + switch ON calls create -> autosave -> submit -> confirm & returns receipt
 *   - scratch step makes ZERO network calls carrying strokes (rule H6)
 *   - switch OFF offers no turn-in and makes ZERO network calls (rule H7)
 *   - autosave failure retains pending payload with the SAME seq for retry AND
 *     still lets the learner confirm & submit their answer without blocking
 */
import { describe, it, expect, vi } from "vitest";
import {
  canOfferScratchPadTurnIn,
  convertInkStrokesToScratchPadStrokes,
  createScratchPadTurnInController,
  type ScratchPadTurnInClient,
} from "../turn-in.js";
import type { ScratchPadAttemptReceipt } from "../types.js";

const sampleStrokes = convertInkStrokesToScratchPadStrokes([
  {
    id: "ink-1",
    color: "primary",
    points: [
      { x: 10, y: 20, t: 0, pointerType: "pen", pressure: 0.5 },
      { x: 40, y: 20, t: 16, pointerType: "pen", pressure: 0.6 },
    ],
  },
]);

const sampleReceipt: ScratchPadAttemptReceipt = {
  scratchPadSessionId: "sp-1",
  recognitionId: "rec-1",
  artifactId: "art-1",
  artifactRevision: 1,
  lessonSessionId: "ls-1",
  lessonStepId: "step-1",
  scoringConstruct: "academic_equivalent",
  resolutionMode: "typed_fallback",
  receiptDigest: "sha256:receipt",
  issuedAt: "2026-12-13T15:00:00.000Z",
};

describe("HW-AG1-3 createScratchPadTurnInController", () => {
  it("gates turn-in strictly on show_work / answer_by_ink AND turnInEnabled", () => {
    expect(canOfferScratchPadTurnIn("show_work", true)).toBe(true);
    expect(canOfferScratchPadTurnIn("answer_by_ink", true)).toBe(true);
    expect(canOfferScratchPadTurnIn("scratch", true)).toBe(false);
    expect(canOfferScratchPadTurnIn("none", true)).toBe(false);
    expect(canOfferScratchPadTurnIn("show_work", false)).toBe(false);
    expect(canOfferScratchPadTurnIn("answer_by_ink", false)).toBe(false);
  });

  it("uploads via create -> autosave -> submit and confirms stated answer with receipt on show_work", async () => {
    const client: ScratchPadTurnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-1", pageId: "pg-1" })),
      autosave: vi.fn(async () => ({ accepted: true })),
      submit: vi.fn(async () => ({
        submitted: true,
        artifactId: "art-1",
        artifactRevision: 1,
        recognitionId: "rec-1",
      })),
      confirm: vi.fn(async () => ({ confirmed: true, receipt: sampleReceipt })),
    };

    const ctrl = createScratchPadTurnInController({
      learnerId: "learner-1",
      lessonSessionId: "ls-1",
      stepId: "step-1",
      workMode: "show_work",
      turnInEnabled: true,
      client,
    });

    const upload = await ctrl.uploadWork(sampleStrokes);
    expect(upload).toMatchObject({ ok: true, sessionId: "sp-1", recognitionId: "rec-1" });
    expect(client.createSession).toHaveBeenCalledTimes(1);
    expect(client.autosave).toHaveBeenCalledTimes(1);
    expect(client.submit).toHaveBeenCalledTimes(1);

    const confirmed = await ctrl.confirmStatedAnswer("3/4", "type");
    expect(confirmed).toEqual({
      ok: true,
      confirmedAnswer: "3/4",
      inputMode: "type",
      scratchPadSessionId: "sp-1",
      scratchPadReceipt: sampleReceipt,
      uploadDeferred: false,
    });
    expect(client.confirm).toHaveBeenCalledWith(
      "sp-1",
      "rec-1",
      expect.objectContaining({ resolutionMode: "typed_fallback", correctedValue: "3/4" }),
    );
  });

  it("makes zero network calls on scratch steps or when switch is off", async () => {
    const client: ScratchPadTurnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-x", pageId: "pg-x" })),
      autosave: vi.fn(async () => ({ accepted: true })),
      submit: vi.fn(async () => ({ submitted: true })),
      confirm: vi.fn(async () => ({ confirmed: true })),
    };

    const scratchCtrl = createScratchPadTurnInController({
      learnerId: "l1",
      lessonSessionId: "ls-1",
      workMode: "scratch",
      turnInEnabled: true,
      client,
    });
    const offCtrl = createScratchPadTurnInController({
      learnerId: "l1",
      lessonSessionId: "ls-1",
      workMode: "show_work",
      turnInEnabled: false,
      client,
    });

    expect((await scratchCtrl.uploadWork(sampleStrokes)).ok).toBe(false);
    expect((await offCtrl.uploadWork(sampleStrokes)).ok).toBe(false);
    expect(client.createSession).not.toHaveBeenCalled();
    expect(client.autosave).not.toHaveBeenCalled();
    expect(client.submit).not.toHaveBeenCalled();
  });

  it("retries failed autosave with the SAME seq and never blocks confirming the answer", async () => {
    const autosaveMock = vi
      .fn()
      .mockResolvedValueOnce({ accepted: false })
      .mockResolvedValueOnce({ accepted: true });
    const client: ScratchPadTurnInClient = {
      createSession: vi.fn(async () => ({ sessionId: "sp-retry", pageId: "pg-retry" })),
      autosave: autosaveMock,
      submit: vi.fn(async () => ({ submitted: true, artifactId: "a1", artifactRevision: 1 })),
      confirm: vi.fn(async () => ({ confirmed: true })),
    };

    const ctrl = createScratchPadTurnInController({
      learnerId: "l1",
      lessonSessionId: "ls-1",
      stepId: "step-1",
      workMode: "show_work",
      turnInEnabled: true,
      client,
    });

    const first = await ctrl.uploadWork(sampleStrokes);
    expect(first.ok).toBe(false);
    expect(first.retryable).toBe(true);
    expect(first.pendingSeq).toBe(1);
    expect(ctrl.pendingSeq).toBe(1);

    // Confirming while upload failed STILL lets the learner submit their answer.
    const confirmed = await ctrl.confirmStatedAnswer("12", "switch");
    expect(confirmed).toEqual({
      ok: true,
      confirmedAnswer: "12",
      inputMode: "switch",
      scratchPadSessionId: "sp-retry",
      scratchPadReceipt: null,
      uploadDeferred: true,
    });

    // Retry reuses the EXACT same seq (1) against the idempotent server ledger.
    expect(await ctrl.retryPendingAutosave()).toBe(true);
    expect(autosaveMock).toHaveBeenCalledTimes(2);
    expect(autosaveMock.mock.calls[0][1].seq).toBe(1);
    expect(autosaveMock.mock.calls[1][1].seq).toBe(1);
    expect(ctrl.pendingSeq).toBeNull();
  });
});
