import { describe, expect, it } from "vitest";
import { generateMoneyModel, moneyModelSchema, moneyStateSchema, deriveMoney, moneyAnswer, moneyClaim, MONEY_FOCUSES, MONEY_SCENARIOS, formatCompassMoney } from "../../src/teaching/domains/compass-money.js";
import { COMPASS_GRADE_BANDS } from "../../src/teaching/domains/compass-schema.js";

describe("compass money models", () => {
  for (const gradeBand of COMPASS_GRADE_BANDS) for (const focus of MONEY_FOCUSES) for (const scenario of MONEY_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}`, () => {
    for (const variant of [0, 1]) {
      const spec = { focus, scenario, gradeBand }, model = generateMoneyModel(spec, "test", variant);
      expect(model).toEqual(generateMoneyModel(spec, "test", variant));
      expect(moneyModelSchema.safeParse(model).success).toBe(true);
      const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception, model.misconception.fresh, ...model.apply.options].map(b => b.state);
      for (const state of states) {
        expect(state.derived).toEqual(deriveMoney(state));
        expect(state.title).not.toMatch(/fictional|bookmark|with support/i);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = moneyAnswer(task.state, task.ask), wrong = task.choices.filter((_, i) => i !== task.correct);
        expect(task.choices[task.correct]!.label).toBe(answer);
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        expect(new Set(wrong.map(c => c.misconception)).size).toBe(2);
        expect(task.prompt.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const hint of task.hints) expect(hint.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const choice of wrong) {
          expect(choice.misconception).toBeTruthy();
          expect(choice.feedback!.toLowerCase()).toContain(task.state.title.toLowerCase());
          expect(choice.feedback!.toLowerCase()).not.toContain(answer.toLowerCase());
        }
        expect(task.choices[task.correct]!.feedback).toBeUndefined();
        expect(task.choices[task.correct]!.misconception).toBeUndefined();
      }
      expect(model.beats.length).toBeGreaterThanOrEqual(3);
      expect(model.beats.length).toBeLessThanOrEqual(6);
      for (const [i, beat] of model.beats.entries()) {
        expect(beat.state).not.toEqual(model.guided.state);
        expect(beat.caption).not.toContain(moneyAnswer(model.guided.state, focus));
        expect(beat.caption.length).toBeLessThanOrEqual(280);
        const concrete = [...beat.state.items.map(p => p.label), beat.state.derived.totalText, beat.state.derived.paidText] ;
        expect(concrete.some(text => beat.caption.includes(text))).toBe(true);
        if (i) expect(beat.state).not.toEqual(model.beats[i - 1]!.state);
      }
      for (const beat of model.misconception.reteach) expect(model.beats.map(b => b.caption)).not.toContain(beat.caption);
      expect(moneyClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(moneyAnswer(model.guided.state, focus)).not.toBe(moneyAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.apply)).not.toContain('"correct"');
      expect(model.apply.options.length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(model)).not.toMatch(/\ba (8|11|18|8\d)\b/);
      if (focus === "best_value") {
        for (const beat of model.beats) {
          expect(beat.state.items.every(i => i.sizeUnits !== undefined)).toBe(true);
          expect(beat.caption).not.toMatch(/running total|fee|payment|change:/i);
        }
        expect(model.misconception.reteach[0]!.caption).toContain("4 ");
        expect(model.guided.choices.some(c => c.misconception?.includes("units per cent"))).toBe(true);
      }
      if (gradeBand === "prek2") for (const state of states) { for (const item of state.items) expect(item.priceCents % 100).toBe(0); for (const line of state.derived.lines) if (line.unitPriceCents !== null) expect(line.unitPriceCents % 100).toBe(0); }
      const mutate = (fn: (m: any) => void) => { const changed = structuredClone(model); fn(changed); expect(moneyModelSchema.safeParse(changed).success).toBe(false); };
      mutate(m => { m.beats[0].state.derived.totalCents = 999999; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "garden", label: "Garden", nouns: {} }]; });
      mutate(m => { m.apply.options[0].correct = true; });
      mutate(m => { m.family = "COM-E01"; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "Answer"; });
      mutate(m => { m.beats[1].id = m.beats[0].id; });
      mutate(m => { const wrong = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); wrong[1].misconception = wrong[0].misconception; });
      mutate(m => { m.guided.choices[(m.guided.correct + 1) % 3].feedback = m.guided.choices[m.guided.correct].label; });
    }
  });
  it("rejects unknown specs, questions and claim types", () => {
    expect(() => generateMoneyModel({ focus: "unknown", scenario: MONEY_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateMoneyModel({ focus: MONEY_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateMoneyModel({ focus: MONEY_FOCUSES[0], scenario: MONEY_SCENARIOS[0], gradeBand: "35" }, "bad", -1)).toThrow();
    const m = generateMoneyModel({ focus: MONEY_FOCUSES[0], scenario: MONEY_SCENARIOS[0], gradeBand: "35" }, "test");
    expect(() => moneyAnswer(m.guided.state, "unknown")).toThrow();
    expect(() => moneyClaim(m.guided.state, { type: "unknown", params: {} })).toThrow();
  });
  it("uses integer cents, quantities, fees and rounded unit prices", () => {
    const raw = { title: "Noor's pretend rice receipt", note: "Pretend dollars", paidCents: 2000, budgetCents: 1800, items: [{ label: "Two-unit rice pack", priceCents: 501, qty: 2, sizeUnits: 2 }, { label: "Three-unit rice pack", priceCents: 600, qty: 1, sizeUnits: 3 }, { label: "Delivery fee", priceCents: 75, qty: 1 }] };
    const d = deriveMoney(raw);
    expect(d).toMatchObject({ totalCents: 1677, changeCents: 323, remainingCents: 123, affordable: true, bestValue: "Three-unit rice pack", totalText: "$16.77" });
    expect(d.lines.map(i => i.unitPriceCents)).toEqual([251, 200, null]);
    expect(deriveMoney({ ...raw, budgetCents: 1600, paidCents: 1600 })).toMatchObject({ changeCents: -77, remainingCents: -77, affordable: false, changeText: "-$0.77" });
    expect(deriveMoney({ ...raw, budgetCents: 1677 }).affordable).toBe(true);
    expect(deriveMoney({ ...raw, items: [] })).toMatchObject({ totalCents: 0, lines: [], bestValue: "No size comparison" });
    expect(moneyStateSchema.safeParse({ ...raw, items: [], derived: d }).success).toBe(false);
    expect(formatCompassMoney(450)).toBe("$4.50");
    expect(formatCompassMoney(0)).toBe("$0.00");
    expect(() => formatCompassMoney(1.5)).toThrow();
    expect(() => formatCompassMoney(NaN)).toThrow();
    expect(deriveMoney({ ...raw, items: [{ label: "First equal value", priceCents: 100, qty: 1, sizeUnits: 1 }, { label: "Second equal value", priceCents: 200, qty: 1, sizeUnits: 2 }] }).bestValue).toBe("First equal value");
  });
  it("rejects invalid quantities, sizes, prices and duplicate labels", () => {
    const base = generateMoneyModel({ focus: "total", scenario: "snack-shop", gradeBand: "35" }, "edges").guided.state;
    for (const change of [
      (s: typeof base) => { s.items[0]!.qty = 0; },
      (s: typeof base) => { s.items[0]!.sizeUnits = 0; },
      (s: typeof base) => { s.items[0]!.priceCents = 1.5; },
      (s: typeof base) => { s.items[0]!.priceCents = -1; },
      (s: typeof base) => { s.items[1]!.label = s.items[0]!.label; },
      (s: typeof base) => { s.budgetCents = -1; },
    ]) {
      const state = structuredClone(base); change(state);
      expect(moneyStateSchema.safeParse(state).success).toBe(false);
      expect(() => deriveMoney(state)).toThrow();
    }
  });
});
