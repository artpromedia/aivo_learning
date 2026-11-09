import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { getTemplateById, type Step } from "@aivo/lesson-shell";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

jest.mock("@mobile/crashReport", () => ({ reportError: jest.fn(), reportBoundaryError: jest.fn(), noteScreenContext: jest.fn() }));

const template = getTemplateById("nova.unit-fractions.v1")!;

function renderStep(step: Step) {
  const props = {
    step,
    lesson: template.lesson,
    renderProfile: null,
    tutor,
    phase: "idle",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    online: true,
    sessionId: "compiled-unit-fractions",
  } as unknown as StepActivityProps;
  return render(<StepActivity {...props} />);
}

it("renders the compiled Nova demonstration with accessible static equivalents and controls", () => {
  const step = template.lesson.steps.find((candidate) => candidate.teachingModel?.mode === "demonstration")!;
  const { getByLabelText, getByTestId, getByText } = renderStep(step);
  expect(getByTestId("worked-model")).toBeTruthy();
  expect(getByTestId("teaching-picture-chosen")).toBeTruthy();
  expect(getByLabelText(step.teachingModel!.beats[0]!.staticEquivalent)).toBeTruthy();
  fireEvent.press(getByTestId("worked-model-next"));
  expect(getByText(step.teachingModel!.beats[1]!.caption)).toBeTruthy();
  fireEvent.press(getByTestId("worked-model-replay"));
  expect(getByText(step.teachingModel!.beats[0]!.caption)).toBeTruthy();
});

it("renders the compiled Nova stimulus in the step activity", () => {
  const step = template.lesson.steps.find((candidate) => candidate.teachingModel?.mode === "stimulus")!;
  const { getByLabelText, getByTestId } = renderStep(step);
  expect(getByTestId("worked-model-stimulus")).toBeTruthy();
  expect(getByLabelText(step.teachingModel!.beats[0]!.staticEquivalent)).toBeTruthy();
});
