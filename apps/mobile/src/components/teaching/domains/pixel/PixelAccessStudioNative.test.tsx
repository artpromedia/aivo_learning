import * as React from "react";
import { AccessibilityInfo, Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generateAccessControlModel, accessControlModelSchema, ACCESS_FOCUSES, type TeachingSegment } from "@aivo/lesson-shell/client";
import { PixelStudioNative } from "./PixelStudioNative";
import { PixelAccessStateView } from "./PixelAccessStateView";
import { pixelTeachingDomain } from "./index";
import { TeachingTelemetryProvider } from "@mobile/components/teaching/TeachingTelemetry";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
jest.mock("@mobile/i18n", () => ({
  useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const messages = require("../../../../messages/en.json"), web = require("@messages/en.json");
    const lookup = (catalog: unknown) => (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], catalog);
    const value = lookup(messages) ?? lookup(web);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  },
}));
describe("native pixel access studio", () => {
  it.each(ACCESS_FOCUSES)("%s renders a defensive board and derived facts and an unscored telemetry cycle", async focus => {
    const model = accessControlModelSchema.parse(generateAccessControlModel({ kind: "access_control", focus, scenario: "lab-sandbox", gradeBand: "68" }, "access-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "access-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = jest.fn(), events = jest.fn();
    expect(pixelTeachingDomain.kinds).toContain("access_control");
    const view = render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>);
    await act(async () => {});
    const click = (id: string) => fireEvent.press(view.getByTestId(id));
    const text = (id: string) => view.getByTestId(id).props.children;
    expect(view.getByTestId("pixel-access-board")).toBeTruthy();
    expect(text("pixel-access-sandbox")).toContain("Synthetic sandbox only");
    expect(view.queryByTestId("pixel-access-code")).toBeNull();
    click("pixel-access-code-toggle"); expect(view.getByTestId("pixel-access-code")).toBeTruthy();
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-access-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-access-result")).toBe(model.beats[i]!.state.derived.snapshot.result ?? "");
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(view.getByTestId("pixel-access-facts").findAllByType(Text)).toHaveLength(final.facts.length + 1);
    click("teaching-skip");
    expect(text("pixel-access-result")).toBe("");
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
    expect(text("pixel-access-result")).toBe(model.misconception.reteach[0]!.state.derived.snapshot.result);
    click("teaching-next");
    expect(text("pixel-access-result")).toBe(model.misconception.reteach[1]!.state.derived.snapshot.result);
    click("teaching-your-turn");
    expect(text("pixel-access-result")).toBe("");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: segment.segmentId, taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
    click("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("works without a telemetry provider", async () => {
    const model = generateAccessControlModel({ kind: "access_control", focus: "pretend-signin", scenario: "lab-sandbox", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(view.getByTestId("teaching-skip"));
    fireEvent.press(view.getByTestId("teaching-choice-" + model.guided.correct));
    expect(view.getByTestId("teaching-guided-right")).toBeTruthy();
  });
  it("renders empty and rejected sandbox states without inventing facts", () => {
    const state = { access: "sandbox" as const, program: { synthetic: true as const, caseId: "empty", action: {} }, derived: { snapshot: { result: null as string | null, facts: [] }, trace: [] } };
    const view = render(<PixelAccessStateView state={state} large />);
    expect(view.getByTestId("pixel-access-result").props.children).toBe("");
    expect(view.getByTestId("pixel-access-facts").findAllByType(Text)).toHaveLength(1);
    state.derived.snapshot.result = "demo: reject count type";
    view.rerender(<PixelAccessStateView state={state} large />);
    expect(view.getByTestId("pixel-access-result").props.children).toBe("demo: reject count type");
  });
});
