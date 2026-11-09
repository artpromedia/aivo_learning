import { museGuidedParticipation } from "../MuseEvidence";
import * as React from "react";
import { fireEvent, render, within } from "@testing-library/react-native";
import { generateMuseSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/muse";
import { MuseStudioNative } from "../MuseStudioNative";
import { getTeachingStudioForKind } from "../../registry";
import { MuseStateView, type DisplayModel } from "../MuseStateView";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
for (const kind of ["composition_canvas", "color_lab"] as const) it(`${kind}: models, guides, recovers and creates without scoring`, () => {
  const segment = generateMuseSegment({ kind, focus: kind === "color_lab" ? "mix" : "overlap", scenario: kind === "color_lab" ? "paint-swatches" : "paper-garden", gradeBand: "35" }, { segmentId: `native-${kind}` })!;
  const m = segment.model as unknown as DisplayModel, onDone = jest.fn();
  expect(getTeachingStudioForKind(kind)).toBe(MuseStudioNative);
  const { getByTestId, queryByTestId, queryByText } = render(<MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug={null} large={false} awaitingNext={false} onDone={onDone} />);
  expect(getByTestId(kind === "color_lab" ? "muse-swatches" : "muse-canvas")).toBeTruthy();
  expect(queryByText(/position \d+, \d+|layer \d+/)).toBeNull();
  fireEvent.press(getByTestId("teaching-skip")); expect(queryByTestId("muse-facts")).toBeNull();
  fireEvent.press(getByTestId(`teaching-choice-${(m.guided.correct + 1) % 3}`)); expect(getByTestId("teaching-hint")).toBeTruthy();
  fireEvent.press(getByTestId(`teaching-choice-${m.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId("teaching-claim-no")); fireEvent.press(getByTestId("teaching-reteach")); fireEvent.press(getByTestId("teaching-next")); fireEvent.press(getByTestId("teaching-your-turn"));
  fireEvent.press(getByTestId(`teaching-choice-${m.misconception.fresh.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId("muse-create-first")); fireEvent.press(getByTestId("muse-save")); fireEvent.press(getByTestId("muse-create-next"));
  expect(onDone).not.toHaveBeenCalled(); fireEvent.press(getByTestId("teaching-done")); expect(onDone).toHaveBeenCalledTimes(1);
});
for (const realized of [false, true]) it(`server realization ${realized}: preserves picture ownership`, () => {
  const generated = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "realization" })!;
  const model = generated.model as unknown as DisplayModel;
  model.themes!.push({ variant: "cats", label: "Cats", nouns: { "I begin with": "Client theme marker" } });
  const segment = { ...generated, ...(realized ? { realization: { variant: "server" } } : {}) };
  const { queryByTestId, queryByText, getByTestId } = render(<MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug="cats" large={false} awaitingNext={false} onDone={() => {}} />);
  if (realized) { expect(queryByTestId("teaching-use-plain")).toBeNull(); expect(queryByText(/Client theme marker/)).toBeNull(); }
  else { expect(queryByText(/Client theme marker/)).toBeTruthy(); fireEvent.press(getByTestId("teaching-use-plain")); expect(queryByText(/Client theme marker/)).toBeNull(); }
});
it("shows tint inputs without an unrelated parent paint, shadow or result", () => {
  const segment = generateMuseSegment({ kind: "color_lab", focus: "tint", scenario: "garden", gradeBand: "35" }, { segmentId: "tint-inputs" })!;
  const model = segment.model as unknown as DisplayModel;
  const { getByTestId, getByText, queryByTestId } = render(<MuseStateView state={model.guided.state} focus="tint" task large={false} />);
  expect(within(getByTestId("muse-parent-swatches")).getByText("Red")).toBeTruthy();
  expect(within(getByTestId("muse-parent-swatches")).queryByText("Yellow")).toBeNull();
  expect(getByText("white")).toBeTruthy();
  expect(queryByTestId("muse-light")).toBeNull(); expect(queryByTestId("muse-facts")).toBeNull();
});
for (const focus of ["idea_variation", "simultaneous_contrast"] as const) it(`${focus}: includes readable source evidence`, () => {
  const segment = generateMuseSegment({ kind: focus === "idea_variation" ? "composition_canvas" : "color_lab", focus, scenario: "garden", gradeBand: "35" }, { segmentId: focus })!;
  const model = segment.model as unknown as DisplayModel;
  const { getByText, getAllByTestId, queryByTestId } = render(<MuseStateView state={model.guided.state} task large={false} />);
  expect(queryByTestId("muse-facts")).toBeNull();
  expect(getByText(focus === "idea_variation" ? "Draft two: Cat above Shed" : "Red on Blue")).toBeTruthy();
  if (focus === "idea_variation") expect(getAllByTestId("muse-plan")).toHaveLength(3);
});

for (const [kind, focus, studio] of [
  ["drawing_stages", "line_weight", "drawing"],
  ["paint_layers", "watercolor_effects", "painting"],
  ["collage_board", "repair", "collage"],
  ["print_matrix", "two_attribute_repeat", "printing"],
  ["form_builder", "stability", "sculpture"],
  ["weave_loom", "plain_weave", "craft"],
  ["frame_sequence", "crop_subject", "photo"],
  ["layout_hierarchy", "contrast_access", "layout"],
  ["plan_model", "plan_check", "planning"],
  ["artwork_context", "purpose", "context"],
  ["critique_board", "observe_before_preference", "critique"],
  ["portfolio_curation", "selection_criteria", "portfolio"],
] as const) it(kind + ": renders source evidence and completes unscored guided creation", () => {
  const segment = generateMuseSegment({ kind, focus, scenario: "harbor", gradeBand: "35" }, { segmentId: "native-batch-two-" + kind })!;
  const m = segment.model as unknown as DisplayModel, onDone = jest.fn();
  expect(getTeachingStudioForKind(kind)).toBe(MuseStudioNative);
  const { getByTestId, queryByTestId, getByText } = render(<MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug={null} large={false} awaitingNext={false} onDone={onDone} />);
  expect(getByTestId("muse-" + studio)).toBeTruthy();
  for (let i = 1; i < m.beats.length; i++) fireEvent.press(getByTestId("teaching-next"));
  expect(getByText(m.beats.at(-1)!.caption)).toBeTruthy();
  fireEvent.press(getByTestId("teaching-your-turn"));
  expect(queryByTestId("muse-facts")).toBeNull();
  expect(within(getByTestId("muse-" + studio)).queryByText(m.guided.choices[m.guided.correct]!.label)).toBeNull();
  const wrong = (m.guided.correct + 1) % 3;
  fireEvent.press(getByTestId("teaching-choice-" + wrong));
  expect(getByText(m.guided.choices[wrong]!.feedback!, { exact: false })).toBeTruthy();
  fireEvent.press(getByTestId("teaching-choice-" + m.guided.correct)); fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId("teaching-claim-no")); fireEvent.press(getByTestId("teaching-reteach"));
  for (let i = 1; i < m.misconception.reteach.length; i++) fireEvent.press(getByTestId("teaching-next"));
  fireEvent.press(getByTestId("teaching-your-turn"));
  fireEvent.press(getByTestId("teaching-choice-" + m.misconception.fresh.correct)); fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId("muse-create-first")); fireEvent.press(getByTestId("muse-save")); fireEvent.press(getByTestId("muse-create-next"));
  expect(onDone).not.toHaveBeenCalled(); fireEvent.press(getByTestId("teaching-done")); expect(onDone).toHaveBeenCalledTimes(1);
});

it("keeps process notes without announcing or rendering an empty image", () => {
  const segment = generateMuseSegment({ kind: "paint_layers", focus: "acrylic_stages", scenario: "garden", gradeBand: "35" }, { segmentId: "native-notes-only" })!;
  const state = (segment.model as unknown as DisplayModel).guided.state;
  if (!("studio" in state)) throw new Error("Expected a workshop state");
  const { getAllByTestId, getByText } = render(<MuseStateView state={state} focus="acrylic_stages" task large={false} />);
  expect(getByText("Recorded process")).toBeTruthy();
  expect(getAllByTestId("muse-workshop-panel")).toHaveLength(state.visual.filter(p => p.marks.length > 0).length);
});

it("classifies local guided records as participation without inventing a worked model", () => {
  for (const id of ["guided", "fresh"]) {
    expect(museGuidedParticipation({ id, stage: "guided", purpose: "practice" })).toEqual({ taskId: id, stage: "guided", purpose: "practice", kind: "participation", masteryEligible: false, practice: null });
  }
});
