import { describe, expect, it } from "vitest";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { deriveFairTest, FAIR_TEST_ASKS, FAIR_TEST_CLAIMS, FAIR_TEST_FOCUSES, FAIR_TEST_SCENARIOS, fairTestAnswer, fairTestClaim, fairTestModelSchema, fairTestScenario, generateFairTestModel, type FairTestModel } from "../../src/teaching/domains/spark-fair-test.js";
import { normalizeTeachingAnswerToken } from "../../src/teaching-generators.js";

const spec = { focus: "variables", scenario: "plant-light", gradeBand: "35" } as const;
const make = () => generateSparkSegment(spec, { segmentId: "test" })!.model as unknown as FairTestModel;
describe("SPARK fair-test schema and engine", () => {
  it("rejects tampered derived facts, indices, claim truth, leaked feedback and duplicate labels", () => {
    for (const mutate of [
      (m: FairTestModel) => { m.beats[0]!.state.derived.means[0] += 1; },
      (m: FairTestModel) => { m.guided.correct = (m.guided.correct + 1) % 3; },
      (m: FairTestModel) => { m.guided.choices[m.guided.correct]!.feedback = "This leaks the answer."; },
      (m: FairTestModel) => { m.guided.choices.find((_, i) => i !== m.guided.correct)!.feedback = undefined; },
      (m: FairTestModel) => { m.misconception.claimHolds = !m.misconception.claimHolds; },
      (m: FairTestModel) => { m.guided.choices[1]!.label = m.guided.choices[0]!.label; },
      (m: FairTestModel) => { m.misconception.fresh = structuredClone(m.guided); },
      (m: FairTestModel) => { m.beats.forEach(b => { delete b.why; }); },
      (m: FairTestModel) => { m.beats[0]!.id = m.beats[1]!.id; },
      (m: FairTestModel) => { m.themes = [{ variant: "trains", label: "Trains", nouns: {} }]; },
      (m: FairTestModel) => { delete m.guided.state.setups[1].factors.Water; },
    ]) { const model = structuredClone(make()); mutate(model); expect(fairTestModelSchema.safeParse(model).success).toBe(false); }
  });
  it("computes all views, asks and claims deterministically", () => {
    for (const scenario of FAIR_TEST_SCENARIOS) {
      for (const view of ["fair_test", "notebook", "claim_map", "criteria"] as const) {
        const s = fairTestScenario(scenario, view);
        expect(s.derived).toEqual(deriveFairTest(s));
        for (const ask of FAIR_TEST_ASKS) expect(fairTestAnswer(s, ask)).toEqual(fairTestAnswer(s, ask));
        for (const type of FAIR_TEST_CLAIMS) expect(typeof fairTestClaim(s, { type, params: {} })).toBe("boolean");
      }
    }
    expect(generateSparkSegment(spec, { segmentId: "same" })).toEqual(generateSparkSegment(spec, { segmentId: "same" }));
    const s = fairTestScenario("ramp-car");
    expect(s.derived).toMatchObject({ changedFactors: ["Ramp height"], means: [22, 42], ranges: [4, 4], verdict: "B higher", isFair: true });
    expect(fairTestScenario("towel-water").derived.verdict).toBe("inconclusive");
    s.setups[1].factors["Toy car"] = "Different car";
    expect(deriveFairTest(s).verdict).toBe("unfair");
    expect(fairTestAnswer(fairTestScenario("shade-designs", "criteria"), "best_design")).toBe("Sloped shade");
    expect(fairTestAnswer(fairTestScenario("plant-light"), "mean_of")).toBe("9.0 cm");
  });
  it("offers at least three concrete scenarios per focus and keeps tasks distinct", () => {
    for (const focus of FAIR_TEST_FOCUSES) {
      let generated = 0;
      for (const scenario of FAIR_TEST_SCENARIOS) {
        for (const freshScenario of FAIR_TEST_SCENARIOS) {
          if (freshScenario === scenario) continue;
          try {
            const model = generateFairTestModel({ ...spec, focus }, scenario, freshScenario);
            expect(model.guided.state.scenario).not.toBe(model.misconception.fresh.state.scenario);
            expect(model.misconception.reteach[0]!.state.view).not.toBe(model.misconception.state.view);
            generated++; break;
          } catch { /* some pairs share an answer; try a different scenario */ }
        }
      }
      expect(generated, focus).toBeGreaterThanOrEqual(3);
    }
  });
  it("never uses avoided scored labels in either task or final answer", () => {
    const first = make();
    const avoided = new Set([first.guided.choices[first.guided.correct]!.label, first.misconception.fresh.choices[first.misconception.fresh.correct]!.label]);
    const segment = generateSparkSegment(spec, { segmentId: "avoid", avoid: avoided })!;
    expect(segment).not.toBeNull();
    const m = segment.model as unknown as FairTestModel;
    const normalized = new Set([...avoided].map(normalizeTeachingAnswerToken));
    for (const t of [m.guided, m.misconception.fresh]) expect(normalized.has(normalizeTeachingAnswerToken(t.choices[t.correct]!.label))).toBe(false);
    expect(normalized.has(normalizeTeachingAnswerToken(fairTestAnswer(m.beats.at(-1)!.state, m.guided.ask)))).toBe(false);
  });
  it("has no scoring, mastery, executable fields, or physical experiment instructions", () => {
    const raw = JSON.stringify(generateSparkSegment(spec, { segmentId: "unscored" }));
    expect(raw).not.toMatch(/"(?:score|mastery|onClick|html|script)"/i);
    const extra = { ...make(), score: 1 };
    expect(fairTestModelSchema.safeParse(extra).success).toBe(false);
  });
});
