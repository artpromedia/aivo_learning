// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generateSparkSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/spark";
import { getTeachingStudioForKind } from "../registry";
import type { TeachingStudioProps } from "../../TeachingStudio";
import type { SparkModel } from "./FairTestView";
import type { MeasurementState } from "./MeasurementView";
import type { MatterState } from "./MatterView";
import type { ReactionState } from "./ReactionView";
import type { WaveState, CircuitState } from "./SignalView";
import type { ForceState, EnergyState } from "./PhysicsView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs"), path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
  return { useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    let text = [...(ns?.split(".") ?? []), ...key.split(".")].reduce((cur, p) => cur?.[p], messages) ?? key;
    for (const [k, v] of Object.entries(vals ?? {})) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  } };
});
let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => q(id).click());
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.sessionStorage.clear(); });
function render(overrides: Partial<TeachingStudioProps> = {}) {
  const segment = generateSparkSegment({ focus: "variables", scenario: "ramp-car", gradeBand: "35" }, { segmentId: "web-spark" })!;
  const Studio = getTeachingStudioForKind("fair_test")!;
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("spark")!, interestSlug: "trains", largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn(), ...overrides };
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(<Studio {...props} />));
  return { props, model: props.segment.model as unknown as SparkModel };
}
describe("SparkStudio registry", () => {
  it("renders the engine waveform and completes its guided check", () => {
    const segment = generateSparkSegment({ focus: "wave", scenario: "2-m-wavelength-at-3-hz", gradeBand: "68" }, { segmentId: "web-waveform" })!;
    const model = segment.model as unknown as SparkModel<WaveState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(q("waveform")).toBeTruthy();
    expect(q("waveform").querySelector("polyline")!.getAttribute("points")).toBe(model.beats[0]!.state.derived.display.waveforms[0]!.points.map(p => `${p.x},${p.y}`).join(" "));
    click("teaching-skip"); click(`teaching-choice-${(model.guided.correct + 1) % 3}`); expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next"); expect(q("teaching-studio").dataset.stage).toBe("misconception"); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the engine ray-diagram and completes its guided check", () => {
    const segment = generateSparkSegment({ focus: "reflection", scenario: "thirty-degree-ray", gradeBand: "68" }, { segmentId: "web-ray-diagram" })!;
    const model = segment.model as unknown as SparkModel<WaveState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(q("ray-diagram")).toBeTruthy();
    expect(q("ray-diagram").querySelectorAll("line")).toHaveLength(model.beats[0]!.state.derived.display.rays.length);
    click("teaching-skip"); click(`teaching-choice-${(model.guided.correct + 1) % 3}`); expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next"); expect(q("teaching-studio").dataset.stage).toBe("misconception"); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the engine circuit-diagram and completes its guided check", () => {
    const segment = generateSparkSegment({ focus: "parallel", scenario: "six-volt-parallel-branches", gradeBand: "68" }, { segmentId: "web-circuit-diagram" })!;
    const model = segment.model as unknown as SparkModel<CircuitState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(q("circuit-diagram")).toBeTruthy();
    expect(host.textContent).toContain(model.beats[0]!.state.derived.display.parts[0]!.currentLabel);
    click("teaching-skip"); click(`teaching-choice-${(model.guided.correct + 1) % 3}`); expect(q("teaching-guided-next").disabled).toBe(true);
    expect(q("circuit-diagram").querySelector("text")).toBeNull();
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next"); expect(q("teaching-studio").dataset.stage).toBe("misconception"); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("plots the supplied distance-time points rather than solving in the renderer", () => {
    const segment = generateSparkSegment({ focus: "motion_graph", scenario: "cart-speeding-up-record", gradeBand: "35" }, { segmentId: "web-graph" })!;
    const model = segment.model as unknown as SparkModel<ForceState>;
    render({ segment, interestSlug: undefined });
    expect(q("motion-graph").querySelectorAll("circle")).toHaveLength(4);
    expect(q("motion-graph").querySelector("circle")!.getAttribute("cx")).toBe(String(model.beats[0]!.state.derived.display.graph!.points[0]!.x));
  });
  it("renders scaled free-body arrows and completes the force guided check", () => {
    const segment = generateSparkSegment({ focus: "free_body", scenario: "two-opposing-forces-on-a-cart", gradeBand: "35" }, { segmentId: "web-forces" })!;
    expect(getTeachingStudioForKind("force_motion")).toBeTruthy();
    const model = segment.model as unknown as SparkModel<ForceState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(host.querySelectorAll('[data-testid="force-arrow"]')).toHaveLength(model.beats[0]!.state.derived.display.arrows.length);
    expect(q("force-arrow").querySelector("line")!.getAttribute("x2")).toBe(String(model.beats[0]!.state.derived.display.arrows[0]!.x2));
    click("teaching-skip"); click(`teaching-choice-${(model.guided.correct + 1) % 3}`); expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next"); expect(q("teaching-studio").dataset.stage).toBe("misconception"); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders engine-scaled energy bars and completes the energy guided check", () => {
    const segment = generateSparkSegment({ focus: "stores", scenario: "cart-motion-to-thermal-energy-ledger", gradeBand: "912" }, { segmentId: "web-energy" })!;
    expect(getTeachingStudioForKind("energy_bar")).toBeTruthy();
    const model = segment.model as unknown as SparkModel<EnergyState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(host.querySelectorAll('[data-testid="energy-bar"]')).toHaveLength(model.beats[0]!.state.derived.display.bars.length);
    expect(q("energy-bar").getAttribute("height")).toBe(String(model.beats[0]!.state.derived.display.bars[0]!.height));
    click("teaching-skip"); click(`teaching-choice-${(model.guided.correct + 1) % 3}`); expect(q("teaching-hint")).toBeTruthy();
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next"); expect(q("teaching-studio").dataset.stage).toBe("misconception"); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the particle model from engine points and completes its guided check", () => {
    const segment = generateSparkSegment({ focus: "particle_model", scenario: "water-ice-liquid-and-vapor", gradeBand: "68" }, { segmentId: "web-matter" })!;
    expect(getTeachingStudioForKind("particle_matter")).toBeTruthy();
    const model = segment.model as unknown as SparkModel<MatterState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(q("spark-matter")).toBeTruthy();
    expect(host.querySelectorAll('[data-testid="matter-particle"]')).toHaveLength(model.beats[0]!.state.derived.display.points.length);
    click("teaching-skip");
    click(`teaching-choice-${(model.guided.correct + 1) % 3}`);
    expect(q("teaching-hint").textContent).toContain(model.guided.choices[(model.guided.correct + 1) % 3]!.feedback);
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next");
    expect(q("teaching-studio").dataset.stage).toBe("misconception");
    expect(props.onDone).not.toHaveBeenCalled();
  });
  it("renders the reaction equation ledger and completes its guided check", () => {
    const segment = generateSparkSegment({ focus: "balance", scenario: "hydrogen-plus-oxygen-to-water", gradeBand: "912" }, { segmentId: "web-reaction" })!;
    expect(getTeachingStudioForKind("reaction_ledger")).toBeTruthy();
    const model = segment.model as unknown as SparkModel<ReactionState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(q("science-ledger").querySelectorAll("tbody tr")).toHaveLength(model.beats[0]!.state.derived.display.ledger.length);
    expect(q("spark-reactions").textContent).toContain("2H2 + O2 → 2H2O");
    expect(q("spark-reactions").querySelectorAll("sub")).toHaveLength(3);
    click("teaching-skip"); click(`teaching-choice-${(model.guided.correct + 1) % 3}`);
    expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`); click("teaching-guided-next");
    expect(q("teaching-studio").dataset.stage).toBe("misconception");
    expect(props.onDone).not.toHaveBeenCalled();
  });
  it("models before choices, walks every stage, and only completes on Done", () => {
    const { props, model } = render();
    expect(q("spark-fair-test")).toBeTruthy();
    expect(q("teaching-choice-0")).toBeNull();
    click("teaching-next"); click("teaching-skip");
    const wrong = (model.guided.correct + 1) % 3;
    click(`teaching-choice-${wrong}`);
    const nouns = model.themes!.find(theme => theme.variant === "trains")!.nouns;
    const expectedFeedback = Object.entries(nouns).reduce((text, [from, to]) => text.replaceAll(from, to), model.guided.choices[wrong]!.feedback!);
    expect(q("teaching-hint").textContent).toContain(expectedFeedback);
    expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`);
    expect(q("teaching-guided-right")).toBeTruthy(); click("teaching-guided-next");
    expect(q("teaching-studio").dataset.stage).toBe("misconception");
    click("teaching-claim-no"); click("teaching-reteach");
    expect(q("teaching-studio").dataset.stage).toBe("reteach"); click("teaching-your-turn");
    expect(q("teaching-studio").dataset.stage).toBe("fresh");
    click(`teaching-choice-${model.misconception.fresh.correct}`); click("teaching-guided-next");
    expect(q("teaching-studio").dataset.stage).toBe("done"); expect(props.onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done"); expect(props.onDone).toHaveBeenCalledTimes(1);
  });
  it("supports plain copy, a static view, reduced motion, and exact cursor restore", () => {
    render({ cursorKey: "spark-cursor" });
    expect(host.textContent).toContain("Toy trains"); click("teaching-use-plain"); expect(host.textContent).toContain("Toy cars");
    const buttons = [...host.querySelectorAll("button")];
    expect(buttons.find(b => b.textContent === "Play")?.disabled).toBe(true);
    act(() => buttons.find(b => b.textContent === "See all steps")!.click()); expect(q("teaching-static")).toBeTruthy();
    act(() => [...host.querySelectorAll("button")].find(b => b.textContent === "Back to one step at a time")!.click());
    click("teaching-next"); expect(JSON.parse(sessionStorage.getItem("spark-cursor")!).beat).toBe(1);
  });
  it("keeps Done disabled while the parent is advancing", () => {
    window.sessionStorage.setItem("done", JSON.stringify({ stage: "done", beat: 0 }));
    const { props } = render({ cursorKey: "done", awaitingNext: true });
    expect(q("teaching-done").disabled).toBe(true); click("teaching-done"); expect(props.onDone).not.toHaveBeenCalled();
  });
  it("shows the claim alongside evidence during the guided claim check", () => {
    const segment = generateSparkSegment({ focus: "evidence", scenario: "ramp-car", gradeBand: "35" }, { segmentId: "web-claim" })!;
    const { model } = render({ segment, interestSlug: undefined });
    click("teaching-skip");
    expect(q("spark-fair-test").textContent).toContain(model.guided.state.claimText);
    expect(q("spark-fair-test").textContent).toContain(model.guided.state.evidence[0]!.text);
  });
  it("renders engine-derived instrument ticks and walks the measurement guided task", () => {
    const segment = generateSparkSegment({ focus: "read_cylinder", scenario: "water-volume-in-a-cylinder", gradeBand: "68" }, { segmentId: "web-measurement" })!;
    const model = segment.model as unknown as SparkModel<MeasurementState>;
    const { props } = render({ segment, interestSlug: undefined });
    expect(q("spark-measurement")).toBeTruthy();
    expect(q("measurement-instrument").querySelectorAll('[data-testid="measurement-tick"]')).toHaveLength(model.beats[0]!.state.derived.ticks.length);
    click("teaching-skip");
    click(`teaching-choice-${(model.guided.correct + 1) % 3}`);
    expect(q("teaching-hint").textContent).toContain(model.guided.choices[(model.guided.correct + 1) % 3]!.feedback);
    expect(q("teaching-guided-next").disabled).toBe(true);
    click(`teaching-choice-${model.guided.correct}`);
    click("teaching-guided-next");
    expect(q("teaching-studio").dataset.stage).toBe("misconception");
    expect(props.onDone).not.toHaveBeenCalled();
  });
  it("keeps preschool rendered chrome and narration free of older-grade terminology", () => {
    const segment = generateSparkSegment({ focus: "observations", scenario: "plant-light", gradeBand: "prek2" }, { segmentId: "web-small" })!;
    render({ segment, interestSlug: undefined });
    expect(host.textContent).toContain("What we saw");
    expect(host.textContent).not.toMatch(/\b(?:mean|range|inference|factor|trial)s?\b/i);
    click("teaching-skip");
    expect(host.textContent).not.toMatch(/\b(?:mean|range|inference|factor|trial)s?\b/i);
  });
});
