import * as React from "react";
import { TeachingTelemetryProvider } from "@mobile/components/teaching/TeachingTelemetry";
import { AccessibilityInfo, View } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { generateSageSegment, sageModel } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/sage-generators";
import { SageStudioNative } from "../SageStudioNative";
it.each(["reteach", "fresh", "guided"])("restores the server %s cursor and keeps newer in-memory navigation", (stage) => {
  const segment = generateSageSegment({ kind: "sound_boxes", family: "READ-03", mode: "digraph" }, { segmentId: `server-${stage}` })!;
  const model = sageModel(segment);
  const onCursorChange = jest.fn();
  const props = { segment, tutorName: "Sage", tutorColor: "purple", large: false, awaitingNext: false, cursorKey: `server-${stage}`, initialCursor: { stage, beat: 99 }, onCursorChange, onDone: jest.fn() };
  let api = render(<SageStudioNative {...props} />);
  expect(onCursorChange).not.toHaveBeenCalled();
  const beat = (stage === "reteach" ? model.misconception.reteach : model.beats).length - 1;
  expect(api.getByTestId(stage === "reteach" ? `teaching-studio-reteach-${model.misconception.reteach[beat]!.id}` : `teaching-studio-${stage}-${stage === "fresh" ? model.misconception.fresh.id : model.guided.id}`)).toBeTruthy();
  if (stage === "reteach") {
    fireEvent.press(api.getByTestId("teaching-your-turn"));
    expect(onCursorChange.mock.calls).toEqual([[{ stage: "fresh", beat: 0 }]]);
  } else {
    fireEvent.press(api.getByTestId(`teaching-choice-${stage === "fresh" ? model.misconception.fresh.correct : model.guided.correct}`));
    fireEvent.press(api.getByTestId("teaching-guided-next"));
    expect(onCursorChange.mock.calls).toEqual([[{ stage: stage === "guided" ? "misconception" : "done", beat: 0 }]]);
  }
  api.unmount();
  api = render(<SageStudioNative {...props} initialCursor={{ stage: "model", beat: 0 }} />);
  expect(api.queryByTestId("teaching-next")).toBeNull();
  expect(onCursorChange).toHaveBeenCalledTimes(1);
});


jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));

it("does not evaluate a fresh practice draft", () => {
  const segment = generateSageSegment({ kind: "revision_lab", family: "WRITE-12", mode: "add_detail" }, { segmentId: "draft-telemetry" })!;
  const onTeachingEvent = jest.fn();
  const api = render(<TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}>
    <SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} initialCursor={{ stage: "fresh", beat: 0 }} onDone={() => {}} />
  </TeachingTelemetryProvider>);
  fireEvent.changeText(api.getByTestId("teaching-draft-input"), "");
  fireEvent.press(api.getByTestId("teaching-guided-next"));
  expect(api.getByTestId("teaching-guided-next").props.accessibilityState.disabled).toBe(true);
  expect(api.getByTestId("teaching-draft-needs-change")).toBeTruthy();
  expect(api.queryByTestId(/teaching-studio-done/)).toBeNull();
  expect(onTeachingEvent).not.toHaveBeenCalled();
});

it.each([
  { stage: "unknown", beat: -2, expected: 0 },
  { stage: "model", beat: Number.NaN, expected: 0 },
  { stage: "model", beat: 1, expected: 1 },
])("validates restored cursor $stage/$beat and reports beat navigation", ({ stage, beat, expected }) => {
  const segment = generateSageSegment({ kind: "sound_boxes", family: "READ-03", mode: "digraph" }, { segmentId: "cursor-beats" })!;
  const model = sageModel(segment);
  const onCursorChange = jest.fn();
  const api = render(<SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} initialCursor={{ stage, beat }} onCursorChange={onCursorChange} onDone={() => {}} />);
  expect(api.getByTestId(`teaching-studio-model-${model.beats[expected]!.id}`)).toBeTruthy();
  expect(onCursorChange).not.toHaveBeenCalled();
  fireEvent.press(api.getByTestId("teaching-next"));
  expect(onCursorChange.mock.calls).toEqual([[{ stage: "model", beat: expected + 1 }]]);
});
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
  if (model.misconception.fresh.action === "draft") fireEvent.changeText(api.getByTestId("teaching-draft-input"), "A learner-authored idea.");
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

it("ignores whitespace-only edits and requires a normalized change, then undoes", () => {
  const segment = generateSageSegment({ kind: "revision_lab", family: "WRITE-12", mode: "edit_conventions" }, { segmentId: "draft-undo" })!;
  const model = sageModel(segment);
  const api = render(<SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} initialCursor={{ stage: "fresh", beat: 0 }} onDone={() => {}} />);
  const input = () => api.getByTestId("teaching-draft-input");
  const next = () => api.getByTestId("teaching-guided-next");
  const seed = model.misconception.fresh.draftSeed;
  expect(input().props.value).toBe(seed);
  expect(next().props.accessibilityState.disabled).toBe(true);
  expect(api.getByTestId("teaching-draft-needs-change")).toBeTruthy();
  fireEvent.changeText(input(), `${seed}\n`);
  expect(next().props.accessibilityState.disabled).toBe(true);
  fireEvent.changeText(input(), `${seed}   `);
  expect(next().props.accessibilityState.disabled).toBe(true);
  fireEvent.changeText(input(), `${seed} with new words`);
  expect(next().props.accessibilityState.disabled).toBe(false);
  fireEvent.changeText(input(), "");
  expect(next().props.accessibilityState.disabled).toBe(true);
  fireEvent.changeText(input(), `${seed} with another change`);
  expect(next().props.accessibilityState.disabled).toBe(false);
  fireEvent.press(api.getByTestId("teaching-draft-undo"));
  expect(input().props.value).toBe("");
  expect(next().props.accessibilityState.disabled).toBe(true);
  fireEvent.changeText(input(), "x");
  expect(next().props.accessibilityState.disabled).toBe(false);
});

it("announces draft guidance when authored work returns to its seed", () => {
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  announce.mockClear();
  try {
    const segment = generateSageSegment({ kind: "revision_lab", family: "WRITE-12", mode: "edit_conventions" }, { segmentId: "draft-guidance" })!;
    const model = sageModel(segment);
    const api = render(<SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} initialCursor={{ stage: "fresh", beat: 0 }} onDone={() => {}} />);
    const input = () => api.getByTestId("teaching-draft-input");
    expect(announce).not.toHaveBeenCalled();
    fireEvent.changeText(input(), "My own words.");
    expect(announce).not.toHaveBeenCalled();
    fireEvent.changeText(input(), model.misconception.fresh.draftSeed);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(api.getByTestId("teaching-draft-needs-change").props.children);
  } finally {
    announce.mockRestore();
  }
});

it.each(["teaching-skip-draft", "teaching-paper-draft"])("%s explicitly skips a draft", (testID) => {
  const segment = generateSageSegment({ kind: "revision_lab", family: "WRITE-12", mode: "edit_conventions" }, { segmentId: testID })!;
  const onDone = jest.fn();
  const api = render(<SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} initialCursor={{ stage: "fresh", beat: 0 }} onDone={onDone} />);
  fireEvent.press(api.getByTestId(testID));
  expect(api.getByTestId("teaching-studio-done")).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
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

it("emits unscored teaching actions once and debounces revisited beats", () => {
  const segment = generateSageSegment({ kind: "sound_boxes", family: "READ-03", mode: "digraph" }, { segmentId: "telemetry-sage" })!;
  const model = sageModel(segment);
  const onTeachingEvent = jest.fn();
  const api = render(<TeachingTelemetryProvider stepId="step" onTeachingEvent={onTeachingEvent}>
    <SageStudioNative segment={segment} tutorName="Sage" tutorColor="purple" large={false} awaitingNext={false} onDone={() => {}} />
  </TeachingTelemetryProvider>);
  const click = (id: string) => fireEvent.press(api.getByTestId(id));
  const expected: unknown[][] = [];
  const event = (type: string, payload: Record<string, unknown>) => {
    expected.push([type, "step", { segmentId: segment.segmentId, ...payload }]);
    expect(onTeachingEvent.mock.calls).toEqual(expected);
  };
  event("teaching_beat_viewed", { beat: 0, beatId: model.beats[0]!.id, stage: "model" });
  click("teaching-next");
  event("teaching_beat_viewed", { beat: 1, beatId: model.beats[1]!.id, stage: "model" });
  fireEvent.press(api.getByText("Back"));
  expect(onTeachingEvent.mock.calls).toEqual(expected);
  click("teaching-skip");
  event("teaching_skipped", { stage: "model" });
  click(`teaching-choice-${(model.guided.correct + 1) % model.guided.choices.length}`);
  event("teaching_guided_attempt", { taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 });
  click(`teaching-choice-${model.guided.correct}`);
  event("teaching_guided_attempt", { taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 });
  click("teaching-guided-next"); click("teaching-claim-no");
  event("teaching_misconception_answered", { claimId: model.misconception.id, correct: !model.misconception.claimHolds });
  click("teaching-claim-yes");
  event("teaching_misconception_answered", { claimId: model.misconception.id, correct: model.misconception.claimHolds });
  click("teaching-reteach");
  event("teaching_reteach_viewed", {});
  click("teaching-your-turn");
  const task = model.misconception.fresh;
  click(`teaching-choice-${(task.correct + 1) % task.choices.length}`);
  event("teaching_guided_attempt", { taskId: task.id, pickedCount: 1, correct: false, hintIndex: 1 });
  click(`teaching-choice-${task.correct}`);
  event("teaching_guided_attempt", { taskId: task.id, pickedCount: 2, correct: true, hintIndex: 1 });
});
