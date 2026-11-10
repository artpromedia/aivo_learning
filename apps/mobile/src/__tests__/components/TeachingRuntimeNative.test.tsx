/**
 * teaching-runtime/v1 (native): the server's picture and demonstration
 * cursor reach the native studio, the learner's moves go back as unscored
 * teaching events, and choosing a CHECK step's example is reported once.
 */
import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { getTemplateById, type Step } from "@aivo/lesson-shell";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

jest.mock("@mobile/crashReport", () => ({ reportError: jest.fn(), reportBoundaryError: jest.fn(), noteScreenContext: jest.fn() }));

const n4 = getTemplateById("nova.comparing-fractions.v1")!.lesson.steps.find((s: Step) => s.id === "n4")!;

function renderStep(step: Step, overrides: Partial<StepActivityProps> = {}) {
  const props = {
    step,
    lesson: {},
    renderProfile: null,
    tutor,
    phase: "idle",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    online: true,
    sessionId: `sess-${Math.random().toString(36).slice(2)}`,
    ...overrides,
  } as unknown as StepActivityProps;
  return { ...render(<StepActivity {...props} />), props };
}

it("the server's saved picture wins over the client interest, and a move is reported", () => {
  const onTeachingEvent = jest.fn();
  const { getByTestId } = renderStep(n4, {
    teachingInterest: "apples",
    teaching: { teachingVariant: { variantId: "orange", source: "learner_choice", chosenAt: "x" }, teachingCursor: null, teachingAssistance: {} },
    onTeachingEvent,
  } as Partial<StepActivityProps>);
  expect(getByTestId("fraction-model-orange")).toBeTruthy();
  fireEvent.press(getByTestId("teaching-next"));
  expect(onTeachingEvent).toHaveBeenCalledWith("teaching_cursor", "n4", expect.objectContaining({ stage: "model", beat: 1, variant: "orange" }));
});

it("resumes at the server cursor for this step; 'Use plain' is a picture choice", () => {
  const onTeachingEvent = jest.fn();
  const { getByTestId } = renderStep(n4, {
    teaching: {
      teachingVariant: { variantId: "apple", source: "profile_interest", chosenAt: null },
      teachingCursor: { stepId: "n4", segmentId: null, stage: "model", beat: 2, variant: "apple", at: "x" },
      teachingAssistance: {},
    },
    onTeachingEvent,
  } as Partial<StepActivityProps>);
  expect(getByTestId("fraction-model-apple")).toBeTruthy();
  expect(onTeachingEvent).toHaveBeenCalledTimes(1);
  expect(onTeachingEvent).toHaveBeenCalledWith("teaching_beat_viewed", "n4", expect.objectContaining({ segmentId: expect.any(String), beat: 2, stage: "model" }));
  fireEvent.press(getByTestId("teaching-use-plain"));
  const types = onTeachingEvent.mock.calls.map((c) => c[0]);
  expect(types).toEqual(["teaching_beat_viewed", "teaching_cursor", "teaching_variant_chosen"]);
  expect(onTeachingEvent.mock.calls[1][2]).toMatchObject({ stage: "model", beat: 2, variant: "plain" });
  expect(onTeachingEvent.mock.calls[2][2]).toMatchObject({ variantId: "plain" });
});

it("choosing a check step's example is reported once", () => {
  const onTeachingEvent = jest.fn();
  const speak = { id: "sp1", kind: "speak", stage: "show", prompt: "Say it", micSeed: "One half", isCheck: true, hints: [] } as unknown as Step;
  const { getByTestId } = renderStep(speak, { onTeachingEvent } as Partial<StepActivityProps>);
  fireEvent.press(getByTestId("speak-show-example"));
  expect(onTeachingEvent).toHaveBeenCalledTimes(1);
  expect(onTeachingEvent).toHaveBeenCalledWith("speak_model_revealed", "sp1", { via: "show_example" });
});
