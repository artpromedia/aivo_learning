import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateVigorSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/vigor";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import { getTeachingStudioForKind } from "../../registry";
import { VigorStudioNative } from "../VigorStudioNative";
import { vigorTeachingDomain } from "../index";
import type { Movement, VigorModel } from "../vigor-types";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
const specs = [
  { kind: "movement_pathway", focus: "pathway", scenario: "open-court" },
  { kind: "rhythm_sequence", focus: "count_move", scenario: "song-cards" },
  { kind: "object_trajectory", focus: "target_change", scenario: "beanbag-target" },
  { kind: "tactics_board", focus: "open_pass", scenario: "passing-lanes" },
  { kind: "balance_base", focus: "most_stable", scenario: "base-diagram" },
  { kind: "effort_planner", focus: "balanced_change", scenario: "goal-sessions" },
  { kind: "label_compare", focus: "per-serving", scenario: "snack-labels" },
  { kind: "decision_scene", focus: "best_option", scenario: "crossing" },
] as const;
function generated(index = 0, id = `native-${specs[index]!.kind}`) {
  return generateVigorSegment({ ...specs[index]!, gradeBand: "35" }, { segmentId: id })!;
}
async function mount(index = 0, provider = false, overrides: Partial<TeachingStudioNativeProps> = {}) {
  const segment = overrides.segment ?? generated(index), model = segment.model as unknown as VigorModel;
  const send = jest.fn(), onDone = jest.fn(), onCursorChange = jest.fn();
  const props: TeachingStudioNativeProps = { segment, tutorName: "Vigor", tutorColor: "unused", interestSlug: null, large: true, awaitingNext: false, onDone, onCursorChange, ...overrides };
  const element = <VigorStudioNative {...props} />;
  const ui = render(provider ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={send}>{element}</TeachingTelemetryProvider> : element);
  await act(async () => undefined);
  const press = (id: string) => fireEvent.press(ui.getByTestId(`vigor-${id}`));
  return { ...ui, props, model, send, press, onDone, onCursorChange };
}
type UI = Awaited<ReturnType<typeof mount>>;
function guided(ui: UI) {
  ui.press("skip");
  const wrong = (ui.model.guided.correct + 1) % 3;
  ui.press(`choice-${wrong}`);
  expect(ui.getByTestId("vigor-task-next")).toBeDisabled();
  expect(ui.getByTestId("vigor-feedback").props.children).toContain(ui.model.guided.choices[wrong]!.feedback);
  ui.press(`choice-${ui.model.guided.correct}`); ui.press("task-next");
}
function toApply(ui: UI) {
  guided(ui); ui.press("no"); ui.press("reteach");
  for (const _ of ui.model.misconception.reteach) ui.press("next");
  ui.press(`choice-${ui.model.misconception.fresh.correct}`); ui.press("task-next");
}
beforeEach(() => { jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false); jest.clearAllMocks(); });
afterEach(() => { jest.restoreAllMocks(); });
for (let index = 0; index < specs.length; index++) it(`${specs[index]!.kind}: renders, guides, reteaches and offers unrecorded apply`, async () => {
  const ui = await mount(index), m = ui.model;
  expect(vigorTeachingDomain.kinds).toHaveLength(8); expect(getTeachingStudioForKind(m.kind)).toBe(VigorStudioNative);
  expect(ui.getByTestId(`vigor-scene-${m.kind}`)).toBeTruthy();
  expect(ui.getByTestId("vigor-caption").props.children).toBe(m.beats[0]!.caption);
  expect(ui.getByText(m.access.stopNote)).toBeTruthy(); expect(ui.getByTestId("vigor-back")).toBeDisabled();
  ui.press("next"); expect(ui.getByTestId("vigor-caption").props.children).toBe(m.beats[1]!.caption);
  expect(ui.getByText(`Why: ${m.beats[1]!.why}`)).toBeTruthy();
  ui.press("back"); ui.press("allSteps");
  expect(ui.getAllByTestId("vigor-caption")).toHaveLength(m.beats.length + m.misconception.reteach.length);
  expect(ui.getByTestId("vigor-safety")).toBeTruthy(); ui.press("player"); ui.press("skip");
  for (let i = 0; i < 3; i++) expect(ui.getByTestId(`vigor-choice-${i}`).props.accessibilityState).toEqual({ disabled: false, selected: false });
  ui.press(`choice-${(m.guided.correct + 1) % 3}`); expect(ui.getByTestId("vigor-task-next")).toBeDisabled();
  ui.press(`choice-${m.guided.correct}`); ui.press("task-next"); ui.press("no"); ui.press("reteach");
  for (const _ of m.misconception.reteach) ui.press("next");
  ui.press(`choice-${m.misconception.fresh.correct}`); ui.press("task-next");
  expect(ui.getByTestId("vigor-stage").props.children).toBe("Plan a choice"); expect(ui.getByTestId("vigor-apply-next")).toBeDisabled();
  ui.press(`apply-${m.apply.options[0]!.id}`); ui.press("apply-next"); expect(ui.onDone).not.toHaveBeenCalled();
  ui.press("done"); ui.press("done"); expect(ui.onDone).toHaveBeenCalledTimes(1);
});
it("sends one event per action with deduplicated beats and complete attempt metadata", async () => {
  const ui = await mount(0, true), m = ui.model;
  const events = (type: string) => ui.send.mock.calls.filter(([name]) => name === `teaching_${type}`);
  expect(events("beat_viewed")).toHaveLength(1);
  expect(events("beat_viewed")[0]![2]).toMatchObject({ segmentId: ui.props.segment.segmentId, beat: 0, beatId: m.beats[0]!.id, stage: "model" });
  ui.press("next"); ui.press("back"); ui.press("next"); ui.press("replay"); expect(events("beat_viewed")).toHaveLength(2);
  guided(ui); expect(events("skipped")).toHaveLength(1);
  expect(events("guided_attempt")).toHaveLength(2);
  expect(events("guided_attempt")[0]![2]).toMatchObject({ segmentId: ui.props.segment.segmentId, taskId: m.guided.id, pickedCount: 1, correct: false, hintIndex: 1 });
  expect(events("guided_attempt")[1]![2]).toMatchObject({ taskId: m.guided.id, pickedCount: 1, correct: true, hintIndex: 1 });
  ui.press("no"); ui.press("no"); expect(events("misconception_answered")).toHaveLength(1);
  expect(events("misconception_answered")[0]![2]).toMatchObject({ claimId: m.misconception.id, correct: !m.misconception.claimHolds });
  ui.press("reteach"); expect(events("reteach_viewed")).toHaveLength(1);
  for (const _ of m.misconception.reteach) ui.press("next");
  expect(events("beat_viewed")).toHaveLength(m.beats.length + m.misconception.reteach.length);
  ui.press(`choice-${m.misconception.fresh.correct}`); expect(events("guided_attempt")).toHaveLength(3);
  ui.press("task-next"); const calls = ui.send.mock.calls.length, changes = ui.onCursorChange.mock.calls.length;
  ui.press(`apply-${m.apply.options[0]!.id}`);
  expect(ui.send).toHaveBeenCalledTimes(calls); expect(ui.onCursorChange).toHaveBeenCalledTimes(changes);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});
it("works without a telemetry provider and does not persist an apply choice", async () => {
  const ui = await mount(); toApply(ui); ui.press(`apply-${ui.model.apply.options[0]!.id}`);
  expect(ui.send).not.toHaveBeenCalled(); expect(AsyncStorage.setItem).not.toHaveBeenCalled(); ui.unmount();
  const restored = await mount(0, false, { initialCursor: { stage: "apply", beat: 0 } });
  expect(restored.getByTestId("vigor-apply-next")).toBeDisabled();
});
it.each(["model", "reteach"] as const)("restores %s stage and beat, then emits only actual cursor moves", async stage => {
  const ui = await mount(0, false, { initialCursor: { stage, beat: 1 } });
  const beats = stage === "model" ? ui.model.beats : ui.model.misconception.reteach;
  expect(ui.getByTestId("vigor-caption").props.children).toBe(beats[1]!.caption); expect(ui.onCursorChange).not.toHaveBeenCalled();
  ui.press("back"); expect(ui.onCursorChange).toHaveBeenLastCalledWith({ stage, beat: 0 });
  ui.press("next"); expect(ui.onCursorChange).toHaveBeenLastCalledWith({ stage, beat: 1 });
});
it.each([["guided", "Try with help"], ["misconception", "Check a claim"], ["fresh", "Try a new card"], ["apply", "Plan a choice"], ["done", "Teaching complete"]])("restores the %s stage", async (stage, heading) => {
  const ui = await mount(0, false, { initialCursor: { stage, beat: 0 } }); expect(ui.getByTestId("vigor-stage").props.children).toBe(heading);
});
it("clamps out-of-range cursors and ignores unsupported stages", async () => {
  const high = await mount(0, false, { initialCursor: { stage: "reteach", beat: 999 } });
  expect(high.getByTestId("vigor-caption").props.children).toBe(high.model.misconception.reteach.at(-1)!.caption); high.unmount();
  for (const initialCursor of [null, { stage: "unknown", beat: 1 }, { stage: "model", beat: -3 }, { stage: "model", beat: NaN }]) {
    const ui = await mount(0, false, { initialCursor }); expect(ui.getByTestId("vigor-caption").props.children).toBe(ui.model.beats[0]!.caption); ui.unmount();
  }
});
it("resumes local progress on remount but never reuses it for another segment", async () => {
  const first = await mount(0, false, { cursorKey: "vigor-resume" }); first.press("next"); first.unmount();
  const resumed = await mount(0, false, { cursorKey: "vigor-resume", initialCursor: { stage: "model", beat: 0 } });
  expect(resumed.getByTestId("vigor-caption").props.children).toBe(resumed.model.beats[1]!.caption); resumed.unmount();
  const other = await mount(0, false, { cursorKey: "vigor-resume", segment: generated(0, "different-segment") });
  expect(other.getByTestId("vigor-caption").props.children).toBe(other.model.beats[0]!.caption);
});
it("emits every staged transition through done without emitting choices", async () => {
  const ui = await mount(); toApply(ui); ui.press(`apply-${ui.model.apply.options[0]!.id}`); ui.press("apply-next");
  const changes = ui.onCursorChange.mock.calls.map(([cursor]) => cursor);
  expect(changes).toEqual([{ stage: "guided", beat: 0 }, { stage: "misconception", beat: 0 }, { stage: "reteach", beat: 0 }, { stage: "reteach", beat: 1 }, { stage: "fresh", beat: 0 }, { stage: "apply", beat: 0 }, { stage: "done", beat: 0 }]);
});
it("honors OS reduced motion, reacts to changes and supports a manual toggle", async () => {
  let listener: ((value: boolean) => void) | undefined;
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((name, callback) => { if (name === "reduceMotionChanged") listener = callback as (value: boolean) => void; return { remove }; });
  const ui = await mount();
  expect(ui.getByTestId("vigor-motion").props.accessibilityState.selected).toBe(false);
  ui.press("motion"); expect(ui.getByTestId("vigor-motion").props.accessibilityState.selected).toBe(true);
  ui.press("motion"); act(() => listener!(true)); expect(ui.getByTestId("vigor-motion").props.accessibilityState.selected).toBe(true);
  expect(ui.getByTestId("vigor-caption").props.children).toBe(ui.model.beats[0]!.caption);
  act(() => listener!(false)); expect(ui.getByTestId("vigor-motion").props.accessibilityState.selected).toBe(false);
  ui.unmount(); expect(remove).toHaveBeenCalledTimes(1);
});
it("stays static when the OS motion query fails and exposes every beat on request", async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockRejectedValue(new Error("unavailable"));
  const ui = await mount(0, true); expect(ui.getByTestId("vigor-motion").props.accessibilityState.selected).toBe(true);
  ui.press("allSteps"); expect(ui.getAllByTestId("vigor-caption")).toHaveLength(ui.model.beats.length + ui.model.misconception.reteach.length);
  const views = ui.send.mock.calls.filter(([name]) => name === "teaching_beat_viewed");
  expect(views).toHaveLength(ui.model.beats.length + ui.model.misconception.reteach.length);
  ui.press("player"); expect(ui.getByTestId("vigor-caption").props.children).toBe(ui.model.beats[0]!.caption);
});
it("switches plain and authored themes, including without a matching interest", async () => {
  const segment = generated(), model = segment.model as unknown as VigorModel;
  model.themes = [{ variant: "plain", label: "Plain", nouns: {} }, { variant: "garden", label: "Garden", nouns: { "Open court": "Garden court", "open court": "garden court" } }];
  const ui = await mount(0, false, { segment });
  expect(ui.getByTestId("vigor-caption").props.children).toContain("open court"); ui.press("theme");
  expect(ui.getByTestId("vigor-caption").props.children).toContain("garden court"); ui.press("theme");
  expect(ui.getByTestId("vigor-caption").props.children).toContain("open court");
});
it("renders body-reference facts and talk scale without inventing runtime answers", async () => {
  const segment = generateVigorSegment({ kind: "effort_planner", focus: "body_effect", scenario: "heart-cards", gradeBand: "35" }, { segmentId: "body-reference" })!;
  const ui = await mount(5, false, { segment }); expect(ui.getByText(ui.model.beats[0]!.state.title)).toBeTruthy();
  expect(ui.getByText(/light:/)).toBeTruthy(); expect(ui.getByText(/moderate:/)).toBeTruthy(); expect(ui.getByText(/vigorous:/)).toBeTruthy();
});
it("keeps diagram columns in explicit rows that flex within the available width", async () => {
  const ui = await mount(), state = ui.model.beats[0]!.state as Movement;
  const rows = ui.getAllByTestId("vigor-grid-row");
  expect(rows).toHaveLength(state.rows);
  for (const row of rows) expect(row.props.children).toHaveLength(state.cols);
  expect(ui.getByLabelText(`Column ${state.start.x + 1}, row ${state.start.y + 1}: Start`)).toBeTruthy();
});
