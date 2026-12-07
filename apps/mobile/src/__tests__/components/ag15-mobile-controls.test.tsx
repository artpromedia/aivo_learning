import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockNotify = jest.fn();
jest.mock("@/lib/api/learner-notify", () => {
  const actual = jest.requireActual("@/lib/api/learner-notify");
  return {
    ...actual,
    notifyMyAdult: (input: unknown) => mockNotify(input),
  };
});

const mockExpoSpeak = jest.fn();
jest.mock("expo-speech", () => ({
  speak: (...args: unknown[]) => mockExpoSpeak(...args),
  stop: jest.fn(),
}));

import { IdleCheckInPrompt } from "@mobile/components/IdleCheckInPrompt";
import { StepActivity } from "@mobile/components/lessonShell";
import {
  DEFAULT_SPEECH_RATE,
  getSpeechRate,
  resetSpeechStateForTest,
  setSpeechRate,
  speak,
} from "@mobile/speak";
import type { ClientLesson, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";

const tutor: TutorShellIdentity = {
  slug: "homework",
  name: "Astra",
  emoji: "🚀",
  subject: "Math",
  color: "#7C5CFC",
  tint: "#F3EFFF",
  border: "#E3D9FF",
  promise: "We solve together",
  shell: "default",
};

const step: ClientStep = {
  id: "step-m1",
  stage: "practice",
  kind: "mcq",
  prompt: "Which fraction is bigger?",
  hintCount: 1,
  choices: [{ t: "One half" }, { t: "One third" }],
};

const lesson: ClientLesson = {
  id: "les-1",
  title: "Fractions",
  steps: [step],
};

beforeEach(() => {
  mockNotify.mockReset();
  mockExpoSpeak.mockReset();
  resetSpeechStateForTest();
});

afterEach(() => {
  jest.useRealTimers();
  resetSpeechStateForTest();
});

test("AG15 mobile speak uses saved readAloudRate instead of fixed 0.92", () => {
  expect(getSpeechRate()).toBe(DEFAULT_SPEECH_RATE);
  setSpeechRate(0.7);
  expect(getSpeechRate()).toBe(0.7);

  speak("Read slowly");
  expect(mockExpoSpeak).toHaveBeenCalledWith(
    "Read slowly",
    expect.objectContaining({ rate: 0.7 }),
  );
});

test("AG15 mobile ChoiceList requires confirm when confirmBeforeSubmit is true", () => {
  const onAnswer = jest.fn(async () => null);
  render(
    <StepActivity
      step={step}
      lesson={lesson}
      renderProfile={null}
      tutor={tutor}
      phase="idle"
      awaitingNext={false}
      confirmBeforeSubmit
      onAnswer={onAnswer}
      onNext={jest.fn()}
      onExit={jest.fn()}
      onVoiceUnsupported={jest.fn()}
    />,
  );

  fireEvent.press(screen.getByTestId("lesson-choice-0"));
  expect(onAnswer).not.toHaveBeenCalled();
  expect(screen.getByTestId("choice-confirm-bar")).toBeTruthy();

  fireEvent.press(screen.getByTestId("choice-confirm-cancel"));
  expect(screen.queryByTestId("choice-confirm-bar")).toBeNull();
  expect(onAnswer).not.toHaveBeenCalled();

  fireEvent.press(screen.getByTestId("lesson-choice-1"));
  fireEvent.press(screen.getByTestId("choice-confirm-submit"));
  expect(onAnswer).toHaveBeenCalledTimes(1);
  expect(onAnswer).toHaveBeenCalledWith({ choiceIndex: 1 }, "tap", undefined);
});

test("AG15 mobile IdleCheckInPrompt sends unresponsive AdultAlert when unanswered", async () => {
  jest.useFakeTimers();
  mockNotify.mockResolvedValue({
    delivery: "sent",
    requestId: "req-m-1",
    deliveredTo: [{ role: "teacher", name: "Ms. Alvarez" }],
    pending: 0,
    offline: false,
  });

  render(
    <IdleCheckInPrompt
      open
      learnerId="l-99"
      checkWhenUnresponsive
      responseTimeoutMs={5000}
      onYes={jest.fn()}
      onBreak={jest.fn()}
      onHelp={jest.fn()}
    />,
  );

  expect(screen.getByText("Are you OK?")).toBeTruthy();
  expect(screen.getByTestId("idle-checkin-yes")).toBeTruthy();
  expect(screen.getByTestId("idle-checkin-break")).toBeTruthy();
  expect(screen.getByTestId("idle-checkin-help")).toBeTruthy();

  await act(async () => {
    jest.advanceTimersByTime(5000);
    await Promise.resolve();
  });

  await waitFor(() =>
    expect(mockNotify).toHaveBeenCalledWith({ learnerId: "l-99", reason: "unresponsive" }),
  );
  await waitFor(() =>
    expect(screen.getByTestId("idle-checkin-alert-status").props.children).toContain("Ms. Alvarez"),
  );
});
