// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createLearnerStageController } from "@aivo/stage-runtime/learner";
import { LEARNER_SPATIAL_PARITY_SCENES, learnerSpatialParitySnapshot } from "@aivo/tutor-surface-protocol";
import { useSpatialWorkspace } from "./useSpatialWorkspace";

afterEach(cleanup);
function setup() {
  const kind = Object.keys(LEARNER_SPATIAL_PARITY_SCENES)[0] as keyof typeof LEARNER_SPATIAL_PARITY_SCENES;
  const scene = LEARNER_SPATIAL_PARITY_SCENES[kind], controller = createLearnerStageController();
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: learnerSpatialParitySnapshot(kind) });
  const { result } = renderHook(() => {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    return useSpatialWorkspace({ state, submit: vi.fn(), dispatch: controller.dispatch,
      updateDraft: (draft) => controller.dispatch({ type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft }) }, scene, () => "move");
  });
  return { result, controller, scene };
}
it("offline clear then place never resurrects the erased answer on reconnect", () => {
  const { result, controller, scene } = setup();
  act(() => result.current.setEntry("4"));
  act(() => result.current.done());
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "4" });
  act(() => controller.dispatch({ type: "INTERRUPTED", reason: "offline" }));
  act(() => result.current.clear());
  act(() => result.current.place(scene.objects[0].id, scene.targets[0].id, "switch"));
  act(() => controller.dispatch({ type: "RESUMED" }));
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "", operations: [{ kind: "place" }] });
  act(() => result.current.undo());
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "", operations: [] });
});
it.each([false, true].flatMap((offline) => [false, true].map((committed) => ({ offline, committed }))))("undo Clear restores uncommitted text and notes ($offline offline, $committed committed)", ({ offline, committed }) => {
  const { result, controller } = setup();
  if (committed) {
    act(() => result.current.setEntry("4"));
    act(() => result.current.done());
  }
  if (offline) act(() => controller.dispatch({ type: "INTERRUPTED", reason: "offline" }));
  act(() => { result.current.setEntry("7"); result.current.setNote("my working note"); });
  act(() => result.current.clear());
  expect(result.current.entry).toBe("");
  expect(result.current.note).toBe("");
  act(() => result.current.undo());
  expect(result.current.entry).toBe("7");
  expect(result.current.note).toBe("my working note");
  if (offline) act(() => controller.dispatch({ type: "RESUMED" }));
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: committed ? "4" : "", operations: [] });
});
it.each([false, true])("clear resets placements and answer evidence and remains undoable (offline=%s)", (offline) => {
  const kind = Object.keys(LEARNER_SPATIAL_PARITY_SCENES)[0] as keyof typeof LEARNER_SPATIAL_PARITY_SCENES;
  const scene = LEARNER_SPATIAL_PARITY_SCENES[kind], controller = createLearnerStageController();
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: learnerSpatialParitySnapshot(kind) });
  const submit = vi.fn();
  const { result } = renderHook(() => {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    return useSpatialWorkspace({ state, submit, dispatch: controller.dispatch,
      updateDraft: (draft) => controller.dispatch({ type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft }) }, scene, () => "move");
  });
  act(() => { result.current.place(scene.objects[0].id, scene.targets[0].id, "switch"); result.current.setEntry("4"); });
  act(() => result.current.done());
  const previous = controller.getSnapshot().draft;
  expect(previous).toMatchObject({ answerText: "4", operations: [{ kind: "place" }] });
  if (offline) act(() => controller.dispatch({ type: "INTERRUPTED", reason: "offline" }));
  act(() => result.current.clear());
  expect(result.current.operations).toEqual([]);
  expect(result.current.entry).toBe("");
  expect(result.current.placement).toBeNull();
  if (offline) act(() => controller.dispatch({ type: "RESUMED" }));
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "", operations: [] });
  expect(submit).not.toHaveBeenCalled();
  act(() => result.current.undo());
  expect(controller.getSnapshot().draft).toEqual(previous);
  expect(result.current.entry).toBe("4");
});
