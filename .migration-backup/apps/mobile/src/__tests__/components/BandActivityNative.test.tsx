import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { bandScene, renderBand, tutor } from "./band-native-test-utils";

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

it("the lesson walk's native increment/check actions retry through the server support verdict", async () => {
  const scene = bandScene("fracline", { kind: "fracline", denominator: 4, numerator: 3 });
  const onAnswer = jest.fn()
    .mockResolvedValueOnce({ result: "incorrect", feedback: "Try another tick", revealHint: "Count the hops" })
    .mockResolvedValueOnce({ result: "support", feedback: "Let's solve it together" });
  const api = renderBand(scene, onAnswer);

  fireEvent.press(api.getByTestId("band-adjuster-fracline-increment"));
  fireEvent.press(api.getByTestId("band-check"));
  await waitFor(() => expect(api.getByTestId("band-check").props.accessibilityState.disabled).toBe(false));
  expect(onAnswer).toHaveBeenNthCalledWith(1, { sceneResponse: { value: 1 } }, "tap", { hintsUsed: 0 });

  fireEvent.press(api.getByTestId("band-adjuster-fracline-increment"));
  fireEvent.press(api.getByTestId("band-check"));
  await waitFor(() => expect(api.getByTestId("band-stuck").props.accessibilityState.disabled).toBe(true));
  expect(api.getByTestId("band-check").props.accessibilityState.disabled).toBe(true);
  expect(onAnswer).toHaveBeenNthCalledWith(2, { sceneResponse: { value: 2 } }, "tap", { hintsUsed: 1 });
  expect(api.getByTestId("band-feedback")).toBeTruthy();
  expect(api.queryByTestId("lesson-root-completed")).toBeNull();
});
