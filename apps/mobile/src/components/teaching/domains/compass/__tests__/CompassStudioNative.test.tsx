import * as React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { TeachingSegment } from "@aivo/lesson-shell/client";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import { getTeachingStudioForKind } from "../../registry";
import { CompassStudioNative } from "../CompassStudioNative";
import type { CompassDisplayModel, TimelineState } from "../CompassStateView";
import fixtures from "./fixtures.json";

jest.setTimeout(30000);
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/i18n", () => ({ useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
  const { mergeCatalogOverlay } = require("@mobile/i18n-resolve");
  const messages = mergeCatalogOverlay(require("@messages/en.json"), require("@mobile/messages/en.json"));
  const value = [...ns.split("."), ...key.split(".")].reduce((item, part) => item?.[part], messages);
  if (typeof value !== "string") throw new Error(`Missing message: ${ns}.${key}`);
  return require("@mobile/i18n-format").formatMessage(value, "en", values);
} }));
beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  jest.spyOn(AccessibilityInfo, "addEventListener").mockReturnValue({ remove: jest.fn() } as never);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
async function mount(segment = fixtures[0] as unknown as TeachingSegment, extras: Partial<TeachingStudioNativeProps> = {}, events?: jest.Mock) {
  const props: TeachingStudioNativeProps = { segment, tutorName: "Compass", tutorColor: "#7c3aed", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...extras };
  const studio = <CompassStudioNative {...props} />;
  const api = render(events ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}>{studio}</TeachingTelemetryProvider> : studio);
  await act(async () => {});
  return { ...api, props };
}
type Api = Awaited<ReturnType<typeof mount>>;
function press(api: Api, id: string) { fireEvent.press(api.getByTestId(id)); }
function finishPlayer(api: Api) { let count = 0; while (api.queryByTestId("teaching-next") && count++ < 12) press(api, "teaching-next"); expect(count).toBeLessThan(12); press(api, "teaching-your-turn"); }

for (const fixture of fixtures) it(`${fixture.model.kind}: renders, supports wrong/right picks, recovery, fresh practice and apply`, async () => {
  const segment = fixture as unknown as TeachingSegment, model = fixture.model as unknown as CompassDisplayModel, events = jest.fn();
  const api = await mount(segment, {}, events);
  expect(getTeachingStudioForKind(model.kind)).toBe(CompassStudioNative);
  expect(api.getByTestId("compass-workspace")).toBeTruthy();
  expect(api.getByTestId("teaching-caption").props.accessibilityLiveRegion).toBe("polite");
  expect(api.getByTestId("teaching-caption")).toHaveTextContent(model.beats[0]!.caption);
  press(api, "teaching-skip");
  expect(api.queryByTestId("compass-feedback")).toBeNull();
  expect(api.queryByTestId("compass-facts")).toBeNull();
  for (let i = 0; i < 3; i++) {
    const choice = api.getByTestId(`teaching-choice-${i}`);
    expect(choice.props.accessibilityRole).toBe("radio");
    expect(choice.props.accessibilityState).toEqual({ checked: false, selected: false, disabled: false });
    expect(choice.props.accessibilityLabel).toBe(model.guided.choices[i]!.label);
    expect(StyleSheet.flatten(choice.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(choice.props.accessibilityHint).toBeUndefined();
  }
  const wrong = (model.guided.correct + 1) % 3;
  press(api, `teaching-choice-${wrong}`);
  expect(api.getByText(model.guided.choices[wrong]!.feedback!)).toBeTruthy();
  expect(api.getByText(model.guided.hints[0]!)).toBeTruthy();
  expect(api.getByTestId("teaching-guided-next")).toBeDisabled();
  press(api, `teaching-choice-${model.guided.correct}`);
  expect(api.getByTestId("compass-feedback")).toHaveTextContent(model.guided.right);
  press(api, "teaching-guided-next");
  expect(api.getByText(model.misconception.prompt)).toBeTruthy();
  press(api, "teaching-claim-1"); expect(api.getByText(model.misconception.feedbackNo)).toBeTruthy();
  press(api, "teaching-reteach"); finishPlayer(api);
  expect(api.getByText(model.misconception.fresh.prompt)).toBeTruthy();
  expect(api.queryByTestId("compass-feedback")).toBeNull();
  expect(api.queryByTestId("compass-facts")).toBeNull();
  press(api, `teaching-choice-${model.misconception.fresh.correct}`); press(api, "teaching-guided-next");
  expect(api.getByText(model.apply.prompt)).toBeTruthy();
  press(api, "compass-apply-0"); fireEvent.changeText(api.getByLabelText("My reflection (optional; stays while this screen is open)"), "My own plan");
  press(api, "compass-apply-next"); press(api, "teaching-done"); press(api, "teaching-done");
  expect(api.props.onDone).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(api.toJSON())).not.toMatch(/\b(score|mastery|points|xp)\b/i);
  expect(events.mock.calls.filter(([type]) => type === "teaching_skipped")).toHaveLength(1);
  expect(events.mock.calls.filter(([type]) => type === "teaching_misconception_answered")).toHaveLength(1);
  expect(events.mock.calls.filter(([type]) => type === "teaching_reteach_viewed")).toHaveLength(1);
  expect(events.mock.calls.filter(([type]) => type === "teaching_guided_attempt").map(([, , data]) => [data.pickedCount, data.correct, data.hintIndex])).toEqual([[1, false, 1], [2, true, 1], [1, true, 0]]);
  expect(events.mock.calls.filter(([type]) => type === "teaching_beat_viewed")).toHaveLength(1 + model.misconception.reteach.length);
});
it("shows all worked/reteach beats statically and supports back, replay and speech", async () => {
  const events = jest.fn(), api = await mount(undefined, {}, events), model = fixtures[0]!.model;
  press(api, "compass-all");
  expect(api.getAllByTestId("compass-workspace")).toHaveLength(model.beats.length + model.misconception.reteach.length);
  for (const beat of [...model.beats, ...model.misconception.reteach]) expect(api.getAllByText(beat.caption).length).toBeGreaterThan(0);
  expect(events.mock.calls.filter(([type]) => type === "teaching_beat_viewed")).toHaveLength(model.beats.length + model.misconception.reteach.length);
  press(api, "compass-back-player"); press(api, "teaching-next"); press(api, "compass-back"); press(api, "teaching-next"); press(api, "compass-replay");
  expect(api.getByTestId("teaching-caption")).toHaveTextContent(model.beats[0]!.caption);
  press(api, "compass-hear"); expect(require("@mobile/speak").speak).toHaveBeenCalledWith(model.beats[0]!.caption);
});
it("honors reduced motion changes, removes its listener and keeps the player manual", async () => {
  let change: (enabled: boolean) => void = () => undefined;
  const remove = jest.fn();
  (AccessibilityInfo.addEventListener as jest.Mock).mockImplementation((event, listener) => { expect(event).toBe("reduceMotionChanged"); change = listener; return { remove }; });
  const api = await mount();
  expect(api.getByTestId("compass-motion-reduced")).toBeTruthy();
  jest.useFakeTimers(); act(() => jest.advanceTimersByTime(30000));
  expect(api.getByTestId("teaching-caption")).toHaveTextContent(fixtures[0]!.model.beats[0]!.caption);
  act(() => change(false)); expect(api.getByTestId("compass-motion-manual")).toBeTruthy();
  act(() => change(true)); expect(api.getByTestId("compass-motion-reduced")).toBeTruthy();
  api.unmount(); expect(remove).toHaveBeenCalledTimes(1);
});
it("falls back safely when the reduced-motion query fails", async () => {
  (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockRejectedValue(new Error("unavailable"));
  const api = await mount(); expect(api.getByTestId("compass-motion-reduced")).toBeTruthy();
});
it("restores the server cursor without emitting on mount, then emits exactly once per move", async () => {
  const onCursorChange = jest.fn(), api = await mount(undefined, { initialCursor: { stage: "model", beat: 1 }, onCursorChange });
  expect(api.getByTestId("teaching-caption")).toHaveTextContent(fixtures[0]!.model.beats[1]!.caption);
  expect(onCursorChange).not.toHaveBeenCalled();
  press(api, "teaching-next"); press(api, "compass-back"); press(api, "compass-replay");
  expect(onCursorChange.mock.calls.map(([cursor]) => cursor)).toEqual([{ stage: "model", beat: 2, variant: "plain" }, { stage: "model", beat: 1, variant: "plain" }, { stage: "model", beat: 0, variant: "plain" }]);
});
it("prefers a valid local cursor, scopes it to its segment, and uses the latest callback", async () => {
  const first = await mount(undefined, { cursorKey: "native-compass-local" }); press(first, "teaching-next"); first.unmount();
  const onCursorChange = jest.fn(), second = await mount(undefined, { cursorKey: "native-compass-local", initialCursor: { stage: "guided", beat: 0 }, onCursorChange });
  expect(second.getByTestId("teaching-caption")).toHaveTextContent(fixtures[0]!.model.beats[1]!.caption);
  const latest = jest.fn(); second.rerender(<CompassStudioNative {...second.props} onCursorChange={latest} />); press(second, "teaching-next");
  expect(latest).toHaveBeenCalledTimes(1); expect(onCursorChange).not.toHaveBeenCalled(); second.unmount();
  const third = await mount(fixtures[1] as unknown as TeachingSegment, { cursorKey: "native-compass-local" });
  expect(third.getByTestId("teaching-caption")).toHaveTextContent(fixtures[1]!.model.beats[0]!.caption);
});
it.each([{ stage: "unknown", beat: 0 }, { stage: "model", beat: -1 }, { stage: "model", beat: 999 }, { stage: "reteach", beat: Infinity }, { stage: "model", beat: NaN }, { stage: "model", beat: 0.5 }, { stage: "guided", beat: 1 }])("ignores invalid cursor %j", async initialCursor => {
  const api = await mount(undefined, { initialCursor });
  expect(api.getByTestId("teaching-caption")).toHaveTextContent(fixtures[0]!.model.beats[0]!.caption);
});
it("restores a reteach cursor and a guided cursor without revealing answers", async () => {
  const reteach = await mount(undefined, { initialCursor: { stage: "reteach", beat: 1 } });
  expect(reteach.getByTestId("teaching-caption")).toHaveTextContent(fixtures[0]!.model.misconception.reteach[1]!.caption);
  reteach.unmount(); const guided = await mount(undefined, { initialCursor: { stage: "guided", beat: 0 } });
  expect(guided.queryByTestId("compass-facts")).toBeNull(); expect(guided.queryByTestId("compass-feedback")).toBeNull();
});
it("offers themes/plain and a localized adult transition label", async () => {
  const segment = JSON.parse(JSON.stringify(fixtures[0])) as TeachingSegment, onCursorChange = jest.fn();
  Object.assign(segment, { adultTransition: true });
  (segment.model as unknown as CompassDisplayModel).themes = [{ variant: "plain", label: "Plain", nouns: {} }, { variant: "garden", label: "Garden", nouns: { book: "journal" } }];
  const api = await mount(segment, { interestSlug: "garden", onCursorChange });
  expect(api.getByTestId("compass-adult")).toHaveTextContent("Adult transition");
  expect(api.getAllByText(/journal/).length).toBeGreaterThan(0);
  press(api, "compass-theme-0"); expect(api.getAllByText(/book/).length).toBeGreaterThan(0);
  expect(onCursorChange).toHaveBeenCalledWith({ stage: "model", beat: 0, variant: "plain" });
});
it("sends no requests without a telemetry provider", async () => {
  const fetch = jest.spyOn(global, "fetch").mockResolvedValue({} as Response);
  const api = await mount(); press(api, "teaching-skip"); press(api, "teaching-choice-0");
  expect(fetch).not.toHaveBeenCalled();
});

it.each([[0, "Time left: 0 minutes"], [1, "Time left: 1 minute"], [2, "Time left: 2 minutes"], [-1, "Late by: 1 minute"], [-3, "Late by: 3 minutes"]])("formats timeline buffer %s without signed learner copy", async (buffer, expected) => {
  const segment = JSON.parse(JSON.stringify(fixtures[1])) as TeachingSegment;
  const state = (segment.model as unknown as CompassDisplayModel).beats[0]!.state as TimelineState;
  state.derived.bufferMinutes = buffer as number;
  const api = await mount(segment);
  expect(api.getByText(expected as string)).toBeTruthy();
  expect(api.queryByText(/negative means late/)).toBeNull();
});
it("does not invent whole-plan summaries omitted from an incomplete beat", async () => {
  const segment = JSON.parse(JSON.stringify(fixtures[1])) as TeachingSegment;
  const state = (segment.model as unknown as CompassDisplayModel).beats[0]!.state as TimelineState;
  delete state.derived.finishText; delete state.derived.latestStartText; delete state.derived.bufferMinutes;
  const api = await mount(segment);
  expect(api.queryByText(/Finish:/)).toBeNull(); expect(api.queryByText(/Latest start:/)).toBeNull();
  expect(JSON.stringify(api.toJSON())).not.toContain("undefined");
  press(api, "teaching-next");
  expect(api.getByText(/Finish:/)).toBeTruthy(); expect(api.getByText(/Latest start:/)).toBeTruthy();
});
