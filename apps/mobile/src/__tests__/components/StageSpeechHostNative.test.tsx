import * as React from "react";
import { Text } from "react-native";
import { act, render } from "@testing-library/react-native";
import { initialLearnerStageState, reduceLearnerStage } from "../../../../../packages/stage-runtime/src/learner/index";
import { LEARNER_STAGE_PARITY_SNAPSHOT } from "@aivo/tutor-surface-protocol";
import { LearnerStageHost } from "@mobile/components/learner-stage/LearnerStageHost.native";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";

const mockCapabilities = jest.fn();
jest.mock("@/lib/api/stage-speech", () => ({ getStageSpeechCapabilities: () => mockCapabilities(), uploadStageSpeechAttempt: jest.fn() }));
const preferences = { theme: "light" as const, band: "middle" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" as const };
const snapshot = { ...LEARNER_STAGE_PARITY_SNAPSHOT, locale: "es-ES", prompt: [{ id: "p", text: "Say hola", lang: "es-ES" }], workspace: { kind: "speech" as const, surfaceId: "say:speech", audioPolicy: "permitted" as const } };
const authority = () => ({ online: true, feedback: null, step: null, stagePresentation: { state: reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot }), eligible: true, durable: true, submit: jest.fn(), submitSpeech: jest.fn(), updateDraft: jest.fn(), next: jest.fn(), recover: jest.fn(), requestSupport: jest.fn(), dispatch: jest.fn() } }) as unknown as ReturnType<typeof useLessonSession>;
const slots = { prompt: <Text>Prompt</Text>, workspace: null, actions: null, exit: <Text>Exit</Text> };

describe("native speech step consent and build capability", () => {
  beforeEach(() => mockCapabilities.mockReset());
  it("reads consent from the server and says so honestly when it is missing", async () => {
    mockCapabilities.mockResolvedValue({ policyVersion: null, languages: [], consented: false });
    const ui = render(<LearnerStageHost authority={authority()} preferences={preferences} slots={slots} onEvent={jest.fn()} />);
    await act(async () => { await Promise.resolve(); });
    expect(mockCapabilities).toHaveBeenCalledTimes(1);
    expect(ui.getByText(/Recording isn't turned on for you\./)).toBeTruthy();
    expect(ui.getByTestId("stage-speech-alternatives")).toBeTruthy();
  });
  it("with server consent and a live language, the default (microphone-blocked) build stays unavailable", async () => {
    mockCapabilities.mockResolvedValue({ policyVersion: "speech-2", languages: ["es-ES"], consented: true });
    const ui = render(<LearnerStageHost authority={authority()} preferences={preferences} slots={slots} onEvent={jest.fn()} />);
    await act(async () => { await Promise.resolve(); });
    expect(ui.getByText(/Recording isn't available here\./)).toBeTruthy();
    expect(ui.queryByText(/Recording isn't turned on/)).toBeNull();
    expect(ui.getByRole("button", { name: "I said it out loud" })).toBeTruthy();
  });
});
