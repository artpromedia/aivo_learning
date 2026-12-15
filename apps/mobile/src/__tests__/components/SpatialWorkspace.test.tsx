import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LEARNER_SPATIAL_PARITY_SCENES as scenes, learnerSpatialParitySnapshot } from "@aivo/tutor-surface-protocol";
import { createLearnerStageController, type LearnerStageRenderContext } from "@aivo/stage-runtime/learner";
import { SpatialWorkspaceNative } from "@mobile/components/learner-stage/SpatialWorkspaceNative";
import { createNativePointerInput } from "@mobile/components/learner-stage/pointerInputNative";
jest.mock("expo-crypto", () => { let serial = 0; return { randomUUID: () => `operation-${++serial}` }; });

const preferences = { theme: "high-contrast", band: "early", reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" } as const;
test.each(Object.keys(scenes) as Array<keyof typeof scenes>)("native renders %s and select/place is a local semantic action, never a submission", async (kind) => {
  const scene = scenes[kind], snapshot = learnerSpatialParitySnapshot(kind);
  const controller = createLearnerStageController(); controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  const submit = jest.fn();
  function Harness() {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    const context: LearnerStageRenderContext = { state, dispatch: controller.dispatch, submit, updateDraft: (draft) => controller.dispatch({ type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft }) };
    return <SpatialWorkspaceNative context={context} scene={scene} preferences={preferences} />;
  }
  const result = render(<Harness />);
  expect(result.getByText("Finger input only. Pen and palm filtering are not verified on this device.")).toBeTruthy();
  await act(async () => { fireEvent.press(result.getByTestId(`canvas-object-${scene.objects[0].id}`)); });
  await act(async () => { fireEvent.press(result.getByTestId(`canvas-target-${scene.targets[0].id}`)); });
  expect(controller.getSnapshot().draft).toMatchObject({ kind: "spatial", operations: [{ kind: "place", objectId: scene.objects[0].id, targetId: scene.targets[0].id }] });
  expect(submit).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(result.getByTestId("canvas-undo")); });
  expect(controller.getSnapshot().draft).toMatchObject({ operations: [] });
});
test("native adapter commits one intended stroke, sorts samples, and cancels lifecycle input", () => {
  let frame: FrameRequestCallback | null = null;
  const request = jest.spyOn(global, "requestAnimationFrame").mockImplementation((fn) => { frame = fn; return 1; });
  const cancel = jest.spyOn(global, "cancelAnimationFrame").mockImplementation(() => {});
  const start = jest.fn(), end = jest.fn(), draw = jest.fn();
  const adapter = createNativePointerInput({ bounds: () => ({ left: 0, top: 0, width: 100, height: 100 }), enabled: () => true, id: () => "one-stroke", start, frame: draw, end });
  adapter.setMode("pen");
  const sample = (phase: "down" | "move" | "up", pointerId = 1, pointerType = "pen") => ({ phase, pointerId, pointerType, samples: [{ x: 20, y: 30, tMs: phase === "down" ? 0 : 10 }] });
  adapter.accept(sample("down")); adapter.accept(sample("down", 2, "touch"));
  for (let i = 0; i < 120; i++) adapter.accept(sample("move"));
  expect(draw).not.toHaveBeenCalled(); expect(frame).not.toBeNull();
  for (let i = 0; i < 20; i++) adapter.accept(sample("up"));
  expect(start).toHaveBeenCalledTimes(1); expect(end).toHaveBeenCalledTimes(1);
  expect(end.mock.calls[0][2][0]).toEqual({ x: .2, y: .3, tMs: 0 });
  adapter.setMode("finger"); adapter.accept(sample("down", 3, "unknown")); adapter.cancel();
  expect(end.mock.calls.at(-1)?.[2]).toBeNull();
  request.mockRestore(); cancel.mockRestore();
});
test("native adapter hands a reported eraser path to erase and never commits it as a stroke", () => {
  const request = jest.spyOn(global, "requestAnimationFrame").mockImplementation(() => 1);
  const cancel = jest.spyOn(global, "cancelAnimationFrame").mockImplementation(() => {});
  const start = jest.fn(), end = jest.fn(), draw = jest.fn(), erase = jest.fn();
  const adapter = createNativePointerInput({ bounds: () => ({ left: 0, top: 0, width: 100, height: 100 }), enabled: () => true, id: () => "eraser", start, frame: draw, end, erase });
  adapter.setMode("pen");
  const sample = (phase: "down" | "move" | "up", x: number) => ({ phase, pointerId: 7, pointerType: "pen", eraser: true, samples: [{ x, y: 50, tMs: x }] });
  adapter.accept(sample("down", 10)); adapter.accept(sample("move", 20)); adapter.accept(sample("up", 30));
  expect(end).toHaveBeenCalledTimes(1); expect(end.mock.calls[0][2]).toBeNull();
  expect(erase).toHaveBeenCalledTimes(1); expect(erase.mock.calls[0][0].map((p: { x: number }) => p.x)).toEqual([.1, .2, .3]);
  expect(draw).not.toHaveBeenCalled();
  request.mockRestore(); cancel.mockRestore();
});
test("M7: tablet spatial answer card is >= 320pt wide so keys do not overlap and omits unsupported fraction/bracket keys", () => {
  const RN = require("react-native") as typeof import("react-native");
  const dimsSpy = jest.spyOn(RN, "useWindowDimensions").mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
  try {
    const scene = scenes["fraction-bar"], snapshot = learnerSpatialParitySnapshot("fraction-bar");
    const controller = createLearnerStageController(); controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
    const state = controller.getSnapshot();
    const context: LearnerStageRenderContext = { state, dispatch: controller.dispatch, submit: jest.fn(), updateDraft: jest.fn() };
    const result = render(<SpatialWorkspaceNative context={context} scene={scene} preferences={preferences} />);
    const answerPanel = result.getByLabelText("Answer");
    const flat = RN.StyleSheet.flatten(answerPanel.props.style);
    expect(flat.width).toBeGreaterThanOrEqual(320);
    expect(result.queryByTestId("canvas-key-fraction")).toBeNull();
    expect(result.queryByTestId("canvas-key-divide")).toBeNull();
    expect(result.queryByTestId("canvas-key-open-paren")).toBeNull();
    expect(result.queryByTestId("canvas-key-close-paren")).toBeNull();
    expect(result.getByTestId("canvas-key-1")).toBeTruthy();
    expect(result.getByTestId("canvas-key-decimal")).toBeTruthy();
  } finally {
    dimsSpy.mockRestore();
  }
});
