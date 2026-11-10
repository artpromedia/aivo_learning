// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { TeachingSegment, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { CadenceStudio } from "./CadenceStudio";
import { cadencePracticeEvidence, restoreCursor } from "./useCadence";
import { startCadenceAudio } from "./audio";
import { CLEF_PATHS } from "./notation";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { fixtures } from "./fixtures.test-helper";
import messages from "../../../../../../../messages/en.json";
import type { Model } from "./view-types";

vi.mock("next-intl", () => ({ useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) => {
  let value: unknown = messages;
  for (const part of (namespace + "." + key).split(".")) value = (value as Record<string, unknown>)[part];
  if (typeof value !== "string") throw new Error(key);
  return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
} }));
vi.mock("@/hooks/useMediaFlag", () => ({ useMediaFlag: () => false }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined, host: HTMLDivElement;
afterEach(() => { act(() => root?.unmount()); root = undefined; host?.remove(); sessionStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });
function mount(index = 0, provider = true, storage?: object, reducedMotion = true) {
  host = document.createElement("div"); host.style.width = "390px"; document.body.append(host); root = createRoot(host);
  const send = vi.fn(), done = vi.fn(), segment = fixtures[index] as unknown as TeachingSegment;
  if (storage) sessionStorage.setItem("cadence-test", JSON.stringify(storage));
  const studio = <CadenceStudio segment={segment} tutor={{ name: "Cadence" } as TutorShellIdentity} interestSlug={null} largeText={false} reducedMotion={reducedMotion} awaitingNext={false} cursorKey="cadence-test" onDone={done} />;
  act(() => root!.render(provider ? <TeachingTelemetryProvider stepId="step" onTeachingEvent={send}>{studio}</TeachingTelemetryProvider> : studio));
  return { send, done, model: segment.model as unknown as Model };
}
function click(id: string) { const button = host.querySelector<HTMLButtonElement>('[data-testid="' + id + '"]'); expect(button).not.toBeNull(); act(() => button!.click()); }
const events = (send: ReturnType<typeof vi.fn>, type: string) => send.mock.calls.filter(([event]) => event === type);

fixtures.forEach((fixture, index) => it("renders and guides " + fixture.model.kind + " without pre-pick answer styling", () => {
  const { send, model } = mount(index);
  expect(host.querySelector('[data-testid="cadence-' + model.kind + '"]')).not.toBeNull();
  if (model.kind === "staff_reader") expect([...host.querySelectorAll("path")].some(p => Object.values(CLEF_PATHS).includes(p.getAttribute("d") as typeof CLEF_PATHS.bass))).toBe(true);
  if (model.kind === "rhythm_grid") expect(host.querySelectorAll("svg").length).toBeGreaterThan(1);
  expect(events(send, "teaching_beat_viewed")).toHaveLength(1);
  click("cadence-skip");
  const choices = [...host.querySelectorAll<HTMLButtonElement>('[data-testid^="cadence-choice-"]')];
  expect(choices).toHaveLength(3); expect(new Set(choices.map(c => c.className)).size).toBe(1);
  expect(host.querySelector('[data-testid="cadence-feedback"]')).toBeNull();
  click("cadence-choice-" + ((model.guided.correct + 1) % 3));
  click("cadence-choice-" + model.guided.correct);
  const attempts = events(send, "teaching_guided_attempt");
  expect(attempts).toHaveLength(2);
  expect(attempts[0]![2]).toMatchObject({ pickedCount: 1, correct: false, hintIndex: 1 });
  expect(attempts[1]![2]).toMatchObject({ pickedCount: 2, correct: true, hintIndex: 1 });
  expect(events(send, "teaching_skipped")).toHaveLength(1);
  expect(host.textContent).toContain(model.guided.right);
}));
it("runs misconception, reteach, fresh, creation and completion once per action", () => {
  const { send, done, model } = mount();
  click("cadence-skip"); click("cadence-choice-" + model.guided.correct); click("cadence-task-next");
  click("cadence-no"); click("cadence-reteach");
  expect(events(send, "teaching_misconception_answered")).toHaveLength(1);
  expect(events(send, "teaching_reteach_viewed")).toHaveLength(1);
  for (let i = 1; i < model.misconception.reteach.length; i++) click("cadence-next");
  click("cadence-turn"); click("cadence-choice-" + model.misconception.fresh.correct); click("cadence-task-next");
  click("cadence-create-" + model.create.options[0]!.id); click("cadence-save"); click("cadence-create-next");
  click("cadence-done"); click("cadence-done"); expect(done).toHaveBeenCalledTimes(1);
  expect(cadencePracticeEvidence(true, 1, 0)).toEqual({ kind: "guided_practice", masteryEligible: false });
});
it("supports exact resume, keyboard navigation, static view, replay and plain view", () => {
  const { send, model } = mount(2, true, { stage: "model", beat: 1 });
  expect(host.textContent).toContain(model.beats[1]!.caption);
  act(() => host.querySelector("section")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  expect(host.textContent).toContain(model.beats[2]!.caption);
  click("cadence-replay"); click("cadence-all");
  expect(host.textContent).toContain(model.beats[2]!.caption);
  expect(host.textContent).not.toContain(model.misconception.reteach[1]!.caption);
  expect(events(send, "teaching_beat_viewed")).toHaveLength(3);
  click("cadence-plain"); expect(host.textContent).toContain(messages.learner.lesson.teaching.domains.cadence.themed);
  expect((host.querySelector('[data-testid="cadence-play"]') as HTMLButtonElement).disabled).toBe(true);
});
it("does not require a provider and never autoplays audio", () => {
  const audio = vi.fn(); vi.stubGlobal("AudioContext", audio);
  const { send, model } = mount(0, false);
  click("cadence-skip"); click("cadence-choice-" + model.guided.correct);
  expect(send).not.toHaveBeenCalled(); expect(audio).not.toHaveBeenCalled();
});
it("clamps invalid cursors without exposing a task answer", () => {
  const model = fixtures[0]!.model as unknown as Model;
  expect(restoreCursor({ stage: "reteach", beat: 999 }, model)).toEqual({ stage: "reteach", beat: 1 });
  expect(restoreCursor({ stage: "unknown", beat: NaN }, model)).toEqual({ stage: "model", beat: 0 });
});
it("plays and pauses beats only after an explicit action", () => {
  vi.useFakeTimers();
  const { model } = mount(0, true, undefined, false);
  act(() => vi.advanceTimersByTime(5000));
  expect(host.textContent).toContain(model.beats[0]!.caption);
  click("cadence-play"); act(() => vi.advanceTimersByTime(5000));
  expect(host.textContent).toContain(model.beats[1]!.caption);
  click("cadence-play"); act(() => vi.advanceTimersByTime(5000));
  expect(host.textContent).toContain(model.beats[1]!.caption);
});
it("uses derived event pitch and timing only on request and stops on navigation", async () => {
  const oscillators: { frequency: { value: number }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn> }[] = [];
  const context = { currentTime: 0, resume: vi.fn(async () => undefined), close: vi.fn(async () => undefined), destination: {},
    createOscillator: () => { const oscillator = { frequency: { value: 0 }, start: vi.fn(), stop: vi.fn(), connect: vi.fn() }; oscillators.push(oscillator); return oscillator; },
    createGain: () => ({ gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn() }) };
  const ctor = vi.fn(function () { return context; }); vi.stubGlobal("AudioContext", ctor);
  const { model } = mount(3);
  expect(ctor).not.toHaveBeenCalled();
  await act(async () => { click("cadence-audio"); });
  const event = model.beats[0]!.state.derived.events[0]!;
  expect(oscillators[0]!.frequency.value).toBe(440 * Math.pow(2, (event.midi! - 69) / 12));
  expect(oscillators[0]!.start).toHaveBeenCalledWith(0.05 + event.atBeat);
  click("cadence-next"); expect(context.close).toHaveBeenCalledTimes(1);
  const held = startCadenceAudio([{ atBeat: 0, beats: 4, midi: 60, label: "Whole note" }]);
  await act(async () => {});
  expect(oscillators.at(-1)!.stop).toHaveBeenCalledWith(4.05);
  held.stop();
});
it("keeps an empty event list silent and gives an audio failure a visual fallback", () => {
  const ctor = vi.fn(function () { throw new Error("No audio device"); }); vi.stubGlobal("AudioContext", ctor);
  startCadenceAudio([]); expect(ctor).not.toHaveBeenCalled();
  const { model } = mount(); click("cadence-audio");
  expect(host.textContent).toContain(messages.learner.lesson.teaching.domains.cadence.audioUnavailable);
  expect(host.textContent).toContain(model.beats[0]!.caption);
});
