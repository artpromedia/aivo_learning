import * as React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { initialLearnerStageState, reduceLearnerStage, type LearnerStageState } from "@aivo/stage-runtime/learner";
import { LEARNER_FRACTION_SNAPSHOT as snapshot, LEARNER_FRACTION_WALKTHROUGH as walkthrough, LEARNER_FRACTION_REPRESENTATION as representation } from "@aivo/tutor-surface-protocol";
import { ScaffoldCoach } from "@mobile/components/learner-stage/ScaffoldCoach.native";
import { LearnerStageHost, LearnerStageWorkspace } from "@mobile/components/learner-stage/LearnerStageHost.native";
import type { LearnerStagePresentation } from "@/lib/lesson-shell/useLearnerStageSession";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";

const preferences = { theme: "light" as const, band: "early" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" as const };
const patch = { ...walkthrough, baseRevision: 0, revision: 1, provenance: undefined, workspace: undefined, walkthrough: [
  { id: "first", cue: { id: "cue-first", text: "Look at the equal wholes.", lang: "en" }, model: { kind: "fraction-bars" as const, wholeId: "whole", bars: [{ id: "left", den: 4, fill: 3 }, { id: "right", den: 3, fill: 2 }] } },
  { id: "second", cue: { id: "cue-second", text: "Compare the shaded parts.", lang: "en" } },
] };
const initial = reduceLearnerStage(reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot }), { type: "PATCH_RECEIVED", patch });
const events = jest.fn(); const recover = jest.fn(); const focus = jest.fn();
function Harness({ initialState = initial, host = false, supportTiming }: { initialState?: LearnerStageState; host?: boolean; supportTiming?: LearnerStagePresentation["supportTiming"] }) {
  const [state, dispatch] = React.useReducer(reduceLearnerStage, initialState);
  const presentation: LearnerStagePresentation = { state, eligible: true, durable: true, supportTiming, dispatch: (event) => { events(event); dispatch(event); }, updateDraft: jest.fn(), submit: jest.fn(), next: jest.fn(), recover, requestSupport: jest.fn() };
  const authority = { stagePresentation: presentation, online: true } as ReturnType<typeof useLessonSession>;
  return host ? <LearnerStageHost authority={authority} preferences={preferences} onEvent={jest.fn()} slots={{ prompt: null, workspace: <LearnerStageWorkspace authority={authority} preferences={preferences} />, actions: null, exit: null }} /> : <ScaffoldCoach presentation={presentation} preferences={preferences} onReturnFocus={focus} />;
}
beforeEach(() => { jest.clearAllMocks(); jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true); });
afterEach(() => jest.restoreAllMocks());
test("short landscape gives the coach full window height beside the retained workspace", async () => {
  const dimensions = jest.spyOn(require("react-native"), "useWindowDimensions").mockReturnValue({ width: 412, height: 915, scale: 1, fontScale: 1 });
  const state = reduceLearnerStage(initial, { type: "DRAFT_UPDATED", ref: initial.snapshot!.ref, draft: { kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: ["right"] } });
  const view = render(<Harness host initialState={state} />);
  await act(async () => {});
  const workspace = view.getByTestId("learner-stage-runtime");
  expect(view.queryByTestId("stage-host-coach")).toBeNull();
  dimensions.mockReturnValue({ width: 915, height: 412, scale: 1, fontScale: 1 });
  view.rerender(<Harness host initialState={state} />);
  await act(async () => {});
  expect(StyleSheet.flatten(view.getByTestId("stage-host-layout").props.style).flexDirection).toBe("row");
  const coach = view.getByTestId("stage-host-coach");
  expect(within(coach).getByTestId("stage-coach-cue")).toBeTruthy();
  expect(within(coach).getByTestId("stage-coach-replay")).toBeTruthy();
  expect(within(coach).getByTestId("stage-coach-return")).toBeTruthy();
  expect(within(view.getByTestId("learner-stage-frame")).queryByTestId("stage-coach-panel")).toBeNull();
  expect(view.getByTestId("learner-stage-runtime")).toBe(workspace);
  expect(view.getByTestId("stage-choice-right").props.accessibilityState.selected).toBe(true);
  expect(view.getByTestId("stage-coach-announcement").props.children).toBe("");
  dimensions.mockReturnValue({ width: 412, height: 915, scale: 1, fontScale: 1 });
  view.rerender(<Harness host initialState={state} />);
  await act(async () => {});
  expect(view.getByTestId("learner-stage-runtime")).toBe(workspace);
  expect(view.getByTestId("stage-choice-right").props.accessibilityState.selected).toBe(true);
});
test("a single landscape cue keeps equal-width fraction models and Replay/Return without redundant navigation", async () => {
  jest.spyOn(require("react-native"), "useWindowDimensions").mockReturnValue({ width: 915, height: 412, scale: 1, fontScale: 1 });
  const view = render(<Harness initialState={{ ...initial, walkthrough: initial.walkthrough.slice(0, 1) }} />);
  await act(async () => {});
  expect(StyleSheet.flatten(view.getByTestId("stage-coach-whole-whole").props.style).flexDirection).toBe("row");
  for (const id of ["left", "right"]) expect(StyleSheet.flatten(view.getByTestId(`stage-coach-bar-${id}`).props.style).flexBasis).toBe(`${T.geometry.coachPercent}%`);
  expect(view.getByText("3 of 4 equal parts shaded")).toBeTruthy();
  expect(view.getByText("2 of 3 equal parts shaded")).toBeTruthy();
  expect(view.queryByTestId("stage-coach-previous")).toBeNull();
  expect(view.queryByTestId("stage-coach-next")).toBeNull();
  expect(view.getByTestId("stage-coach-replay")).toBeTruthy();
  expect(view.getByTestId("stage-coach-return")).toBeTruthy();
});
test("large accessibility text uses the scrolling reflow rather than short landscape columns", async () => {
  jest.spyOn(require("react-native"), "useWindowDimensions").mockReturnValue({ width: 915, height: 412, scale: 1, fontScale: 2 });
  const view = render(<Harness host />);
  await act(async () => {});
  expect(StyleSheet.flatten(view.getByTestId("stage-host-layout").props.style).flexDirection).toBe("column");
  expect(view.queryByTestId("stage-host-coach")).toBeNull();
  expect(view.getByTestId("stage-coach-return")).toBeTruthy();
});
test("marks the committed first-step live region once across unrelated rerenders", async () => {
  const supportTiming = { visible: jest.fn(), announced: jest.fn() };
  const view = render(<Harness supportTiming={supportTiming} />);
  await act(async () => {});
  expect(view.getByTestId("stage-coach-cue").props.accessibilityLiveRegion).toBe("polite");
  expect(supportTiming.visible).toHaveBeenCalledWith(patch.patchId);
  expect(supportTiming.announced).toHaveBeenCalledWith(patch.patchId);
  view.rerender(<Harness supportTiming={supportTiming} />);
  expect(supportTiming.announced).toHaveBeenCalledTimes(1);
  view.unmount();
  render(<Harness supportTiming={supportTiming} initialState={initialLearnerStageState()} />);
  await act(async () => {});
  expect(supportTiming.visible).toHaveBeenCalledTimes(1);
});
test("restores an accepted original view, returns focus, and announces once", async () => {
  const replacement = { ...representation, originalViewRestorable: true };
  let state = reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot });
  state = reduceLearnerStage(state, { type: "DRAFT_UPDATED", ref: snapshot.ref, draft: { kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: ["left"] } });
  state = reduceLearnerStage(state, { type: "PATCH_RECEIVED", patch: replacement });
  state = reduceLearnerStage(state, { type: "REPRESENTATION_ACCEPTED", ref: snapshot.ref, patchId: replacement.patchId });
  const view = render(<Harness initialState={state} />);
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-original")); });
  expect(events).toHaveBeenLastCalledWith({ type: "ORIGINAL_VIEW_RESTORED", ref: state.snapshot!.ref });
  expect(focus).toHaveBeenCalledTimes(1);
  expect(view.queryByTestId("stage-coach-original")).toBeNull();
  expect(view.getByTestId("stage-coach-announcement").props.children).toBe("Your original view and answer are restored.");
  view.rerender(<Harness initialState={state} />);
  await act(async () => {});
  expect(focus).toHaveBeenCalledTimes(1);
  expect(view.getAllByText("Your original view and answer are restored.")).toHaveLength(1);
});
test("does not offer original-view restoration without server permission", async () => {
  const state = reduceLearnerStage(reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot }), { type: "PATCH_RECEIVED", patch: representation });
  const view = render(<Harness initialState={state} />);
  await act(async () => {});
  expect(view.queryByTestId("stage-coach-original")).toBeNull();
});
test("shows one step, textual fraction equivalents and scoped navigation, then returns to practice", async () => {
  const view = render(<Harness />);
  expect(view.getByText("Look at the equal wholes.")).toBeTruthy();
  expect(view.queryByText("Compare the shaded parts.")).toBeNull();
  expect(view.getByText("3 of 4 equal parts shaded")).toBeTruthy();
  expect(view.getByText("2 of 3 equal parts shaded")).toBeTruthy();
  expect(view.getByTestId("stage-coach-whole-whole")).toBeTruthy();
  expect(view.getByTestId("stage-coach-bar-left")).toBeTruthy();
  expect(view.getByText("Step 1 of 2")).toBeTruthy();
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-next")); });
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "WALKTHROUGH_STEP_ADVANCED", cueId: "cue-first" }));
  expect(view.queryByText("Look at the equal wholes.")).toBeNull();
  expect(view.getByText("Compare the shaded parts.")).toBeTruthy();
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-previous")); });
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "WALKTHROUGH_STEP_RETREATED", cueId: "cue-second" }));
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-return")); });
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "PRACTICE_REQUESTED" }));
  expect(focus).toHaveBeenCalledTimes(1);
  expect(view.getByText("Try it on your own")).toBeTruthy();
  expect(view.queryByTestId("stage-coach-cue")).toBeNull();
});
test("announces approval once, replays only on request, and disables transforms under reduced motion", async () => {
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  const view = render(<Harness />);
  await act(async () => {});
  const status = view.getByTestId("stage-coach-announcement");
  expect(status.props.children).toBe("A new support is ready.");
  expect(status.props.accessibilityLiveRegion).toBe("polite");
  view.rerender(<Harness />);
  expect(view.getAllByText("A new support is ready.")).toHaveLength(1);
  expect(announce).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-replay")); });
  expect(announce).toHaveBeenCalledWith("Look at the equal wholes.");
  expect(StyleSheet.flatten(view.getByTestId("stage-coach-panel").props.style).transform).toEqual([]);
});
test("shows truthful unavailable/practice-only states with no invented walkthrough", async () => {
  const view = render(<Harness initialState={{ ...initial, activePatch: null, phase: "working", walkthrough: [], support: { status: "unavailable", reason: "required-support-unmet", practiceOnly: true } }} />);
  await act(async () => {});
  expect(view.getByText(/Practice only/)).toBeTruthy();
  expect(view.queryByTestId("stage-coach-next")).toBeNull();
});
test("the native host retains its workspace while support runs and returns accessibility focus", async () => {
  const setFocus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus");
  const find = jest.spyOn(require("react-native"), "findNodeHandle").mockReturnValue(42);
  const view = render(<Harness host />);
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-return")); });
  expect(view.getByTestId("learner-stage-runtime")).toBeTruthy();
  expect(view.getByTestId("stage-workspace-anchor")).toBeTruthy();
  expect(find).toHaveBeenCalledWith(expect.objectContaining({ props: expect.objectContaining({ testID: "stage-workspace-anchor" }) }));
  expect(setFocus).toHaveBeenCalledWith(42);
  expect(view.getByTestId("stage-help")).toBeTruthy();
});
test("offers a parked view with explicit acceptance or keeping the learner's answer", async () => {
  const working = reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot });
  const draft = { kind: "selection" as const, surfaceId: snapshot.workspace.surfaceId, ids: ["left"] };
  const offered = reduceLearnerStage({ ...working, draft }, { type: "PATCH_RECEIVED", patch: representation });
  const view = render(<Harness initialState={offered} />);
  await act(async () => {});
  expect(view.getByText(/different way to answer/)).toBeTruthy();
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-keep")); });
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "PRACTICE_REQUESTED" }));
  view.unmount();
  const accept = render(<Harness initialState={offered} />);
  await act(async () => { fireEvent.press(accept.getByTestId("stage-coach-accept")); });
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "REPRESENTATION_ACCEPTED", patchId: representation.patchId }));
});
test("offers same-request recovery after a timeout, and an idle panel invents no cues", async () => {
  const working = reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot });
  const pending = reduceLearnerStage(working, { type: "SUPPORT_REQUESTED", ref: snapshot.ref, commandId: "retry-command", reason: "learner-help" });
  const view = render(<Harness initialState={{ ...pending, recoveryAvailable: true, checkingVisible: true }} />);
  await act(async () => { fireEvent.press(view.getByTestId("stage-coach-retry")); });
  expect(recover).toHaveBeenCalledTimes(1);
  expect(view.getByTestId("stage-coach-checking")).toBeTruthy();
  expect(view.queryByTestId("stage-coach-cue")).toBeNull();
  view.unmount();
  const idle = render(<Harness initialState={working} />);
  await act(async () => {});
  expect(idle.queryByTestId("stage-coach-cue")).toBeNull();
  expect(idle.queryByTestId("stage-coach-unavailable")).toBeNull();
});
