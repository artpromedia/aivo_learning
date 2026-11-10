// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { HarmonyTeachingStudio, harmonyTeachingDomain } from "./index";
import { HARMONY_TOPIC_MAP, generateHarmonyTeachingSegment, HARMONY_MODEL_KINDS } from "@aivo/lesson-shell/client";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string, values?: Record<string, unknown>) => values ? `${key} ${Object.values(values).join(" ")}` : key }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let host: HTMLDivElement;
afterEach(() => { if (root) act(() => root!.unmount()); root = undefined; host?.remove(); sessionStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function mount(kind: typeof HARMONY_MODEL_KINDS[number] = HARMONY_MODEL_KINDS[0], extra: Partial<TeachingStudioProps> = {}, onTeachingEvent?: ReturnType<typeof vi.fn>) {
  const row = HARMONY_TOPIC_MAP.find(r => r.kind === kind)!;
  const segment = generateHarmonyTeachingSegment(kind, row.spec!, { segmentId: "web-harmony" })!;
  expect(segment).not.toBeNull();
  const onDone = vi.fn(), onSpeak = vi.fn();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const props = { segment, interestSlug: "trains", largeText: true, reducedMotion: false, awaitingNext: false, onDone, onSpeak, ...extra } as unknown as TeachingStudioProps;
  act(() => root!.render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><HarmonyTeachingStudio {...props} /></TeachingTelemetryProvider> : <HarmonyTeachingStudio {...props} />));
  return { model: segment.model, onDone, onSpeak, props };
}
function click(selector: string) {
  const node = host.querySelector<HTMLButtonElement>(selector);
  expect(node, selector).toBeTruthy(); act(() => node!.click());
}
function button(text: string) {
  const node = [...host.querySelectorAll("button")].find(b => b.textContent === text || b.getAttribute("aria-label") === text);
  expect(node, text).toBeTruthy(); act(() => node!.click());
}
function advance(count: number) { for (let i = 0; i < count; i++) click('[data-testid="harmony-next"]'); }

it.each(HARMONY_MODEL_KINDS)("renders %s and guides an unscored fresh turn", kind => {
  const { model, onDone, onSpeak } = mount(kind);
  expect(harmonyTeachingDomain.kinds).toContain(kind);
  expect(host.querySelector(`[data-kind="${kind}"]`)).toBeTruthy();
  expect(host.textContent).toContain(model.beats[0]!.caption);
  button("hearStep"); expect(onSpeak).toHaveBeenCalledWith(model.beats[0]!.caption);
  advance(model.beats.length);
  expect(host.textContent).toContain(model.guided.prompt);
  expect(host.querySelector('[data-testid="harmony-response"]')).toBeNull();
  expect(host.textContent).not.toContain(model.guided.right);
  for (const choice of host.querySelectorAll('[data-testid^="harmony-choice-"]')) {
    expect(choice.getAttribute("aria-pressed")).toBe("false");
    expect(choice.getAttribute("class")).toContain("focus-visible:outline");
    expect(choice.getAttribute("class")).not.toMatch(/green|red|correct/);
    expect(choice.hasAttribute("data-correct")).toBe(false);
  }
  button("hint"); expect(host.textContent).toContain(model.guided.hints[0]);
  const wrong = model.guided.correct === 0 ? 1 : 0;
  click(`[data-testid="harmony-choice-${wrong}"]`);
  expect(host.querySelector('[data-testid="harmony-response"]')).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
  click(`[data-testid="harmony-choice-${model.guided.correct}"]`);
  expect(host.textContent).toContain(model.guided.right);
  click('[data-testid="harmony-guided-next"]');
  expect(document.activeElement).toBe(host.querySelector("h3"));
  expect(host.textContent).toContain(model.misconception.prompt);
  button("yes"); expect(host.textContent).toContain(model.misconception.feedbackYes);
  button("no"); expect(host.textContent).toContain(model.misconception.feedbackNo);
  button("showWhy"); expect(host.textContent).toContain(model.misconception.reteach[0]!.caption);
  advance(model.misconception.reteach.length);
  expect(host.textContent).toContain(model.misconception.fresh.prompt);
  expect(host.querySelector('[data-testid="harmony-response"]')).toBeNull();
  click(`[data-testid="harmony-choice-${model.misconception.fresh.correct}"]`);
  click('[data-testid="harmony-guided-next"]');
  expect(host.textContent).toContain(model.practice!.prompt);
  button("typed"); expect(host.querySelector("textarea")?.labels?.length).toBe(1);
  button("symbols"); button("helpSymbol"); expect(host.querySelector("output")?.textContent).toBe("✋");
  button("clear"); expect(host.querySelector("output")?.textContent).toBe("");
  button("choose"); button("pass"); button("practised"); expect(host.textContent).toContain("participation");
  expect(onDone).not.toHaveBeenCalled();
  button("skipPractice"); button("continue"); button("continue");
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  if (model.support) expect(host.textContent).toContain(model.support);
});

it("shows every worked beat statically without exposing guided outcomes", () => {
  const { model } = mount("decision_board");
  button("allSteps");
  for (const beat of model.beats) { expect(host.textContent).toContain(beat.caption); if (beat.why) expect(host.textContent).toContain(beat.why); }
  expect(host.querySelectorAll('[data-testid="harmony-scene"]')).toHaveLength(model.beats.length);
  expect(host.textContent).not.toContain(model.guided.right);
  expect(host.querySelector('[data-testid="harmony-next"]')).toBeNull();
  button("backToPlayer"); expect(host.querySelector('[data-testid="harmony-next"]')).toBeTruthy();
});

it.each(["prop", "system"])("keeps reduced motion manual through the %s preference", preference => {
  vi.stubGlobal("matchMedia", () => ({ matches: preference === "system", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const timer = vi.spyOn(window, "setTimeout"), { model } = mount("feeling_explorer", { reducedMotion: preference === "prop" });
  expect(host.querySelector('[data-testid="harmony-studio"]')?.getAttribute("data-reduced-motion")).toBe("true");
  expect(timer).not.toHaveBeenCalled();
  expect(host.querySelector('[class*="animate-"]')).toBeNull();
  click('[data-testid="harmony-next"]'); expect(host.textContent).toContain(model.beats[1]!.caption);
  button("back"); expect(host.textContent).toContain(model.beats[0]!.caption);
  button("replay"); expect(host.textContent).toContain(model.beats[0]!.caption);
});

it("clamps restored cursors and never offers a client interest override", () => {
  sessionStorage.setItem("harmony-cursor", JSON.stringify({ stage: "model", beat: 10000 }));
  const { model } = mount("feeling_explorer", { cursorKey: "harmony-cursor" });
  expect(host.textContent).toContain(model.beats.at(-1)!.caption);
  expect(host.querySelector('[data-testid="teaching-theme"]')).toBeNull();
  expect(host.querySelector("select")).toBeNull();
  button("replay"); expect(JSON.parse(sessionStorage.getItem("harmony-cursor")!).beat).toBe(0);
});

it("rejects unrelated kinds and malformed saved cursors safely", () => {
  sessionStorage.setItem("bad-cursor", JSON.stringify({ stage: "unknown", beat: -1 }));
  const { model, props } = mount("feeling_explorer", { cursorKey: "bad-cursor" });
  expect(host.textContent).toContain(model.beats[0]!.caption);
  act(() => root!.render(<HarmonyTeachingStudio {...props} segment={{ ...props.segment, model: { kind: "unrelated" } } as unknown as TeachingStudioProps["segment"]} />));
  expect(host.textContent).toBe("");
});

it.each(HARMONY_MODEL_KINDS)("emits exactly one unscored event per action for %s", kind => {
  const send = vi.fn();
  const { model } = mount(kind, {}, send);
  const press = button;
  const next = () => click('[data-testid="harmony-next"]');
  const pick = (i: number) => click(`[data-testid="harmony-choice-${i}"]`);
  const events = (type: string) => send.mock.calls.filter(call => call[0] === type);
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  press("replay");
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  press("allSteps");
  expect(events("teaching_beat_viewed")).toHaveLength(model.beats.length);
  press("backToPlayer");
  for (let i = 0; i < model.beats.length; i++) next();
  press("hint");
  pick(model.guided.correct === 0 ? 1 : 0);
  pick(model.guided.correct);
  expect(events("teaching_guided_attempt").map(call => call[2])).toEqual([
    { segmentId: "web-harmony", taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: "web-harmony", taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
  ]);
  press("skipTurn");
  expect(events("teaching_skipped")).toHaveLength(1);
  press("yes"); press("no");
  expect(events("teaching_misconception_answered").map(call => call[2].correct)).toEqual([model.misconception.claimHolds, !model.misconception.claimHolds]);
  press("showWhy");
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  for (let i = 0; i < model.misconception.reteach.length; i++) next();
  expect(events("teaching_beat_viewed")).toHaveLength(model.beats.length + model.misconception.reteach.length);
  pick(model.misconception.fresh.correct);
  expect(events("teaching_guided_attempt").at(-1)?.[2]).toEqual({
    segmentId: "web-harmony", taskId: model.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0,
  });
  press("skipTurn");
  expect(events("teaching_skipped")).toHaveLength(2);
});
