// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateDeviceBenchModel, deviceBenchModelSchema, DEVICE_FOCUSES, type TeachingSegment, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import { PixelStudio } from "./PixelStudio";
import { PixelDeviceStateView } from "./PixelDeviceStateView";
import { pixelTeachingDomain } from "./index";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../../../messages/en.json")).default;
  return { useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const value = (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  } };
});
const tutor: TutorShellIdentity = { slug: "pixel", name: "Pixel", emoji: "", subject: "coding", color: "", tint: "", border: "", promise: "", shell: "" };
let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector<HTMLElement>('[data-testid="' + id + '"]');
const click = (id: string) => { expect(q(id), id).not.toBeNull(); act(() => q(id)!.click()); };
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
describe("pixel device studio", () => {
  it.each(DEVICE_FOCUSES)("%s renders a simulated device bench and derived facts and an unscored telemetry cycle", focus => {
    const model = deviceBenchModelSchema.parse(generateDeviceBenchModel({ kind: "device_bench", focus, scenario: "lab-device", gradeBand: "68" }, "device-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "device-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = vi.fn(), events = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("device_bench");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudio segment={segment} tutor={tutor} interestSlug={null} largeText reducedMotion awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>));
    const text = (id: string) => q(id)!.textContent;
    expect(q("pixel-device-board")).not.toBeNull();
    expect(text("pixel-device-action")).toBe(JSON.stringify(model.beats[0]!.state.program, null, 2));
    expect(text("pixel-device-sandbox")).toContain("Simulated device bench");
    expect(q("pixel-device-code")!.hasAttribute("open")).toBe(false);
    click("pixel-device-code-toggle"); expect(q("pixel-device-code")!.hasAttribute("open")).toBe(true);
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-device-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-device-result")).toBe(model.beats[i]!.state.derived.snapshot.result ?? "");
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    const final = model.beats.at(-1)!.state.derived.snapshot;
    const origin = model.beats[0]!.state.program.origin;
    const extent = Math.max(4, Math.abs(origin.x), Math.abs(origin.y), ...final.ticks.flatMap(t => [Math.abs(t.x), Math.abs(t.y)])) + 2;
    final.ticks.forEach((t, i) => {
      const marker = q("pixel-device-marker-" + i)!;
      expect(marker.getAttribute("cx")).toBe(String(t.x));
      expect(marker.getAttribute("cy")).toBe(String(-t.y));
    });
    expect(q("pixel-device-checks")!.querySelectorAll("tbody tr")).toHaveLength(final.ticks.length);
    expect(q("pixel-device-facts")!.querySelectorAll("p")).toHaveLength(final.facts.length);
    expect(host.querySelectorAll("input, textarea")).toHaveLength(0);
    click("teaching-skip");
    expect(text("pixel-device-result")).toBe("");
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
    expect(text("pixel-device-result")).toBe(model.misconception.reteach[0]!.state.derived.snapshot.result);
    click("teaching-next");
    expect(text("pixel-device-result")).toBe(model.misconception.reteach[1]!.state.derived.snapshot.result);
    click("teaching-your-turn");
    expect(text("pixel-device-result")).toBe("");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: segment.segmentId, taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
    click("teaching-guided-next"); expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done"); expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("works without a telemetry provider", () => {
    const model = generateDeviceBenchModel({ kind: "device_bench", focus: "sensor-control", scenario: "lab-device", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={tutor} interestSlug={null} largeText reducedMotion awaitingNext={false} onDone={vi.fn()} />));
    click("teaching-skip"); click("teaching-choice-" + model.guided.correct);
    expect(q("teaching-guided-right")).not.toBeNull();
  });
  it("renders empty and missing-evidence project states without inventing facts", () => {
    const state = { device: "simulated" as const, program: { simulated: true as const, caseId: "empty", origin: { x: 0, y: 0 }, frame: { axis: "x", sign: 1 }, samples: [] }, derived: { snapshot: { result: null as string | null, facts: [] }, trace: [] } };
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelDeviceStateView state={state} />));
    expect(q("pixel-device-result")!.textContent).toBe("");
    expect(q("pixel-device-facts")!.querySelectorAll("p")).toHaveLength(0);
    state.derived.snapshot.result = "empty: simulated run unavailable";
    act(() => root!.render(<PixelDeviceStateView state={state} />));
    expect(q("pixel-device-result")!.textContent).toBe("empty: simulated run unavailable");
  });
});
