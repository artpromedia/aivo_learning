import type { EnergyModel } from "../../src/teaching/domains/spark-energy.js";
import { describe, expect, it } from "vitest";
import { energyScenario, deriveEnergy, energyAnswer, energyModelSchema, ENERGY_SCENARIOS, ENERGY_FOCUS_ASK } from "../../src/teaching/domains/spark-energy.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";

describe("SPARK energy account", () => {
  it("checks KE, gravitational energy, efficiency, Q, mixing and thermal direction", () => {
    for (const offset of [0, 1, 2]) {
      expect(energyScenario({ focus: "heating", scenario: "two-model-surfaces-in-sun-and-shade", gradeBand: "prek2" }, "two-model-surfaces-in-sun-and-shade", offset).warmingSource).toBe("sun");
    }
    const s = energyScenario({ focus: "ke", scenario: ENERGY_SCENARIOS.ke[0]!, gradeBand: "912" }, ENERGY_SCENARIOS.ke[0]!);
    expect(s.derived.kinetic).toBe(9); expect(deriveEnergy({ ...s, speed: 6 }).kinetic).toBe(36);
    expect(deriveEnergy({ ...s, mass: 2, height: 1 }).gravitational).toBe(19.6);
    expect(deriveEnergy({ ...s, input: 100, useful: 60 }).efficiency).toBe(60);
    expect(deriveEnergy({ ...s, input: 100, useful: 0 }).efficiency).toBe(0);
    expect(s.derived.heat).toBe(4180);
    const mix = energyScenario({ focus: "mixing", scenario: ENERGY_SCENARIOS.mixing[0]!, gradeBand: "912" }, ENERGY_SCENARIOS.mixing[0]!);
    expect(mix.derived.mixedTemperature).toBeCloseTo(100 / 3, 12); expect(mix.derived.hotLoss).toBeCloseTo(mix.derived.coldGain, 8);
    expect(deriveEnergy({ ...s, contact: [60, 20] }).conduction).toBe("From 60 °C to 20 °C");
    expect(deriveEnergy({ ...s, contact: [20, 20] }).conduction).toBe("No net heat transfer: temperatures are equal");
    const empty = Object.fromEntries(Object.keys(s.storesBefore).map(key => [key, 0])) as typeof s.storesBefore;
    expect(deriveEnergy({ ...s, storesBefore: empty, storesAfter: empty, surroundings: 0 })).toMatchObject({ before: 0, after: 0, conserved: true });
  });
  it("generates every scenario deterministically with complete accounts and fresh engine answers", () => {
    for (const focus of Object.keys(ENERGY_SCENARIOS) as (keyof typeof ENERGY_SCENARIOS)[]) {
      expect(ENERGY_SCENARIOS[focus].length).toBeGreaterThanOrEqual(3);
      for (const scenario of ENERGY_SCENARIOS[focus]) {
        const spec = { focus, scenario, gradeBand: "912" as const }, options = { segmentId: `energy:${focus}:${scenario}`.slice(0, 80) };
        const segment = generateSparkSegment(spec, options)!; expect(segment).not.toBeNull(); expect(generateSparkSegment(spec, options)).toEqual(segment);
        const m = energyModelSchema.parse(segment.model); expect(m.guided.state.scenario).toBe(scenario); expect(m.guided.ask).toBe(ENERGY_FOCUS_ASK[focus]);
        expect(m.misconception.claimHolds).toBe(false);
        for (const t of [m.guided, m.misconception.fresh]) { expect(t.choices[t.correct]!.label).toBe(energyAnswer(t.state, t.ask)); expect(t.state.derived.conserved).toBe(true); }
        expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|execute)"/);
      }
    }
  });
  it("rejects incomplete accounts, empty stores, invalid efficiencies and leaked feedback", () => {
    const original = energyModelSchema.parse(generateSparkSegment({ focus: "mixing", scenario: ENERGY_SCENARIOS.mixing[0]!, gradeBand: "912" }, { segmentId: "energy-errors" })!.model);
    for (const mutate of [(m: EnergyModel) => { m.guided.state.derived.mixedTemperature = 0; }, (m: EnergyModel) => { m.guided.state.storesBefore = {}; }, (m: EnergyModel) => { m.guided.state.surroundings += 1; }, (m: EnergyModel) => { m.guided.state.useful = m.guided.state.input + 1; }, (m: EnergyModel) => { m.guided.state.mixing[0].mass = 0; }, (m: EnergyModel) => { m.guided.choices[m.guided.correct].feedback = "answer leak"; }]) {
      const bad = structuredClone(original); mutate(bad); expect(energyModelSchema.safeParse(bad).success).toBe(false);
    }
    const avoided = generateSparkSegment({ focus: "mixing", scenario: ENERGY_SCENARIOS.mixing[0]!, gradeBand: "912" }, { segmentId: "avoid-temperature", avoid: new Set(["33.33 °c", "40.00 °c", "50.00 °c"]) });
    expect(avoided).toBeNull();
  });
});
