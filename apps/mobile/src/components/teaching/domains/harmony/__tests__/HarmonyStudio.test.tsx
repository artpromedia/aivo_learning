import * as React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import { HarmonyTeachingStudio, harmonyTeachingDomain } from "../index";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { HARMONY_MODEL_KINDS, HARMONY_TOPIC_MAP, generateHarmonyTeachingSegment } from "@aivo/lesson-shell/client";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
afterEach(() => { jest.restoreAllMocks(); });

async function mount(kind: typeof HARMONY_MODEL_KINDS[number] = "feeling_explorer", extra: Partial<TeachingStudioNativeProps> = {}, onTeachingEvent?: ReturnType<typeof jest.fn>) {
  const row = HARMONY_TOPIC_MAP.find(r => r.kind === kind)!;
  const segment = generateHarmonyTeachingSegment(kind, row.spec!, { segmentId: `native-${kind}` })!;
  const onDone = jest.fn();
  const props = { segment, interestSlug: "trains", large: true, awaitingNext: false, onDone, ...extra } as unknown as TeachingStudioNativeProps;
  const api = render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><HarmonyTeachingStudio {...props} /></TeachingTelemetryProvider> : <HarmonyTeachingStudio {...props} />);
  await act(async () => {});
  return { api, model: segment.model, onDone, props };
}

it.each(HARMONY_MODEL_KINDS)("renders %s and guides a fresh unscored turn", async kind => {
  const { api, model, onDone } = await mount(kind);
  expect(harmonyTeachingDomain.kinds).toContain(kind);
  expect(api.getByTestId("harmony-scene")).toBeTruthy();
  expect(api.getAllByText(model.beats[0]!.caption).length).toBeGreaterThan(0);
  for (let i = 0; i < model.beats.length; i++) fireEvent.press(api.getByTestId("harmony-next"));
  expect(api.getByText(model.guided.prompt)).toBeTruthy();
  expect(api.queryByText(model.guided.right)).toBeNull();
  expect(api.queryByTestId("harmony-response")).toBeNull();
  model.guided.choices.forEach((choice, i) => {
    const node = api.getByTestId(`harmony-choice-${i}`);
    expect(node.props.accessibilityRole).toBe("button");
    expect(node.props.accessibilityLabel).toBe(choice.label);
    expect(node.props.accessibilityState.selected).toBe(false);
    expect(StyleSheet.flatten(node.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(node.props.style).minWidth).toBeGreaterThanOrEqual(44);
  });
  fireEvent.press(api.getByText("hint")); expect(api.getByText(model.guided.hints[0]!)).toBeTruthy();
  fireEvent.press(api.getByTestId(`harmony-choice-${model.guided.correct === 0 ? 1 : 0}`));
  expect(api.getByTestId("harmony-response")).toBeTruthy(); expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByTestId(`harmony-choice-${model.guided.correct}`));
  expect(api.getByText(model.guided.right)).toBeTruthy();
  fireEvent.press(api.getByTestId("harmony-guided-next"));
  expect(api.getByText(model.misconception.prompt)).toBeTruthy();
  fireEvent.press(api.getByText("yes")); expect(api.getByText(model.misconception.feedbackYes)).toBeTruthy();
  fireEvent.press(api.getByText("no")); expect(api.getByText(model.misconception.feedbackNo)).toBeTruthy();
  fireEvent.press(api.getByText("showWhy"));
  for (let i = 0; i < model.misconception.reteach.length; i++) fireEvent.press(api.getByTestId("harmony-next"));
  expect(api.getByText(model.misconception.fresh.prompt)).toBeTruthy();
  expect(api.queryByTestId("harmony-response")).toBeNull();
  fireEvent.press(api.getByTestId(`harmony-choice-${model.misconception.fresh.correct}`));
  fireEvent.press(api.getByTestId("harmony-guided-next"));
  expect(api.getByText(model.practice!.prompt)).toBeTruthy();
  fireEvent.press(api.getByText("typed"));
  fireEvent.changeText(api.getByDisplayValue(""), "An invented practice response");
  fireEvent.press(api.getByText("symbols")); fireEvent.press(api.getByTestId("harmony-symbol-1"));
  expect(api.getByText("An invented practice response✋")).toBeTruthy();
  fireEvent.press(api.getByText("clear"));
  fireEvent.press(api.getByText("choose")); fireEvent.press(api.getByText("pass"));
  fireEvent.press(api.getByText("practised")); expect(api.getByText("participation")).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByText("skipPractice")); fireEvent.press(api.getByText("continue")); fireEvent.press(api.getByText("continue"));
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  if (model.support) expect(api.getAllByText(model.support).length).toBeGreaterThan(0);
  api.unmount();
});

it("shows all worked steps statically without exposing guided outcomes", async () => {
  const { api, model } = await mount("decision_board");
  fireEvent.press(api.getByText("allSteps"));
  model.beats.forEach(beat => { expect(api.getAllByText(beat.caption).length).toBeGreaterThan(0); if (beat.why) expect(api.getByText(`why: ${beat.why}`)).toBeTruthy(); });
  expect(api.getAllByTestId("harmony-scene")).toHaveLength(model.beats.length);
  expect(api.queryByText(model.guided.right)).toBeNull();
  expect(api.queryByTestId("harmony-next")).toBeNull();
  fireEvent.press(api.getByText("backToPlayer")); expect(api.getByTestId("harmony-next")).toBeTruthy();
});

it("honors the existing native reduced-motion hook and manual controls", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const { api, model } = await mount();
  expect(api.getByTestId("harmony-reduced-motion")).toBeTruthy();
  fireEvent.press(api.getByTestId("harmony-next")); expect(api.getAllByText(model.beats[1]!.caption).length).toBeGreaterThan(0);
  fireEvent.press(api.getByText("back")); expect(api.getAllByText(model.beats[0]!.caption).length).toBeGreaterThan(0);
  fireEvent.press(api.getByText("replay")); expect(api.getAllByText(model.beats[0]!.caption).length).toBeGreaterThan(0);
});

it("resumes its cursor and offers no interest override", async () => {
  const first = await mount("feeling_explorer", { cursorKey: "resume-harmony" });
  fireEvent.press(first.api.getByTestId("harmony-next")); first.api.unmount();
  const { api, model } = await mount("feeling_explorer", { cursorKey: "resume-harmony" });
  expect(api.getAllByText(model.beats[1]!.caption).length).toBeGreaterThan(0);
  expect(api.queryByTestId("teaching-use-plain")).toBeNull();
});

it("rejects unrelated kinds", async () => {
  const { api, props } = await mount();
  api.rerender(<HarmonyTeachingStudio {...props} segment={{ ...props.segment, model: { kind: "unrelated" } } as unknown as TeachingStudioNativeProps["segment"]} />);
  expect(api.queryByTestId("harmony-studio")).toBeNull();
});

it("handles absent optional practice and support without scoring a response", async () => {
  const { api, model, props, onDone } = await mount();
  const { practice: _practice, support: _support, ...withoutOptional } = model;
  const segment = { ...props.segment, model: withoutOptional } as unknown as TeachingStudioNativeProps["segment"];
  api.rerender(<HarmonyTeachingStudio {...props} segment={segment} awaitingNext />);
  for (let i = 0; i < model.beats.length; i++) fireEvent.press(api.getByTestId("harmony-next"));
  fireEvent.press(api.getByText("skipTurn")); fireEvent.press(api.getByText("no")); fireEvent.press(api.getByText("showWhy"));
  for (let i = 0; i < model.misconception.reteach.length; i++) fireEvent.press(api.getByTestId("harmony-next"));
  fireEvent.press(api.getByText("skipTurn"));
  expect(api.queryByText("skipPractice")).toBeNull(); expect(api.queryByText("support")).toBeNull();
  fireEvent.press(api.getByText("continue")); expect(onDone).not.toHaveBeenCalled();
  api.rerender(<HarmonyTeachingStudio {...props} segment={segment} awaitingNext={false} />);
  fireEvent.press(api.getByText("continue")); expect(onDone).toHaveBeenCalledWith();
});

it("keeps all ten native chrome catalogs translated with matching placeholders", () => {
  const en = require("../../../../../messages/en.json").learner.lesson.teaching.domains.harmony as Record<string, string>;
  for (const locale of ["ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const messages = require(`../../../../../messages/${locale}.json`).learner.lesson.teaching.domains.harmony as Record<string, string>;
    expect(Object.keys(messages)).toEqual(Object.keys(en));
    for (const [key, value] of Object.entries(messages)) {
      expect(value.trim().length).toBeGreaterThan(0);
      expect(value.match(/\{\w+\}/g) ?? []).toEqual(en[key]!.match(/\{\w+\}/g) ?? []);
      if (en[key]!.length > 3) expect(value).not.toBe(en[key]);
    }
  }
});

it.each(HARMONY_MODEL_KINDS)("emits exactly one unscored event per action for %s", async kind => {
  const send = jest.fn();
  const { api, model } = await mount(kind, {}, send);
  const press = (text: string) => fireEvent.press(api.getByText(text));
  const next = () => fireEvent.press(api.getByTestId("harmony-next"));
  const pick = (i: number) => fireEvent.press(api.getByTestId(`harmony-choice-${i}`));
  const events = (type: string) => send.mock.calls.filter(call => call[0] === type);
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  press("replay");
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  press("allSteps");
  expect(events("teaching_beat_viewed")).toHaveLength(model.beats.length);
  press("backToPlayer");
  for (let i = 0; i < model.beats.length; i++) next();
  press("hint");
  pick(model.guided.correct === 0 ? 1 : 0);
  pick(model.guided.correct);
  expect(events("teaching_guided_attempt").map(call => call[2])).toEqual([
    { segmentId: `native-${kind}`, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: `native-${kind}`, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
  ]);
  press("skipTurn");
  expect(events("teaching_skipped")).toHaveLength(1);
  press("yes"); press("no");
  expect(events("teaching_misconception_answered").map(call => call[2].correct)).toEqual([model.misconception.claimHolds, !model.misconception.claimHolds]);
  press("showWhy");
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  for (let i = 0; i < model.misconception.reteach.length; i++) next();
  expect(events("teaching_beat_viewed")).toHaveLength(model.beats.length + model.misconception.reteach.length);
  pick(model.misconception.fresh.correct);
  expect(events("teaching_guided_attempt").at(-1)?.[2]).toEqual({
    segmentId: `native-${kind}`, taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0,
  });
  press("skipTurn");
  expect(events("teaching_skipped")).toHaveLength(2);
});

it.each(HARMONY_MODEL_KINDS)("restores server stage and beat and reports moves for %s", async kind => {
  const onCursorChange = jest.fn();
  const { api, model } = await mount(kind, { initialCursor: { stage: "reteach", beat: 0 }, onCursorChange });
  expect(api.getAllByText(model.misconception.reteach[0]!.caption).length).toBeGreaterThan(0);
  expect(onCursorChange).not.toHaveBeenCalled();
  fireEvent.press(api.getByTestId("harmony-next"));
  expect(onCursorChange).toHaveBeenCalledTimes(1);
  expect(onCursorChange).toHaveBeenLastCalledWith(model.misconception.reteach.length > 1 ? { stage: "reteach", beat: 1 } : { stage: "fresh", beat: 0 });
});

it.each(HARMONY_MODEL_KINDS)("restores a nonzero server model beat for %s", async kind => {
  const send = jest.fn();
  const { api, model } = await mount(kind, { initialCursor: { stage: "model", beat: 1 } }, send);
  expect(api.getAllByText(model.beats[1]!.caption).length).toBeGreaterThan(0);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("teaching_beat_viewed", "teach", {
    segmentId: `native-${kind}`, stage: "model", beat: 1, beatId: model.beats[1]!.id,
  });
});

it.each([
  { stage: "unknown", beat: 1 },
  { stage: "model", beat: -1 },
  { stage: "model", beat: NaN },
  { stage: "model", beat: 0.5 },
])("rejects malformed server cursor %j", async initialCursor => {
  const { api, model } = await mount("feeling_explorer", { initialCursor });
  expect(api.getAllByText(model.beats[0]!.caption).length).toBeGreaterThan(0);
});

it("clamps server beats and prefers this device's saved position", async () => {
  const first = await mount("feeling_explorer", { cursorKey: "local-priority", initialCursor: { stage: "model", beat: 10000 } });
  expect(first.api.getAllByText(first.model.beats.at(-1)!.caption).length).toBeGreaterThan(0);
  fireEvent.press(first.api.getByText("replay")); first.api.unmount();
  const second = await mount("feeling_explorer", { cursorKey: "local-priority", initialCursor: { stage: "reteach", beat: 0 } });
  expect(second.api.getAllByText(second.model.beats[0]!.caption).length).toBeGreaterThan(0);
});
