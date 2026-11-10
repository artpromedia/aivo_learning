// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { TeachingSegment } from "@aivo/lesson-shell/client";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { getTeachingStudioForKind } from "../registry";
import { CompassStudio } from "./CompassStudio";
import type { CompassDisplayModel, TimelineState } from "./CompassStateView";
import fixtures from "./fixtures.json";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const messages = JSON.parse(fs.readFileSync("messages/en.json", "utf8"));
  const { createTranslator } = await vi.importActual<typeof import("next-intl")>("next-intl");
  return { useTranslations: (namespace: string) => createTranslator({ locale: "en", messages, namespace }) };
});
let root: Root, host: HTMLDivElement;
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => q(id).click());
function mount(segment = fixtures[0] as unknown as TeachingSegment, events?: ReturnType<typeof vi.fn>, extra: Partial<TeachingStudioProps> = {}) {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  const studio = <CompassStudio segment={segment} tutor={{ name: "Compass" } as TeachingStudioProps["tutor"]} interestSlug={null} reducedMotion={false} largeText={false} awaitingNext={false} onDone={() => undefined} {...extra} />;
  act(() => root.render(events ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={events}>{studio}</TeachingTelemetryProvider> : studio));
}
function finishPlayer() { while (q("teaching-next")) click("teaching-next"); click("teaching-your-turn"); }
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.sessionStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });

for (const fixture of fixtures) it(`${fixture.model.kind}: neutral choices, feedback, recovery, fresh practice, and unscored apply`, () => {
  const segment = fixture as unknown as TeachingSegment, model = fixture.model as unknown as CompassDisplayModel, events = vi.fn(), onDone = vi.fn();
  mount(segment, events, { onDone });
  expect(getTeachingStudioForKind(model.kind)).toBe(CompassStudio);
  expect(q("compass-workspace")).toBeTruthy();
  if (model.kind === "compass_money_ledger") {
    expect(q("compass-workspace").textContent).not.toContain("Line total");
    expect(q("compass-workspace").textContent).not.toContain("Budget left");
  }
  expect(q("teaching-caption").getAttribute("aria-live")).toBe("polite");
  click("teaching-skip");
  expect(q("compass-feedback")).toBeNull();
  expect(host.querySelector('[data-testid="compass-facts"]')).toBeNull();
  expect([...host.querySelectorAll('[role="radio"]')].every(choice => choice.getAttribute("aria-checked") === "false")).toBe(true);
  expect(q(`teaching-choice-${model.guided.correct}`).getAttribute("style")).toBeNull();
  const wrong = (model.guided.correct + 1) % 3;
  click(`teaching-choice-${wrong}`);
  expect(q("compass-feedback").textContent).toContain(model.guided.choices[wrong]!.feedback);
  expect(q("teaching-guided-next").disabled).toBe(true);
  click(`teaching-choice-${model.guided.correct}`);
  expect(q("compass-feedback").textContent).toContain(model.guided.right);
  click("teaching-guided-next");
  expect(q("compass-studio").dataset.stage).toBe("misconception");
  click("teaching-claim-1");
  expect(host.textContent).toContain(model.misconception.feedbackNo);
  click("teaching-reteach"); finishPlayer();
  expect(q("compass-studio").dataset.stage).toBe("fresh");
  expect(q("compass-feedback")).toBeNull();
  click(`teaching-choice-${model.misconception.fresh.correct}`); click("teaching-guided-next");
  expect(q("compass-studio").dataset.stage).toBe("apply");
  click("compass-apply-0"); click("compass-apply-next"); click("teaching-done"); click("teaching-done");
  expect(onDone).toHaveBeenCalledOnce();
  const calls = events.mock.calls;
  expect(calls.filter(([type]) => type === "teaching_skipped")).toHaveLength(1);
  expect(calls.filter(([type]) => type === "teaching_guided_attempt").map(([, , data]) => [data.pickedCount, data.correct])).toEqual([[1, false], [2, true], [1, true]]);
  expect(calls.filter(([type]) => type === "teaching_misconception_answered")).toHaveLength(1);
  expect(calls.filter(([type]) => type === "teaching_reteach_viewed")).toHaveLength(1);
  expect(calls.filter(([type]) => type === "teaching_beat_viewed")).toHaveLength(1 + model.misconception.reteach.length);
  expect(host.textContent).not.toMatch(/\b(score|mastery|points|xp)\b/i);
});
it("shows every worked/reteach beat statically, then supports back and replay", () => {
  const events = vi.fn(); mount(undefined, events);
  click("compass-all");
  const model = fixtures[0]!.model;
  expect(q("teaching-static").querySelectorAll("article")).toHaveLength(model.beats.length + model.misconception.reteach.length);
  for (const beat of [...model.beats, ...model.misconception.reteach]) expect(host.textContent).toContain(beat.caption);
  expect(events.mock.calls.filter(([type]) => type === "teaching_beat_viewed")).toHaveLength(model.beats.length + model.misconception.reteach.length);
  click("compass-back-player"); click("teaching-next"); click("compass-back"); click("teaching-next"); click("compass-replay");
  expect(q("teaching-caption").textContent).toBe(model.beats[0]!.caption);
});
it("supports arrow, Home and End radio navigation with visible focus styles", () => {
  mount(); click("teaching-skip");
  act(() => { q("teaching-choice-0").focus(); q("teaching-choice-0").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
  expect(document.activeElement).toBe(q("teaching-choice-1"));
  expect(q("teaching-choice-1").getAttribute("aria-checked")).toBe("true");
  expect(q("teaching-choice-1").className).toContain("focus-visible:outline");
});
it("honors OS reduced motion and keeps the player manual", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.useFakeTimers(); mount();
  expect(q("compass-studio").dataset.reducedMotion).toBe("true");
  expect(q("compass-studio").style.animation).toBe("none");
  act(() => vi.advanceTimersByTime(30000));
  expect(q("teaching-caption").textContent).toBe(fixtures[0]!.model.beats[0]!.caption);
  click("teaching-next"); expect(q("teaching-caption").textContent).toBe(fixtures[0]!.model.beats[1]!.caption);
});
it("uses theme variants and plain, labels adult transition, and persists the standard web cursor", () => {
  const segment = structuredClone(fixtures[0]) as unknown as TeachingSegment;
  Object.assign(segment, { spec: { adultTransition: true } });
  const model = segment.model as unknown as CompassDisplayModel;
  model.themes = [{ variant: "plain", label: "Plain", nouns: {} }, { variant: "garden", label: "Garden", nouns: { book: "journal" } }];
  mount(segment, undefined, { interestSlug: "garden", cursorKey: "compass-resume" });
  expect(q("compass-adult").textContent).toBe("Adult transition");
  expect(q("compass-workspace").textContent).toContain("journal");
  const select = q("compass-theme") as unknown as HTMLSelectElement;
  act(() => { select.value = "plain"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(q("compass-workspace").textContent).toContain("book");
  click("teaching-next");
  expect(JSON.parse(window.sessionStorage.getItem("compass-resume")!)).toMatchObject({ stage: "model", beat: 1, variant: "plain" });
  act(() => root.unmount()); host.remove(); mount(segment, undefined, { cursorKey: "compass-resume" });
  expect(q("teaching-caption").textContent).toBe(model.beats[1]!.caption);
});
it("sends no events without a provider and tolerates invalid stored cursors", () => {
  const fetch = vi.fn(); vi.stubGlobal("fetch", fetch); window.sessionStorage.setItem("bad", "{invalid");
  mount(undefined, undefined, { cursorKey: "bad" }); click("teaching-skip"); click("teaching-choice-0");
  expect(fetch).not.toHaveBeenCalled();
});

it.each([[0, "Time left: 0 minutes"], [1, "Time left: 1 minute"], [2, "Time left: 2 minutes"], [-1, "Late by: 1 minute"], [-3, "Late by: 3 minutes"]])("formats timeline buffer %s without signed learner copy", (buffer, expected) => {
  const segment = structuredClone(fixtures[1]) as unknown as TeachingSegment;
  const state = (segment.model as unknown as CompassDisplayModel).beats[0]!.state as TimelineState;
  state.derived.bufferMinutes = buffer as number;
  mount(segment);
  expect(q("compass-facts").textContent).toContain(expected);
  expect(host.textContent).not.toContain("negative means late");
});
it("does not invent whole-plan summaries omitted from an incomplete beat", () => {
  const segment = structuredClone(fixtures[1]) as unknown as TeachingSegment;
  const state = (segment.model as unknown as CompassDisplayModel).beats[0]!.state as TimelineState;
  delete state.derived.finishText; delete state.derived.latestStartText; delete state.derived.bufferMinutes;
  mount(segment);
  expect(q("compass-facts").textContent).toBe("");
  expect(host.textContent).not.toContain("undefined");
  click("teaching-next");
  expect(q("compass-facts").textContent).toContain("Finish:");
  expect(q("compass-facts").textContent).toContain("Latest start:");
});
