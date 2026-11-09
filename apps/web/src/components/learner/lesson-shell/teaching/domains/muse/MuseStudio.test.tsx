// @vitest-environment jsdom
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
  click("teaching-next"); expect(host.textContent).toContain(m.beats[1]!.caption);
  click("teaching-your-turn"); expect(q("muse-facts")).toBeNull();
  click(`teaching-choice-${(m.guided.correct + 1) % 3}`); expect(q("teaching-guided-next").disabled).toBe(true);
  click(`teaching-choice-${m.guided.correct}`); click("teaching-guided-next");
  click("teaching-claim-no"); click("teaching-reteach"); click("teaching-next"); click("teaching-your-turn");
  click(`teaching-choice-${m.misconception.fresh.correct}`); click("teaching-guided-next");
  expect(q("muse-create-next").disabled).toBe(true); click("muse-create-first"); click("muse-save");
  expect(JSON.parse(window.sessionStorage.getItem(`muse-artifact/${segment.segmentId}`)!)).toEqual({ pick: "first", reflection: "" });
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
