import { describe, expect, it } from "vitest";
import { CHRONO_ECONOMIC_TOPICS } from "../../src/teaching/domains/chrono-economic-topics.js";
import { chronoEconomicChoices, chronoEconomicFacts, chronoEconomicFeedback, chronoEconomicModelSchema, chronoEconomicResult, chronoEconomicStateSchema, chronoLoanSchedule, chronoSavingsTable, generateChronoEconomicModel } from "../../src/teaching/domains/chrono-economic-choice.js";
import { generateChronoEconomicTopic } from "../../src/teaching/domains/chrono-scene-generators.js";
import { attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

describe("chrono economic constraints, financial arithmetic and model limits", () => {
  for (const [id, topic] of Object.entries(CHRONO_ECONOMIC_TOPICS)) {
    it(`${id}: registered deterministic model with hidden task results and fresh content`, () => {
      const segment = generateChronoEconomicTopic(id, { segmentId: "economic" })!;
      expect(isRenderableTeachingSegment(segment, ["chrono-economic-choice"])).toBe(true);
      expect(generateChronoEconomicTopic(id, { segmentId: "economic" })).toEqual(segment);
      const model = generateChronoEconomicModel(topic.example);
      expect(model.beats.some((beat) => beat.why === topic.example.point)).toBe(true);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct|answer)":/);
      for (const task of [model.guided, model.fresh]) {
        expect(chronoEconomicFacts(task.state)).not.toHaveProperty("workedLabels");
        const choices = chronoEconomicChoices(task.state);
        expect(choices.some((choice) => chronoEconomicFeedback(task.state, choice.id).accepted)).toBe(true);
        expect(choices.some((choice) => !chronoEconomicFeedback(task.state, choice.id).accepted)).toBe(true);
        expect(chronoEconomicFeedback(task.state, "missing").accepted).toBe(false);
        expect(chronoEconomicResult(task.state).explanation).not.toMatch(/undefined|NaN|Infinity/);
      }
      expect(chronoEconomicFacts(model.beats[1]!.state).workedLabels!.length).toBeGreaterThan(0);
      expect(generateChronoEconomicTopic(id, { segmentId: "avoid", avoid: new Set([topic.example.demo.context]) })).toBeNull();
      const lesson = { title: "Economic practice", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Read the supplied model" }] } as Lesson;
      const ctx = { tutorSlug: "chrono", templateId: "economic", graphSkillIds: [id] };
      const attached = attachChronoTeaching(lesson, ctx);
      expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-economic-choice");
      expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    });
  }
  it("separates simple interest, compound interest, deposits and zero-rate projections", () => {
    const base = structuredClone(CHRONO_ECONOMIC_TOPICS["aivo.social-studies.6.compound-beats-simple"]!.example.demo);
    if (base.mode !== "savings") throw new Error("Expected a savings model");
    const state = { ...base, principal: 10000, deposit: 0, rateBps: 1000, periods: 2 };
    expect(chronoSavingsTable(state, "simple").at(-1)).toEqual({ period: 2, deposits: 10000, interest: 2000, balance: 12000 });
    expect(chronoSavingsTable(state, "compound").at(-1)).toEqual({ period: 2, deposits: 10000, interest: 2100, balance: 12100 });
    expect(chronoSavingsTable({ ...state, principal: 0, rateBps: 0, deposit: 500 }).at(-1)).toEqual({ period: 2, deposits: 1000, interest: 0, balance: 1000 });
  });
  it("amortises fixed loans without negative residuals and handles zero borrowing or zero interest", () => {
    const zeroRate = chronoLoanSchedule(120000, 0, 12);
    expect(zeroRate.scheduledPayment).toBe(10000);
    expect(zeroRate.interestTotal).toBe(0);
    expect(zeroRate.totalPayments).toBe(120000);
    const loan = chronoLoanSchedule(500000, 600, 24);
    expect(loan.rows.at(-1)!.balance).toBe(0);
    expect(loan.rows.reduce((sum, row) => sum + row.payment, 0)).toBe(loan.totalPayments);
    expect(loan.rows.every((row) => row.balance >= 0)).toBe(true);
    expect(chronoLoanSchedule(0, 600, 24).totalPayments).toBe(0);
  });
  it("applies marginal portions and distinguishes insurer limits and loans from discounts", () => {
    const tax = CHRONO_ECONOMIC_TOPICS["aivo.social-studies.10.w2-tax-computation"]!.example.demo;
    expect(chronoEconomicFeedback(tax, "370000").accepted).toBe(true);
    const aid = CHRONO_ECONOMIC_TOPICS["aivo.social-studies.10.award-letter-real-cost"]!.example.demo;
    expect(chronoEconomicFeedback(aid, "1540000").accepted).toBe(true);
    const insurance = CHRONO_ECONOMIC_TOPICS["aivo.social-studies.9.insurance-basics"]!.example.demo;
    expect(chronoEconomicFeedback(insurance, "shares").explanation).toContain("policyholder share $2,000.00");
    const federal = CHRONO_ECONOMIC_TOPICS["aivo.social-studies.12.sample-1040"]!.example.demo;
    expect(chronoEconomicFacts({ ...federal, view: "worked" }).workedLabels).toContain("Line 16, rounded worksheet tax: $18,339.00");
    expect(chronoEconomicFacts({ ...federal, view: "worked" }).workedLabels).toContain("Line 35a, assumed refund: $1,661.00");
    expect(chronoEconomicStateSchema.safeParse({ ...federal, year: 2025 }).success).toBe(false);
  });
  it("rejects empty records, negative prices, missing prior choices and revealing task views", () => {
    const example = CHRONO_ECONOMIC_TOPICS["aivo.social-studies.1.spend-three-tokens"]!.example;
    const state = example.demo;
    expect(chronoEconomicStateSchema.safeParse({ ...state, items: [] }).success).toBe(false);
    expect(chronoEconomicStateSchema.safeParse({ ...state, budget: -1 }).success).toBe(false);
    expect(chronoEconomicStateSchema.safeParse({ ...state, chosenId: "missing" }).success).toBe(false);
    expect(chronoEconomicStateSchema.safeParse({ ...state, answer: "item-0" }).success).toBe(false);
    const model = generateChronoEconomicModel(example);
    expect(chronoEconomicModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "worked" } } }).success).toBe(false);
    expect(chronoEconomicModelSchema.safeParse({ ...model, fresh: { ...model.fresh, state } }).success).toBe(false);
    expect(generateChronoEconomicTopic("missing", { segmentId: "missing" })).toBeNull();
  });
});
