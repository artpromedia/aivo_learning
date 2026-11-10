import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generateDataQueryModel, dataQueryModelSchema, QUERY_FOCUSES, type TeachingSegment } from "@aivo/lesson-shell/client";
import { PixelStudioNative } from "./PixelStudioNative";
import { PixelQueryStateView } from "./PixelQueryStateView";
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
describe("native pixel query studio", () => {
  it.each(QUERY_FOCUSES)("%s renders tables, queries, chart counts and an unscored telemetry cycle", async focus => {
    const model = dataQueryModelSchema.parse(generateDataQueryModel({ kind: "data_query", focus, scenario: "garden-table", gradeBand: "68" }, "query-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "query-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = jest.fn(), events = jest.fn();
    expect(pixelTeachingDomain.kinds).toContain("data_query");
    const view = render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>);
    await act(async () => {});
    const click = (id: string) => fireEvent.press(view.getByTestId(id));
    const text = (id: string) => view.getByTestId(id).props.children;
    expect(view.getByTestId("pixel-query-table")).toBeTruthy();
    expect(view.queryByTestId("pixel-query-code")).toBeNull();
    click("pixel-query-code-toggle"); expect(view.getByTestId("pixel-query-code")).toBeTruthy();
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-query-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    expect(view.queryByTestId("pixel-query-bar-0")).toBeNull();
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-query-result")).toBe(model.beats[i]!.state.derived.snapshot.result);
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    model.beats.at(-1)!.state.derived.snapshot.chart.forEach((r, i) => expect(view.getByTestId("pixel-query-bar-" + i)).toBeTruthy());
    click("teaching-skip");
    expect(text("pixel-query-result")).toBe("");
    expect(payloads("teaching_skipped")).toEqual([{ segmentId: segment.segmentId, stage: "model" }]);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    click("teaching-choice-" + model.guided.correct);
    expect(payloads("teaching_guided_attempt")).toEqual([
      { segmentId: segment.segmentId, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
      { segmentId: segment.segmentId, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
    ]);
    click("teaching-guided-next"); click("teaching-claim-yes"); click("teaching-claim-no");
    expect(payloads("teaching_misconception_answered")).toEqual([
      { segmentId: segment.segmentId, claimId: model.misconception.id, correct: model.misconception.claimHolds },
      { segmentId: segment.segmentId, claimId: model.misconception.id, correct: !model.misconception.claimHolds },
    ]);
    click("teaching-reteach");
    expect(payloads("teaching_reteach_viewed")).toEqual([{ segmentId: segment.segmentId }]);
    expect(text("pixel-query-result")).toBe(model.misconception.reteach[0]!.state.derived.snapshot.result);
    click("teaching-next");
    expect(text("pixel-query-result")).toBe(model.misconception.reteach[1]!.state.derived.snapshot.result);
    click("teaching-your-turn");
    expect(text("pixel-query-result")).toBe("");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: segment.segmentId, taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
    click("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("works without a telemetry provider", async () => {
    const model = generateDataQueryModel({ kind: "data_query", focus: "clean-table", scenario: "garden-table", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(view.getByTestId("teaching-skip"));
    fireEvent.press(view.getByTestId("teaching-choice-" + model.guided.correct));
    expect(view.getByTestId("teaching-guided-right")).toBeTruthy();
  });
  it("renders an empty computed table without inventing chart bars", async () => {
    const state = { query: "table" as const, program: { provenance: { source: "empty", version: 1, synthetic: true } }, derived: { code: [], snapshot: { rows: [], groups: [], chart: [], issues: [], result: "∅" }, trace: [] } };
    const view = render(<PixelQueryStateView state={state} large />);
    expect(view.getByTestId("pixel-query-result").props.children).toBe("∅");
  });
});
