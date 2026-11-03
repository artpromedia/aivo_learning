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
});
