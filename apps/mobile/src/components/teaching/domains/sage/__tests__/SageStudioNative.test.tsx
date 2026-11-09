import * as React from "react";
import { View } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { generateSageSegment, sageModel } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/sage-generators";
import { SageStudioNative } from "../SageStudioNative";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
const cases = [
  ["sound_boxes", "READ-01", "phoneme_segment"],
  ["sound_boxes", "READ-03", "digraph"],
  ["sound_boxes", "WRITE-02", "encode_cvc"],
  ["print_tracker", "READ-02", "word_boundaries"],
  ["morpheme_builder", "READ-04", "prefix"],
];
it.each(cases)("%s %s models, guides, repairs and continues only on Done", (kind, family, mode) => {
  const segment = generateSageSegment({ kind, family, mode }, { segmentId: "native-sage" })!;
  const model = sageModel(segment);
  const onDone = jest.fn();
  const api = render(<SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} onDone={onDone} />);
  expect(api.getByTestId("sage-scene-view")).toBeTruthy();
  fireEvent.press(api.getByTestId("teaching-next"));
  expect(api.UNSAFE_getAllByType(View).filter((view) => view.props.accessibilityState?.selected)).toHaveLength(1);
  fireEvent.press(api.getByTestId("teaching-skip"));
  fireEvent.press(api.getByTestId(`teaching-choice-${model.guided.correct}`));
  expect(api.getByTestId("teaching-guided-right")).toBeTruthy();
  fireEvent.press(api.getByTestId("teaching-guided-next"));
  fireEvent.press(api.getByTestId("teaching-claim-no"));
  fireEvent.press(api.getByTestId("teaching-reteach"));
  fireEvent.press(api.getByTestId("teaching-your-turn"));
  fireEvent.press(api.getByTestId(`teaching-choice-${model.misconception.fresh.correct}`));
  fireEvent.press(api.getByTestId("teaching-guided-next"));
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByTestId("teaching-done"));
  fireEvent.press(api.getByTestId("teaching-done"));
  expect(onDone).toHaveBeenCalledTimes(1);
});
