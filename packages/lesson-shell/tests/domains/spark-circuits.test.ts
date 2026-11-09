import { describe, expect, it } from "vitest";
import { circuitScenario, deriveCircuits, circuitStateSchema, circuitModelSchema, CIRCUIT_SCENARIOS, CIRCUIT_FOCUS_ASK, type CircuitFocus, type CircuitModel } from "../../src/teaching/domains/spark-circuits.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";

describe("SPARK circuit bench", () => {
  it("checks series, parallel, branches, open/short faults, power, cores and induction", () => {
    const s = circuitScenario({ focus: "series", scenario: CIRCUIT_SCENARIOS.series[0]!, gradeBand: "912" }, CIRCUIT_SCENARIOS.series[0]!);
    expect(s.derived.totalR).toBe(6); expect(s.derived.currentLabel).toBe("1.00 A"); expect(s.derived.branchCurrents).toEqual([1, 1]); expect(s.derived.powerLabel).toBe("6.00 W");
    expect(deriveCircuits({ ...s, battery: 2.01, resistors: [2] }).currentLabel).toBe("1.01 A");
    expect(deriveCircuits({ ...s, coils: [{ turns: 3, current: 0.1, core: "none" }, { turns: 1, current: 0.3, core: "none" }] }).strength).toBe("Equal modeled strength");
    expect(deriveCircuits({ ...s, coils: [{ turns: 100, current: 0, core: "iron" }, { turns: 100, current: 0, core: "none" }] }).strength).toBe("Equal modeled strength");
    expect(deriveCircuits({ ...s, switchClosed: false }).lit).toEqual([false, false]);
    expect(deriveCircuits({ ...s, fault: "short" }).current).toBeNull(); expect(deriveCircuits({ ...s, fault: "short" }).lit).toEqual([false, false]);
    const p = circuitScenario({ focus: "parallel", scenario: CIRCUIT_SCENARIOS.parallel[0]!, gradeBand: "912" }, CIRCUIT_SCENARIOS.parallel[0]!);
    expect(p.derived.totalR).toBe(2); expect(p.derived.current).toBe(3); expect(p.derived.branchCurrents).toEqual([1, 2]);
    expect(deriveCircuits({ ...p, openBranch: 0 }).branchCurrents).toEqual([0, 2]);
    expect(deriveCircuits({ ...s, wireCount: 1 }).current).toBe(0);
    expect(deriveCircuits({ ...s, battery: 0 }).lit).toEqual([false, false]);
    expect(s.derived.poles).toBe("Attract"); expect(deriveCircuits({ ...s, magnet: { ...s.magnet, second: "N" } }).poles).toBe("Repel");
    const c = deriveCircuits({ ...s, coils: [{ turns: 100, current: 0.1, core: "iron" }, { turns: 100, current: 0.1, core: "none" }] }); expect(c.strength).toBe("Coil A");
    expect(s.derived.emf).toBe(-2); expect(s.derived.induced).toBe(-1);
    expect(deriveCircuits({ ...s, induction: { ...s.induction, fluxChange: 0 } }).induced).toBe(0);
    expect(circuitStateSchema.safeParse({ ...s, resistors: [] }).success).toBe(false);
    expect(circuitStateSchema.safeParse({ ...s, resistors: [0] }).success).toBe(false);
    expect(circuitStateSchema.safeParse({ ...s, battery: 13 }).success).toBe(false);
    expect(circuitStateSchema.safeParse({ ...s, virtual: false }).success).toBe(false);
    expect(() => deriveCircuits({ ...s, openBranch: 9 })).toThrow();
  });
  it("regenerates around scored-current collisions and declines when every answer collides", () => {
    const spec = { focus: "series" as const, scenario: CIRCUIT_SCENARIOS.series[0]!, gradeBand: "912" as const };
    const segment = generateSparkSegment(spec, { segmentId: "circuit-avoid", avoid: new Set(["1.00 A"]) })!;
    expect(segment).not.toBeNull();
    const m = segment.model as unknown as CircuitModel;
    for (const t of [m.guided, m.misconception.fresh]) expect(t.choices[t.correct]!.label).not.toBe("1.00 A");
    expect([...m.beats, ...m.misconception.reteach].flatMap(b => b.state.derived.display.results.map(r => r.value))).not.toContain("1.00 A");
    expect(generateSparkSegment(spec, { segmentId: "circuit-exhausted", avoid: new Set(["0.00 A", "1.00 A", "1.50 A"]) })).toBeNull();
  });
  it("generates every scenario without mastery, unsafe copy or unverified claims", () => {
    for (const focus of Object.keys(CIRCUIT_SCENARIOS) as CircuitFocus[]) {
      expect(CIRCUIT_SCENARIOS[focus].length).toBeGreaterThanOrEqual(3);
      for (const scenario of CIRCUIT_SCENARIOS[focus]) {
        const spec = { focus, scenario, gradeBand: "912" as const }, options = { segmentId: `circuit:${scenario}` };
        const seg = generateSparkSegment(spec, options)!; expect(seg, scenario).not.toBeNull(); expect(generateSparkSegment(spec, options)).toEqual(seg);
        const m = seg.model as unknown as CircuitModel; expect(circuitModelSchema.safeParse(m).success).toBe(true); expect(m.guided.ask).toBe(CIRCUIT_FOCUS_ASK[focus]);
        for (const task of [m.guided, m.misconception.fresh]) {
          expect(task.choices).toHaveLength(3); expect(task.choices[task.correct]!.feedback).toBeUndefined();
          const feedback = task.choices.flatMap(c => c.feedback ? [c.feedback] : []); expect(new Set(feedback).size).toBe(2);
        }
        expect(m.guided.state.scenario).toBe(scenario);
        if (focus === "induction" && m.guided.state.induction.fluxChange !== 0) expect(m.guided.choices.flatMap(c => c.feedback ?? []).join(" ")).not.toContain("stationary magnet");
        expect(m.guided.state.derived).toEqual(deriveCircuits(m.guided.state)); expect(m.misconception.claimHolds).toBe(false);
        const broken = structuredClone(m); broken.guided.state.derived.current = 99; expect(circuitModelSchema.safeParse(broken).success).toBe(false);
        expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery)"|\bmains\b|build.{0,20}at home/i);
      }
    }
  });
});
