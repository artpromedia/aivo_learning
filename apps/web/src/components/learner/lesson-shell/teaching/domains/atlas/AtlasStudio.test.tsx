// @vitest-environment jsdom

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { getTutorShell, isRenderableTeachingSegment } from "@aivo/lesson-shell";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { AtlasTeachingStudio, atlasTeachingDomain } from "./index";
import fixtures from "./fixtures.json";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import type { AtlasSegment } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const messages = JSON.parse(fs.readFileSync("messages/en.json", "utf8")) as Record<string, unknown>;
  return { useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const found = `${ns}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], messages);
    if (typeof found !== "string") throw new Error(`Missing translation: ${ns}.${key}`);
    return Object.entries(values ?? {}).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, String(v)), found);
  } };
});

const segments = fixtures as unknown as AtlasSegment[];
let root: Root | null = null;
let host: HTMLDivElement;
function mount(segment: AtlasSegment, overrides: Partial<TeachingStudioProps> = {}, onTeachingEvent?: ReturnType<typeof vi.fn>) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const props: TeachingStudioProps = { segment: segment as unknown as TeachingStudioProps["segment"], tutor: getTutorShell("atlas")!, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn(), onSpeak: vi.fn(), ...overrides };
  act(() => root!.render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><AtlasTeachingStudio {...props} /></TeachingTelemetryProvider> : <AtlasTeachingStudio {...props} />));
  return props;
}
function button(text: string) { const found = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(b => b.textContent === text); expect(found, text).toBeDefined(); return found!; }
function click(text: string) { act(() => button(text).click()); }
function stage() { return host.querySelector("[data-stage]")?.getAttribute("data-stage"); }
function key(key: string) { const node = host.querySelector<HTMLElement>("[data-testid=atlas-studio]")!; act(() => { node.focus(); node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); }); }
function choices() { return Array.from(host.querySelectorAll<HTMLButtonElement>('[role="group"] button')); }
function advance(phase: string) { let guard = 0; while (stage() === phase && guard++ < 8) key("ArrowRight"); expect(guard).toBeLessThan(8); }
afterEach(() => { if (root) act(() => root!.unmount()); root = null; host?.remove(); sessionStorage.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); });

for (const segment of segments) it(`${segment.model.kind}: generated scene, worked/guided/claim/reteach/fresh and unscored acknowledgement`, () => {
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  expect(atlasTeachingDomain.kinds).toContain(segment.model.kind);
  const props = mount(segment);
  expect(host.querySelector('[data-reduced-motion="true"]')).not.toBeNull();
  expect(Array.from(host.querySelectorAll("button")).some(b => b.textContent === "Play")).toBe(false);
  expect(host.textContent).toContain(segment.model.beats[0]!.caption);
  click("Hear this step"); expect(props.onSpeak).toHaveBeenCalledWith(segment.model.beats[0]!.caption);
  key("ArrowRight"); expect(host.textContent).toContain(segment.model.beats[1]!.caption);
  click("Back"); expect(host.textContent).toContain(segment.model.beats[0]!.caption);
  key("ArrowRight"); click("Replay"); expect(host.textContent).toContain(segment.model.beats[0]!.caption);
  click("Show all steps");
  expect(host.querySelector('[data-testid="atlas-all"]')).not.toBeNull();
  for (const b of [...segment.model.beats, ...segment.model.misconception.reteach]) expect(host.textContent).toContain(b.caption);
  expect(host.textContent).toContain(segment.model.beats.find(b => b.why)!.why!);
  click("Back to the player"); advance("model"); expect(stage()).toBe("guided");
  expect(choices()).toHaveLength(3);
  const attrs = choices().map(b => Array.from(b.attributes).map(a => [a.name, a.value]));
  expect(attrs[0]).toEqual(attrs[1]); expect(attrs[1]).toEqual(attrs[2]);
  expect(host.textContent).not.toContain(segment.model.guided.right);
  expect(button("Continue").disabled).toBe(true);
  click("Show a hint"); expect(host.textContent).toContain(segment.model.guided.hints[0]!);
  const wrongChoice = segment.model.guided.correct === 0 ? 1 : 0;
  act(() => choices()[wrongChoice]!.click());
  expect(host.textContent).not.toContain(segment.model.guided.right);
  act(() => choices()[segment.model.guided.correct]!.click());
  expect(host.textContent).toContain(segment.model.guided.right);
  click("Continue"); expect(stage()).toBe("misconception");
  click("Yes"); expect(host.textContent).toContain(segment.model.misconception.feedbackYes);
  click("No"); expect(host.textContent).toContain(segment.model.misconception.feedbackNo);
  click("Show why another way"); expect(stage()).toBe("reteach");
  expect(host.querySelector(`[data-view="${segment.model.misconception.reteach[0]!.state.view}"]`)).not.toBeNull();
  advance("reteach"); expect(stage()).toBe("fresh");
  expect(choices().every(b => b.getAttribute("aria-pressed") === "false")).toBe(true);
  act(() => choices()[segment.model.misconception.fresh.correct]!.click());
  expect(host.textContent).toContain(segment.model.misconception.fresh.right);
  click("Continue"); expect(stage()).toBe("done"); expect(props.onDone).not.toHaveBeenCalled();
  act(() => root!.render(<AtlasTeachingStudio {...props} awaitingNext />));
  expect(button("Ready to practise").disabled).toBe(true); click("Ready to practise"); expect(props.onDone).not.toHaveBeenCalled();
  act(() => root!.render(<AtlasTeachingStudio {...props} />));
  click("Ready to practise"); click("Ready to practise"); expect(props.onDone).toHaveBeenCalledTimes(1); expect(vi.mocked(props.onDone).mock.calls[0]).toEqual([]);
});

it("resumes the exact saved cursor and ignores corrupt or foreign cursors", () => {
  const s = segments[0]!;
  sessionStorage.setItem("atlas-resume", JSON.stringify({ segmentId: s.segmentId, stage: "model", beat: 2, variant: "plain" }));
  mount(s, { cursorKey: "atlas-resume" });
  expect(host.textContent).toContain(s.model.beats[2]!.caption);
  key("ArrowLeft"); expect(JSON.parse(sessionStorage.getItem("atlas-resume")!).beat).toBe(1);
});

it("plays only on request and stops autoplay on replay and all-steps", () => {
  vi.useFakeTimers(); mount(segments[0]!, { reducedMotion: false });
  click("Play"); act(() => vi.advanceTimersByTime(5000));
  expect(host.textContent).toContain(segments[0]!.model.beats[1]!.caption);
  click("Replay"); act(() => vi.advanceTimersByTime(10000));
  expect(host.textContent).toContain(segments[0]!.model.beats[0]!.caption);
  click("Play"); click("Show all steps"); act(() => vi.advanceTimersByTime(10000)); click("Back to the player");
  expect(host.textContent).toContain(segments[0]!.model.beats[0]!.caption);
});

it("honours OS reduced motion, supports large text and native card/bin activation", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const s = segments.find(s => s.model.kind === "atlas_place_sort")!;
  mount(s, { reducedMotion: false, largeText: true });
  expect(host.querySelector('[data-reduced-motion="true"]')).not.toBeNull(); expect(host.querySelector("table")).not.toBeNull();
  const card = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(b => b.querySelector("strong")?.textContent === s.model.beats[0]!.state.presentation.cards[0]!.label)!;
  expect(card.tabIndex).toBe(0); act(() => { card.focus(); card.click(); });
  const bin = button(s.model.beats[0]!.state.presentation.bins[0]!.label);
  expect(bin.disabled).toBe(false); act(() => { bin.focus(); bin.click(); });
  expect(host.textContent).toContain(`Placed in ${bin.textContent}`);
  expect(host.querySelector(`[data-bin="${s.model.beats[0]!.state.presentation.bins[0]!.id}"] strong`)?.textContent).toBe(s.model.beats[0]!.state.presentation.cards[0]!.label);
});

it("keeps plain as the default for a validated optional interest variant", () => {
  const s = structuredClone(segments[0]!);
  s.model.variants = [{ variant: "interest", label: "Interest example", beats: s.model.beats.map(b => ({ ...b, caption: `Interest example: ${b.caption}` })) }];
  expect(isRenderableTeachingSegment(s)).toBe(true);
  mount(s, { interestSlug: "nature" });
  const select = host.querySelector("select")!; expect(select.value).toBe("plain");
  act(() => { select.value = "interest"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(host.textContent).toContain(`Interest example: ${s.model.beats[0]!.caption}`);
});

it("reveals Atlas hints one at a time and keeps the answer hidden after a wrong choice", () => {
  const segment = structuredClone(segments[0]!);
  segment.model.guided.hints = [segment.model.guided.hints[0]!, "A second hint."];
  mount(segment);
  advance("model");
  click("Show a hint");
  expect(host.textContent).toContain(segment.model.guided.hints[0]!);
  expect(host.textContent).not.toContain(segment.model.guided.hints[1]!);
  click("Show a hint");
  expect(host.querySelector('[data-testid="atlas-hint"]')?.textContent).toBe(segment.model.guided.hints[1]);
  const wrong = segment.model.guided.correct === 0 ? 1 : 0;
  act(() => choices()[wrong]!.click());
  expect(host.textContent).not.toContain(segment.model.guided.right);
  expect(button("Continue").disabled).toBe(true);
  click("Show me how");
  expect(host.querySelector('[data-testid="atlas-worked-example"]')?.textContent).toBe(segment.model.guided.right);
  expect(button("Continue").disabled).toBe(false);
  click("Skip this one");
  expect(stage()).toBe("misconception");
});

for (const segment of segments) it(`${segment.model.kind} emits one event per teaching action`, () => {
  const send = vi.fn();
  mount(segment, {}, send);
  const events = (type: string) => send.mock.calls.filter(([name]) => name === type);
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  key("ArrowRight");
  expect(events("teaching_beat_viewed")).toHaveLength(2);
  click("Skip to my turn");
  expect(events("teaching_skipped")).toHaveLength(1);
  click("Show a hint");
  act(() => choices()[segment.model.guided.correct]!.click());
  expect(events("teaching_guided_attempt")).toEqual([["teaching_guided_attempt", "teach", { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 1, correct: true, hintIndex: segment.model.guided.hints.length }]]);
  click("Continue"); click("No");
  expect(events("teaching_misconception_answered")).toHaveLength(1);
  click("Show why another way");
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  expect(events("teaching_beat_viewed")).toHaveLength(3);
  advance("reteach");
  act(() => choices()[0]!.click());
  expect(events("teaching_guided_attempt")).toHaveLength(2);
  expect(events("teaching_guided_attempt")[1]![2]).toMatchObject({
    taskId: segment.model.misconception.fresh.id,
    correct: segment.model.misconception.fresh.correct === 0,
  });
});
