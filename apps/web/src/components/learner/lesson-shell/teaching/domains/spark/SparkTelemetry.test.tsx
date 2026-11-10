// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generateSparkSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/spark";
import { getTeachingStudioForKind } from "../registry";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import type { TeachingStudioProps } from "../../TeachingStudio";
import type { SparkModel } from "./FairTestView";
import type { FieldState } from "./FieldView";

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

type Spec = Parameters<typeof generateSparkSegment>[0];
export const STUDIO_SPECS: Record<string, Spec> = {
  fair_test: { focus: "variables", scenario: "ramp-car", gradeBand: "35" },
  measurement_lab: { focus: "read_cylinder", scenario: "water-volume-in-a-cylinder", gradeBand: "68" },
  particle_matter: { focus: "particle_model", scenario: "water-ice-liquid-and-vapor", gradeBand: "68" },
  reaction_ledger: { focus: "balance", scenario: "hydrogen-plus-oxygen-to-water", gradeBand: "912" },
  force_motion: { focus: "free_body", scenario: "two-opposing-forces-on-a-cart", gradeBand: "35" },
  energy_bar: { focus: "stores", scenario: "cart-motion-to-thermal-energy-ledger", gradeBand: "912" },
  wave_lab: { focus: "wave", scenario: "2-m-wavelength-at-3-hz", gradeBand: "68" },
  circuit_bench: { focus: "parallel", scenario: "six-volt-parallel-branches", gradeBand: "68" },
  life_process: { kind: "life_process", focus: "body_systems", scenario: "light-signal-from-eye-to-brain", gradeBand: "35" },
  inheritance_lab: { kind: "inheritance_lab", focus: "punnett", scenario: "two-heterozygous-model-pea-parents", gradeBand: "912" },
  food_web: { kind: "food_web", focus: "removal", scenario: "pond-web-with-fewer-dragonfly-larvae", gradeBand: "68" },
  rock_record: { kind: "rock_record", focus: "layers", scenario: "three-sediment-layers-cut-by-an-intrusion", gradeBand: "35" },
  sky_model: { kind: "sky_model", focus: "moon_phase", scenario: "moon-at-90-degrees-from-new", gradeBand: "68" },
  earth_cycle: { kind: "earth_cycle", focus: "weather_vs_climate", scenario: "daily-temperatures-and-30-year-means", gradeBand: "912" },
};
const DIAGRAM: Record<string, string> = { life_process: "field-pathway", inheritance_lab: "field-grid", food_web: "field-pathway", rock_record: "field-layers", sky_model: "field-sky", earth_cycle: "field-graph" };

let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => q(id).click());
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.sessionStorage.clear(); });
function render(kind: string, onTeachingEvent?: ReturnType<typeof vi.fn>) {
  const segment = generateSparkSegment(STUDIO_SPECS[kind]!, { segmentId: `telemetry-${kind}` })!;
  const Studio = getTeachingStudioForKind(kind)!;
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("spark")!, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn() };
  const studio = <Studio {...props} />;
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach-1" onTeachingEvent={onTeachingEvent}>{studio}</TeachingTelemetryProvider> : studio));
  return segment.model as unknown as SparkModel;
}
function walk(model: SparkModel) {
  click("teaching-skip");
  click(`teaching-choice-${(model.guided.correct + 1) % 3}`);
  click(`teaching-choice-${model.guided.correct}`);
  click("teaching-guided-next");
  click(model.misconception.claimHolds ? "teaching-claim-yes" : "teaching-claim-no");
  click("teaching-reteach");
}

describe.each(Object.keys(STUDIO_SPECS))("SparkStudio %s telemetry", kind => {
  it("sends exactly one validated teaching event per learner action", () => {
    const events = vi.fn();
    const model = render(kind, events);
    const of = (type: string) => events.mock.calls.filter(([t]) => t === type).map(([, stepId, payload]) => ({ stepId, ...payload }));
    expect(of("teaching_beat_viewed")).toEqual([{ stepId: "teach-1", segmentId: `telemetry-${kind}`, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    click("teaching-next");
    expect(of("teaching_beat_viewed")).toHaveLength(2);
    walk(model);
    expect(of("teaching_skipped")).toEqual([{ stepId: "teach-1", segmentId: `telemetry-${kind}`, stage: "model" }]);
    expect(of("teaching_guided_attempt")).toEqual([
      { stepId: "teach-1", segmentId: `telemetry-${kind}`, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
      { stepId: "teach-1", segmentId: `telemetry-${kind}`, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
    ]);
    expect(of("teaching_misconception_answered")).toEqual([{ stepId: "teach-1", segmentId: `telemetry-${kind}`, claimId: model.misconception.id, correct: true }]);
    expect(of("teaching_reteach_viewed")).toEqual([{ stepId: "teach-1", segmentId: `telemetry-${kind}` }]);
    expect(events.mock.calls.map(([t]) => t).filter(t => !String(t).startsWith("teaching_"))).toEqual([]);
    expect(events.mock.calls.some(([, , payload]) => JSON.stringify(payload).match(/"(?:score|mastery|answer)"/))).toBe(false);
  });
  it("sends nothing and still teaches without a provider", () => {
    const model = render(kind);
    expect(() => walk(model)).not.toThrow();
    expect(q("teaching-studio").dataset.stage).toBe("reteach");
    if (DIAGRAM[kind]) expect(q(DIAGRAM[kind]!)).toBeTruthy();
  });
});

describe("SparkStudio S09–S14 renderers", () => {
  it("hides the computed pathway stop and allele boxes in the guided task only", () => {
    const life = render("life_process") as unknown as SparkModel<FieldState>;
    const secret = life.beats[0]!.state.derived.display.nodes.find(n => n.secret)!.label;
    expect(q("field-pathway").textContent).toContain(secret);
    click("teaching-skip");
    expect(q("field-pathway").textContent).not.toContain(secret);
    act(() => root?.unmount()); host.remove();
    render("inheritance_lab");
    expect(q("field-grid").textContent).toContain("aa");
    click("teaching-skip");
    expect(q("field-grid").textContent).not.toContain("aa");
  });
});
