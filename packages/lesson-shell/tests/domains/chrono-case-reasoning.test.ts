import { describe, expect, it } from "vitest";
import { CHRONO_CASE_TOPICS } from "../../src/teaching/domains/chrono-case-topics.js";
import { chronoCaseRecordSchema, chronoCaseChoices, chronoCaseFeedback, evaluateChronoCase, generateChronoCaseModel } from "../../src/teaching/domains/chrono-case-reasoning.js";
import { literal, fact, operation, numericalComparison } from "../../src/teaching/domains/chrono-case-examples.js";
import { chronoSceneSegment } from "../../src/teaching/domains/chrono-scene-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

describe("Chrono evidence and quantitative case reasoning", () => {
  for (const [id, example] of Object.entries(CHRONO_CASE_TOPICS)) it(`${id}: derives feedback, preserves sources and changes the fresh task`, () => {
    const model = generateChronoCaseModel(example);
    expect(generateChronoCaseModel(example)).toEqual(model);
    const segment = chronoSceneSegment(model, { segmentId: "case-test" })!;
    expect(isRenderableTeachingSegment(segment, [example.kind])).toBe(true);
    expect(segment.model).toEqual(chronoSceneSegment(model, { segmentId: "case-test" })!.model);
    expect(model.fresh.prompt).not.toBe(model.guided.prompt);
    expect(model.fresh.state.caseRecord.givens).not.toEqual(model.beats[0]!.state.caseRecord.givens);
    expect(model.fresh.prompt).not.toBe(model.beats[0]!.state.caseRecord.question);
    expect(model.misconception.claim).toMatch(/^Someone says: .*Is that right\?$/s);
    for (const task of [model.guided, model.fresh]) {
      const readings = chronoCaseChoices(task.state.caseRecord);
      expect(readings.some((entry) => chronoCaseFeedback(task.state.caseRecord, entry.id).accepted)).toBe(true);
      expect(readings.some((entry) => !chronoCaseFeedback(task.state.caseRecord, entry.id).accepted)).toBe(true);
      expect(chronoCaseFeedback(task.state.caseRecord, "unknown").accepted).toBe(false);
      expect(JSON.stringify(task.state)).not.toMatch(/"(?:accepted|correct|answer|score|mastery|credit)"\s*:/);
    }
    for (const beat of segment.model.beats) if ("caseRecord" in beat.state) {
      expect(beat.state.display?.sources.map((source) => source.original)).toEqual(beat.state.caseRecord.sources.map((source) => source.original));
      if (beat.state.view === "inputs") expect(beat.state.display?.notes).toEqual([]);
    }
  });
  it("computes a priced balance and misconception alternatives rather than storing an answer flag", () => {
    const result = operation("sub", fact("n0"), fact("n1"));
    const example = numericalComparison("Revenue and cost", "What remains after costs?", "Subtract costs from sales.", ["Revenue", "Cost"], [[80, 30], [90, 40], [70, 25]], result, [fact("n0"), operation("sub", fact("n1"), fact("n0"))], " credits", "Unpriced effects remain separate.");
    const model = generateChronoCaseModel(example);
    expect(chronoCaseChoices(model.fresh.state.caseRecord).map((entry) => entry.label)).toContain("45 credits");
    expect(chronoCaseFeedback(model.fresh.state.caseRecord, "reading-0").accepted).toBe(true);
    expect(evaluateChronoCase(operation("div", literal(9), literal(3)), new Map())).toBe(3);
    expect(() => evaluateChronoCase(operation("div", literal(1), literal(0)), new Map())).toThrow("finite");
    expect(() => evaluateChronoCase(fact("missing"), new Map())).toThrow("Unknown");
    expect(() => evaluateChronoCase(operation("and", literal(1), literal(0)), new Map())).toThrow("comparisons");
  });
  it("computes all three pathway balances, financing needs and horizon-dependent comparisons", () => {
    const example = CHRONO_CASE_TOPICS["aivo.social-studies.10.pathway-cost-compare"]!;
    expect(example.cases.map((record) => chronoCaseChoices(record).find((reading) => chronoCaseFeedback(record, reading.id).accepted)!.id)).toEqual(["reading-0", "reading-1", "reading-2"]);
    const comparison = chronoCaseFeedback(example.cases[0], "reading-0").explanation.replace(/,/g, "");
    for (const amount of ["207988", "169180", "55272", "74000"]) expect(comparison).toContain(amount);
    expect(example.cases[0].sources).toHaveLength(2);
    expect(chronoCaseRecordSchema.safeParse({ ...example.cases[0], givens: [] }).success).toBe(false);
    expect(chronoCaseFeedback(example.cases[0], "missing").accepted).toBe(false);
  });
  it("rejects empty, answer-marked and invalid-expression records", () => {
    const input = Object.values(CHRONO_CASE_TOPICS)[0]!.cases[0];
    expect(chronoCaseRecordSchema.safeParse({ ...input, givens: [] }).success).toBe(false);
    expect(chronoCaseRecordSchema.safeParse({ ...input, claims: [] }).success).toBe(false);
    expect(chronoCaseRecordSchema.safeParse({ ...input, claims: input.claims.map((claim) => ({ ...claim, correct: true })) }).success).toBe(false);
    expect(chronoCaseRecordSchema.safeParse({ ...input, claims: input.claims.map((claim) => ({ ...claim, predicate: operation("eq", fact("missing"), literal(1)) })) }).success).toBe(false);
    expect(chronoCaseRecordSchema.safeParse({ ...input, claims: input.claims.map((claim) => ({ ...claim, label: [operation("eq", literal(1), literal(1))] })) }).success).toBe(false);
  });
});
