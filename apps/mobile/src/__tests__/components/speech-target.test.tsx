import * as React from "react";
import { AppState } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { speak, stopSpeaking } from "@mobile/speak";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

const SPEAK_STEP = {
  id: "speak-1",
  kind: "speak",
  stage: "practice",
  prompt: "Say hola",
  micSeed: "hola",
  hints: [],
} as unknown as Step;
const LESSON = {
  title: "Spanish words",
  objective: "Practice Spanish words",
  why: "",
  already: [],
  byEnd: "",
  skillCode: "",
  steps: [SPEAK_STEP],
  nextUp: "",
  homeworkTie: null,
} as unknown as Lesson;
const TUTOR = {
  slug: "lingua",
  name: "Lingua",
  emoji: "🌐",
  subject: "Languages",
  color: "#4C1D95",
  tint: "#EDE9FE",
  border: "#C4B5FD",
  promise: "",
  shell: "",
} as TutorShellIdentity;

function renderSpeakStep(overrides: Partial<StepActivityProps> = {}) {
  const props: StepActivityProps = {
    step: SPEAK_STEP,
    lesson: LESSON,
    renderProfile: null as unknown as RenderProfile,
    tutor: TUTOR,
    phase: "idle" as StepActivityProps["phase"],
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    ...overrides,
  };
  return { ...render(<StepActivity {...props} />), props };
}

describe("native target-language model speech", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes the step's Spanish target despite an English session locale", () => {
    renderSpeakStep({
      step: { ...SPEAK_STEP, speechTarget: { lang: "es" } } as unknown as Step,
      speechTargetLanguage: "en-US",
    });
    fireEvent.press(screen.getAllByRole("button", { name: /Hear it first/ })[1]);
    expect(speak).toHaveBeenCalledWith("hola", { lang: "es" });
  });

  it("falls back to the session target language and uses default speech otherwise", () => {
    const view = renderSpeakStep({ speechTargetLanguage: "es-ES" });
    fireEvent.press(screen.getAllByRole("button", { name: /Hear it first/ })[1]);
    expect(speak).toHaveBeenCalledWith("hola", { lang: "es-ES" });
    view.unmount();
    jest.clearAllMocks();
    renderSpeakStep();
    fireEvent.press(screen.getAllByRole("button", { name: /Hear it first/ })[1]);
    expect(speak).toHaveBeenCalledWith("hola", undefined);
  });

  it("stops model audio when the app backgrounds and when the step unmounts", () => {
    let onAppStateChange: ((state: string) => void) | undefined;
    const remove = jest.fn();
    const listenerSpy = jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
      onAppStateChange = listener as (state: string) => void;
      return { remove } as ReturnType<typeof AppState.addEventListener>;
    });
    const view = renderSpeakStep({ sessionId: "session-1", learnerId: "learner-1" });
    fireEvent.press(screen.getAllByRole("button", { name: /Hear it first/ })[1]);
    view.rerender(<StepActivity
      {...view.props}
      step={{ ...SPEAK_STEP, id: "speak-2" } as Step}
      sessionId="session-2"
      learnerId="learner-2"
      tutor={{ ...TUTOR, slug: "nova" }}
    />);
    expect(stopSpeaking).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getAllByRole("button", { name: /Hear it first/ })[1]);
    onAppStateChange?.("background");
    expect(stopSpeaking).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getAllByRole("button", { name: /Hear it first/ })[1]);
    view.unmount();
    expect(stopSpeaking).toHaveBeenCalledTimes(3);
    expect(remove).toHaveBeenCalledTimes(2);
    listenerSpy.mockRestore();
  });

  it("does not stop AAC speech on background or step change without model playback", () => {
    let onAppStateChange: ((state: string) => void) | undefined;
    const listenerSpy = jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
      onAppStateChange = listener as (state: string) => void;
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    });
    const view = renderSpeakStep({ sessionId: "session-1", learnerId: "learner-1" });
    speak("I need a break");
    onAppStateChange?.("background");
    expect(stopSpeaking).not.toHaveBeenCalled();
    view.rerender(<StepActivity {...view.props} step={{ ...SPEAK_STEP, id: "speak-2" } as Step} />);
    expect(stopSpeaking).not.toHaveBeenCalled();
    listenerSpy.mockRestore();
  });

  it("does not expose a model-recording control", () => {
    renderSpeakStep();
    expect(screen.queryByRole("button", { name: /record|microphone/i })).toBeNull();
  });
});
