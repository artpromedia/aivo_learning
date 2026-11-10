// @vitest-environment jsdom
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTeachingDomain, getTutorShell, type Lesson, type TeachingSegment } from "@aivo/lesson-shell";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { ChronoTeachingStudio, chronoTeachingDomain } from "./index";
import { CHRONO_KINDS, type ChronoKind, type ChronoModel } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8")).learner.lesson.teaching.domains.chrono as Record<string, string>;
  return { useTranslations: () => (key: string, values?: Record<string, string | number>) => messages[key]!.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? name)) };
});

const skills: Record<ChronoKind, string> = {
  "chrono-timeline": "aivo.social-studies.1.biography-story-strip",
  "chrono-civic-process": "aivo.social-studies.1.helpers-solve-problems",
  "chrono-place-map": "aivo.social-studies.1.hot-cold-places-sort",
  "chrono-economic-choice": "aivo.social-studies.1.needs-first-shopping",
  "chrono-source-inquiry": "aivo.social-studies.1.school-then-now",
  "chrono-cause-consequence": "aivo.social-studies.10.decolonization-paths",
  "chrono-claim-check": "aivo.social-studies.4.ad-tricks-spot",
};
function generated(kind: ChronoKind, skillId = skills[kind]): TeachingSegment {
  const lesson = { title: "Social studies practice", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Look at the supplied example." }] } as Lesson;
  return getTeachingDomain("chrono")!.attach!(lesson, { tutorSlug: "chrono", templateId: "web-studio", graphSkillIds: [skillId] })!.steps[0]!.teaching!;
}
const fixtures = Object.fromEntries(CHRONO_KINDS.map((kind) => [kind, generated(kind)])) as Record<ChronoKind, TeachingSegment>;
it("keeps guided and fresh captions and headings free of choice text for every mapped skill", () => {
  const catalogue = JSON.parse(readFileSync(resolve(process.cwd(), "../../packages/skill-graphs/data/catalogue.generated.json"), "utf8")) as { skills: { id: string; subject: string }[] };
  let mapped = 0;
  const kinds = new Set<string>();
  for (const skill of catalogue.skills.filter((row) => row.subject === "social-studies")) {
    const segment = generated("chrono-source-inquiry", skill.id);
    if (!segment) continue;
    mapped += 1;
    const model = segment.model as unknown as ChronoModel;
    kinds.add(model.kind);
    for (const task of [model.guided, model.fresh]) {
      const headings = [...task.state.display.sources.map((source) => source.title), ...task.state.display.lanes.map((lane) => lane.label), ...(task.statement ? [task.statement] : [])];
      if (model.kind === "chrono-economic-choice") headings.push(task.state.display.title);
      for (const heading of headings) for (const choice of task.presentation.choices) expect(heading.toLowerCase().includes(choice.label.toLowerCase())).toBe(false);
      if (model.kind === "chrono-source-inquiry") expect(task.state.display.context).toBeUndefined();
    }
  }
  expect(mapped).toBe(502);
  expect(kinds.size).toBe(7);
});
const modelOf = (segment: TeachingSegment) => segment.model as unknown as ChronoModel;
let root: Root | null = null;
let host: HTMLDivElement;
function render(segment = fixtures["chrono-timeline"], overrides: Partial<TeachingStudioProps> = {}, onTeachingEvent?: ReturnType<typeof vi.fn>) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("chrono")!, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn(), ...overrides };
  act(() => root!.render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={onTeachingEvent}><ChronoTeachingStudio {...props} /></TeachingTelemetryProvider> : <ChronoTeachingStudio {...props} />));
  return props;
}
const button = (text: string) => { const found = [...host.querySelectorAll("button")].find((item) => item.textContent === text); expect(found, text).toBeTruthy(); return found!; };
const click = (element: HTMLElement) => act(() => element.click());
const stage = () => host.querySelector<HTMLElement>("[data-testid=chrono-studio]")?.dataset.stage;
const choose = () => click(host.querySelector<HTMLElement>("[data-testid=chrono-choice]")!);
afterEach(() => { if (root) act(() => root!.unmount()); root = null; host?.remove(); window.sessionStorage.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Chrono web studios with built-package teaching segments", () => {
  it("renders a civic evidence case and defers its evaluated reading until selection", () => {
    const segment = generated("chrono-civic-process", "aivo.social-studies.5.constitution-purpose"); const model = modelOf(segment);
    render(segment);
    expect(host.textContent).toContain(model.beats[0]!.state.display.sources[0]!.original);
    click(button("Your turn")); expect(host.textContent).toContain(model.guided.prompt);
    expect(host.querySelector("[data-testid=chrono-feedback]")).toBeNull();
    choose(); expect(host.querySelector("[data-testid=chrono-feedback]")?.textContent).toContain(model.guided.presentation.responses[0]!.explanation);
  });
  for (const kind of CHRONO_KINDS) it(`${kind}: render, guided choice, misconception, reteach and fresh task without scoring`, () => {
    const segment = fixtures[kind]; const model = modelOf(segment); const props = render(segment);
    expect(chronoTeachingDomain.kinds).toContain(kind);
    expect(host.querySelector(`[data-testid=chrono-view-${kind}]`)).not.toBeNull();
    expect(host.querySelector("[data-testid=chrono-caption]")?.textContent).toBe(model.beats[0]!.caption);
    click(button("All steps"));
    for (const beat of [...model.beats, ...model.misconception.reteach]) expect(host.textContent).toContain(beat.caption);
    click(button("Back to player")); click(button("Your turn")); expect(stage()).toBe("guided");
    expect(host.textContent!.split(model.guided.prompt)).toHaveLength(2);
    for (const heading of host.querySelectorAll("h2, h3, h4, h5, caption, [data-testid=chrono-caption]")) for (const choice of model.guided.presentation.choices) expect(heading.textContent!.toLowerCase().includes(choice.label.toLowerCase())).toBe(false);
    expect(host.querySelector("[data-testid=chrono-feedback]")).toBeNull();
    expect(button("Continue").disabled).toBe(true);
    expect([...host.querySelectorAll("[data-testid=chrono-choice]")].every((choice) => choice.getAttribute("aria-pressed") === "false")).toBe(true);
    click(button("Show a hint")); expect(host.textContent).toContain(model.guided.hints[0]);
    choose(); expect(host.querySelector("[data-testid=chrono-feedback]")?.textContent).toContain(model.guided.presentation.responses[0]!.explanation);
    expect(button("Continue").disabled).toBe(false); click(button("Continue"));
    expect(stage()).toBe("misconception"); expect(host.textContent).toContain(model.misconception.claim);
    expect(model.misconception.claim).toMatch(/^Someone says:/);
    click(button("I don't think so")); expect(host.textContent).toContain(model.misconception.explanation);
    click(button("Look at the example again")); expect(stage()).toBe("reteach");
    click(button("Try a new task")); expect(stage()).toBe("fresh"); expect(host.textContent).toContain(model.fresh.prompt);
    expect(host.querySelector("[data-testid=chrono-feedback]")).toBeNull(); expect(props.onDone).not.toHaveBeenCalled();
    choose(); click(button("Finish practice")); expect(stage()).toBe("done"); expect(props.onDone).toHaveBeenCalledTimes(1);
    click(button("Finish practice")); expect(props.onDone).toHaveBeenCalledTimes(1);
    expect(host.querySelector("[data-score], [data-correct], [aria-invalid]")).toBeNull();
  });
  it("keeps source quotations unchanged and separates supported reading and interest bridges", () => {
    const segment = structuredClone(fixtures["chrono-source-inquiry"]);
    const source = modelOf(segment).beats[0]!.state.display.sources[0]!;
    source.supportedReading = "A separate explanation of the record in plain words.";
    source.bridge = "Compare this record with a sports newsletter, without changing the original words.";
    render(segment); expect(host.querySelector("blockquote")?.textContent).toBe(source.original);
    const asides = [...host.querySelectorAll("aside")]; expect(asides).toHaveLength(2);
    expect(asides[0]!.textContent).toContain(source.supportedReading); expect(asides[1]!.textContent).toContain(source.bridge);
    expect(host.querySelector("blockquote")?.textContent).not.toContain(source.bridge);
    expect(host.textContent).toContain(source.byline); expect(host.textContent).toContain(source.citation);
  });
  it("provides an SVG key and complete text positions and symbols for the map", () => {
    const segment = fixtures["chrono-place-map"]; const map = modelOf(segment).beats[0]!.state.display.map!; render(segment);
    expect(host.querySelector("svg[role=img] title")?.textContent).toBe(modelOf(segment).beats[0]!.state.display.title);
    for (const point of map.points) { expect(host.textContent).toContain(point.positionLabel); expect(host.textContent).toContain(point.symbolLabel); }
    for (const entry of map.key) expect(host.textContent).toContain(entry.label);
  });
  it("renders the supplied economic labels as a table", () => { const segment = fixtures["chrono-economic-choice"]; render(segment); expect(host.querySelector("table")).not.toBeNull(); for (const row of modelOf(segment).beats[0]!.state.display.rows) expect(host.textContent).toContain(row.label); });
  it("supports back, replay, spoken captions and exact cursor resume", () => {
    const speak = vi.fn(); const key = "chrono-cursor"; render(fixtures["chrono-timeline"], { cursorKey: key, onSpeak: speak });
    click(button("Next step")); const model = modelOf(fixtures["chrono-timeline"]);
    expect(host.querySelector("[data-testid=chrono-caption]")?.textContent).toBe(model.beats[1]!.caption);
    click(button("Listen to this step")); expect(speak).toHaveBeenCalledWith(model.beats[1]!.caption);
    act(() => root!.unmount()); host.remove(); root = null;
    render(fixtures["chrono-timeline"], { cursorKey: key }); expect(host.querySelector("[data-testid=chrono-caption]")?.textContent).toBe(model.beats[1]!.caption);
    click(button("Back")); expect(button("Back").disabled).toBe(true); click(button("Next step")); click(button("Replay")); expect(button("Back").disabled).toBe(true);
  });
  it("offers a finish action when resuming an already-completed local cursor", () => { window.sessionStorage.setItem("done", JSON.stringify({ stage: "done", beat: 0 })); const props = render(fixtures["chrono-timeline"], { cursorKey: "done" }); click(button("Finish practice")); expect(props.onDone).toHaveBeenCalledTimes(1); });
  it("ignores corrupt saved cursors and fails gracefully for empty or unsupported models", () => {
    window.sessionStorage.setItem("bad", "not-json"); render(fixtures["chrono-timeline"], { cursorKey: "bad" }); expect(stage()).toBe("model");
    for (const model of [null, {}, { kind: "chrono-timeline", beats: [] }]) { act(() => root!.render(<ChronoTeachingStudio segment={{ ...fixtures["chrono-timeline"], model } as unknown as TeachingSegment} tutor={getTutorShell("chrono")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={vi.fn()} />)); expect(host.textContent).toContain("This example is unavailable."); }
  });
  it("honors OS reduced motion even when the explicit preference is off", () => {
    vi.useFakeTimers(); vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    render(fixtures["chrono-timeline"], { reducedMotion: false }); expect([...host.querySelectorAll("button")].some((item) => item.textContent === "Play steps")).toBe(false);
    act(() => vi.advanceTimersByTime(20000)); expect(host.querySelector("[data-testid=chrono-caption]")?.textContent).toBe(modelOf(fixtures["chrono-timeline"]).beats[0]!.caption);
  });
  it("plays and pauses the serialized beats without changing the practice state", () => { vi.useFakeTimers(); render(fixtures["chrono-timeline"], { reducedMotion: false }); click(button("Play steps")); act(() => vi.advanceTimersByTime(5000)); expect(host.querySelector("[data-testid=chrono-caption]")?.textContent).toBe(modelOf(fixtures["chrono-timeline"]).beats[1]!.caption); click(button("Pause playback")); act(() => vi.advanceTimersByTime(10000)); expect(host.querySelector("[data-testid=chrono-caption]")?.textContent).toBe(modelOf(fixtures["chrono-timeline"]).beats[1]!.caption); });
  it("does not complete while awaiting the parent transition", () => { window.sessionStorage.setItem("done", JSON.stringify({ stage: "done", beat: 0 })); const props = render(fixtures["chrono-timeline"], { cursorKey: "done", awaitingNext: true }); expect(button("Finish practice").disabled).toBe(true); click(button("Finish practice")); expect(props.onDone).not.toHaveBeenCalled(); });
});
it("records one telemetry event per teaching action with task-local counts", () => {
  const event = vi.fn(); render(undefined, {}, event);
  const press = (name: string) => click(button(name));
  const model = fixtures["chrono-timeline"].model as unknown as ChronoModel;
  expect(event.mock.calls.map((call) => call[0])).toEqual(["teaching_beat_viewed"]);
  press("Next step");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_beat_viewed")).toHaveLength(2);
  press("Your turn");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_skipped")).toHaveLength(1);
  press("Show a hint");
  for (const correct of [false, true]) {
    const index = model.guided.presentation.responses.findIndex((response) => response.accepted === correct);
    click(host.querySelectorAll<HTMLElement>("[data-testid=chrono-choice]")[index]!);
  }
  expect(event.mock.calls.filter((call) => call[0] === "teaching_guided_attempt").map((call) => call[2])).toEqual([
    expect.objectContaining({ taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 }),
    expect.objectContaining({ taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 }),
  ]);
  press("Continue"); press("I think so"); press("I don't think so");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_misconception_answered").map((call) => call[2].correct)).toEqual([false, true]);
  press("Look at the example again");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_reteach_viewed")).toHaveLength(1);
  press("Try a new task");
  const index = 0; click(host.querySelectorAll<HTMLElement>("[data-testid=chrono-choice]")[index]!);
  expect(event.mock.calls.filter((call) => call[0] === "teaching_guided_attempt").at(-1)?.[2]).toEqual(expect.objectContaining({ taskId: model.fresh.id, pickedCount: 1, correct: model.fresh.presentation.responses[0]!.accepted, hintIndex: 0 }));
});
it("does not count the final model handover as a skip or the static list as beat views", () => {
  const event = vi.fn(); render(undefined, {}, event); const press = (name: string) => click(button(name));
  press("All steps"); press("Back to player");
  expect(event).toHaveBeenCalledTimes(1);
  press("Next step"); press("Next step"); press("Your turn");
  expect(event.mock.calls.filter((call) => call[0] === "teaching_skipped")).toHaveLength(0);
  expect(event.mock.calls.filter((call) => call[0] === "teaching_beat_viewed")).toHaveLength(3);
});
