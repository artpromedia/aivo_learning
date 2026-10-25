import * as React from "react";
import { render, screen } from "@testing-library/react-native";

/**
 * B23 (coverage-reality gaps 1 and 2), mobile parity with web:
 *
 *   1. A practice serve (lessonGoal.kind "practice") renders the SERVED
 *      lesson's own goal under the shared "Practice: {title}" label plus the
 *      practice note — never the "Today's goal" framing for an objective the
 *      lesson does not teach. Copy is the real learner.lesson.goal catalog.
 *   2. An objective serve keeps the "Today's goal" label verbatim.
 *   3. empty_curriculum with reason no_lesson_for_grade renders the honest
 *      "not for your grade yet" state with its way forward, not the generic
 *      "lessons are being planned" copy.
 */

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

import en from "@messages/en.json";
import { StepActivity, SystemStateCard } from "@mobile/components/lessonShell";
import type { ClientLesson, ClientStep, LessonGoal, TutorShellIdentity } from "@aivo/lesson-shell";

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "",
  shell: "Math workspace",
};

const WELCOME: ClientStep = { id: "w1", stage: "ready", kind: "welcome", prompt: "" } as ClientStep;

const LESSON: ClientLesson = {
  title: "Fitting a line to two points",
  objective: "Fit a line to two points.",
  why: "Lines describe how things change.",
  already: ["Plotting points"],
  byEnd: "You'll fit a line to two points.",
  skillCode: "A-CED.A.2",
  steps: [WELCOME],
  nextUp: "Slope stories",
  homeworkTie: null,
} as ClientLesson;

function renderWelcome(lessonGoal: LessonGoal | null) {
  return render(
    <StepActivity
      step={WELCOME}
      lesson={LESSON}
      renderProfile={null}
      tutor={tutor}
      phase={"idle" as never}
      awaitingNext={false}
      onAnswer={jest.fn(async () => null)}
      onNext={jest.fn()}
      onExit={jest.fn()}
      onVoiceUnsupported={jest.fn()}
      lessonGoal={lessonGoal}
    />,
  );
}

const GOAL_COPY = (en as Record<string, any>).learner.lesson.goal;
const STATES_COPY = (en as Record<string, any>).learner.lesson.states;

test("practice goal renders the served lesson's own goal under the Practice label plus the note", () => {
  renderWelcome({ goal: "Fit a line to two points.", warmUp: null, role: "unbound", supports: [], kind: "practice" });
  expect(screen.getByTestId("lesson-goal-practice")).toBeTruthy();
  expect(screen.getByText(GOAL_COPY.practice.replace("{title}", "Fit a line to two points."))).toBeTruthy();
  expect(screen.getByText(GOAL_COPY.practiceNote)).toBeTruthy();
  expect(screen.queryByText(GOAL_COPY.label)).toBeNull();
});

test("objective goal keeps the Today's goal framing and no practice note", () => {
  renderWelcome({ goal: "Find and verify inverse functions", warmUp: null, role: "target", supports: [], kind: "objective" });
  expect(screen.getByText(GOAL_COPY.label)).toBeTruthy();
  expect(screen.getByText("Find and verify inverse functions")).toBeTruthy();
  expect(screen.queryByTestId("lesson-goal-practice")).toBeNull();
  expect(screen.queryByText(GOAL_COPY.practiceNote)).toBeNull();
});

test("no_lesson_for_grade renders the honest not-for-your-grade state", () => {
  render(
    <SystemStateCard
      state="empty_curriculum"
      tutorName="Nova"
      context={{ reason: "no_lesson_for_grade" }}
      onRetry={jest.fn()}
      onBack={jest.fn()}
    />,
  );
  expect(screen.getByText(STATES_COPY.noLessonForGradeTitle.replace("{tutor}", "Nova"))).toBeTruthy();
  expect(screen.getByText(STATES_COPY.noLessonForGradeSub)).toBeTruthy();
  expect(screen.queryByText(STATES_COPY.emptyCurriculumTitle.replace("{tutor}", "Nova"))).toBeNull();
});
