import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
// @vitest-environment jsdom
import { museGuidedParticipation } from "./MuseEvidence";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generateMuseSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/muse";
import { getTeachingStudioForKind } from "../registry";
import { MuseStudio } from "./MuseStudio";
import { MuseStateView, type DisplayModel } from "./MuseStateView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs"), path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8"));
  return { useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
    let text = [...ns.split("."), ...key.split(".")].reduce((cur, p) => cur?.[p], messages) ?? key;
    for (const [k, v] of Object.entries(vals ?? {})) text = text.replaceAll(`{${k}}`, String(v)); return text;
  } };
});
let root: Root, host: HTMLDivElement;
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => q(id).click());
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.sessionStorage.clear(); });
for (const kind of ["composition_canvas", "color_lab"] as const) it(`${kind}: models, guides, recovers and saves unscored creation`, () => {
  const segment = generateMuseSegment({ kind, focus: kind === "color_lab" ? "mix" : "overlap", scenario: kind === "color_lab" ? "paint-swatches" : "paper-garden", gradeBand: "35" }, { segmentId: `web-${kind}` })!;
  const m = segment.model as unknown as DisplayModel, onDone = vi.fn();
  expect(getTeachingStudioForKind(kind)).toBe(MuseStudio);
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStudio segment={segment} tutor={getTutorShell("muse")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
  expect(q(kind === "color_lab" ? "muse-swatches" : "muse-canvas")).toBeTruthy();
  expect(host.textContent).toContain(m.beats[0]!.caption);
  expect(host.textContent).not.toMatch(/position \d+, \d+|layer \d+/);
  click("teaching-next"); expect(host.textContent).toContain(m.beats[1]!.caption);
  click("teaching-your-turn"); expect(q("muse-facts")).toBeNull();
  click(`teaching-choice-${(m.guided.correct + 1) % 3}`); expect(q("teaching-guided-next").disabled).toBe(true);
  click(`teaching-choice-${m.guided.correct}`); click("teaching-guided-next");
  click("teaching-claim-no"); click("teaching-reteach"); click("teaching-next"); click("teaching-your-turn");
  click(`teaching-choice-${m.misconception.fresh.correct}`); click("teaching-guided-next");
  expect(q("muse-create-next").disabled).toBe(true); click("muse-create-first"); click("muse-save");
  expect(JSON.parse(window.sessionStorage.getItem(`muse-artifact/${segment.segmentId}`)!)).toEqual({ pick: "first", reflection: "", guidedEvidence: ["guided", "fresh"].map(taskId => ({ taskId, stage: "guided", purpose: "practice", kind: "participation", masteryEligible: false, practice: null })) });
  expect(onDone).not.toHaveBeenCalled(); click("muse-create-next"); click("teaching-done"); expect(onDone).toHaveBeenCalledOnce();
});
for (const realized of [false, true]) it(`server realization ${realized}: preserves picture ownership`, () => {
  const generated = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "realization" })!;
  const model = generated.model as unknown as DisplayModel;
  model.themes!.push({ variant: "cats", label: "Cats", nouns: { "I begin with": "Client theme marker" } });
  const segment = { ...generated, ...(realized ? { realization: { variant: "server" } } : {}) };
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStudio segment={segment} tutor={{ name: "Muse" } as any} interestSlug="cats" largeText={false} reducedMotion awaitingNext={false} onDone={() => {}} />));
  if (realized) { expect(q("teaching-use-plain")).toBeNull(); expect(q("teaching-caption")!.textContent).not.toContain("Client theme marker"); }
  else { expect(q("teaching-caption")!.textContent).toContain("Client theme marker"); click("teaching-use-plain"); expect(q("teaching-caption")!.textContent).not.toContain("Client theme marker"); }
});
it("shows tint inputs without an unrelated parent paint, shadow or result", () => {
  const segment = generateMuseSegment({ kind: "color_lab", focus: "tint", scenario: "garden", gradeBand: "35" }, { segmentId: "tint-inputs" })!;
  const model = segment.model as unknown as DisplayModel;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStateView state={model.guided.state} focus="tint" task />));
  expect(q("muse-parent-swatches")!.textContent).toContain("Red");
  expect(q("muse-parent-swatches")!.textContent).not.toContain("Yellow");
  expect(q("muse-parent-swatches")!.querySelector("rect")!.getAttribute("fill")).toContain("30%");
  expect(q("muse-light")).toBeNull(); expect(q("muse-facts")).toBeNull();
  expect(host.textContent).toContain("white");
});
for (const focus of ["idea_variation", "analogous", "simultaneous_contrast", "value_scale", "monochrome"] as const) it(`${focus}: exposes source evidence without answer facts`, () => {
  const kind = focus === "idea_variation" ? "composition_canvas" : "color_lab";
  const segment = generateMuseSegment({ kind, focus, scenario: "garden", gradeBand: "35" }, { segmentId: focus })!;
  const model = segment.model as unknown as DisplayModel;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStateView state={model.guided.state} task />));
  expect(q("muse-facts")).toBeNull();
  if (focus === "idea_variation") {
    expect(host.textContent).toContain("Draft two: Cat above Shed");
    expect([...host.querySelectorAll('[data-testid="muse-plan"] circle')].map(p => p.getAttribute("cy"))).toEqual(["54", "16", "54"]);
  }
  if (focus === "analogous") expect(host.textContent).toContain("Red-orange");
  if (focus === "simultaneous_contrast") expect(host.textContent).toContain("Red on Blue");
  if (focus === "value_scale") expect(host.textContent).toContain("13579");
  if (focus === "monochrome") { expect(host.textContent).toContain("13579"); expect(host.textContent).toContain("Red"); }
});

for (const [kind, focus, studio] of [
  ["drawing_stages", "line_weight", "drawing"],
  ["paint_layers", "watercolor_effects", "painting"],
  ["collage_board", "repair", "collage"],
  ["print_matrix", "two_attribute_repeat", "printing"],
  ["form_builder", "stability", "sculpture"],
  ["weave_loom", "plain_weave", "craft"],
  ["frame_sequence", "crop_subject", "photo"],
  ["layout_hierarchy", "contrast_access", "layout"],
  ["plan_model", "plan_check", "planning"],
  ["artwork_context", "purpose", "context"],
  ["critique_board", "observe_before_preference", "critique"],
  ["portfolio_curation", "selection_criteria", "portfolio"],
] as const) it(kind + ": renders source evidence, guides recovery and saves a complete unscored plan", () => {
  const segment = generateMuseSegment({ kind, focus, scenario: "garden", gradeBand: "35" }, { segmentId: "batch-two-" + kind })!;
  const m = segment.model as unknown as DisplayModel, onDone = vi.fn();
  expect(getTeachingStudioForKind(kind)).toBe(MuseStudio);
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStudio segment={segment} tutor={getTutorShell("muse")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
  expect(q("muse-" + studio)).toBeTruthy();
  const pictures = () => [...q("muse-" + studio).querySelectorAll("svg")].map(svg => svg.outerHTML).join("");
  const firstPicture = pictures();
  for (let i = 1; i < m.beats.length; i++) click("teaching-next");
  expect(pictures()).not.toBe(firstPicture);
  click("teaching-your-turn");
  expect(q("muse-facts")).toBeNull();
  expect(q("muse-" + studio).textContent).not.toContain(m.guided.choices[m.guided.correct]!.label);
  const wrong = (m.guided.correct + 1) % 3;
  click("teaching-choice-" + wrong);
  expect(host.textContent).toContain(m.guided.choices[wrong]!.feedback);
  click("teaching-choice-" + m.guided.correct); click("teaching-guided-next");
  click("teaching-claim-no"); click("teaching-reteach");
  for (let i = 1; i < m.misconception.reteach.length; i++) click("teaching-next");
  click("teaching-your-turn");
  click("teaching-choice-" + m.misconception.fresh.correct); click("teaching-guided-next");
  click("muse-create-first"); click("muse-save");
  const artifact = JSON.parse(window.sessionStorage.getItem("muse-artifact/" + segment.segmentId)!);
  expect(artifact.state).toEqual(m.create.options[0]!.state);
  expect(artifact).not.toHaveProperty("score");
  expect(artifact).not.toHaveProperty("mastery");
  if (kind === "collage_board") expect(artifact.state.data.pieces.every((p: { source: string }) => p.source.length > 0)).toBe(true);
  click("muse-create-next"); click("teaching-done");
  expect(onDone).toHaveBeenCalledOnce();
});
it("keeps a new studio artifact unsaved when local storage is unavailable, then allows a retry", () => {
  const segment = generateMuseSegment({ kind: "collage_board", focus: "repair", scenario: "harbor", gradeBand: "prek2" }, { segmentId: "storage-failure" })!;
  const m = segment.model as unknown as DisplayModel;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStudio segment={segment} tutor={getTutorShell("muse")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={() => {}} />));
  click("teaching-skip"); click("teaching-choice-" + m.guided.correct); click("teaching-guided-next");
  click("teaching-claim-no"); click("teaching-reteach"); click("teaching-next"); click("teaching-your-turn");
  click("teaching-choice-" + m.misconception.fresh.correct); click("teaching-guided-next"); click("muse-create-first");
  const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  click("muse-save"); expect(q("muse-create-next").disabled).toBe(true);
  storage.mockRestore(); click("muse-save"); expect(q("muse-create-next").disabled).toBe(false);
});

it("renders a notes-only process panel without an empty SVG", () => {
  const segment = generateMuseSegment({ kind: "paint_layers", focus: "acrylic_stages", scenario: "garden", gradeBand: "35" }, { segmentId: "notes-only" })!;
  const state = (segment.model as unknown as DisplayModel).guided.state;
  if (!("studio" in state)) throw new Error("Expected a workshop state");
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  act(() => root.render(<MuseStateView state={state} focus="acrylic_stages" task />));
  expect(host.textContent).toContain("Recorded process");
  expect(host.querySelectorAll('[data-testid="muse-workshop-panel"]').length).toBe(state.visual.filter(p => p.marks.length > 0).length);
  expect(host.textContent).toContain("underlayer is allowed to dry");
});

it("classifies local guided records as participation without inventing a worked model", () => {
  for (const id of ["guided", "fresh"]) {
    expect(museGuidedParticipation({ id, stage: "guided", purpose: "practice" })).toEqual({ taskId: id, stage: "guided", purpose: "practice", kind: "participation", masteryEligible: false, practice: null });
  }
});

for (const provided of [false, true]) it(`telemetry provider ${provided}: emits one unscored event per action, or no events without a provider`, () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "muse-events" })!;
  const m = segment.model as unknown as DisplayModel, send = vi.fn();
  const studio = <MuseStudio segment={segment} tutor={getTutorShell("muse")!} reducedMotion interestSlug={null} largeText={false} awaitingNext={false} onDone={() => {}} />;
  const tree = provided ? <TeachingTelemetryProvider stepId="art-step" onTeachingEvent={send}>{studio}</TeachingTelemetryProvider> : studio;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host); act(() => root.render(<React.StrictMode>{tree}</React.StrictMode>)); const press = click; const has = q;
  const events = (name: string) => send.mock.calls.filter(args => args[0] === name);
  expect(events("teaching_beat_viewed")).toHaveLength(provided ? 1 : 0);
  while (has("teaching-next")) press("teaching-next");
  press("teaching-skip");
  press(`teaching-choice-${(m.guided.correct + 1) % 3}`);
  press(`teaching-choice-${m.guided.correct}`);
  press("teaching-guided-next");
  press("teaching-claim-no"); press("teaching-claim-yes"); press("teaching-reteach");
  while (has("teaching-next")) press("teaching-next");
  press("teaching-your-turn");
  press(`teaching-choice-${m.misconception.fresh.correct}`);
  if (!provided) { expect(send).not.toHaveBeenCalled(); return; }
  expect(events("teaching_skipped")).toEqual([["teaching_skipped", "art-step", { segmentId: segment.segmentId, stage: "model" }]]);
  expect(events("teaching_guided_attempt").map(args => args[2])).toEqual([
    { segmentId: segment.segmentId, taskId: m.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: m.guided.id, pickedCount: 1, correct: true, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: m.misconception.fresh.id, pickedCount: 1, correct: true, hintIndex: 0 },
  ]);
  expect(events("teaching_misconception_answered").map(args => args[2].correct)).toEqual([!m.misconception.claimHolds, m.misconception.claimHolds]);
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  const views = events("teaching_beat_viewed").map(args => args[2]);
  expect(views.map(p => p.beatId)).toEqual([...m.beats, ...m.misconception.reteach].map(b => b.id));
  expect(views.map(p => p.beat)).toEqual(views.map((_, index) => index));
  expect(send.mock.calls.every(args => args[1] === "art-step")).toBe(true);
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/mastery|score|reflection/);
});
it("reports every static model and reteach beat once without double counting the current beat", () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "muse-static-events" })!;
  const m = segment.model as unknown as DisplayModel, send = vi.fn();
  const tree = <TeachingTelemetryProvider stepId="static-step" onTeachingEvent={send}><MuseStudio segment={segment} tutor={getTutorShell("muse")!} reducedMotion interestSlug={null} largeText={false} awaitingNext={false} onDone={() => {}} /></TeachingTelemetryProvider>;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host); act(() => root.render(tree)); act(() => (Array.from(host.querySelectorAll("button")).find(b => b.textContent === "See all steps")!).click());
  const views = send.mock.calls.filter(args => args[0] === "teaching_beat_viewed");
  expect(views).toHaveLength(m.beats.length + m.misconception.reteach.length);
  expect(new Set(views.map(args => args[2].beat)).size).toBe(views.length);
  expect(send.mock.calls.filter(args => args[0] === "teaching_reteach_viewed")).toHaveLength(1);
});
