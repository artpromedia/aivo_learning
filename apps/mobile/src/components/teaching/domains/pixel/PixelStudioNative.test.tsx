import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generatePixelSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { commandGridModelSchema } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-grid-model.js";
import { GRID_FOCUSES, type GridFocus } from "../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-grid-scenarios.js";
import { PixelStudioNative } from "./PixelStudioNative";
import { pixelTeachingDomain } from "./index";
import { TeachingTelemetryProvider } from "@mobile/components/teaching/TeachingTelemetry";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
jest.mock("@mobile/i18n", () => ({
  useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const messages = jest.requireActual<Record<string, unknown>>("../../../../messages/en.json");
    const web = jest.requireActual<Record<string, unknown>>("@messages/en.json");
    const lookup = (catalog: unknown) => (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], catalog);
    const value = lookup(messages) ?? lookup(web);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  },
}));
async function setup(focus: GridFocus = "follow-cards", cursorKey?: string, interestSlug: string | null = null, events?: jest.Mock) {
  const segment = generatePixelSegment({ kind: "command_grid", focus, scenario: focus === "sequence" ? "two-cards-home" : "parcel-corner", gradeBand: "prek2" }, { segmentId: "native-" + focus })!;
  const model = commandGridModelSchema.parse(segment.model), onDone = jest.fn();
  const studio = <PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={interestSlug} large awaitingNext={false} cursorKey={cursorKey} onDone={onDone} />;
  const view = render(events ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}>{studio}</TeachingTelemetryProvider> : studio);
  await act(async () => {});
  return { view, model, onDone };
}
describe("native pixel command grid", () => {
  it.each(["model", "reteach"] as const)("restores the server %s beat ahead of memory and reports moves", async stage => {
    const { view } = await setup("sequence", "server-wins-" + stage);
    fireEvent.press(view.getByTestId("teaching-skip"));
    view.unmount();
    const segment = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "native-sequence" })!;
    const model = commandGridModelSchema.parse(segment.model), onCursorChange = jest.fn(), events = jest.fn();
    const resumed = render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug="space" large awaitingNext={false} cursorKey={"server-wins-" + stage} initialCursor={{ stage, beat: 1, variant: "plain" }} onCursorChange={onCursorChange} onDone={jest.fn()} /></TeachingTelemetryProvider>);
    await act(async () => {});
    expect(resumed.getByTestId("teaching-studio-" + stage)).toBeTruthy();
    expect(resumed.getByText((stage === "model" ? model.beats : model.misconception.reteach)[1]!.caption)).toBeTruthy();
    expect(onCursorChange).not.toHaveBeenCalled();
    expect(events.mock.calls.filter(call => call[0] === "teaching_beat_viewed")).toEqual([
      ["teaching_beat_viewed", "teach", { segmentId: "native-sequence", beat: 1, beatId: (stage === "model" ? model.beats : model.misconception.reteach)[1]!.id, stage }],
    ]);
    fireEvent.press(resumed.getByText("Back"));
    expect(onCursorChange).toHaveBeenCalledTimes(1);
    expect(onCursorChange).toHaveBeenLastCalledWith({ stage, beat: 0, variant: "plain" });
  });
  it.each([
    { stage: "invalid", beat: 99, expected: 0 },
    { stage: "model", beat: -3, expected: 0 },
    { stage: "model", beat: NaN, expected: 0 },
    { stage: "model", beat: 999, expected: -1 },
  ])("validates a server cursor $stage/$beat", async ({ stage, beat, expected }) => {
    const segment = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "invalid-cursor" })!;
    const model = commandGridModelSchema.parse(segment.model);
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} initialCursor={{ stage, beat }} onDone={jest.fn()} />);
    await act(async () => {});
    expect(view.getByText(model.beats[expected < 0 ? model.beats.length - 1 : expected]!.caption)).toBeTruthy();
  });
  it("emits one unscored telemetry event per learner action", async () => {
    const events = jest.fn();
    const { view, model } = await setup("sequence", undefined, null, events);
    const click = (id: string) => fireEvent.press(view.getByTestId(id));
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: "native-sequence", beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    click("teaching-next");
    expect(payloads("teaching_beat_viewed")).toHaveLength(2);
    click("teaching-skip");
    expect(payloads("teaching_skipped")).toEqual([{ segmentId: "native-sequence", stage: "model" }]);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    click("teaching-choice-" + model.guided.correct);
    expect(payloads("teaching_guided_attempt")).toEqual([
      { segmentId: "native-sequence", taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
      { segmentId: "native-sequence", taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
    ]);
    click("teaching-guided-next");
    click("teaching-claim-yes"); click("teaching-claim-no");
    expect(payloads("teaching_misconception_answered")).toEqual([
      { segmentId: "native-sequence", claimId: model.misconception.id, correct: model.misconception.claimHolds },
      { segmentId: "native-sequence", claimId: model.misconception.id, correct: !model.misconception.claimHolds },
    ]);
    click("teaching-reteach");
    expect(payloads("teaching_reteach_viewed")).toEqual([{ segmentId: "native-sequence" }]);
    click("teaching-next"); click("teaching-your-turn");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: "native-sequence", taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
  });
  it.each(GRID_FOCUSES)("%s renders and completes a guided, claim, reteach and fresh cycle without scoring", async focus => {
    expect(pixelTeachingDomain.kinds).toEqual(["command_grid", "block_events", "text_trace", "debug_test", "data_structure", "algorithm_trace", "module_contract", "ui_event_flow", "data_query", "network_path", "access_control", "model_eval", "change_review", "device_bench"]);
    const { view, model, onDone } = await setup(focus);
    const press = (id: string) => fireEvent.press(view.getByTestId(id));
    expect(view.getByTestId("pixel-state")).toBeTruthy();
    expect(view.getByTestId("pixel-robot")).toBeTruthy();
    expect(view.getByTestId("pixel-robot").props.accessibilityLabel).toContain(model.beats[0]!.state.derived.square);
    expect(view.getByText(model.beats[0]!.state.derived.square)).toBeTruthy();
    expect(view.getByTestId("pixel-trace")).toBeTruthy();
    expect(view.getByTestId("teaching-play")).toBeDisabled();
    expect(view.queryByTestId("teaching-choice-0")).toBeNull();
    press("teaching-next"); press("teaching-skip");
    expect(view.getByTestId("teaching-guided-next")).toBeDisabled();
    press("teaching-choice-" + (model.guided.correct + 1) % 3);
    expect(view.getByTestId("teaching-hint")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    press("teaching-choice-" + model.guided.correct);
    expect(view.getByTestId("teaching-guided-right")).toBeTruthy();
    press("teaching-guided-next");
    expect(view.getByTestId("teaching-reteach")).toBeDisabled();
    press("teaching-claim-yes"); expect(view.getByText(model.misconception.feedbackYes)).toBeTruthy();
    press("teaching-claim-no"); expect(view.getByText(model.misconception.feedbackNo)).toBeTruthy();
    press("teaching-reteach"); press("teaching-next"); press("teaching-your-turn");
    press("teaching-choice-" + model.misconception.fresh.correct);
    press("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    press("teaching-done"); press("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
    expect(view.queryByText(/mastery|score:\s*\d|points earned/i)).toBeNull();
  });
  it("offers static steps, a plain version and in-session cursor resume", async () => {
    const { view, model } = await setup("sequence", "native-resume", "space");
    fireEvent.press(view.getByTestId("teaching-use-plain"));
    expect(view.getByText(model.beats[0]!.caption)).toBeTruthy();
    fireEvent.press(view.getByTestId("teaching-next"));
    fireEvent.press(view.getByTestId("teaching-all"));
    expect(view.getByTestId("teaching-static")).toBeTruthy();
    expect(view.getAllByTestId("pixel-state")).toHaveLength(model.beats.length + 2);
    view.unmount();
    const resumed = await setup("sequence", "native-resume");
    expect(resumed.view.getByText(model.beats[1]!.caption)).toBeTruthy();
  });
  it("resets the player for another lesson segment", async () => {
    const { view, onDone } = await setup();
    fireEvent.press(view.getByTestId("teaching-skip"));
    const segment = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "another-native-segment" })!;
    view.rerender(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large={false} awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    expect(view.getByTestId("teaching-studio-model")).toBeTruthy();
    expect(view.queryByTestId("teaching-choice-0")).toBeNull();
  });
  it("does not offer or apply a client override to a server realization", async () => {
    const { view, model, onDone } = await setup("sequence", "native-server-picture", "space");
    expect(view.getByTestId("teaching-use-plain")).toBeTruthy();
    const base = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "native-sequence" })!;
    const segment = { ...base, realization: { variant: "plain" } };
    view.rerender(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug="space" large awaitingNext={false} onDone={onDone} />);
    await act(async () => {});
    expect(view.queryByTestId("teaching-use-plain")).toBeNull();
    expect(view.getByText(model.beats[0]!.caption)).toBeTruthy();
  });
});
