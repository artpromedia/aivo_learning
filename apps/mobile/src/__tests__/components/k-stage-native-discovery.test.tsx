import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { KStageNative } from "@mobile/components/kindergarten/KStageNative";
import { answerKStep, openKLesson, saveKStepDraft, withdrawKStepDraft } from "@/lib/api/k-lessons";
import { autosaveScratchPad, createScratchPadSession, getScratchPadSession, submitScratchPad } from "@/lib/api";
import { getLearnerStageEnabled } from "@/lib/api/learner-stage";
import { getStageSpeechCapabilities, uploadStageSpeechAttempt } from "@/lib/api/stage-speech";
import { requestMicrophonePermission } from "@mobile/lib/microphonePermission";
import { createRetainedSpeechRecorder, playRetainedSpeech, speechCaptureBuild } from "@mobile/components/learner-stage/nativeMediaPort";

jest.mock("@mobile/i18n", () => {
  const translate = (key: string) => key;
  const locale = { locale: "en" };
  return { useTranslations: () => translate, useLocale: () => locale };
});
jest.mock("@/lib/api/k-lessons", () => ({
  ...jest.requireActual("@/lib/api/k-lessons"),
  openKLesson: jest.fn(),
  answerKStep: jest.fn(),
  saveKStepDraft: jest.fn(),
  withdrawKStepDraft: jest.fn(),
}));
jest.mock("@/lib/api", () => ({
  createScratchPadSession: jest.fn(),
  autosaveScratchPad: jest.fn(),
  submitScratchPad: jest.fn(),
  getScratchPadSession: jest.fn(),
}));
jest.mock("@/lib/api/stage-speech", () => ({
  getStageSpeechCapabilities: jest.fn(async () => ({ policyVersion: "v1", languages: ["en"], consented: false })),
  uploadStageSpeechAttempt: jest.fn(),
}));
jest.mock("@mobile/lib/microphonePermission", () => ({ requestMicrophonePermission: jest.fn(async () => "granted") }));
jest.mock("@mobile/components/learner-stage/nativeMediaPort", () => ({
  createRetainedSpeechRecorder: jest.fn(),
  playRetainedSpeech: jest.fn(() => jest.fn()),
  setRetainedSpeechMode: jest.fn(async () => undefined),
  speechCaptureBuild: jest.fn(() => true),
}));
jest.mock("../../components/ScratchPadCanvasNative", () => {
  const React = require("react");
  const { View, Pressable, Text } = require("react-native");
  return {
    ScratchPadCanvasNative: (props: { initialSnapshot?: { strokes: unknown[] }; onAutosave: (payload: Record<string, unknown>) => Promise<boolean>; onSubmit: (snapshot: { strokes: unknown[]; objects: unknown[] }) => void }) => {
      const [strokes, setStrokes] = React.useState(props.initialSnapshot?.strokes ?? []);
      return React.createElement(View, { testID: "mock-scratch-pad", accessibilityValue: { text: String(strokes.length) } },
        React.createElement(Pressable, { testID: "scratch-pad-draw-stroke", onPress: () => { const next = [{ id: "stroke-1" }]; setStrokes(next); void props.onAutosave({ pageId: "page-1", version: 1, strokesJson: next, objectsJson: [] }); } }, React.createElement(Text, null, "Draw stroke")),
        React.createElement(Pressable, { testID: "scratch-pad-submit", onPress: () => props.onSubmit({ strokes, objects: [] }) }, React.createElement(Text, null, "Submit")),
      );
    },
  };
});
jest.mock("expo-file-system", () => ({
  File: class {
    size = 32;
    async base64() { return "YXVkaW8="; }
    delete() {}
  },
}));
jest.mock("@/lib/api/baseline-access-modes", () => ({
  getBaselineAccessModes: jest.fn(async () => ({ status: "error" })),
}));
jest.mock("@/lib/api/learner-stage", () => ({
  getLearnerStageEnabled: jest.fn(async () => false),
}));
jest.mock("@mobile/components/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => require("react").createElement(
    require("react-native").Text,
    { testID: "discovery-hold-screen" },
    "Discovery hold",
  ),
}));

const mockOpen = jest.mocked(openKLesson);
const mockAnswer = jest.mocked(answerKStep);
const mockSaveDraft = jest.mocked(saveKStepDraft);
const mockWithdrawDraft = jest.mocked(withdrawKStepDraft);
const mockCreatePad = jest.mocked(createScratchPadSession);
const mockAutosavePad = jest.mocked(autosaveScratchPad);
const mockSubmitPad = jest.mocked(submitScratchPad);
const mockGetPad = jest.mocked(getScratchPadSession);
const mockSpeechCaps = jest.mocked(getStageSpeechCapabilities);
const mockSpeechUpload = jest.mocked(uploadStageSpeechAttempt);
const mockMicPermission = jest.mocked(requestMicrophonePermission);
const mockRecorderFactory = jest.mocked(createRetainedSpeechRecorder);
const mockStageFlag = jest.mocked(getLearnerStageEnabled);

function makeStep(stepId: string, interaction: "draw" | "voice" = "draw") {
  return {
    stepId, taskId: `task-${stepId}`, taskVersion: 1, phase: "independent_practice",
    interaction, functioningLevel: "STANDARD", prompt: "Show me.", supports: [], assets: [], choices: [],
  };
}

function openStep(step: ReturnType<typeof makeStep>, modes: string[], drafts: Record<string, unknown> = {}) {
  mockOpen.mockResolvedValue({
    status: "success",
    data: {
      contract: "k-lesson/1", sessionId: "sess-1", planId: "plan-1", planVersion: 1,
      tutorKey: "nova", tutorName: "Nova", functioningLevel: "STANDARD", planningBand: "K",
      skill: { skillId: "skill-1", title: "Practice" }, firstStepId: step.stepId, steps: [step],
      work: { contractVersion: "learner-work/1", resumeStepId: step.stepId,
        responseModes: { [step.interaction]: modes }, drafts, receipts: {} },
    },
  } as never);
}

describe("KStageNative Discovery review gate", () => {
  beforeEach(() => {
    for (const fn of [mockOpen, mockAnswer, mockSaveDraft, mockWithdrawDraft, mockCreatePad, mockAutosavePad, mockSubmitPad, mockGetPad, mockSpeechCaps, mockSpeechUpload, mockMicPermission, mockRecorderFactory]) fn.mockReset();
    mockCreatePad.mockResolvedValue({ status: "success", data: { session: { id: "pad-1", template: "blank" }, pageId: "page-1", adaptation: {} } } as never);
    mockAutosavePad.mockResolvedValue({ status: "success" } as never);
    mockSubmitPad.mockResolvedValue({ status: "success", data: { submitted: true, artifactId: "artifact-1", artifactRevision: 4 } } as never);
    mockSaveDraft.mockResolvedValue({ ok: true, data: { revision: 1 } } as never);
    mockAnswer.mockResolvedValue({ ok: true, data: { result: "recorded", nextStepId: null } } as never);
    mockSpeechCaps.mockResolvedValue({ policyVersion: "v1", languages: ["en"], consented: false });
    mockMicPermission.mockResolvedValue("granted");
    mockStageFlag.mockResolvedValue(false as never);
  });

  it("replaces the blocked K lesson surface with Discovery hold", async () => {
    mockOpen.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);

    await waitFor(() => expect(view.getByTestId("discovery-hold-screen")).toBeTruthy());
    expect(view.queryByTestId("k-stage-loading")).toBeNull();
  });

  it("mounts the served symbol and save-later options on a voice-only step", async () => {
    const step = {
      stepId: "step-voice",
      taskId: "task-voice",
      taskVersion: 1,
      phase: "independent_practice",
      interaction: "voice",
      functioningLevel: "STANDARD",
      prompt: "Tell me what you hear.",
      supports: [],
      assets: [],
      choices: [],
    };
    mockOpen.mockResolvedValue({
      status: "success",
      data: {
        contract: "k-lesson/1",
        sessionId: "sess-1",
        planId: "plan-1",
        planVersion: 1,
        tutorKey: "nova",
        tutorName: "Nova",
        functioningLevel: "STANDARD",
        planningBand: "K",
        skill: { skillId: "skill-1", title: "Speaking" },
        firstStepId: step.stepId,
        steps: [step],
        work: {
          contractVersion: "learner-work/1",
          resumeStepId: step.stepId,
          responseModes: { voice: ["voice", "symbol", "defer"] },
          drafts: {},
          receipts: {},
        },
      },
    } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);

    await waitFor(() => expect(view.getByTestId("k-symbol-picker")).toBeTruthy());
    expect(view.getByTestId("k-save-later")).toBeTruthy();
    expect(view.queryByTestId("k-skip")).toBeNull();
  });

  it.each([false, true])("draws, submits and confirms exact ink with the stage flag %s; Change it retains the stroke", async (enabled) => {
    const step = makeStep("ink-step");
    openStep(step, ["ink", "symbol", "defer"]);
    mockStageFlag.mockResolvedValue(enabled as never);
    mockCreatePad
      .mockResolvedValueOnce({ status: "success", data: { session: { id: "pad-1", template: "blank" }, pageId: "page-1", adaptation: {} } } as never)
      .mockResolvedValueOnce({ status: "success", data: { session: { id: "pad-2", template: "blank" }, pageId: "page-2", adaptation: {} } } as never);
    mockGetPad.mockResolvedValue({
      status: "success",
      data: { session: { id: "pad-1", template: "blank", adaptationJson: {} }, pages: [{ id: "page-1", strokesJson: [{ id: "saved" }], objectsJson: [] }] },
    } as never);
    mockSaveDraft.mockResolvedValue({ ok: true, data: { revision: 1 } } as never);
    mockAnswer.mockResolvedValue({
      ok: true,
      data: { result: "recorded", nextStepId: null, receipt: { work: { status: "reviewable", countsTowardMastery: false }, review: "available" } },
    } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("scratch-pad-draw-stroke")).toBeTruthy());
    fireEvent.press(view.getByTestId("scratch-pad-draw-stroke"));
    fireEvent.press(view.getByTestId("scratch-pad-submit"));
    await waitFor(() => expect(view.getByTestId("k-ink-confirm-submit")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-ink-change"));
    await waitFor(() => expect(view.getByTestId("mock-scratch-pad").props.accessibilityValue.text).toBe("1"));
    fireEvent.press(view.getByTestId("scratch-pad-submit"));
    await waitFor(() => expect(view.getByTestId("k-ink-confirm-submit")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-ink-confirm-submit"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledTimes(1));
    expect(mockCreatePad).toHaveBeenCalledWith("learner-1", expect.objectContaining({ lessonSessionId: "sess-1" }));
    expect(mockAutosavePad).toHaveBeenCalled();
    expect(mockSaveDraft).toHaveBeenCalledWith("sess-1", expect.objectContaining({
      responseMode: "ink", interpretation: { status: "unconfirmed", text: null }, baseRevision: 0,
    }));
    expect(mockAnswer).toHaveBeenCalledWith("sess-1", {
      stepId: step.stepId, taskId: step.taskId, taskVersion: 1, choiceId: null,
      placements: undefined, touchTrace: undefined, responseMode: "ink",
      attemptKey: expect.stringMatching(/^k\./), baseRevision: 1,
      artifactRef: { kind: "ink", scratchPadSessionId: "pad-2", artifactId: "artifact-1", artifactRevision: 4 },
      interpretation: { status: "confirmed", text: null },
    });
    expect(view.getByTestId("k-work-receipt").props.children).toBeTruthy();
  });

  it("supports symbol-only keyboard/switch work and deferral without credit", async () => {
    const step = makeStep("symbol-step", "draw");
    openStep(step, ["symbol", "defer"]);
    mockAnswer.mockResolvedValue({
      ok: true,
      data: { result: "skipped", nextStepId: null, receipt: { work: { status: "reviewable", countsTowardMastery: false }, review: "none" } },
    } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("k-symbol-picker")).toBeTruthy());
    expect(view.queryByTestId("k-ink-capture")).toBeNull();
    fireEvent.press(view.getByTestId("k-save-later"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalled());
    expect(mockAnswer).toHaveBeenCalledWith("sess-1", expect.objectContaining({
      responseMode: "defer", attemptKey: expect.stringMatching(/^k\./),
    }));
    expect(view.getByTestId("k-work-receipt")).toBeTruthy();
    expect(view.queryByText(/★|⭐/)).toBeNull();
  });

  it("denies the mic without uploading, keeps alternatives, then recovers and uploads only on confirmation", async () => {
    const step = makeStep("voice-step", "voice");
    openStep(step, ["voice", "symbol", "defer"]);
    mockSpeechCaps.mockResolvedValue({ policyVersion: "v1", languages: ["en"], consented: true });
    mockMicPermission.mockResolvedValueOnce("denied").mockResolvedValueOnce("granted");
    const recorder = {
      uri: "file://voice.m4a", prepareToRecordAsync: jest.fn(async () => undefined),
      record: jest.fn(), stop: jest.fn(async () => undefined),
    };
    mockRecorderFactory.mockReturnValue(recorder as never);
    mockSpeechUpload.mockResolvedValue({
      ok: true, result: { status: "accepted", receipt: { attemptId: "11111111-1111-4111-8111-111111111111", digest: `sha256:${"a".repeat(64)}` } },
    } as never);
    mockSaveDraft.mockResolvedValue({ ok: true, data: { revision: 2 } } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("k-voice-record")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-voice-record"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith("sess-1", expect.objectContaining({
      responseMode: "capture_denied", captureDenied: { mode: "voice", reason: "permission_denied" },
    })));
    expect(view.getByTestId("k-symbol-picker")).toBeTruthy();
    expect(view.getByTestId("k-ask-mic-again")).toBeTruthy();
    expect(view.getByTestId("k-save-later")).toBeTruthy();
    expect(mockSpeechUpload).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId("k-ask-mic-again"));
    await waitFor(() => expect(view.getByTestId("k-voice-stop")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-voice-stop"));
    await waitFor(() => expect(view.getByTestId("k-voice-confirm-submit")).toBeTruthy());
    expect(mockSpeechUpload).not.toHaveBeenCalled();
    expect(view.getByTestId("k-voice-playback")).toBeTruthy();
    fireEvent.press(view.getByTestId("k-voice-playback"));
    expect(playRetainedSpeech).toHaveBeenCalled();
    fireEvent.press(view.getByTestId("k-voice-confirm-submit"));
    await waitFor(() => expect(mockSpeechUpload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledTimes(2));
    expect(mockAnswer.mock.calls[1]?.[1]).toEqual({
      stepId: step.stepId, taskId: step.taskId, taskVersion: 1, choiceId: null,
      placements: undefined, touchTrace: undefined, responseMode: "voice",
      attemptKey: expect.stringMatching(/^k\./), baseRevision: 2,
      artifactRef: { kind: "voice", attemptId: "11111111-1111-4111-8111-111111111111", digest: `sha256:${"a".repeat(64)}` },
      interpretation: { status: "confirmed", text: null },
    });
  });

  it("reuses the symbol attempt key on retry, rotates it for a new attempt, and hides unsupported modes", async () => {
    const step = makeStep("attempt-step");
    openStep(step, ["symbol", "defer"]);
    mockAnswer.mockResolvedValueOnce({ ok: false, status: 503, error: "TUTOR_UNAVAILABLE" } as never)
      .mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null } } as never);
    let view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("k-symbol-picker")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-symbol-i"));
    fireEvent.press(view.getByTestId("k-symbol-submit"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(view.getByTestId("k-symbol-submit").props.accessibilityState?.disabled).not.toBe(true));
    fireEvent.press(view.getByTestId("k-symbol-submit"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledTimes(2));
    expect(mockAnswer.mock.calls[0]?.[1].attemptKey).toBe(mockAnswer.mock.calls[1]?.[1].attemptKey);
    const firstAttempt = mockAnswer.mock.calls[1]?.[1].attemptKey;
    view.unmount();

    openStep(step, ["symbol"]);
    mockAnswer.mockResolvedValueOnce({ ok: true, data: { result: "recorded", nextStepId: null } } as never);
    view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("k-symbol-picker")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-symbol-i"));
    fireEvent.press(view.getByTestId("k-symbol-submit"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledTimes(3));
    expect(mockAnswer.mock.calls[2]?.[1].attemptKey).not.toBe(firstAttempt);
    view.unmount();

    openStep(step, ["symbol", "defer"]);
    mockAnswer.mockResolvedValueOnce({ ok: false, status: 409, error: "work_modality_unsupported" } as never);
    view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("k-symbol-picker")).toBeTruthy());
    fireEvent.press(view.getByTestId("k-symbol-i"));
    fireEvent.press(view.getByTestId("k-symbol-submit"));
    await waitFor(() => expect(view.queryByTestId("k-symbol-picker")).toBeNull());
    expect(view.getByTestId("k-save-later")).toBeTruthy();
  });

  it("restores an unconfirmed ink draft, keeps confirmation after a 409, and withdraws on Start over", async () => {
    const step = makeStep("resume-ink");
    const draft = { taskId: step.taskId, taskVersion: 1, revision: 6, work: {
      responseMode: "ink", artifactRef: { kind: "ink", scratchPadSessionId: "pad-resume", artifactId: "artifact-old", artifactRevision: 2 },
      interpretation: { status: "unconfirmed", text: null },
    } };
    openStep(step, ["ink", "symbol", "defer"], { [step.stepId]: draft });
    mockGetPad.mockResolvedValue({ status: "success", data: {
      session: { id: "pad-resume", template: "blank", adaptationJson: {} },
      pages: [{ id: "page-1", strokesJson: [{ id: "saved" }], objectsJson: [] }],
    } } as never);
    mockAnswer.mockResolvedValueOnce({ ok: false, status: 409, error: "work_interpretation_unconfirmed" } as never);
    mockWithdrawDraft.mockResolvedValue({ ok: true, data: { revision: 7 } } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);
    await waitFor(() => expect(view.getByTestId("k-ink-confirm-submit")).toBeTruthy());
    expect(view.getByTestId("k-not-handed-in-yet")).toBeTruthy();
    expect(view.getByTestId("mock-scratch-pad").props.accessibilityValue.text).toBe("1");
    fireEvent.press(view.getByTestId("k-ink-confirm-submit"));
    await waitFor(() => expect(mockAnswer).toHaveBeenCalledTimes(1));
    expect(view.getByTestId("k-ink-confirm-submit")).toBeTruthy();
    await waitFor(() => expect(view.getByTestId("k-ink-start-over").props.accessibilityState?.disabled).not.toBe(true));
    fireEvent.press(view.getByTestId("k-ink-start-over"));
    await waitFor(() => expect(mockWithdrawDraft).toHaveBeenCalledWith("sess-1", step.stepId, {
      taskId: step.taskId, taskVersion: 1, baseRevision: 6,
    }));
  });
});
