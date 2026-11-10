import * as React from "react";
import { AccessibilityInfo, Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { generateNetworkPathModel, networkPathModelSchema, NETWORK_FOCUSES, type TeachingSegment } from "@aivo/lesson-shell/client";
import { PixelStudioNative } from "./PixelStudioNative";
import { PixelNetworkStateView } from "./PixelNetworkStateView";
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
describe("native pixel network studio", () => {
  it.each(NETWORK_FOCUSES)("%s renders components, links, packets and an unscored telemetry cycle", async focus => {
    const model = networkPathModelSchema.parse(generateNetworkPathModel({ kind: "network_path", focus, scenario: "lab-simulation", gradeBand: "68" }, "network-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "network-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = jest.fn(), events = jest.fn();
    expect(pixelTeachingDomain.kinds).toContain("network_path");
    const view = render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>);
    await act(async () => {});
    const click = (id: string) => fireEvent.press(view.getByTestId(id));
    const text = (id: string) => view.getByTestId(id).props.children;
    expect(view.getByTestId("pixel-network-components")).toBeTruthy();
    expect(text("pixel-network-simulation")).toContain("Simulation only");
    expect(view.queryByTestId("pixel-network-code")).toBeNull();
    click("pixel-network-code-toggle"); expect(view.getByTestId("pixel-network-code")).toBeTruthy();
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-network-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-network-result")).toBe(model.beats[i]!.state.derived.snapshot.result ?? "");
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(view.getByTestId("pixel-network-path").findAllByType(Text).at(-1)!.props.children).toBe(final.path.join(" → "));
    expect(text("pixel-network-ticks")).toBe(final.ticks ?? "");
    expect(text("pixel-network-missing")).toBe(final.missing.join(", "));
    expect(view.getByTestId("pixel-network-packets").findAllByType(Text)).toHaveLength(final.packets.length + 1);
    click("teaching-skip");
    expect(text("pixel-network-result")).toBe("");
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
    expect(text("pixel-network-result")).toBe(model.misconception.reteach[0]!.state.derived.snapshot.result);
    click("teaching-next");
    expect(text("pixel-network-result")).toBe(model.misconception.reteach[1]!.state.derived.snapshot.result);
    click("teaching-your-turn");
    expect(text("pixel-network-result")).toBe("");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: segment.segmentId, taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
    click("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("works without a telemetry provider", async () => {
    const model = generateNetworkPathModel({ kind: "network_path", focus: "part-jobs", scenario: "lab-simulation", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    const view = render(<PixelStudioNative segment={segment} tutorName="Pixel" tutorColor="" interestSlug={null} large awaitingNext={false} onDone={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(view.getByTestId("teaching-skip"));
    fireEvent.press(view.getByTestId("teaching-choice-" + model.guided.correct));
    expect(view.getByTestId("teaching-guided-right")).toBeTruthy();
  });
  it("renders empty and unreachable simulation states without inventing paths or packets", () => {
    const state = { network: "simulation" as const, program: { simulation: true as const, nodes: [], links: [], action: {} }, derived: { snapshot: { path: [], packets: [], missing: [], ticks: null, result: "∅" as string | null }, trace: [] } };
    const view = render(<PixelNetworkStateView state={state} large />);
    expect(view.getByTestId("pixel-network-result").props.children).toBe("∅");
    state.derived.snapshot.result = "unreachable a → b";
    view.rerender(<PixelNetworkStateView state={state} large />);
    expect(view.getByTestId("pixel-network-result").props.children).toBe("unreachable a → b");
    expect(view.getByTestId("pixel-network-ticks").props.children).toBe("");
  });
});
