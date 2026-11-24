import * as React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { isRenderableTeachingSegment } from "@aivo/lesson-shell";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { AtlasTeachingStudio, atlasTeachingDomain } from "../index";
import { Scene } from "../Scene";
import fixtures from "../fixtures.json";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import type { AtlasSegment } from "../types";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/i18n", () => ({ useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
  const messages = require("@mobile/messages/en.json");
  const found = `${ns}.${key}`.split(".").reduce((node, part) => node?.[part], messages);
  if (typeof found !== "string") throw new Error(`Missing translation: ${ns}.${key}`);
  return Object.entries(values ?? {}).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, String(v)), found);
} }));

const segments = fixtures as unknown as AtlasSegment[];
beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, "addEventListener").mockReturnValue({ remove: jest.fn() } as never);
});
afterEach(() => jest.restoreAllMocks());
async function mount(segment = segments[0]!, extras: Partial<TeachingStudioNativeProps> = {}, onTeachingEvent?: jest.Mock) {
  const props: TeachingStudioNativeProps = { segment: segment as unknown as TeachingStudioNativeProps["segment"], tutorName: "Atlas", tutorColor: "#7c3aed", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...extras };
  const api = render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><AtlasTeachingStudio {...props} /></TeachingTelemetryProvider> : <AtlasTeachingStudio {...props} />);
  await act(async () => {});
  return { ...api, props };
}
type Api = Awaited<ReturnType<typeof mount>>;
function press(api: Api, label: string) { fireEvent.press(api.getByRole("button", { name: label })); }
function advance(api: Api, phase: string) { let steps = 0; while (api.queryByTestId(`atlas-stage-${phase}`) && steps++ < 8) fireEvent.press(api.getByTestId("atlas-next")); expect(steps).toBeLessThan(8); }

it.each(segments)("$model.kind renders a validated generated segment and completes unscored teaching", async segment => {
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  expect(atlasTeachingDomain.kinds).toContain(segment.model.kind);
  const api = await mount(segment);
  expect(api.getByText(segment.model.beats[0]!.caption)).toBeTruthy();
  fireEvent.press(api.getByTestId("atlas-next"));
  expect(api.getByTestId("atlas-caption")).toHaveTextContent(segment.model.beats[1]!.caption);
  press(api, "Back"); expect(api.getByText(segment.model.beats[0]!.caption)).toBeTruthy();
  fireEvent.press(api.getByTestId("atlas-next")); press(api, "Replay");
  expect(api.getByText(segment.model.beats[0]!.caption)).toBeTruthy();
  press(api, "Show all steps"); expect(api.getByTestId("atlas-all")).toBeTruthy();
  for (const beat of [...segment.model.beats, ...segment.model.misconception.reteach]) expect(api.getAllByText(beat.caption).length).toBeGreaterThan(0);
  expect(api.getAllByText(`Why: ${segment.model.beats.find(b => b.why)!.why}`).length).toBeGreaterThan(0);
  press(api, "Back to the player"); advance(api, "model");
  const options = segment.model.guided.choices.map((_, i) => api.getByTestId(`atlas-choice-${i}`));
  expect(options).toHaveLength(3);
  expect(options.map(b => b.props.accessibilityState)).toEqual(Array(3).fill({ disabled: false, selected: false }));
  expect(options.map(b => b.props.accessibilityLabel)).toEqual(segment.model.guided.choices.map(c => c.label));
  for (const b of options) { expect(b.props.accessibilityHint).toBeUndefined(); expect(StyleSheet.flatten(b.props.style).minHeight).toBeGreaterThanOrEqual(44); }
  expect(api.queryByTestId("atlas-feedback")).toBeNull();
  press(api, "Continue"); expect(api.getByTestId("atlas-stage-guided")).toBeTruthy();
  press(api, "Show a hint"); expect(api.getByText(segment.model.guided.hints[0]!)).toBeTruthy();
  const wrong = segment.model.guided.correct === 0 ? 1 : 0;
  fireEvent.press(options[wrong]!);
  expect(api.getByTestId("atlas-feedback")).toHaveTextContent("Compare your choice with the explanation.");
  expect(api.getByTestId("atlas-feedback")).not.toHaveTextContent(segment.model.guided.right);
  expect(api.getByTestId(`atlas-choice-${wrong}`).props.accessibilityState.selected).toBe(true);
  fireEvent.press(options[segment.model.guided.correct]!);
  expect(api.getByTestId("atlas-feedback").props.children).toContain(segment.model.guided.right);
  press(api, "Continue"); expect(api.getByTestId("atlas-stage-misconception")).toBeTruthy();
  press(api, "Yes"); expect(api.getByText(segment.model.misconception.feedbackYes)).toBeTruthy();
  press(api, "No"); expect(api.getByText(segment.model.misconception.feedbackNo)).toBeTruthy();
  press(api, "Show why another way"); expect(api.getByTestId(`atlas-view-${segment.model.misconception.reteach[0]!.state.view}`)).toBeTruthy();
  advance(api, "reteach"); expect(api.getByTestId("atlas-stage-fresh")).toBeTruthy();
  expect(api.queryByTestId("atlas-feedback")).toBeNull();
  fireEvent.press(api.getByTestId(`atlas-choice-${segment.model.misconception.fresh.correct}`));
  expect(api.getByTestId("atlas-feedback")).toHaveTextContent(`Notice the reasoning. ${segment.model.misconception.fresh.right}`);
  press(api, "Continue"); expect(api.getByTestId("atlas-stage-done")).toBeTruthy();
  expect(api.props.onDone).not.toHaveBeenCalled();
  api.rerender(<AtlasTeachingStudio {...api.props} awaitingNext />);
  press(api, "Ready to practise"); expect(api.props.onDone).not.toHaveBeenCalled();
  api.rerender(<AtlasTeachingStudio {...api.props} />);
  press(api, "Ready to practise"); press(api, "Ready to practise");
  expect(api.props.onDone).toHaveBeenCalledTimes(1); expect((api.props.onDone as jest.Mock).mock.calls[0]).toEqual([]);
});

it("resumes a cursor only for its own segment and speaks the current caption", async () => {
  const first = await mount(segments[0]!, { cursorKey: "atlas-resume" });
  fireEvent.press(first.getByTestId("atlas-next")); first.unmount();
  const second = await mount(segments[0]!, { cursorKey: "atlas-resume" });
  expect(second.getByTestId("atlas-caption")).toHaveTextContent(segments[0]!.model.beats[1]!.caption);
  press(second, "Hear this step");
  expect(require("@mobile/speak").speak).toHaveBeenCalledWith(segments[0]!.model.beats[1]!.caption);
  second.unmount(); const third = await mount(segments[1]!, { cursorKey: "atlas-resume" });
  expect(third.getByText(segments[1]!.model.beats[0]!.caption)).toBeTruthy();
});

it("uses reduced motion, large text and accessible tap-to-move cards", async () => {
  const segment = segments.find(s => s.model.kind === "atlas_place_sort")!;
  const api = await mount(segment, { large: true });
  expect(api.getByTestId("atlas-reduced")).toBeTruthy(); expect(api.getByTestId("atlas-table")).toBeTruthy(); expect(api.queryByTestId("atlas-svg")).toBeNull();
  const p = segment.model.beats[0]!.state.presentation;
  fireEvent.press(api.getByTestId(`atlas-card-${p.cards[0]!.id}`));
  press(api, p.bins[0]!.label);
  expect(within(api.getByTestId(`atlas-bin-${p.bins[0]!.id}`)).getByTestId(`atlas-card-${p.cards[0]!.id}`)).toBeTruthy();
  expect(api.getByTestId("atlas-caption").props.allowFontScaling).toBe(true);
  expect(StyleSheet.flatten(api.getByTestId("atlas-caption").props.style).fontSize).toBe(20);
});

it("keeps optional interest variants plain until deliberately selected", async () => {
  const segment = JSON.parse(JSON.stringify(segments[0]!)) as AtlasSegment;
  segment.model.variants = [{ variant: "nature", label: "Nature example", beats: segment.model.beats.map(b => ({ ...b, caption: `Nature example: ${b.caption}` })) }];
  const api = await mount(segment, { interestSlug: "nature" });
  expect(api.getByText(segment.model.beats[0]!.caption)).toBeTruthy();
  press(api, "Nature example"); expect(api.getByText(`Nature example: ${segment.model.beats[0]!.caption}`)).toBeTruthy();
});

it("toggles map layers and always provides a text equivalent", async () => {
  const segment = segments.find(s => s.model.kind === "atlas_data_layers")!, state = segment.model.beats[0]!.state;
  const api = render(<Scene kind={segment.model.kind} state={state} large={false} />);
  const layer = api.getByRole("checkbox", { name: state.presentation.layers[0]! });
  expect(layer.props.accessibilityState.checked).toBe(true); fireEvent.press(layer);
  expect(api.getByRole("checkbox", { name: state.presentation.layers[0]! }).props.accessibilityState.checked).toBe(false);
  fireEvent.press(api.getByRole("button", { name: "Text and table equivalent" })); expect(api.getByTestId("atlas-table")).toBeTruthy();
});

it("reveals Atlas hints one at a time and keeps the answer hidden after a wrong choice", async () => {
  const segment = JSON.parse(JSON.stringify(segments[0]!)) as AtlasSegment;
  segment.model.guided.hints = [segment.model.guided.hints[0]!, "A second hint."];
  const api = await mount(segment);
  advance(api, "model");
  press(api, "Show a hint");
  expect(api.getByText(segment.model.guided.hints[0]!)).toBeTruthy();
  expect(api.queryByText(segment.model.guided.hints[1]!)).toBeNull();
  press(api, "Show a hint");
  expect(api.getByTestId("atlas-hint")).toHaveTextContent(segment.model.guided.hints[1]!);
  const wrong = segment.model.guided.correct === 0 ? 1 : 0;
  fireEvent.press(api.getByTestId(`atlas-choice-${wrong}`));
  expect(api.queryByText(segment.model.guided.right)).toBeNull();
  expect(api.getByRole("button", { name: "Continue" }).props.accessibilityState.disabled).toBe(true);
  press(api, "Show me how");
  expect(api.getByTestId("atlas-worked-example")).toHaveTextContent(segment.model.guided.right);
  expect(api.getByRole("button", { name: "Continue" }).props.accessibilityState.disabled).toBe(false);
  press(api, "Skip this one");
  expect(api.getByTestId("atlas-stage-misconception")).toBeTruthy();
});

it.each(segments)("$model.kind emits one event per teaching action", async segment => {
  const send = jest.fn();
  const api = await mount(segment, {}, send);
  const events = (type: string) => send.mock.calls.filter(([name]) => name === type);
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  fireEvent.press(api.getByTestId("atlas-next"));
  expect(events("teaching_beat_viewed")).toHaveLength(2);
  press(api, "Skip to my turn");
  expect(events("teaching_skipped")).toHaveLength(1);
  press(api, "Show a hint");
  fireEvent.press(api.getByTestId(`atlas-choice-${segment.model.guided.correct}`));
  expect(events("teaching_guided_attempt")).toEqual([["teaching_guided_attempt", "teach", { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 1, correct: true, hintIndex: segment.model.guided.hints.length }]]);
  press(api, "Continue"); press(api, "No");
  expect(events("teaching_misconception_answered")).toHaveLength(1);
  press(api, "Show why another way");
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  expect(events("teaching_beat_viewed")).toHaveLength(3);
  advance(api, "reteach");
  fireEvent.press(api.getByTestId("atlas-choice-0"));
  expect(events("teaching_guided_attempt")).toHaveLength(2);
  expect(events("teaching_guided_attempt")[1]![2]).toMatchObject({
    taskId: segment.model.misconception.fresh.id,
    correct: segment.model.misconception.fresh.correct === 0,
  });
});

it("restores a server reteach cursor and reports cursor changes", async () => {
  const onCursorChange = jest.fn();
  const api = await mount(segments[0]!, { initialCursor: { stage: "reteach", beat: 1 }, onCursorChange });
  expect(api.getByTestId("atlas-caption")).toHaveTextContent(segments[0]!.model.misconception.reteach[1]!.caption);
  expect(onCursorChange.mock.calls).toEqual([[{ stage: "reteach", beat: 1 }]]);
  press(api, "Back");
  expect(onCursorChange.mock.calls[1]).toEqual([{ stage: "reteach", beat: 0 }]);
});

it("falls back safely for an invalid server cursor", async () => {
  const api = await mount(segments[0]!, { initialCursor: { stage: "invalid", beat: -20 } });
  expect(api.getByTestId("atlas-caption")).toHaveTextContent(segments[0]!.model.beats[0]!.caption);
});
