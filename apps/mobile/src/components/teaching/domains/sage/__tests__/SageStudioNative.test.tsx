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
  ["phrase_reader", "READ-05", "phrasing"],
  ["word_meaning", "READ-06", "context_clue"],
  ["text_evidence", "READ-07", "story_map"],
  ["text_evidence", "READ-11", "compare_texts"],
  ["letter_formation", "WRITE-01", "stroke_order"],
  ["sentence_builder", "WRITE-03", "complete_sentence"],
  ["writing_planner", "WRITE-05", "narrative"],
  ["revision_lab", "WRITE-12", "add_detail"],
];
it.each(cases)("%s %s models, guides, repairs and continues only on Done", (kind, family, mode) => {
  const segment = generateSageSegment({ kind, family, mode }, { segmentId: "native-sage" })!;
  const model = sageModel(segment);
  const onDone = jest.fn();
  const api = render(<SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} onDone={onDone} />);
  expect(api.getByTestId("sage-scene-view")).toBeTruthy();
  fireEvent.press(api.getByTestId("teaching-next"));
  if (model.beats[0]!.state.passages) {
    expect(api.getByTestId("sage-passage-0")).toBeTruthy();
    if (family === "READ-11") expect(api.getByTestId("sage-passage-1")).toBeTruthy();
  } else if (model.beats[0]!.state.board) expect(api.getByTestId("sage-writing-plan")).toBeTruthy();
  else expect(api.UNSAFE_getAllByType(View).filter((view) => view.props.accessibilityState?.selected)).toHaveLength(1);
  fireEvent.press(api.getByTestId("teaching-skip"));
  fireEvent.press(api.getByTestId(`teaching-choice-${model.guided.correct}`));
  expect(api.getByTestId("teaching-guided-right")).toBeTruthy();
  fireEvent.press(api.getByTestId("teaching-guided-next"));
  fireEvent.press(api.getByTestId("teaching-claim-no"));
  fireEvent.press(api.getByTestId("teaching-reteach"));
  fireEvent.press(api.getByTestId("teaching-your-turn"));
  if (model.misconception.fresh.action === "draft") expect(api.getByTestId("teaching-draft-input")).toBeTruthy();
  else fireEvent.press(api.getByTestId(`teaching-choice-${model.misconception.fresh.correct}`));
  fireEvent.press(api.getByTestId("teaching-guided-next"));
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByTestId("teaching-done"));
  fireEvent.press(api.getByTestId("teaching-done"));
  expect(onDone).toHaveBeenCalledTimes(1);
});

it.each(cases.slice(-4))("restores empty and authored %s drafts from the session cursor", (kind, family, mode) => {
  const segment = generateSageSegment({ kind, family, mode }, { segmentId: `saved-${kind}` })!;
  const model = sageModel(segment), onDone = jest.fn();
  const props = { segment, tutorName: "Sage", tutorColor: "purple", large: true, awaitingNext: false, cursorKey: `saved-${kind}`, onDone };
  let api = render(<SageStudioNative {...props} />);
  const press = (id: string) => fireEvent.press(api.getByTestId(id));
  press("teaching-skip"); press(`teaching-choice-${model.guided.correct}`); press("teaching-guided-next"); press("teaching-claim-no"); press("teaching-reteach"); press("teaching-your-turn");
  expect(api.getByTestId("teaching-draft-input").props.value).toBe(model.misconception.fresh.draftSeed);
  expect(api.queryByTestId("teaching-choice-0")).toBeNull();
  fireEvent.changeText(api.getByTestId("teaching-draft-input"), ""); api.unmount(); api = render(<SageStudioNative {...props} />);
  expect(api.getByTestId("teaching-draft-input").props.value).toBe("");
  fireEvent.changeText(api.getByTestId("teaching-draft-input"), "My words stay in my draft."); api.unmount(); api = render(<SageStudioNative {...props} />);
  expect(api.getByTestId("teaching-draft-input").props.value).toBe("My words stay in my draft.");
  expect(onDone).not.toHaveBeenCalled(); press("teaching-guided-next"); press("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
});

it("changes only the fresh topic and restores each plain or interest draft independently", () => {
  const segment = generateSageSegment({ kind: "writing_planner", family: "WRITE-09", mode: "source_use" }, { segmentId: "native-themes" })!;
  const model = sageModel(segment), unchanged = JSON.stringify(model.beats);
  const props = { segment, tutorName: "Sage", tutorColor: "purple", large: false, awaitingNext: false, cursorKey: "native-themes", interestSlug: "space", onDone: jest.fn() };
  let api = render(<SageStudioNative {...props} />);
  const press = (id: string) => fireEvent.press(api.getByTestId(id));
  expect(api.queryByTestId("teaching-theme-space")).toBeNull();
  press("teaching-skip"); press(`teaching-choice-${model.guided.correct}`); press("teaching-guided-next"); press("teaching-claim-no"); press("teaching-reteach"); press("teaching-your-turn");
  expect(api.getByTestId("teaching-draft-input").props.value).toBe(model.themes![1]!.seed);
  fireEvent.changeText(api.getByTestId("teaching-draft-input"), "My space notes."); press("teaching-theme-plain");
  expect(api.getByTestId("teaching-draft-input").props.value).toBe(model.themes![0]!.seed);
  fireEvent.changeText(api.getByTestId("teaching-draft-input"), "My plain notes."); press("teaching-theme-space");
  expect(api.getByTestId("teaching-draft-input").props.value).toBe("My space notes.");
  api.unmount(); api = render(<SageStudioNative {...props} />); expect(api.getByTestId("teaching-draft-input").props.value).toBe("My space notes.");
  press("teaching-theme-plain"); expect(api.getByTestId("teaching-draft-input").props.value).toBe("My plain notes.");
  expect(JSON.stringify(model.beats)).toBe(unchanged);
});
