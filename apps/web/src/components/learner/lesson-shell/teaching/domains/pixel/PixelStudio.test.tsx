// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generatePixelSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { commandGridModelSchema } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-grid-model.js";
import { GRID_FOCUSES, type GridFocus } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-grid-scenarios.js";
import { PixelStudio } from "./PixelStudio";
import { pixelTeachingDomain } from "./index";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import type { TeachingStudioProps } from "../../TeachingStudio";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../../../messages/en.json")).default;
  return { useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const value = (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  } };
});

let root: Root | undefined, host: HTMLDivElement | undefined;
const q = (id: string) => host!.querySelector<HTMLElement>('[data-testid="' + id + '"]');
const click = (id: string) => { const el = q(id); expect(el, id).not.toBeNull(); act(() => el!.click()); };
function render(focus: GridFocus = "follow-cards", cursorKey?: string, interestSlug: string | null = null, events?: ReturnType<typeof vi.fn>) {
  const segment = generatePixelSegment({ kind: "command_grid", focus, scenario: focus === "sequence" ? "two-cards-home" : "parcel-corner", gradeBand: "prek2" }, { segmentId: "web-" + focus })!;
  const model = commandGridModelSchema.parse(segment.model);
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("pixel")!, interestSlug, largeText: true, reducedMotion: true, awaitingNext: false, cursorKey, onDone: vi.fn() };
  act(() => root!.render(events ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}><PixelStudio {...props} /></TeachingTelemetryProvider> : <PixelStudio {...props} />));
  return { model, props };
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); sessionStorage.clear(); });
describe("pixel command grid studio", () => {
  it("records a restored reteach beat without a model view", () => {
    sessionStorage.setItem("reteach-view", JSON.stringify({ segmentId: "web-sequence", stage: "reteach", beat: 1 }));
    const events = vi.fn();
    const { model } = render("sequence", "reteach-view", null, events);
    expect(events.mock.calls.filter(call => call[0] === "teaching_beat_viewed")).toEqual([
      ["teaching_beat_viewed", "teach", { segmentId: "web-sequence", beat: 1, beatId: model.misconception.reteach[1]!.id, stage: "reteach" }],
    ]);
    expect(events.mock.calls.filter(call => call[0] === "teaching_reteach_viewed")).toHaveLength(1);
  });
  it("emits one unscored telemetry event per learner action", () => {
    const events = vi.fn();
    const { model } = render("sequence", undefined, null, events);
    const payloads = (type: string) => events.mock.calls.filter(call => call[0] === type).map(call => call[2]);
    expect(payloads("teaching_beat_viewed")).toEqual([{ segmentId: "web-sequence", beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    click("teaching-next");
    expect(payloads("teaching_beat_viewed")).toHaveLength(2);
    click("teaching-skip");
    expect(payloads("teaching_skipped")).toEqual([{ segmentId: "web-sequence", stage: "model" }]);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    click("teaching-choice-" + model.guided.correct);
    expect(payloads("teaching_guided_attempt")).toEqual([
      { segmentId: "web-sequence", taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
      { segmentId: "web-sequence", taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
    ]);
    click("teaching-guided-next");
    click("teaching-claim-yes"); click("teaching-claim-no");
    expect(payloads("teaching_misconception_answered")).toEqual([
      { segmentId: "web-sequence", claimId: model.misconception.id, correct: model.misconception.claimHolds },
      { segmentId: "web-sequence", claimId: model.misconception.id, correct: !model.misconception.claimHolds },
    ]);
    click("teaching-reteach");
    expect(payloads("teaching_reteach_viewed")).toEqual([{ segmentId: "web-sequence" }]);
    click("teaching-next"); click("teaching-your-turn");
    click("teaching-choice-" + model.misconception.fresh.correct);
    expect(payloads("teaching_guided_attempt")[2]).toEqual({ segmentId: "web-sequence", taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 });
  });
  it.each(GRID_FOCUSES)("%s renders and completes an unscored guided, claim, reteach and fresh cycle", focus => {
    expect(pixelTeachingDomain.kinds).toEqual(["command_grid", "block_events", "text_trace", "debug_test", "data_structure", "algorithm_trace", "module_contract", "ui_event_flow", "data_query", "network_path", "access_control", "model_eval", "change_review", "device_bench"]);
    const { model, props } = render(focus);
    expect(q("pixel-state")).not.toBeNull();
    expect(q("pixel-robot")).not.toBeNull();
    expect(q("pixel-robot")!.textContent).toContain(model.beats[0]!.state.derived.square);
    expect(q("pixel-robot")!.getAttribute("aria-label")).toContain(model.beats[0]!.state.derived.square);
    expect(q("pixel-trace")).not.toBeNull();
    expect(q("teaching-caption")!.textContent).toBeTruthy();
    expect(q("teaching-play")!.hasAttribute("disabled")).toBe(true);
    expect(q("teaching-choice-0")).toBeNull();
    click("teaching-next");
    expect(q("teaching-caption")!.textContent).not.toMatch(/\(\d, \d\)/);
    expect(q("pixel-trace")!.textContent).toContain(model.beats[1]!.state.derived.pose);
    expect(q("pixel-trace")!.textContent).toContain(model.beats[1]!.state.derived.trace[0]!.notation);
    expect(host!.querySelector('[aria-current="step"]')).not.toBeNull();
    click("teaching-skip");
    expect(q("teaching-guided-next")!.hasAttribute("disabled")).toBe(true);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    expect(q("teaching-hint")!.textContent).toContain(model.guided.choices[(model.guided.correct + 1) % 3]!.feedback);
    expect(props.onDone).not.toHaveBeenCalled();
    click("teaching-choice-" + model.guided.correct);
    expect(q("teaching-guided-right")!.textContent).toContain("practice, not a score");
    click("teaching-guided-next");
    expect(q("teaching-reteach")!.hasAttribute("disabled")).toBe(true);
    click("teaching-claim-yes");
    expect(host!.textContent).toContain(model.misconception.feedbackYes);
    click("teaching-claim-no");
    expect(host!.textContent).toContain(model.misconception.feedbackNo);
    click("teaching-reteach"); click("teaching-next"); click("teaching-your-turn");
    click("teaching-choice-" + model.misconception.fresh.correct);
    click("teaching-guided-next");
    expect(props.onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done");
    expect(props.onDone).toHaveBeenCalledTimes(1);
    expect(host!.textContent).not.toMatch(/mastery|score:\s*\d|points earned/i);
  });
  it("supports static steps, plain theme and a segment-scoped session cursor", () => {
    const { model } = render("sequence", "pixel-resume", "space");
    expect(q("teaching-caption")!.textContent).toContain("rover");
    click("teaching-use-plain");
    expect(q("teaching-caption")!.textContent).toContain("robot");
    click("teaching-next");
    expect(q("teaching-caption")!.textContent).toBe(model.beats[1]!.caption);
    click("teaching-all");
    expect(q("teaching-static")!.querySelectorAll('[data-testid="pixel-state"]')).toHaveLength(model.beats.length + 2);
    act(() => root!.unmount()); host!.remove();
    render("sequence", "pixel-resume");
    expect(q("teaching-caption")!.textContent).toBe(model.beats[1]!.caption);
  });
  it("ignores malformed or stale cursors and renders the initial model", () => {
    sessionStorage.setItem("bad", '{"segmentId":"web-sequence","stage":"oops","beat":99}');
    const { model } = render("sequence", "bad");
    expect(q("teaching-caption")!.textContent).toBe(model.beats[0]!.caption);
  });
  it("keeps a server realization unchanged and removes the client theme override", () => {
    const { model, props } = render("sequence", "server-picture", "space");
    expect(q("teaching-use-plain")).not.toBeNull();
    const segment = { ...props.segment, realization: { variant: "plain" } };
    act(() => root!.render(<PixelStudio {...props} segment={segment} />));
    expect(q("teaching-use-plain")).toBeNull();
    expect(q("teaching-caption")!.textContent).toBe(model.beats[0]!.caption);
  });
  it("resets the player when the lesson changes to another segment", () => {
    const { props } = render();
    click("teaching-skip");
    const segment = generatePixelSegment({ kind: "command_grid", focus: "sequence", scenario: "two-cards-home", gradeBand: "prek2" }, { segmentId: "different-segment" })!;
    act(() => root!.render(<PixelStudio {...props} segment={segment} />));
    expect(q("teaching-studio")!.dataset.stage).toBe("model");
    expect(q("teaching-choice-0")).toBeNull();
  });
});
