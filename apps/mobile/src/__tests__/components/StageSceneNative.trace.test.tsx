import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { initScene, helpRung, toWorking, toInstruction } from "@aivo/stage-engine/scene-engine";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { StageSceneNative } from "@mobile/components/stage/StageSceneNative";
import { StageShowMeTrace } from "@mobile/components/stage/StageShowMeTrace.native";
import { C } from "@mobile/theme";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: ({ children }: { children?: React.ReactNode }) => children }));
const scene = { sceneId: "trace-scene", tutor: "nova", band: "k5", theme: "space", skill: "count", primitive: "manipulate", variant: "slots", prompt: "Move the objects.", greet: "Match the objects to the spaces.", sources: [{ label: "A", category: "a" }, { label: "B", category: "a" }], zones: [{ accepts: "a", capacity: 1, label: "One", emoji: "" }, { accepts: "a", capacity: 1, label: "Two", emoji: "" }], answer: { kind: "choice", options: [1, 2, 3] }, scaffolds: [] } as ClientSceneSpec;
const tutor = { slug: "nova", name: "Nova", color: C.primary, emoji: "N" };
beforeEach(() => { jest.useFakeTimers(); jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); jest.restoreAllMocks(); });
test("display-only playback leaves the input state unchanged and cancels timers on unmount", () => {
  const state = toWorking(toInstruction(initScene(scene)));
  const plan = helpRung(state, 2).showMe!;
  const before = JSON.stringify(plan.state);
  const view = render(<StageShowMeTrace plan={plan} reducedMotion={false} width={600} height={400} itemSize={40} />);
  expect(view.queryByTestId(`stage-show-me-${plan.moves[0].id}`, { includeHiddenElements: true })).toBeNull();
  act(() => jest.advanceTimersByTime(620));
  expect(view.getByTestId(`stage-show-me-${plan.moves[0].id}`, { includeHiddenElements: true })).toBeTruthy();
  expect(JSON.stringify(plan.state)).toBe(before);
  expect(state.items.every((item) => item.zone === -1)).toBe(true);
  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
});
test("reduced motion immediately displays the entire trace and closing cue with no timers", () => {
  const plan = helpRung(toWorking(toInstruction(initScene(scene))), 2).showMe!;
  const view = render(<StageShowMeTrace plan={plan} reducedMotion width={600} height={400} itemSize={40} />);
  for (const move of plan.moves) expect(view.getByTestId(`stage-show-me-${move.id}`, { includeHiddenElements: true })).toBeTruthy();
  expect(view.getByText(plan.closing)).toBeTruthy();
  expect(jest.getTimerCount()).toBe(0);
});
async function showMe(view: ReturnType<typeof render>) {
  await act(async () => jest.advanceTimersByTime(1000));
  await act(async () => { fireEvent.press(view.getByText("stage.letsGo")); });
  for (const label of ["ladderHint", "ladderStrategy", "ladderShowMe"]) await act(async () => { fireEvent.press(view.getByText(label)); });
  expect(view.getByTestId("stage-show-me-trace")).toBeTruthy();
}
test.each(["revision", "step"])("StageSceneNative cancels its trace on %s change and submits only the learner board", async (change) => {
  const onAnswer = jest.fn().mockResolvedValue(null);
  const props = { step: { id: "problem", kind: "manipulate" as const, stage: "learn" as const, prompt: scene.prompt, scene }, scene, tutor, awaitingNext: false, onAnswer, onStuck: jest.fn().mockResolvedValue(null), revision: 1 };
  const view = render(<StageSceneNative {...props} />);
  await showMe(view);
  const timerCount = jest.getTimerCount();
  expect(timerCount).toBeGreaterThan(0);
  act(() => jest.advanceTimersByTime(620));
  expect(jest.getTimerCount()).toBeGreaterThan(0);
  view.rerender(<StageSceneNative {...props} {...(change === "revision" ? { revision: 2 } : { step: { ...props.step, id: "next-problem" } })} />);
  expect(view.queryByTestId("stage-show-me-trace")).toBeNull();
  expect(jest.getTimerCount()).toBe(0);
});
test("completed StageSceneNative playback never submits demonstration placements as the learner's work", async () => {
  const onAnswer = jest.fn().mockResolvedValue(null);
  const view = render(<StageSceneNative step={{ id: "problem", kind: "manipulate", stage: "learn", prompt: scene.prompt, scene }} scene={scene} tutor={tutor} awaitingNext={false} revision={1} onAnswer={onAnswer} onStuck={jest.fn().mockResolvedValue(null)} />);
  await showMe(view);
  act(() => jest.advanceTimersByTime(1640));
  await act(async () => { fireEvent.press(view.getByText("2")); });
  await act(async () => { fireEvent.press(view.getByText("stage.check")); });
  expect(onAnswer).toHaveBeenCalledWith({ sceneResponse: { value: 2, placements: [-1, -1] } }, "tap", { hintsUsed: 3 });
});
