// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateNetworkPathModel, networkPathModelSchema, NETWORK_FOCUSES, type TeachingSegment, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import { PixelStudio } from "./PixelStudio";
import { PixelNetworkStateView } from "./PixelNetworkStateView";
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
describe("pixel network studio", () => {
  it.each(NETWORK_FOCUSES)("%s renders components, links, packets and an unscored telemetry cycle", focus => {
    const model = networkPathModelSchema.parse(generateNetworkPathModel({ kind: "network_path", focus, scenario: "lab-simulation", gradeBand: "68" }, "network-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "network-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = vi.fn(), events = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("network_path");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudio segment={segment} tutor={tutor} interestSlug={null} largeText reducedMotion awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>));
    const text = (id: string) => q(id)!.textContent;
    expect(q("pixel-network-components")).not.toBeNull();
    expect(text("pixel-network-simulation")).toContain("Simulation only");
    expect(q("pixel-network-code")!.hasAttribute("open")).toBe(false);
    click("pixel-network-code-toggle"); expect(q("pixel-network-code")!.hasAttribute("open")).toBe(true);
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-network-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-network-result")).toBe(model.beats[i]!.state.derived.snapshot.result ?? "");
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(q("pixel-network-path")!.textContent).toContain(final.path.join(" → "));
    expect(q("pixel-network-packets")!.querySelectorAll("p")).toHaveLength(final.packets.length);
    expect(text("pixel-network-missing")).toBe(final.missing.join(", "));
    expect(q("pixel-network-ticks")!.textContent).toBe(final.ticks === null ? "" : String(final.ticks));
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
  it("works without a telemetry provider", () => {
    const model = generateNetworkPathModel({ kind: "network_path", focus: "part-jobs", scenario: "lab-simulation", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={tutor} interestSlug={null} largeText reducedMotion awaitingNext={false} onDone={vi.fn()} />));
    click("teaching-skip"); click("teaching-choice-" + model.guided.correct);
    expect(q("teaching-guided-right")).not.toBeNull();
  });
  it("renders empty and unreachable simulation states without inventing paths or packets", () => {
    const state = { network: "simulation" as const, program: { simulation: true as const, nodes: [], links: [], action: {} }, derived: { snapshot: { path: [], packets: [], missing: [], ticks: null, result: "∅" as string | null }, trace: [] } };
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelNetworkStateView state={state} />));
    expect(q("pixel-network-result")!.textContent).toBe("∅");
    expect(q("pixel-network-packets")!.querySelectorAll("p")).toHaveLength(0);
    state.derived.snapshot.result = "unreachable a → b";
    act(() => root!.render(<PixelNetworkStateView state={state} />));
    expect(q("pixel-network-result")!.textContent).toBe("unreachable a → b");
    expect(q("pixel-network-ticks")!.textContent).toBe("");
  });
});
