/**
 * B23/C1 — the mobile welcome card's goal is honest about what it names
 * (web GoalCard parity): kind "practice" renders the SERVED lesson's own
 * goal under the Practice label plus the one-line note; kind "objective"
 * (and legacy payloads without kind) render the goal verbatim. The planner
 * objective never renders above a lesson that teaches something else.
 */
import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import type { Lesson, LessonGoal, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

const WELCOME: Step = {
  id: "w1",
  stage: "ready",
  kind: "welcome",
  prompt: "",
  hints: [],
} as unknown as Step;

const LESSON: Lesson = {
  title: "Comparing fractions",
  objective: "Compare two fractions using >, < or =.",
  why: "Comparing helps you share fairly.",
  already: ["Equal parts"],
  byEnd: "You'll compare two fractions.",
  skillCode: "3.NF.d",
  steps: [WELCOME],
  nextUp: "Fractions on a number line",
  homeworkTie: null,
} as unknown as Lesson;

const TUTOR: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "✨",
  subject: "Math",
  color: "#4C1D95",
  tint: "#EDE9FE",
  border: "#C4B5FD",
  promise: "",
  shell: "",
};

function renderWelcome(lessonGoal: LessonGoal | null) {
  const props: StepActivityProps = {
    step: WELCOME,
    lesson: LESSON,
    renderProfile: null as unknown as RenderProfile,
    tutor: TUTOR,
    phase: "idle" as StepActivityProps["phase"],
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    lessonGoal,
  };
  return render(<StepActivity {...props} />);
}

describe("mobile goal card practice label (B23/C1)", () => {
  it("renders a practice serve as Practice: {served goal} plus the note", () => {
    renderWelcome({
      goal: "Compare two fractions using >, < or =.",
      kind: "practice",
      warmUp: null,
      role: "unbound",
      supports: [],
    });
    expect(screen.getByTestId("lesson-goal-practice").props.children).toBe(
      "Practice: Compare two fractions using >, < or =.",
    );
    expect(screen.getByTestId("lesson-goal-practice-note").props.children).toBe(
      "This practice builds skills for your grade.",
    );
  });

  it("renders an objective goal verbatim with no practice label", () => {
    renderWelcome({
      goal: "Find and verify inverse functions",
      kind: "objective",
      warmUp: null,
      role: "target",
      supports: [],
    });
    expect(screen.getByText("Find and verify inverse functions")).toBeTruthy();
    expect(screen.queryByTestId("lesson-goal-practice")).toBeNull();
    expect(screen.queryByTestId("lesson-goal-practice-note")).toBeNull();
  });

  it("treats a legacy payload without kind as an objective render", () => {
    renderWelcome({ goal: "Compare fractions", warmUp: null, role: null, supports: [] });
    expect(screen.getByText("Compare fractions")).toBeTruthy();
    expect(screen.queryByTestId("lesson-goal-practice")).toBeNull();
  });
});
