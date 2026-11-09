import { describe, expect, it } from "vitest";
import { parseFormula, REACTION_SCENARIOS, REACTION_FOCUS_ASK, deriveReaction, reactionScenario, reactionAnswer, reactionModelSchema, generateReactionModel, type ReactionSpec } from "../../src/teaching/domains/spark-reactions.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";

describe("SPARK reaction ledger", () => {
  it("counts parenthesized formulas and conserves known chemical and nuclear ledgers", () => {
    expect(parseFormula("Ca(OH)2")).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula("Al2(SO4)3")).toEqual({ Al: 2, S: 3, O: 12 });
    for (const formula of ["", "H0", "2H2O", "Ca(OH", "H2O)", "()", "H2+O2"]) expect(() => parseFormula(formula)).toThrow();
    const water = reactionScenario({ focus: "balance", scenario: REACTION_SCENARIOS.balance[0]!, gradeBand: "912" }, REACTION_SCENARIOS.balance[0]!);
    expect(water.derived).toMatchObject({ left: { H: 4, O: 2 }, right: { H: 4, O: 2 }, balanced: true });
    const energy = reactionScenario({ focus: "bond_energy", scenario: REACTION_SCENARIOS.bond_energy[0]!, gradeBand: "912" }, REACTION_SCENARIOS.bond_energy[0]!);
    expect(energy.derived.netEnergy).toBe(-482);
    const endo = reactionScenario({ focus: "bond_energy", scenario: REACTION_SCENARIOS.bond_energy[2]!, gradeBand: "912" }, REACTION_SCENARIOS.bond_energy[2]!);
    expect(endo.derived.energyLabel).toBe("+181 kJ: endothermic");
    for (const [scenario, z, a] of [[REACTION_SCENARIOS.nuclear[0]!, 90, 234], [REACTION_SCENARIOS.nuclear[1]!, 7, 14], [REACTION_SCENARIOS.nuclear[2]!, 2, 4]] as const) {
      const s = reactionScenario({ focus: "nuclear", scenario, gradeBand: "912" }, scenario);
      expect(deriveReaction(s)).toMatchObject({ daughterZ: z, daughterA: a, nuclearConserved: true });
    }
    const mass = reactionScenario({ focus: "mass", scenario: "open-baking-soda-model", gradeBand: "68" }, "open-baking-soda-model");
    expect(mass.derived.remaining).toBe(18);
    expect(deriveReaction({ ...mass, massBefore: 0.3, escapedGas: 0.1 }).remaining).toBe(0.2);
    const equilibrium = reactionScenario({ focus: "equilibrium", scenario: REACTION_SCENARIOS.equilibrium[1]!, gradeBand: "912" }, REACTION_SCENARIOS.equilibrium[1]!);
    expect(equilibrium.derived.netDirection).toBe("No net change; both directions continue");
    const fission = reactionScenario({ focus: "nuclear", scenario: "uranium-neutron-fission-ledger", gradeBand: "912" }, "uranium-neutron-fission-ledger");
    expect(fission.derived).toMatchObject({ daughterZ: 56, daughterA: 141, nuclearConserved: true });
    expect(fission.derived.display.ledger).toEqual([{ label: "Charge number: barium plus krypton", before: 92, after: 92 }, { label: "Mass number including all neutrons", before: 236, after: 236 }]);
    const magnesium = reactionScenario({ focus: "electron_products", scenario: "magnesium-chloride-charge-pattern", gradeBand: "912" }, "magnesium-chloride-charge-pattern");
    expect(reactionAnswer(magnesium, "product_formula")).toBe("MgCl2");
    expect(magnesium.derived.display.formulas!.find(f => f.formula === "MgCl2")!.parts).toEqual([{ text: "Mg", subscript: false }, { text: "Cl", subscript: false }, { text: "2", subscript: true }]);
  });
  it("generates all focuses deterministically with fresh answers and truthful claims", () => {
    for (const [focus, scenarios] of Object.entries(REACTION_SCENARIOS)) {
      expect(scenarios.length).toBeGreaterThanOrEqual(3);
      for (const scenario of scenarios) {
        const spec = { focus, scenario, gradeBand: "912" } as ReactionSpec;
        const segment = generateSparkSegment(spec, { segmentId: `reaction-${focus}` });
        expect(segment, `${focus}: ${scenario}`).not.toBeNull();
        const model = reactionModelSchema.parse(segment!.model);
        expect(generateSparkSegment(spec, { segmentId: `reaction-${focus}` })).toEqual(segment);
        expect(model.guided.ask).toBe(REACTION_FOCUS_ASK[spec.focus]);
        for (const task of [model.guided, model.misconception.fresh]) expect(task.choices[task.correct]!.label).toBe(reactionAnswer(task.state, task.ask));
        expect(model.misconception.claimHolds).toBe(false);
      }
    }
  });
  it("rejects tampering, invalid formulae, impossible boundaries, empty equations and scoring", () => {
    const spec: ReactionSpec = { focus: "balance", scenario: REACTION_SCENARIOS.balance[0]!, gradeBand: "912" };
    const model = generateReactionModel(spec, spec.scenario, REACTION_SCENARIOS.balance[1]!, "tamper");
    for (const mutate of [(m: typeof model) => { m.guided.state.derived.left.H = 99; }, (m: typeof model) => { m.guided.correct = (m.guided.correct + 1) % 3; }, (m: typeof model) => { m.guided.choices[m.guided.correct]!.feedback = "Leaked answer"; }, (m: typeof model) => { m.guided.state.reactants[0]!.formula = "H0"; }, (m: typeof model) => { m.guided.state.escapedGas = 200; }, (m: typeof model) => { m.guided.state.reactants = []; }]) {
      const copy = structuredClone(model); mutate(copy); expect(reactionModelSchema.safeParse(copy).success).toBe(false);
    }
    expect(reactionModelSchema.safeParse({ ...model, mastery: 1 }).success).toBe(false);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|execute)"/);
    const answer = model.guided.choices[model.guided.correct]!.label;
    expect(generateSparkSegment(spec, { segmentId: "avoid", avoid: new Set([answer]) })).toBeNull();
    expect(generateSparkSegment({ ...spec, scenario: "unknown" }, { segmentId: "bad" })).toBeNull();
  });
});
