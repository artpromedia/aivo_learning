import type { ForceModel } from "../../src/teaching/domains/spark-forces.js";
import { describe, expect, it } from "vitest";
import { forceScenario, deriveForces, forceAnswer, forceModelSchema, FORCE_SCENARIOS, FORCE_FOCUS_ASK } from "../../src/teaching/domains/spark-forces.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { sparkChoicePosition } from "../../src/teaching/domains/spark-copy.js";

describe("SPARK force and motion", () => {
  it("checks signed forces, equilibrium, graph slopes, exact collisions, inverse square and poles", () => {
    const s = forceScenario({ focus: "free_body", scenario: FORCE_SCENARIOS.free_body[0]!, gradeBand: "68" }, FORCE_SCENARIOS.free_body[0]!);
    expect(s.derived).toMatchObject({ netX: 5, netY: 0, ax: 2.5, ay: 0, balanced: false });
    const zero = forceScenario({ focus: "free_body", scenario: FORCE_SCENARIOS.free_body[1]!, gradeBand: "68" }, FORCE_SCENARIOS.free_body[1]!);
    expect(zero.derived.motion).toBe("Constant velocity stays constant");
    expect(deriveForces({ ...zero, initialVelocity: { x: 0, y: 0 } }).motion).toBe("At rest stays at rest");
    const graph = forceScenario({ focus: "motion_graph", scenario: FORCE_SCENARIOS.motion_graph[1]!, gradeBand: "35" }, FORCE_SCENARIOS.motion_graph[1]!);
    expect(graph.derived.speeds).toEqual([1, 2, 3]); expect(graph.derived.trend).toBe("Speeding up");
    const crash = forceScenario({ focus: "momentum", scenario: FORCE_SCENARIOS.momentum[0]!, gradeBand: "912" }, FORCE_SCENARIOS.momentum[0]!);
    expect(crash.derived).toMatchObject({ momentumBefore: 2, momentumAfter: 2, finalFraction: "2/3", finalLabel: "0.67 m/s" });
    const reverse = deriveForces({ ...crash, carts: [{ name: "A", mass: 1, velocity: -1 }, { name: "B", mass: 2, velocity: 0 }] });
    expect(reverse.finalFraction).toBe("-1/3"); expect(reverse.finalLabel).toBe("-0.33 m/s");
    expect(deriveForces({ ...crash, carts: [{ name: "A", mass: 0.1, velocity: 0.1 }, { name: "B", mass: 0.2, velocity: 0 }] }).finalFraction).toBe("1/30");
    expect(forceScenario({ focus: "gravity", scenario: FORCE_SCENARIOS.gravity[0]!, gradeBand: "912" }, FORCE_SCENARIOS.gravity[0]!).derived.forceRatio).toBe(0.25);
    expect(forceScenario({ focus: "magnet", scenario: FORCE_SCENARIOS.magnet[1]!, gradeBand: "35" }, FORCE_SCENARIOS.magnet[1]!).derived.poles).toBe("Repel");
  });
  it("generates every scenario deterministically with engine answers, varied choice positions and no scoring", () => {
    for (const focus of Object.keys(FORCE_SCENARIOS) as (keyof typeof FORCE_SCENARIOS)[]) {
      expect(FORCE_SCENARIOS[focus].length).toBeGreaterThanOrEqual(3);
      for (const scenario of FORCE_SCENARIOS[focus]) {
        const spec = { focus, scenario, gradeBand: "68" as const }, options = { segmentId: `force:${focus}:${scenario}`.slice(0, 80) };
        const segment = generateSparkSegment(spec, options)!; expect(segment).not.toBeNull();
        expect(generateSparkSegment(spec, options)).toEqual(segment);
        const m = forceModelSchema.parse(segment.model); expect(m.guided.state.scenario).toBe(scenario);
        expect(m.guided.ask).toBe(FORCE_FOCUS_ASK[focus]); expect(m.misconception.claimHolds).toBe(false);
        for (const t of [m.guided, m.misconception.fresh]) { expect(t.choices[t.correct]!.label).toBe(forceAnswer(t.state, t.ask)); expect(t.correct).toBe(sparkChoicePosition(options.segmentId, t.id)); }
        expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|execute)"/);
      }
    }
  });
  it("rejects forged states, empty records, zero mass, answer leaks and exhausted alternatives", () => {
    const spec = { focus: "free_body" as const, scenario: FORCE_SCENARIOS.free_body[0]!, gradeBand: "68" as const };
    const original = forceModelSchema.parse(generateSparkSegment(spec, { segmentId: "force-errors" })!.model);
    for (const mutate of [(m: ForceModel) => { m.guided.state.derived.ax = 999; }, (m: ForceModel) => { m.guided.state.mass = 0; }, (m: ForceModel) => { m.guided.state.forces = []; }, (m: ForceModel) => { m.guided.state.gravity.distance = 0; }, (m: ForceModel) => { m.guided.choices[m.guided.correct].feedback = "leaked answer"; }]) {
      const bad = structuredClone(original); mutate(bad); expect(forceModelSchema.safeParse(bad).success).toBe(false);
    }
    expect(generateSparkSegment({ focus: "magnet", scenario: FORCE_SCENARIOS.magnet[0]!, gradeBand: "35" }, { segmentId: "avoid-poles", avoid: new Set(["attract", "repel"]) })).toBeNull();
  });
});
