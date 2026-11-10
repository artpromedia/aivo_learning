// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateAccessControlModel, accessControlModelSchema, ACCESS_FOCUSES, type TeachingSegment, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import { PixelStudio } from "./PixelStudio";
import { PixelAccessStateView } from "./PixelAccessStateView";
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
describe("pixel access studio", () => {
  it.each(ACCESS_FOCUSES)("%s renders a defensive board and derived facts and an unscored telemetry cycle", focus => {
    const model = accessControlModelSchema.parse(generateAccessControlModel({ kind: "access_control", focus, scenario: "lab-sandbox", gradeBand: "68" }, "access-" + focus));
    const segment = { version: "teaching-segment/v1", segmentId: "access-" + focus, domain: "coding", model } as unknown as TeachingSegment;
    const onDone = vi.fn(), events = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("access_control");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudio segment={segment} tutor={tutor} interestSlug={null} largeText reducedMotion awaitingNext={false} onDone={onDone} /></TeachingTelemetryProvider>));
    const text = (id: string) => q(id)!.textContent;
    expect(q("pixel-access-board")).not.toBeNull();
    expect(text("pixel-access-sandbox")).toContain("Synthetic sandbox only");
    expect(q("pixel-access-code")!.hasAttribute("open")).toBe(false);
    click("pixel-access-code-toggle"); expect(q("pixel-access-code")!.hasAttribute("open")).toBe(true);
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(text("pixel-access-result")).toBe("");
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: segment.segmentId, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      expect(text("pixel-access-result")).toBe(model.beats[i]!.state.derived.snapshot.result ?? "");
    }
    expect(payloads("teaching_beat_viewed")).toHaveLength(model.beats.length);
    const final = model.beats.at(-1)!.state.derived.snapshot;
    expect(q("pixel-access-facts")!.querySelectorAll("p")).toHaveLength(final.facts.length);
    expect(host.querySelectorAll("input, textarea")).toHaveLength(0);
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
  it("works without a telemetry provider", () => {
    const model = generateAccessControlModel({ kind: "access_control", focus: "pretend-signin", scenario: "lab-sandbox", gradeBand: "68" }, "no-provider")!;
    const segment = { version: "teaching-segment/v1", segmentId: "no-provider", domain: "coding", model } as unknown as TeachingSegment;
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={tutor} interestSlug={null} largeText reducedMotion awaitingNext={false} onDone={vi.fn()} />));
    click("teaching-skip"); click("teaching-choice-" + model.guided.correct);
    expect(q("teaching-guided-right")).not.toBeNull();
  });
  it("renders empty and rejected sandbox states without inventing facts", () => {
    const state = { access: "sandbox" as const, program: { synthetic: true as const, caseId: "empty", action: {} }, derived: { snapshot: { result: null as string | null, facts: [] }, trace: [] } };
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelAccessStateView state={state} />));
    expect(q("pixel-access-result")!.textContent).toBe("");
    expect(q("pixel-access-facts")!.querySelectorAll("p")).toHaveLength(0);
    state.derived.snapshot.result = "demo: reject count type";
    act(() => root!.render(<PixelAccessStateView state={state} />));
    expect(q("pixel-access-result")!.textContent).toBe("demo: reject count type");
  });
});
