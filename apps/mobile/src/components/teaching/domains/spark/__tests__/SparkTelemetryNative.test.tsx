import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { generateSparkSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/spark";
import { getTeachingStudioForKind } from "../../registry";
import { TeachingTelemetryProvider } from "../../../TeachingTelemetry";
import type { SparkModel } from "../FairTestViewNative";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
type Spec = Parameters<typeof generateSparkSegment>[0];
const SPECS: Record<string, Spec> = {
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

function setup(kind: string, extra: Record<string, unknown> = {}, onTeachingEvent?: jest.Mock) {
  const segment = generateSparkSegment(SPECS[kind]!, { segmentId: `native-${kind}` })!;
  const Studio = getTeachingStudioForKind(kind)!;
  const props = { segment, tutorName: "Spark", tutorColor: "currentColor", interestSlug: null, large: false, awaitingNext: false, onDone: jest.fn(), ...extra };
  const studio = <Studio {...props} />;
  return { ...render(onTeachingEvent ? <TeachingTelemetryProvider stepId="teach-1" onTeachingEvent={onTeachingEvent}>{studio}</TeachingTelemetryProvider> : studio), model: segment.model as unknown as SparkModel, props };
}
function walk(api: ReturnType<typeof setup>) {
  const { getByTestId, model } = api;
  fireEvent.press(getByTestId("teaching-skip"));
  fireEvent.press(getByTestId(`teaching-choice-${(model.guided.correct + 1) % 3}`));
  fireEvent.press(getByTestId(`teaching-choice-${model.guided.correct}`));
  fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId(model.misconception.claimHolds ? "teaching-claim-yes" : "teaching-claim-no"));
  fireEvent.press(getByTestId("teaching-reteach"));
}

describe.each(Object.keys(SPECS))("SparkStudioNative %s", kind => {
  it("sends exactly one validated teaching event per learner action", () => {
    const events = jest.fn(), api = setup(kind, {}, events), { model } = api;
    const of = (type: string) => events.mock.calls.filter(([t]) => t === type).map(([, stepId, payload]) => ({ stepId, ...payload }));
    expect(of("teaching_beat_viewed")).toEqual([{ stepId: "teach-1", segmentId: `native-${kind}`, beat: 0, beatId: model.beats[0]!.id, stage: "model" }]);
    fireEvent.press(api.getByTestId("teaching-next")); expect(of("teaching_beat_viewed")).toHaveLength(2);
    walk(api);
    expect(of("teaching_skipped")).toEqual([{ stepId: "teach-1", segmentId: `native-${kind}`, stage: "model" }]);
    expect(of("teaching_guided_attempt")).toEqual([
      { stepId: "teach-1", segmentId: `native-${kind}`, taskId: model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
      { stepId: "teach-1", segmentId: `native-${kind}`, taskId: model.guided.id, pickedCount: 2, correct: true, hintIndex: 1 },
    ]);
    expect(of("teaching_misconception_answered")).toEqual([{ stepId: "teach-1", segmentId: `native-${kind}`, claimId: model.misconception.id, correct: true }]);
    expect(of("teaching_reteach_viewed")).toEqual([{ stepId: "teach-1", segmentId: `native-${kind}` }]);
  });
  it("sends nothing and still teaches without a provider", () => {
    const api = setup(kind);
    expect(() => walk(api)).not.toThrow();
    expect(api.getByTestId(`teaching-studio-reteach-${api.model.misconception.reteach[0]!.id}`)).toBeTruthy();
    if (DIAGRAM[kind]) expect(api.getAllByTestId(DIAGRAM[kind]!).length).toBeGreaterThan(0);
  });
  it("restores the server cursor at the same stage and beat and reports later moves", () => {
    const onCursorChange = jest.fn();
    const reteach = setup(kind, { initialCursor: { stage: "reteach", beat: 0 }, onCursorChange });
    expect(reteach.getByTestId(`teaching-studio-reteach-${reteach.model.misconception.reteach[0]!.id}`)).toBeTruthy();
    expect(onCursorChange).not.toHaveBeenCalled();
    reteach.unmount();
    const model = setup(kind, { initialCursor: { stage: "model", beat: 1 }, onCursorChange });
    expect(model.getByTestId(`teaching-studio-model-${model.model.beats[1]!.id}`)).toBeTruthy();
    fireEvent.press(model.getByTestId("teaching-next"));
    expect(onCursorChange).toHaveBeenLastCalledWith({ stage: "model", beat: 2 });
    model.unmount();
    expect(setup(kind, { initialCursor: { stage: "misconception", beat: 0 } }).getByTestId("teaching-studio-misconception")).toBeTruthy();
  });
  it("clamps or ignores invalid server cursors", () => {
    const api = setup(kind, { initialCursor: { stage: "model", beat: 99 } });
    expect(api.getByTestId(`teaching-studio-model-${api.model.beats[api.model.beats.length - 1]!.id}`)).toBeTruthy();
    api.unmount();
    const bad = setup(kind, { initialCursor: { stage: "unknown", beat: 3 } });
    expect(bad.getByTestId(`teaching-studio-model-${bad.model.beats[0]!.id}`)).toBeTruthy();
  });
});
