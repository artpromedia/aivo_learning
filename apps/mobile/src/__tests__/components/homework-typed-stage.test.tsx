import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

const TUTOR = {
  slug: "homework",
  name: "Homework",
  emoji: "✏️",
  subject: "Homework",
  color: "#4C1D95",
  tint: "#EDE9FE",
  border: "#C4B5FD",
  promise: "",
  shell: "",
} as TutorShellIdentity;
const lesson = (step: Step) => ({ title: "Homework", steps: [step] } as unknown as Lesson);

function renderHomework(step: Step, overrides: Partial<StepActivityProps> = {}) {
  const props: StepActivityProps = {
    step,
    lesson: lesson(step),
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

describe("typed homework stages", () => {
  it("submits typed work in a C5 envelope", () => {
    const step = {
      id: "hw-attempt",
      kind: "reflect",
      stage: "practice",
      prompt: "Show your work.",
      homework: { contractVersion: "homework-step/v1", role: "attempt", construct: "worked_solution", evidence: "learner_work", graded: false },
    } as unknown as Step;
    const { props } = renderHomework(step);
    fireEvent.changeText(screen.getByTestId("homework-work-input"), "2 + 2 = 4");
    fireEvent.press(screen.getByTestId("homework-submit-work"));
    expect(props.onAnswer).toHaveBeenCalledWith({ text: "2 + 2 = 4" }, "type", {
      work: {
        binding: { planVersion: 0 },
        baseRevision: 0,
        value: {
          contractVersion: "learner-work/v1",
          disposition: "response",
          responseMode: "type",
          parts: [{ kind: "typed_step", id: "typed-hw-attempt-1", text: "2 + 2 = 4" }],
          stimulus: null,
        },
      },
    });
  });

  it("routes wrap-up choices using the served choice roles", () => {
    const step = {
      id: "hw-exit",
      kind: "reflect",
      stage: "wrap_up",
      prompt: "What next?",
      choices: [{ t: "Next question" }, { t: "More coaching" }],
      homework: { contractVersion: "homework-step/v1", role: "wrap_up", construct: "worked_solution", evidence: "self_report", graded: false, choiceRoles: ["next_question", "more_coaching"] },
    } as unknown as Step;
    const { props } = renderHomework(step);
    fireEvent.press(screen.getByText("More coaching"));
    expect(props.onAnswer).toHaveBeenCalledWith({ choiceIndex: 1 }, "tap", undefined);
  });

  it("renders server evidence on the typed homework wrap-up", () => {
    const step = {
      id: "hw-exit",
      kind: "reflect",
      stage: "wrap_up",
      prompt: "What next?",
      choices: [{ t: "Next question" }],
      homework: { contractVersion: "homework-step/v1", role: "wrap_up", construct: "worked_solution", evidence: "self_report", graded: false, choiceRoles: ["next_question"] },
    } as unknown as Step;
    renderHomework(step, {
      hostVerdict: {
        attemptKey: "a1",
        verdict: {
          result: "accepted",
          feedback: "Your step check was recorded.",
          homeworkEvidence: { status: "step_checked" },
          workReceipt: { status: "independent" },
        } as never,
      },
    });
    expect(screen.getByTestId("homework-evidence-status").props.children).toBe("Your step check was recorded.");
    expect(screen.getByText("The server recorded independent work.")).toBeTruthy();
  });

  it("sends the server-issued work reference and an edit targeted at the selected part", () => {
    const step = {
      id: "hw-check",
      kind: "reflect",
      stage: "practice",
      prompt: "Check one step.",
      homework: { contractVersion: "homework-step/v1", role: "step_check", construct: "worked_solution", evidence: "learner_work", graded: false, check: { workStepId: "hw-attempt", actions: ["test", "annotate", "revise"] } },
    } as unknown as Step;
    const { props } = renderHomework(step, {
      homeworkTask: {
        planVersion: 8,
        attemptWork: { contractVersion: "learner-work/v1", disposition: "response", parts: [{ kind: "typed_step", id: "part-1", text: "2 + 2 = 4" }], stimulus: null } as never,
        attemptRevision: 3,
        attemptSubmitted: true,
      },
    });
    fireEvent.press(screen.getByRole("button", { name: "Revise a step" }));
    fireEvent.press(screen.getByRole("button", { name: "2 + 2 = 4" }));
    fireEvent.changeText(screen.getByTestId("homework-check-text"), "2 + 2 = 4");
    fireEvent.press(screen.getByTestId("homework-check-submit"));
    expect(props.onAnswer).toHaveBeenCalledWith(
      { check: { action: "revise", partId: "part-1", workRevision: 3 }, text: "2 + 2 = 4" },
      "type",
      expect.objectContaining({ work: expect.objectContaining({ value: expect.objectContaining({ parts: [{ kind: "edit", id: "edit-part-1", targetId: "part-1", text: "2 + 2 = 4" }] }) }) }),
    );
  });

  it("shows the server's answer-request status and never a client solution", () => {
    const step = {
      id: "hw-attempt",
      kind: "reflect",
      stage: "practice",
      prompt: "Show your work.",
      homework: { contractVersion: "homework-step/v1", role: "attempt", construct: "worked_solution", evidence: "learner_work", graded: false },
    } as unknown as Step;
    renderHomework(step, {
      hostVerdict: {
        attemptKey: "a1",
        verdict: {
          result: "incorrect",
          feedback: "Let's work through the question together.",
          revealHint: null,
          revealAnotherWay: null,
          masteryDelta: 0,
          starsDelta: 0,
          masteryEst: 0,
          stars: 0,
          advance: false,
          nextStepIndex: 0,
          replacementSteps: null,
          completed: false,
          homeworkEvidence: { status: "answer_requested", coaching: { question: "What do you know so far?" } },
        } as never,
      },
    });
    expect(screen.getByTestId("homework-evidence-status").props.children).toBe("Let's work through the question together.");
    expect(screen.getByText("What do you know so far?")).toBeTruthy();
    expect(screen.queryByText("The answer is 4")).toBeNull();
  });

  it("clears a selected attempt part when a stale-work refusal reports a newer revision", () => {
    const step = {
      id: "hw-check",
      kind: "reflect",
      stage: "practice",
      prompt: "Check one step.",
      homework: { contractVersion: "homework-step/v1", role: "step_check", construct: "worked_solution", evidence: "learner_work", graded: false, check: { workStepId: "hw-attempt", actions: ["revise", "test"] } },
    } as unknown as Step;
    const homeworkTask = {
      planVersion: 8,
      attemptWork: { contractVersion: "learner-work/v1", disposition: "response", parts: [{ kind: "typed_step", id: "part-1", text: "2 + 2 = 4" }], stimulus: null } as never,
      attemptRevision: 3,
      attemptSubmitted: true,
      current: null,
    };
    const { props, rerender } = renderHomework(step, { homeworkTask });
    fireEvent.press(screen.getByRole("button", { name: "2 + 2 = 4" }));
    fireEvent.changeText(screen.getByTestId("homework-check-text"), "Change this step");
    rerender(<StepActivity {...props} homeworkTask={{ ...homeworkTask, current: { workStepId: "hw-attempt", revision: 4 } }} />);
    fireEvent.press(screen.getByTestId("homework-check-submit"));
    expect(props.onAnswer).not.toHaveBeenCalled();
  });
});
