import { render, fireEvent } from "@testing-library/react-native";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { bandScene, tutor } from "./band-native-test-utils";

const kinds = [
  ["fracline", { kind: "fracline", denominator: 4, numerator: 1 }],
  ["angle", { kind: "angle", start: 20 }],
  ["balance", { kind: "balance", leftUnits: 2, rightUnits: 4 }],
  ["coordplot", { kind: "coordplot", given: [[1, 1], [3, 1], [3, 4]] }],
  ["evidence", { kind: "evidence", claim: "The trail is wet.", sentences: ["It rained overnight.", "The path is beside a pond."] }],
  ["funcgraph", { kind: "funcgraph", points: [[1, 1], [2, 2]] }],
] as const;

function renderManipulate(scene: ReturnType<typeof bandScene>) {
  const props = {
    step: { id: "band-step", kind: "manipulate", scene },
    lesson: {},
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    onStuck: jest.fn(),
    online: true,
  } as unknown as StepActivityProps;
  return render(<StepActivity {...props} />);
}

it.each(kinds)("%s uses its native renderer rather than SceneFallbackCard", (kind, activity) => {
  const { getByTestId, queryByTestId } = renderManipulate(bandScene(kind, activity));
  expect(getByTestId("band-check")).toBeTruthy();
  expect(queryByTestId("lesson-scene-choice-0")).toBeNull();
});

it("routes evidence activities through the lesson shell to the native evidence interface", () => {
  const scene = bandScene("evidence", {
    kind: "evidence",
    claim: "The trail is wet.",
    sentences: ["It rained overnight.", "The path is beside a pond."],
  });
  const { getByTestId, queryByTestId } = renderManipulate(scene);
  expect(getByTestId("band-evidence-option-0")).toBeTruthy();
  expect(getByTestId("band-check")).toBeTruthy();
  expect(queryByTestId("lesson-scene-choice-0")).toBeNull();
});

it("does not treat an AnswerNotSent refusal as a win", () => {
  const scene = bandScene("fracline", { kind: "fracline", denominator: 4, numerator: 1 });
  const props = {
    step: { id: "band-step", kind: "manipulate", scene },
    lesson: {}, renderProfile: null, tutor, phase: "practice", awaitingNext: false,
    onAnswer: jest.fn(async () => answerNotSent("busy")),
    onNext: jest.fn(), onExit: jest.fn(), onVoiceUnsupported: jest.fn(),
  } as unknown as StepActivityProps;
  const { getByTestId } = render(<StepActivity {...props} />);
  fireEvent.press(getByTestId("band-check"));
  expect(getByTestId("band-status").props.children).not.toMatch(/correct/i);
});
