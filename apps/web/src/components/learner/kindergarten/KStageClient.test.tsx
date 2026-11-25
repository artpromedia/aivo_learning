// @vitest-environment jsdom
/**
 * KStageClient (contract K2 stage mounting): open → step → answer → next →
 * complete, driven only by the server's verdicts and `nextStepId`; a 409
 * SURFACE_TASK_CHANGED reloads the steps; the completion screen says
 * "saved" only once the receipt reports every hop delivered. The API client
 * is mocked; nothing here holds a key.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import type { KStep } from "./kModel";

const api = vi.hoisted(() => ({
  openKLesson: vi.fn(),
  reportKStepSupportEvidence: vi.fn(),
  getKLessonSteps: vi.fn(),
  answerKStep: vi.fn(),
  saveKStepDraft: vi.fn(),
  withdrawKStepDraft: vi.fn(),
  skipKStep: vi.fn(),
  completeKLesson: vi.fn(),
  getKLessonReceipt: vi.fn(),
  getKLessonEligibility: vi.fn(),
}));
const scratchPad = vi.hoisted(() => ({
  createScratchPadSession: vi.fn(),
  autosaveScratchPad: vi.fn(),
  submitScratchPad: vi.fn(),
  getScratchPadSession: vi.fn(),
}));
const speech = vi.hoisted(() => ({
  getStageSpeechCapabilities: vi.fn(),
  uploadStageSpeechAttempt: vi.fn(),
}));
vi.mock("@/lib/api", () => scratchPad);
vi.mock("@/lib/api/stage-speech", () => speech);
vi.mock("@/components/learner/scratch-pad/ScratchPadCanvas", () => ({
  ScratchPadCanvas: (props: {
    initialSnapshot?: { strokes: unknown[]; objects: unknown[] };
    onAutosave: (payload: Record<string, unknown>) => Promise<boolean>;
    onSubmit: (snapshot: { strokes: unknown[]; objects: unknown[] }) => void;
  }) => {
    const snapshot = props.initialSnapshot ?? { strokes: [], objects: [] };
    const [strokes, setStrokes] = React.useState(snapshot.strokes);
    return (
      <div data-testid="mock-scratch-pad" data-strokes={strokes.length}>
        <button type="button" data-testid="scratch-pad-draw-stroke" onClick={() => {
          const next = [{ id: "stroke-1", tool: "pen", color: "#000000", width: 4, points: [{ x: 1, y: 2, t: 1, pointerType: "pen" }], createdAt: "2026-01-01T00:00:00.000Z" }];
          setStrokes(next);
          void props.onAutosave({ pageId: "page-1", version: 1, strokesJson: next, objectsJson: [] });
        }}>Draw a stroke</button>
        <button type="button" data-testid="scratch-pad-submit" onClick={() => props.onSubmit({ strokes, objects: [] })}>Submit drawing</button>
      </div>
    );
  },
}));
vi.mock("@/lib/api/k-lessons", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/k-lessons")>("@/lib/api/k-lessons");
  return { ...actual, ...api };
});
vi.mock("@/lib/api/baseline-access-modes", () => ({
  getBaselineAccessModes: vi.fn(async () => ({ status: "success", data: { modes: [{ mode: "speech", state: "unavailable" }] } })),
}));
vi.mock("@/lib/api/k-observations", () => ({ recordKObservation: vi.fn(async () => ({ status: "success", data: { recorded: 1 } })) }));
vi.mock("@/lib/useSpeech", () => ({ useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }) }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/learner/stage/InkLayer", () => ({ InkLayer: () => null }));
vi.mock("@/components/learner/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => <div data-testid="discovery-hold-screen">Discovery hold</div>,
}));

import { KStageClient } from "./KStageClient";

const step = (id: string, over: Partial<KStep> = {}): KStep => ({
  stepId: `seg-${id}:act-${id}`, taskId: `act-${id}`, taskVersion: 1, phase: "independent_practice", interaction: "multiple_choice",
  functioningLevel: "STANDARD", prompt: `Question ${id}`, supports: [], assets: [],
  choices: [{ id: "c1", label: "4" }, { id: "c2", label: "5" }], ...over,
});

function session(steps: KStep[], over: Record<string, unknown> = {}) {
  return {
    contract: "k-lesson/1", sessionId: "sess-1", planId: "plan-1", planVersion: steps[0]?.taskVersion ?? 1, tutorKey: "nova", tutorName: "Nova",
    functioningLevel: "STANDARD", planningBand: "K", skill: { skillId: "ccss-math.K.CC.B.5", title: "Count up to 20 objects" },
    firstStepId: steps[0]?.stepId ?? null, steps, ...over,
  };
}

function openWithWork(stepValue: KStep, modes: string[], drafts: Record<string, unknown> = {}) {
  api.openKLesson.mockResolvedValue({
    status: "success",
    data: session([stepValue], {
      work: { contractVersion: "learner-work/1", responseModes: { [stepValue.interaction]: modes }, drafts, receipts: {} },
    }),
  });
}

function receipt(status: "reviewable" | "independent", countsTowardMastery: boolean) {
  return {
    work: { status, countsTowardMastery },
    review: "none",
  };
}

let r: IntlRender | null = null;
const q = (id: string) => r!.container.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
const click = async (id: string) => act(async () => q(id)!.click());
const flush = async () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  for (const fn of Object.values(scratchPad)) fn.mockReset();
  for (const fn of Object.values(speech)) fn.mockReset();
  scratchPad.createScratchPadSession.mockResolvedValue({ status: "error" });
  push.mockReset();
});
afterEach(() => {
  r?.unmount();
  r = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("KStageClient", () => {
  it("replaces the blocked K lesson with the Discovery hold surface", async () => {
    api.openKLesson.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.querySelector('[data-testid="discovery-hold-screen"]')).not.toBeNull();
    expect(r.container.querySelector("[data-k-step]")).toBeNull();
  });

  it("uses only served work modes and retries a symbol response with the same attempt key", async () => {
    const draw = step("draw", { interaction: "draw", choices: [] });
    api.openKLesson.mockResolvedValue({
      status: "success",
      data: session([draw], {
        work: {
          contractVersion: "learner-work/1",
          resumeStepId: draw.stepId,
          responseModes: { draw: ["ink", "symbol", "defer", "photo", "observation"] },
          drafts: {},
          receipts: {},
        },
      }),
    });
    api.answerKStep
      .mockResolvedValueOnce({ ok: false, error: "TUTOR_UNAVAILABLE" })
      .mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null } });

    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(q("k-symbol-picker")).not.toBeNull();
    expect(q("k-save-later")).not.toBeNull();
    expect(q("k-skip")).toBeNull();

    await click("k-symbol-i");
    await click("k-symbol-submit");
    await flush();
    await click("k-symbol-submit");
    await flush();

    const calls = api.answerKStep.mock.calls.map((call) => call[1] as Record<string, unknown>);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(expect.objectContaining({ responseMode: "symbol", symbolIds: ["i"] }));
    expect(calls[1]?.attemptKey).toBe(calls[0]?.attemptKey);
    expect(r.container.textContent).toContain("Saved in your work. This response wasn't scored.");
  });

  it("mints a fresh key for a new attempt and hides a mode after work_modality_unsupported", async () => {
    const draw = step("fresh-key", { interaction: "draw", choices: [] });
    openWithWork(draw, ["symbol"]);
    api.answerKStep.mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-symbol-i");
    await click("k-symbol-submit");
    await flush();
    const firstKey = api.answerKStep.mock.calls[0]?.[1].attemptKey;
    r.unmount();

    openWithWork(draw, ["symbol", "defer"]);
    api.answerKStep.mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-symbol-i");
    await click("k-symbol-submit");
    await flush();
    expect(api.answerKStep.mock.calls.at(-1)?.[1].attemptKey).not.toBe(firstKey);
    r.unmount();

    openWithWork(draw, ["symbol", "defer"]);
    api.answerKStep.mockResolvedValueOnce({ ok: false, status: 409, error: "work_modality_unsupported" });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-symbol-i");
    await click("k-symbol-submit");
    await flush();
    expect(q("k-symbol-picker")).toBeNull();
    expect(q("k-save-later")).not.toBeNull();
  });

  it("submits a scratch-pad artifact only after the learner confirms the drawing", async () => {
    const draw = step("draw-confirm", { interaction: "draw", choices: [] });
    api.openKLesson.mockResolvedValue({
      status: "success",
      data: session([draw], { work: { contractVersion: "learner-work/1", responseModes: { draw: ["ink"] }, drafts: {}, receipts: {} } }),
    });
    scratchPad.createScratchPadSession.mockResolvedValue({
      status: "success",
      data: { session: { id: "pad-1", template: "blank" }, pageId: "page-1", adaptation: {} },
    });
    scratchPad.autosaveScratchPad.mockResolvedValue({ status: "success" });
    scratchPad.submitScratchPad.mockResolvedValue({ status: "success", data: { submitted: true, artifactId: "artifact-1", artifactRevision: 4 } });
    api.saveKStepDraft.mockResolvedValue({ ok: true, data: { revision: 1 } });
    api.answerKStep.mockResolvedValue({ ok: true, data: { result: "recorded", nextStepId: null } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(scratchPad.createScratchPadSession).toHaveBeenCalledWith("learner-1", expect.objectContaining({ lessonSessionId: "sess-1" }));
    await click("scratch-pad-draw-stroke");
    await flush();
    expect(scratchPad.autosaveScratchPad).toHaveBeenCalled();
    await click("scratch-pad-submit");
    await flush();
    expect(q("k-ink-confirm-submit")).not.toBeNull();
    await click("k-ink-change");
    await flush();
    expect(r.container.querySelector('[data-testid="mock-scratch-pad"]')?.getAttribute("data-strokes")).toBe("1");
    await click("scratch-pad-submit");
    await flush();
    await click("k-ink-confirm-submit");
    await flush();
    expect(api.answerKStep).toHaveBeenCalledWith("sess-1", {
      stepId: draw.stepId,
      taskId: draw.taskId,
      taskVersion: draw.taskVersion,
      choiceId: null,
      placements: undefined,
      touchTrace: undefined,
      responseMode: "ink",
      attemptKey: expect.stringMatching(/^k\./),
      baseRevision: 1,
      artifactRef: { kind: "ink", scratchPadSessionId: "pad-1", artifactId: "artifact-1", artifactRevision: 4 },
      interpretation: { status: "confirmed", text: null },
    });
    expect(JSON.stringify(api.answerKStep.mock.calls)).not.toMatch(/strokes|svg|audioBase64/);
  });

  it("restores an unconfirmed ink draft, withdraws it on Start over, and keeps the confirm view on a 409 refusal", async () => {
    const draw = step("resume-ink", { interaction: "draw", choices: [] });
    const savedDraft = {
      taskId: draw.taskId,
      taskVersion: draw.taskVersion,
      revision: 6,
      work: {
        responseMode: "ink",
        artifactRef: { kind: "ink", scratchPadSessionId: "pad-resume", artifactId: "artifact-old", artifactRevision: 2 },
        interpretation: { status: "unconfirmed", text: null },
      },
    };
    openWithWork(draw, ["ink", "symbol", "defer"], { [draw.stepId]: savedDraft });
    scratchPad.getScratchPadSession.mockResolvedValue({
      status: "success",
      data: {
        session: { id: "pad-resume", template: "blank", adaptationJson: {} },
        pages: [{ id: "page-resume", strokesJson: [{ id: "saved-stroke" }], objectsJson: [] }],
      },
    });
    api.withdrawKStepDraft.mockResolvedValue({ ok: true, data: { revision: 7 } });
    api.answerKStep
      .mockResolvedValueOnce({ ok: false, status: 409, error: "work_interpretation_unconfirmed" })
      .mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null, receipt: receipt("reviewable", false) } });
    scratchPad.createScratchPadSession.mockResolvedValue({
      status: "success",
      data: { session: { id: "pad-new", template: "blank" }, pageId: "page-new", adaptation: {} },
    });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.textContent).toContain("Not handed in yet");
    expect(r.container.querySelector('[data-testid="mock-scratch-pad"]')?.getAttribute("data-strokes")).toBe("1");
    await click("k-ink-confirm-submit");
    await flush();
    expect(q("k-ink-confirm-submit")).not.toBeNull();
    expect(q("k-next")).toBeNull();
    await click("k-ink-start-over");
    await flush();
    expect(api.withdrawKStepDraft).toHaveBeenCalledWith("sess-1", draw.stepId, {
      taskId: draw.taskId, taskVersion: draw.taskVersion, baseRevision: 6,
    });
  });

  it("defers without credit and the independent receipt alone uses independent wording", async () => {
    const draw = step("defer-work", { interaction: "draw", choices: [] });
    openWithWork(draw, ["symbol", "defer"]);
    api.answerKStep
      .mockResolvedValueOnce({ ok: true, data: { result: "skipped", nextStepId: null, receipt: receipt("reviewable", false) } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-save-later");
    await flush();
    expect(api.answerKStep.mock.calls[0]?.[1]).toEqual(expect.objectContaining({
      responseMode: "defer", attemptKey: expect.stringMatching(/^k\./),
    }));
    expect(r.container.textContent).toContain("Saved in your work. This response wasn't scored.");
    expect(r.container.textContent).not.toContain("★");
    r.unmount();
    const independent = step("independent", { interaction: "draw", choices: [] });
    openWithWork(independent, ["symbol"]);
    api.answerKStep.mockResolvedValue({ ok: true, data: { result: "recorded", nextStepId: null, receipt: receipt("independent", true) } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-symbol-i");
    await click("k-symbol-submit");
    await flush();
    expect(r.container.textContent).toContain("Your work was recorded independently.");
  });

  it("records speech locally and uploads only after confirmation, sending the exact voice answer", async () => {
    const voice = step("voice-confirm", { interaction: "voice", choices: [] });
    openWithWork(voice, ["voice", "symbol", "defer"]);
    speech.getStageSpeechCapabilities.mockResolvedValue({ policyVersion: "v1", languages: ["en"], consented: true });
    speech.uploadStageSpeechAttempt.mockResolvedValue({
      ok: true,
      result: { status: "accepted", receipt: { attemptId: "voice-attempt", digest: "sha256:abc" } },
    });
    api.saveKStepDraft.mockResolvedValue({ ok: true, data: { revision: 3 } });
    api.answerKStep
      .mockResolvedValueOnce({ ok: false, status: 409, error: "work_interpretation_unconfirmed" })
      .mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null, receipt: receipt("reviewable", false) } });
    const getUserMedia = vi.fn(async () => ({ getTracks: () => [] }));
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    class FakeMediaRecorder {
      static isTypeSupported() { return true; }
      state = "inactive";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      constructor(public stream: { getTracks: () => unknown[] }) {}
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["captured voice"]) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:k-voice") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-voice-record");
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    await click("k-voice-stop");
    await flush();
    expect(q("k-voice-playback")).not.toBeNull();
    expect(speech.uploadStageSpeechAttempt).not.toHaveBeenCalled();
    await click("k-voice-playback");
    await click("k-voice-confirm-submit");
    await waitFor(() => expect(speech.uploadStageSpeechAttempt).toHaveBeenCalledTimes(1));
    expect(q("k-voice-confirm-submit")).not.toBeNull();
    await click("k-voice-confirm-submit");
    await flush();
    expect(api.answerKStep).toHaveBeenCalledTimes(2);
    expect(api.answerKStep.mock.calls[0]?.[1]).toEqual({
      stepId: voice.stepId,
      taskId: voice.taskId,
      taskVersion: voice.taskVersion,
      choiceId: null,
      placements: undefined,
      touchTrace: undefined,
      responseMode: "voice",
      attemptKey: expect.stringMatching(/^k\./),
      baseRevision: 3,
      artifactRef: { kind: "voice", attemptId: "voice-attempt", digest: "sha256:abc" },
      interpretation: { status: "confirmed", text: null },
    });
    expect(api.answerKStep.mock.calls[1]?.[1].attemptKey).toBe(api.answerKStep.mock.calls[0]?.[1].attemptKey);
    expect(r.container.textContent).toContain("Saved in your work. This response wasn't scored.");
    expect(r.container.textContent).not.toContain("★");
  });

  it("sends capture_denied on mic denial and keeps symbol, mic retry and defer alternatives", async () => {
    const voice = step("voice-denied", { interaction: "voice", choices: [] });
    openWithWork(voice, ["voice", "symbol", "defer"]);
    speech.getStageSpeechCapabilities.mockResolvedValue({ policyVersion: "v1", languages: ["en"], consented: true });
    const getUserMedia = vi.fn()
      .mockRejectedValueOnce(new Error("denied"))
      .mockResolvedValueOnce({ getTracks: () => [] });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
    class FakeMediaRecorder {
      static isTypeSupported() { return true; }
      state = "inactive";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      constructor(public stream: { getTracks: () => unknown[] }) {}
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob(["audio"]) }); this.onstop?.(); }
    }
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    api.answerKStep.mockResolvedValue({ ok: true, data: { result: "recorded", nextStepId: null } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    await click("k-voice-record");
    await flush();
    expect(api.answerKStep).toHaveBeenCalledWith("sess-1", expect.objectContaining({
      responseMode: "capture_denied",
      attemptKey: expect.stringMatching(/^k\./),
      captureDenied: { mode: "voice", reason: "permission_denied" },
    }));
    expect(q("k-symbol-picker")).not.toBeNull();
    expect(q("k-ask-mic-again")).not.toBeNull();
    expect(q("k-save-later")).not.toBeNull();
    await click("k-ask-mic-again");
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(q("k-voice-stop")).not.toBeNull();
    expect(q("k-save-later")).not.toBeNull();
  });

  it("shows the unavailable notice for an unrecognized authored support", async () => {
    const first = step("first", { supports: ["Unrecognized support"] });
    api.openKLesson.mockResolvedValue({ status: "success", data: session([first]) });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.textContent).toContain("This support isn't ready here");
    expect(api.reportKStepSupportEvidence).toHaveBeenCalledWith("sess-1", first.stepId, first.taskVersion, {
      requested: [], applied: [], used: [], unavailable: [], unresolvedCount: 1,
    });
  });

  it("applies the adult support floor and reports the rendered step's available and unavailable supports", async () => {
    const first = step("first");
    api.openKLesson.mockResolvedValue({ status: "success", data: session([first], {
      supportProfile: { required: ["large_text", "switch_scan"], unavailableRequiredCount: 1 },
    }) });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.textContent).toContain("This support isn't ready here");
    expect(api.reportKStepSupportEvidence).toHaveBeenCalledWith("sess-1", first.stepId, first.taskVersion, {
      requested: ["large_text", "switch_scan"], applied: ["large_text"], used: [], unavailable: ["switch_scan"], unresolvedCount: 1,
    });
  });
  it("opens the session, serves the first step, follows the server's nextStepId and completes; saved only once delivered", async () => {
    const steps = [step("1", { phase: "instruction", interaction: "narration", choices: [] }), step("2"), step("3", { phase: "summative" })];
    api.openKLesson.mockResolvedValue({ status: "success", data: session(steps) });
    api.answerKStep
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: steps[1]!.stepId } }) // narration
      .mockResolvedValueOnce({ ok: true, data: { result: "incorrect", nextStepId: steps[2]!.stepId } }) // step 2 miss (no reteach in plan)
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: null } }); // summative: last step
    api.completeKLesson.mockResolvedValue({
      status: "success",
      data: {
        status: "completed",
        outcomes: [
          { stepId: steps[0]!.stepId, phase: "instruction", result: "correct", supported: false },
          { stepId: steps[1]!.stepId, phase: "independent_practice", result: "incorrect", supported: false },
          { stepId: steps[2]!.stepId, phase: "summative", result: "correct", supported: false },
        ],
        delivery: { state: "pending", rows: 1, delivered: 0, pending: 1, retrying: 0, deadLetter: 0 },
        outcomeRecordId: "rec-1",
      },
    });
    api.getKLessonReceipt.mockResolvedValue({
      status: "success",
      data: { sessionId: "sess-1", status: "completed", outcomes: [], delivery: { state: "delivered", rows: 1, delivered: 1, pending: 0, retrying: 0, deadLetter: 0 } },
    });

    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" pollMs={5} />);
    await flush();
    expect(api.openKLesson).toHaveBeenCalledWith({ learnerId: "learner-1", tutorKey: "nova" });
    expect(q("k-lesson-step")).not.toBeNull();
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[0]!.stepId);
    // The narration's "I'm ready" asks the server for the next step (narration is correct by definition).
    const buttons = () => Array.from(r!.container.querySelectorAll("button")) as HTMLButtonElement[];
    await act(async () => buttons()[buttons().length - 1]!.click());
    await flush();
    expect(api.answerKStep).toHaveBeenCalledWith("sess-1", expect.objectContaining({ stepId: steps[0]!.stepId, taskId: "act-1", taskVersion: 1 }));
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[1]!.stepId);
    // Step 2: choose, check, see the server's feedback (never "wrong"), continue where the server says.
    await click("k-choice-c1");
    await click("k-submit");
    await flush();
    expect(api.answerKStep).toHaveBeenLastCalledWith("sess-1", expect.objectContaining({ stepId: steps[1]!.stepId, choiceId: "c1" }));
    expect(JSON.stringify(api.answerKStep.mock.calls)).not.toMatch(/"correct"/);
    expect(q("k-feedback-tryTogether")).not.toBeNull();
    expect(r.container.textContent?.toLowerCase()).not.toMatch(/wrong|incorrect/);
    await act(async () => buttons()[buttons().length - 1]!.click());
    await flush();
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[2]!.stepId);
    // Summative: no reveal, then the last step completes the lesson.
    await click("k-choice-c2");
    await click("k-submit");
    await flush();
    expect(q("k-feedback-teacherWillCheck")).not.toBeNull();
    await act(async () => buttons()[buttons().length - 1]!.click());
    await flush();
    expect(api.completeKLesson).toHaveBeenCalledWith("sess-1");
    expect(q("k-lesson-complete")).not.toBeNull();
    // Pending delivery → "saving"; the receipt poll flips it to saved.
    expect(q("k-save-saving")).not.toBeNull();
    expect(r.container.textContent).toContain("You did 1 on your own");
    await act(async () => { await new Promise((res) => setTimeout(res, 30)); });
    await flush();
    expect(api.getKLessonReceipt).toHaveBeenCalledWith("sess-1");
    expect(q("k-save-saved")).not.toBeNull();
    expect(r.intlErrors).toEqual([]);
  });

  it("forwards assignmentId and assignmentVersion to openKLesson when launched from a teacher assignment", async () => {
    const steps = [step("1")];
    api.openKLesson.mockResolvedValue({ status: "success", data: session(steps) });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" assignmentId="assign-7" assignmentVersion={3} pollMs={5} />);
    await flush();
    expect(api.openKLesson).toHaveBeenCalledWith({
      learnerId: "learner-1",
      tutorKey: "nova",
      assignmentId: "assign-7",
      assignmentVersion: 3,
    });
  });

  it("reloads the steps on 409 SURFACE_TASK_CHANGED and serves the new task version", async () => {
    const v1 = [step("1"), step("2")];
    const v2 = [step("1", { taskVersion: 2, prompt: "Question 1 (new)" }), step("2", { taskVersion: 2 })];
    api.openKLesson.mockResolvedValue({ status: "success", data: session(v1) });
    api.answerKStep
      .mockResolvedValueOnce({ ok: false, status: 409, error: "SURFACE_TASK_CHANGED" })
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: v2[1]!.stepId } });
    api.getKLessonSteps.mockResolvedValue({ status: "success", data: session(v2, { planVersion: 2 }) });

    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" pollMs={5} />);
    await flush();
    await click("k-choice-c1");
    await click("k-submit");
    await flush();
    expect(api.getKLessonSteps).toHaveBeenCalledWith("sess-1");
    await flush();
    // Same step, new version: the prompt is the reloaded one and the next answer carries taskVersion 2.
    expect(r.container.textContent).toContain("Question 1 (new)");
    expect(q("k-notice-taskChanged")).toBeNull();
    await click("k-choice-c2");
    await click("k-submit");
    await flush();
    expect(api.answerKStep).toHaveBeenLastCalledWith("sess-1", expect.objectContaining({ stepId: v2[0]!.stepId, taskVersion: 2, choiceId: "c2" }));
    expect(q("k-feedback-celebrate")).not.toBeNull();
    expect(r.intlErrors).toEqual([]);
  });

  it("skips a voice-only step through the server and shows an honest retry when the open fails", async () => {
    const steps = [step("1", { interaction: "voice", choices: [] }), step("2")];
    api.openKLesson
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_503", message: "down" } })
      .mockResolvedValueOnce({ status: "success", data: session(steps) });
    api.skipKStep.mockResolvedValue({ ok: true, data: { nextStepId: steps[1]!.stepId } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" pollMs={5} />);
    await flush();
    expect(q("k-stage-error")).not.toBeNull();
    await click("k-stage-retry");
    await flush();
    expect(q("k-voice-only")).not.toBeNull();
    await click("k-skip");
    await flush();
    expect(api.skipKStep).toHaveBeenCalledWith("sess-1", steps[0]!.stepId);
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[1]!.stepId);
    expect(r.intlErrors).toEqual([]);
  });
});
