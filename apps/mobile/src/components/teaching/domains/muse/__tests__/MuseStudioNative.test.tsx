import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import { museGuidedParticipation } from "../MuseEvidence";
import * as React from "react";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { generateMuseSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/muse";
import { MuseStudioNative } from "../MuseStudioNative";
import { getTeachingStudioForKind } from "../../registry";
import { MuseStateView, type DisplayModel } from "../MuseStateView";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
for (const kind of ["composition_canvas", "color_lab"] as const) it(`${kind}: models, guides, recovers and creates without scoring`, async () => {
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
  fireEvent.press(getByTestId("muse-create-first")); await act(async () => { fireEvent.press(getByTestId("muse-save")); }); fireEvent.press(getByTestId("muse-create-next"));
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
] as const) it(kind + ": renders source evidence and completes unscored guided creation", async () => {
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
  fireEvent.press(getByTestId("muse-create-first")); await act(async () => { fireEvent.press(getByTestId("muse-save")); }); fireEvent.press(getByTestId("muse-create-next"));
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

for (const provided of [false, true]) it(`telemetry provider ${provided}: emits one unscored event per action, or no events without a provider`, () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "muse-events" })!;
  const m = segment.model as unknown as DisplayModel, send = jest.fn();
  const studio = <MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug={null} large={false} awaitingNext={false} onDone={() => {}} />;
  const tree = provided ? <TeachingTelemetryProvider stepId="art-step" onTeachingEvent={send}>{studio}</TeachingTelemetryProvider> : studio;
  const view = render(tree); const press = (id: string) => fireEvent.press(view.getByTestId(id)); const has = (id: string) => view.queryByTestId(id);
  const events = (name: string) => send.mock.calls.filter(args => args[0] === name);
  expect(events("teaching_beat_viewed")).toHaveLength(provided ? 1 : 0);
  while (has("teaching-next")) press("teaching-next");
  press("teaching-skip");
  press(`teaching-choice-${(m.guided.correct + 1) % 3}`);
  press(`teaching-choice-${m.guided.correct}`);
  press("teaching-guided-next");
  press("teaching-claim-no"); press("teaching-claim-yes"); press("teaching-reteach");
  while (has("teaching-next")) press("teaching-next");
  press("teaching-your-turn");
  press(`teaching-choice-${m.misconception.fresh.correct}`);
  if (!provided) { expect(send).not.toHaveBeenCalled(); return; }
  expect(events("teaching_skipped")).toEqual([["teaching_skipped", "art-step", { segmentId: segment.segmentId, stage: "model" }]]);
  expect(events("teaching_guided_attempt").map(args => args[2])).toEqual([
    { segmentId: segment.segmentId, taskId: m.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: m.guided.id, pickedCount: 1, correct: true, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: m.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 },
  ]);
  expect(events("teaching_misconception_answered").map(args => args[2].correct)).toEqual([!m.misconception.claimHolds, m.misconception.claimHolds]);
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  const views = events("teaching_beat_viewed").map(args => args[2]);
  expect(views.map(p => p.beatId)).toEqual([...m.beats, ...m.misconception.reteach].map(b => b.id));
  expect(views.map(p => p.beat)).toEqual(views.map((_, index) => index));
  expect(send.mock.calls.every(args => args[1] === "art-step")).toBe(true);
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/mastery|score|reflection/);
});
it("reports every static model and reteach beat once without double counting the current beat", () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "muse-static-events" })!;
  const m = segment.model as unknown as DisplayModel, send = jest.fn();
  const tree = <TeachingTelemetryProvider stepId="static-step" onTeachingEvent={send}><MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug={null} large={false} awaitingNext={false} onDone={() => {}} /></TeachingTelemetryProvider>;
  const view = render(tree); fireEvent.press(view.getByText("See all steps"));
  const views = send.mock.calls.filter(args => args[0] === "teaching_beat_viewed");
  expect(views).toHaveLength(m.beats.length + m.misconception.reteach.length);
  expect(new Set(views.map(args => args[2].beat)).size).toBe(views.length);
  expect(send.mock.calls.filter(args => args[0] === "teaching_reteach_viewed")).toHaveLength(1);
});

for (const initial of [
  { stage: "reteach", beat: 999, expected: "reteach" },
  { stage: "model", beat: -4, expected: "model" },
  { stage: "unknown", beat: 1, expected: "model" },
  { stage: "model", beat: NaN, expected: "model" },
  { stage: "model", beat: Infinity, expected: "model" },
]) it(`restores or safely rejects native cursor ${initial.stage}/${initial.beat}`, () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "cursor-" + initial.beat })!;
  const m = segment.model as unknown as DisplayModel, changed = jest.fn();
  const view = render(<MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug={null} large={false} awaitingNext={false} initialCursor={initial} onCursorChange={changed} onDone={() => {}} />);
  const beat = initial.expected === "reteach" ? m.misconception.reteach.length - 1 : 0;
  expect(changed.mock.calls).toEqual([[{stage:initial.expected, beat}]]);
  expect(view.getByTestId("teaching-caption").props.children).toBe((initial.expected === "reteach" ? m.misconception.reteach : m.beats)[beat]!.caption);
  fireEvent.press(view.getByTestId(initial.expected === "reteach" ? "teaching-your-turn" : "teaching-next"));
  expect(changed).toHaveBeenCalledTimes(2);
  expect(changed).toHaveBeenLastCalledWith(initial.expected === "reteach" ? {stage:"fresh",beat:0} : {stage:"model",beat:1});
});
it("prefers the supplied native cursor to an older in-memory cursor", () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "precedence" })!;
  const props = {segment,tutorName:"Muse",tutorColor:"#805ad5",interestSlug:null,large:false,awaitingNext:false,onDone:()=>{},cursorKey:"cursor-precedence"};
  const first = render(<MuseStudioNative {...props} />);
  fireEvent.press(first.getByTestId("teaching-next")); first.unmount();
  const changed = jest.fn(), view = render(<MuseStudioNative {...props} initialCursor={{stage:"guided",beat:999}} onCursorChange={changed} />);
  expect(view.getByTestId("teaching-choice-0")).toBeTruthy();
  expect(changed.mock.calls).toEqual([[{stage:"guided",beat:0}]]);
  view.rerender(<MuseStudioNative {...props} initialCursor={{stage:"guided",beat:999}} onCursorChange={changed} large />);
  expect(changed).toHaveBeenCalledTimes(1);
});
