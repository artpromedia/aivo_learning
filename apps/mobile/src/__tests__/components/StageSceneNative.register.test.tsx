import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import { StageSceneNative } from "../../components/stage/StageSceneNative";

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "⭐",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We count together",
  shell: "default",
};

const step = {
  id: "stage-register",
  stage: "practice",
  kind: "manipulate",
  prompt: "Choose a number",
  hints: [],
} as unknown as ClientStep;

const scene = {
  sceneId: "register-choice",
  tutor: "nova",
  band: "k5",
  theme: "nova-world",
  skill: "Counting",
  primitive: "manipulate",
  variant: "ring",
  prompt: "How many altogether?",
  greet: "Choose an answer",
  win: "Well done",
  sources: [{ label: "star", category: "a" }],
  zones: [],
  answer: { kind: "choice", options: [4, 5, 6], correct: 5, question: "How many altogether?" },
  scaffolds: [],
} as unknown as ClientSceneSpec;

describe("StageSceneNative learner register", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("quiets celebrations for a g912 learner on a k5 scene", async () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const onAnswer = jest.fn(async () => ({ result: "correct", feedback: "Well done" }) as never);

    render(
      <StageSceneNative
        step={step}
        scene={scene}
        learnerAgeBand="g912"
        tutor={tutor}
        awaitingNext={false}
        onAnswer={onAnswer}
      />,
    );

    await act(async () => {
      jest.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    const pressButton = (name: string) => {
      const buttons = screen.getAllByRole("button", { name });
      fireEvent.press(buttons[buttons.length - 1]);
    };
    pressButton("stage.letsGo");
    expect(screen.getByText("stage.myAnswer")).toBeTruthy();
    pressButton("5");
    pressButton("stage.check");

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("stage-celebration-particles")).toBeNull();
    expect(screen.getByText(scene.prompt)).toBeTruthy();
    expect(scene.band).toBe("k5");
    expect(scene.prompt).toBe("How many altogether?");
    expect(scene.answer).toMatchObject({ kind: "choice", options: [4, 5, 6] });
  });

  it("hides fraction keys on projected range scenes when numericGrammar.fraction is absent and shows them when enabled", async () => {
    const { projectSceneForClient } = require("@aivo/content-pack/scene-client") as typeof import("@aivo/content-pack/scene-client");
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const onAnswer = jest.fn(async () => ({ result: "correct", feedback: "Well done" }) as never);

    const baseRange = {
      sceneId: "range-plain",
      tutor: "nova" as const,
      band: "k5" as const,
      theme: "nova-world",
      skill: "Measurement",
      primitive: "manipulate" as const,
      variant: "ring",
      prompt: "Enter the angle",
      greet: "Try it",
      win: "Nice",
      sources: [{ label: "star", category: "a" }],
      zones: [],
      scaffolds: [],
    };

    const plainProjected = projectSceneForClient({
      ...baseRange,
      answer: { kind: "range", target: 90, tolerance: 2 },
    });

    const first = render(
      <StageSceneNative
        step={step}
        scene={plainProjected}
        learnerAgeBand="g35"
        tutor={tutor}
        awaitingNext={false}
        onAnswer={onAnswer}
      />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    const goButtons = screen.getAllByRole("button", { name: "stage.letsGo" });
    fireEvent.press(goButtons[goButtons.length - 1]);

    expect(screen.queryByTestId("stage-pad-key-divide")).toBeNull();
    expect(screen.queryByTestId("stage-pad-key-fraction")).toBeNull();
    expect(screen.getByTestId("stage-pad-key-decimal")).toBeTruthy();
    first.unmount();

    const fracProjected = projectSceneForClient({
      ...baseRange,
      sceneId: "range-frac",
      answer: {
        kind: "range",
        target: 0.75,
        tolerance: 0.01,
        numericGrammar: { version: "numeric/v1", decimal: ".", fraction: true },
      },
    });

    render(
      <StageSceneNative
        step={step}
        scene={fracProjected}
        learnerAgeBand="g35"
        tutor={tutor}
        awaitingNext={false}
        onAnswer={onAnswer}
      />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    const goButtons2 = screen.getAllByRole("button", { name: "stage.letsGo" });
    fireEvent.press(goButtons2[goButtons2.length - 1]);

    expect(screen.getByTestId("stage-pad-key-divide")).toBeTruthy();
    expect(screen.getByTestId("stage-pad-key-fraction")).toBeTruthy();

    // E1: pressing minus then fraction must not insert a slash before a digit
    fireEvent.press(screen.getByTestId("stage-pad-key-minus"));
    fireEvent.press(screen.getByTestId("stage-pad-key-fraction"));
    fireEvent.press(screen.getByTestId("stage-pad-key-3"));
    fireEvent.press(screen.getByTestId("stage-pad-key-4"));
    expect(screen.queryByText("-/34")).toBeNull();
    expect(screen.getByText("-34")).toBeTruthy();
  });
});
