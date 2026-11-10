import { describe, expect, it } from "vitest";
import { MATTER_SCENARIOS, MATTER_FOCUS_ASK, PHASE_POINTS, ELEMENTS, deriveMatter, matterScenario, matterAnswer, matterModelSchema, generateMatterModel, type MatterSpec } from "../../src/teaching/domains/spark-matter.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { sparkChoicePosition } from "../../src/teaching/domains/spark-copy.js";

describe("SPARK matter", () => {
  it("derives real phase boundaries, density ties, closed mass, isotopes and charge", () => {
    expect(PHASE_POINTS).toEqual({ water: [0, 100], ethanol: [-114, 78], iron: [1538, 2862], nitrogen: [-210, -196] });
    expect(ELEMENTS).toHaveLength(20);
    const s = matterScenario({ focus: "state_change", scenario: MATTER_SCENARIOS.state_change[0]!, gradeBand: "68" }, MATTER_SCENARIOS.state_change[0]!);
    for (const [temperature, phase] of [[-10, "solid"], [0, "solid and liquid"], [20, "liquid"], [100, "liquid and gas"], [110, "gas"]] as const) expect(deriveMatter({ ...s, temperature }).phase).toBe(phase);
    expect(deriveMatter({ ...s, substance: "iron", temperature: 1600 }).phase).toBe("liquid");
    const density = matterScenario({ focus: "density", scenario: "equal-to-water-block", gradeBand: "68" }, "equal-to-water-block");
    expect(density.derived.densityLabel).toBe("1.00 g/cm³");
    expect(density.derived.buoyancy).toBe("Neither floats up nor sinks in this model");
    const atom = matterScenario({ focus: "atom", scenario: "sodium-with-11-protons", gradeBand: "912" }, "sodium-with-11-protons");
    expect(atom.derived).toMatchObject({ symbol: "Na", element: "Sodium", massNumber: 23, charge: 1 });
    expect(atom.derived.display.shells.reduce((sum, shell) => sum + shell.electrons.length, 0)).toBe(10);
    expect(deriveMatter({ ...atom, atom: { ...atom.atom, neutrons: 13 } })).toMatchObject({ massNumber: 24, charge: 1 });
    const mass = matterScenario({ focus: "conservation", scenario: MATTER_SCENARIOS.conservation[0]!, gradeBand: "35" }, MATTER_SCENARIOS.conservation[0]!);
    expect(mass.derived.before).toBe(45); expect(mass.derived.after).toBe(45);
    expect(deriveMatter({ ...mass, massesBefore: [0.1, 0.2], massesAfter: [0.3] })).toMatchObject({ before: 0.3, after: 0.3 });
    expect(deriveMatter({ ...mass, massesBefore: [0.0001], massesAfter: [0.0001] }).after).toBe(0.0001);
  });
  it("generates every focus deterministically with three scenarios and consistent engines", () => {
    for (const [focus, scenarios] of Object.entries(MATTER_SCENARIOS)) {
      expect(scenarios.length).toBeGreaterThanOrEqual(3);
      const spec = { focus, scenario: scenarios[0]!, gradeBand: "68" } as MatterSpec;
      for (const scenario of scenarios) {
        const segment = generateSparkSegment({ ...spec, scenario }, { segmentId: `matter-${focus}` });
        expect(segment, `${focus}: ${scenario}`).not.toBeNull();
        const model = matterModelSchema.parse(segment!.model);
        expect(generateSparkSegment({ ...spec, scenario }, { segmentId: `matter-${focus}` })).toEqual(segment);
        expect(model.guided.ask).toBe(MATTER_FOCUS_ASK[spec.focus]);
        for (const task of [model.guided, model.misconception.fresh]) {
          expect(task.correct).toBe(sparkChoicePosition(`matter-${focus}`, task.id));
          expect(task.choices[task.correct]!.label).toBe(matterAnswer(task.state, task.ask));
        }
      }
    }
  });
  it("rejects forged facts, invalid atoms, lost mass, empty records and scoring", () => {
    const m = generateMatterModel({ focus: "atom", scenario: MATTER_SCENARIOS.atom[0]!, gradeBand: "912" }, MATTER_SCENARIOS.atom[0]!, MATTER_SCENARIOS.atom[1]!, "tamper");
    for (const mutate of [(x: typeof m) => { x.guided.state.derived.charge = 99; }, (x: typeof m) => { x.guided.correct = (x.guided.correct + 1) % 3; }, (x: typeof m) => { x.guided.choices[x.guided.correct]!.feedback = "Leaked answer"; }, (x: typeof m) => { x.guided.state.atom.protons = 21; }, (x: typeof m) => { x.guided.state.massesAfter = [0]; }, (x: typeof m) => { x.guided.state.massesBefore = []; }]) {
      const copy = structuredClone(m); mutate(copy); expect(matterModelSchema.safeParse(copy).success).toBe(false);
    }
    expect(matterModelSchema.safeParse({ ...m, score: 1 }).success).toBe(false);
    expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery|execute)"/);
    expect(generateSparkSegment({ focus: "atom", scenario: "unknown", gradeBand: "68" }, { segmentId: "bad" })).toBeNull();
  });
  it("avoids scored/final labels and keeps preschool models observable", () => {
    const spec: MatterSpec = { focus: "conservation", scenario: MATTER_SCENARIOS.conservation[0]!, gradeBand: "35" };
    const first = matterModelSchema.parse(generateSparkSegment(spec, { segmentId: "avoid" })!.model);
    const answer = first.guided.choices[first.guided.correct]!.label;
    const next = matterModelSchema.parse(generateSparkSegment(spec, { segmentId: "avoid", avoid: new Set([answer]) })!.model);
    expect([next.guided, next.misconception.fresh].map(t => t.choices[t.correct]!.label)).not.toContain(answer);
    const small = matterModelSchema.parse(generateSparkSegment({ focus: "properties", scenario: MATTER_SCENARIOS.properties[0]!, gradeBand: "prek2" }, { segmentId: "small" })!.model);
    expect(small.guided.ask).toBe("sort");
    expect([...small.beats.map(b => b.caption), small.guided.prompt, small.misconception.prompt].join(" ")).not.toMatch(/\b(?:particle|atom|mean|range|inference|factor|trial)s?\b/i);
    const heat = matterModelSchema.parse(generateSparkSegment({ focus: "particle_model", scenario: MATTER_SCENARIOS.particle_model[0]!, gradeBand: "68" }, { segmentId: "heat" })!.model);
    expect(heat.misconception.state.temperature).toBeGreaterThan(heat.guided.state.temperature);
    expect(heat.misconception.state.derived.display.points.map(p => p.radius)).toEqual(heat.guided.state.derived.display.points.map(p => p.radius));
  });
});
