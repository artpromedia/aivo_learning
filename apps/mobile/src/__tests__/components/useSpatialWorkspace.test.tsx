import * as React from "react";
import { act, renderHook } from "@testing-library/react-native";
import { createLearnerStageController } from "@aivo/stage-runtime/learner";
import { LEARNER_SPATIAL_PARITY_SCENES, learnerSpatialParitySnapshot } from "@aivo/tutor-surface-protocol";
import { useSpatialWorkspace } from "@/lib/lesson-shell/useSpatialWorkspace";

function setup() {
  const kind = Object.keys(LEARNER_SPATIAL_PARITY_SCENES)[0] as keyof typeof LEARNER_SPATIAL_PARITY_SCENES;
  const scene = LEARNER_SPATIAL_PARITY_SCENES[kind], controller = createLearnerStageController();
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: learnerSpatialParitySnapshot(kind) });
  const { result } = renderHook(() => {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    return useSpatialWorkspace({ state, submit: jest.fn(), dispatch: controller.dispatch,
      updateDraft: (draft) => controller.dispatch({ type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft }) }, scene, () => "move");
  });
  return { result, controller, scene };
}
test("offline clear then place never resurrects the erased answer on reconnect", async () => {
  const { result, controller, scene } = setup();
  await act(async () => result.current.setEntry("4"));
  await act(async () => result.current.done());
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "4" });
  await act(async () => controller.dispatch({ type: "INTERRUPTED", reason: "offline" }));
  await act(async () => result.current.clear());
  await act(async () => result.current.place(scene.objects[0].id, scene.targets[0].id, "switch"));
  await act(async () => controller.dispatch({ type: "RESUMED" }));
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "", operations: [{ kind: "place" }] });
  await act(async () => result.current.undo());
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: "", operations: [] });
});
test.each([false, true].flatMap((offline) => [false, true].map((committed) => ({ offline, committed }))))("undo Clear restores uncommitted text and notes ($offline offline, $committed committed)", async ({ offline, committed }) => {
  const { result, controller } = setup();
  if (committed) {
    await act(async () => result.current.setEntry("4"));
    await act(async () => result.current.done());
  }
  if (offline) await act(async () => controller.dispatch({ type: "INTERRUPTED", reason: "offline" }));
  await act(async () => { result.current.setEntry("7"); result.current.setNote("my working note"); });
  await act(async () => result.current.clear());
  expect(result.current.entry).toBe("");
  expect(result.current.note).toBe("");
  await act(async () => result.current.undo());
  expect(result.current.entry).toBe("7");
  expect(result.current.note).toBe("my working note");
  if (offline) await act(async () => controller.dispatch({ type: "RESUMED" }));
  expect(controller.getSnapshot().draft).toMatchObject({ answerText: committed ? "4" : "", operations: [] });
});
