import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { getTeachingDomain, type Lesson } from "@aivo/lesson-shell";
import type { EchoSceneModel } from "@aivo/lesson-shell/client";
import { EchoTeachingStudio } from "../index";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));

const SKILLS = ["aivo.speech.k.two-symbol-messages", "ccss.ela.k.sl.3", "asha.speech.k.vocabulary", "asha.speech.1.grammar", "ccss.ela.2.sl.2", "asha.school.prag.repair", "asha.school.narr.story", "aivo.speech.k.produce-k-g-f", "aivo.speech.5.vary-pitch-loudness", "aivo.speech.12.maintenance-plan"];
const COMPARE = ["conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"];

function segmentFor(skillId: string) {
  const lesson = { steps: [{ id: "t1", stage: "learn", kind: "teach", prompt: "", hints: [] }] } as unknown as Lesson;
  const attached = getTeachingDomain("echo")!.attach!(lesson, { tutorSlug: "echo", templateId: "echo-test", skillCode: skillId })!;
  const segment = attached.steps[0]!.teaching!;
  expect(segment).toBeTruthy();
  return { segment, model: segment.model as unknown as EchoSceneModel };
}
const baseProps = (segment: unknown, extra: Partial<TeachingStudioNativeProps> = {}) =>
  ({ segment, interestSlug: null, large: true, awaitingNext: false, onDone: jest.fn(), ...extra }) as unknown as TeachingStudioNativeProps;

it.each(SKILLS)("renders and guides %s through a fresh unscored turn, sending nothing without a provider", async skillId => {
  const { segment, model } = segmentFor(skillId);
  const request = jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response());
  const onDone = jest.fn();
  const api = render(<EchoTeachingStudio {...baseProps(segment, { onDone })} />);
  await act(async () => {});
  expect(api.getByTestId("echo-scene")).toBeTruthy();
  const view = { aac_board: "board", direction_scene: "directions", semantic_map: "semantic", sentence_builder: "sentence", listening_timeline: "listening", conversation_map: "conversation", story_sequence: "story", sound_contrast: "sound", phrase_contour: "contour", message_composer: "composer" };
  expect(api.getByLabelText(view[model.kind as keyof typeof view])).toBeTruthy();
  fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByTestId("echo-next"));
  fireEvent.press(api.getByTestId("echo-choice-0")); expect(onDone).not.toHaveBeenCalled();
  if (model.family === "echo-08") expect(api.getAllByText("visualOnly").length).toBeGreaterThan(0);
  if (model.family === "echo-09") expect(api.getAllByText("optionalVoice").length).toBeGreaterThan(0);
  if (model.family === "echo-10") expect(api.getAllByText("previewOnly").length).toBeGreaterThan(0);
  if (COMPARE.includes(model.kind)) expect(api.getByTestId("echo-response")).toBeTruthy();
  fireEvent.press(api.getByTestId("echo-choice-1")); fireEvent.press(api.getByTestId("echo-guided-next"));
  fireEvent.press(api.getByText("noItIsNot")); fireEvent.press(api.getByText("showWhy")); fireEvent.press(api.getByTestId("echo-next"));
  fireEvent.press(api.getByTestId("echo-choice-1")); fireEvent.press(api.getByTestId("echo-guided-next"));
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByText("readyToPractice")); fireEvent.press(api.getByText("readyToPractice"));
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  fireEvent.press(api.getByText("practice"));
  fireEvent.press(api.getByText("spoken"));
  expect(api.getByText("noRecording")).toBeTruthy();
  fireEvent.press(api.getByText("practised"));
  expect(api.getByText("participation")).toBeTruthy();
  expect(onDone).toHaveBeenCalledTimes(1);
  if (COMPARE.includes(model.kind)) {
    fireEvent.press(api.getByText("watchAgain")); fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByText("skipTogether"));
    expect(api.getByText(model.misconception.prompt)).toBeTruthy();
    expect(onDone).toHaveBeenCalledTimes(1);
  }
  expect(request).not.toHaveBeenCalled(); request.mockRestore();
  api.unmount();
});

it.each(SKILLS)("sends one unscored teaching event per action for %s", async skillId => {
  const { segment, model } = segmentFor(skillId);
  const segmentId = segment.segmentId;
  const onTeachingEvent = jest.fn();
  let seen = 0;
  const take = () => { const out = onTeachingEvent.mock.calls.slice(seen); seen = onTeachingEvent.mock.calls.length; for (const [, stepId] of out) expect(stepId).toBe("echo-step"); return out.map(([type, , payload]) => [type, payload]); };
  const api = render(<TeachingTelemetryProvider stepId="echo-step" onTeachingEvent={onTeachingEvent}><EchoTeachingStudio {...baseProps(segment)} /></TeachingTelemetryProvider>);
  await act(async () => {});
  expect(take()).toEqual([["teaching_beat_viewed", { segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]]);
  fireEvent.press(api.getByTestId("echo-skip"));
  expect(take()).toEqual([["teaching_skipped", { segmentId, stage: "model" }]]);
  const wrong = model.guided.correct === 0 ? 1 : 0;
  fireEvent.press(api.getByTestId(`echo-choice-${wrong}`));
  expect(take()).toEqual([["teaching_guided_attempt", { segmentId, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 }]]);
  fireEvent.press(api.getByTestId(`echo-choice-${model.guided.correct}`));
  expect(take()).toEqual([["teaching_guided_attempt", { segmentId, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 }]]);
  fireEvent.press(api.getByTestId("echo-guided-next"));
  expect(take()).toEqual([]);
  fireEvent.press(api.getByText("yesItIs"));
  expect(take()).toEqual([["teaching_misconception_answered", { segmentId, claimId: model.misconception.id, correct: model.misconception.claimHolds }]]);
  fireEvent.press(api.getByText("showWhy"));
  // Reteach beat 0 shares the provider's (segmentId, beat) debounce key with model beat 0.
  expect(take()).toEqual([["teaching_reteach_viewed", { segmentId }]]);
  for (let beat = 1; beat < model.misconception.reteach.length; beat++) {
    fireEvent.press(api.getByTestId("echo-next"));
    expect(take()).toEqual([["teaching_beat_viewed", { segmentId, beat, beatId: model.misconception.reteach[beat]!.id, stage: "reteach" }]]);
  }
  fireEvent.press(api.getByTestId("echo-next"));
  expect(take()).toEqual([]);
  const fresh = model.misconception.fresh;
  fireEvent.press(api.getByTestId(`echo-choice-${fresh.correct}`));
  expect(take()).toEqual([["teaching_guided_attempt", { segmentId, taskId: fresh.id, pickedCount: 1, correct: true, hintIndex: 0 }]]);
  fireEvent.press(api.getByTestId("echo-guided-next")); fireEvent.press(api.getByText("readyToPractice"));
  expect(take()).toEqual([]);
  if (COMPARE.includes(model.kind)) {
    fireEvent.press(api.getByText("watchAgain")); fireEvent.press(api.getByTestId("echo-skip"));
    expect(take()).toEqual([["teaching_skipped", { segmentId, stage: "model" }]]);
    fireEvent.press(api.getByText("skipTogether"));
    expect(take()).toEqual([["teaching_skipped", { segmentId, stage: "guided" }]]);
  }
  api.unmount();
});

it.each(SKILLS)("restores the server cursor and reports only later moves for %s", async skillId => {
  const { segment, model } = segmentFor(skillId);
  const onCursorChange = jest.fn();
  const beatOne = render(<EchoTeachingStudio {...baseProps(segment, { initialCursor: { stage: "model", beat: 1 }, onCursorChange })} />);
  await act(async () => {});
  expect(beatOne.getAllByText(model.beats[1]!.caption).length).toBeGreaterThan(0);
  expect(onCursorChange).not.toHaveBeenCalled();
  fireEvent.press(beatOne.getByTestId("echo-next"));
  expect(onCursorChange).toHaveBeenLastCalledWith(model.beats.length > 2 ? { stage: "model", beat: 2 } : { stage: "guided", beat: 0 });
  beatOne.unmount();

  const claim = render(<EchoTeachingStudio {...baseProps(segment, { initialCursor: { stage: "misconception", beat: 0 } })} />);
  await act(async () => {});
  expect(claim.getByText(model.misconception.prompt)).toBeTruthy();
  claim.unmount();

  const reteach = render(<EchoTeachingStudio {...baseProps(segment, { initialCursor: { stage: "reteach", beat: 0 } })} />);
  await act(async () => {});
  expect(reteach.getAllByText(model.misconception.reteach[0]!.caption).length).toBeGreaterThan(0);
  reteach.unmount();

  const invalid = render(<EchoTeachingStudio {...baseProps(segment, { initialCursor: { stage: "unknown", beat: 3 } })} />);
  await act(async () => {});
  expect(invalid.getAllByText(model.beats[0]!.caption).length).toBeGreaterThan(0);
  invalid.unmount();

  const cursorKey = `echo-cursor-${skillId}`;
  const local = render(<EchoTeachingStudio {...baseProps(segment, { cursorKey })} />);
  await act(async () => {});
  fireEvent.press(local.getByTestId("echo-skip"));
  local.unmount();
  const resumed = render(<EchoTeachingStudio {...baseProps(segment, { cursorKey, initialCursor: { stage: "model", beat: 1 } })} />);
  await act(async () => {});
  expect(resumed.getByTestId("echo-choice-0")).toBeTruthy();
  expect(resumed.queryByTestId("echo-next")).toBeNull();
  resumed.unmount();
});
