import { describe, expect, it } from "vitest";
import { generateCheckModel, checkModelSchema, checkStateSchema, deriveCheck, checkAnswer, checkClaim, CHECK_FOCUSES, CHECK_SCENARIOS } from "../../src/teaching/domains/compass-check.js";
import { COMPASS_GRADE_BANDS } from "../../src/teaching/domains/compass-schema.js";

describe("compass check models", () => {
  for (const gradeBand of COMPASS_GRADE_BANDS) for (const focus of CHECK_FOCUSES) for (const scenario of CHECK_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}`, () => {
    for (const variant of [0, 1]) {
      const spec = { focus, scenario, gradeBand }, model = generateCheckModel(spec, "test", variant);
      expect(model).toEqual(generateCheckModel(spec, "test", variant));
      expect(checkModelSchema.safeParse(model).success).toBe(true);
      const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception, model.misconception.fresh, ...model.apply.options].map(b => b.state);
      for (const state of states) {
        expect(state.derived).toEqual(deriveCheck(state));
        expect(state.title).not.toMatch(/fictional|bookmark|with support/i);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = checkAnswer(task.state, task.ask), wrong = task.choices.filter((_, i) => i !== task.correct);
        expect(task.choices[task.correct]!.label).toBe(answer);
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        if (focus === "first_unmet") expect(task.choices.every(c => task.state.criteria.some(r => r.label === c.label))).toBe(true);
        if (focus === "meets_all") expect(task.choices.every(c => task.state.candidates.some(r => r.label === c.label))).toBe(true);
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
        expect(beat.caption).not.toContain(checkAnswer(model.guided.state, focus));
        expect(beat.caption.length).toBeLessThanOrEqual(280);
        const concrete = [...beat.state.criteria.map(p => p.label), ...beat.state.candidates.map(p => p.label), `${beat.state.predicted} minutes`, `${beat.state.observed} minutes`] ;
        expect(concrete.some(text => beat.caption.includes(text))).toBe(true);
        if (i) expect(beat.state).not.toEqual(model.beats[i - 1]!.state);
      }
      for (const beat of model.misconception.reteach) expect(model.beats.map(b => b.caption)).not.toContain(beat.caption);
      expect(checkClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(checkAnswer(model.guided.state, focus)).not.toBe(checkAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.apply)).not.toContain('"correct"');
      expect(model.apply.options.length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(model)).not.toMatch(/\ba (8|11|18|8\d)\b/);
      const mutate = (fn: (m: any) => void) => { const changed = structuredClone(model); fn(changed); expect(checkModelSchema.safeParse(changed).success).toBe(false); };
      mutate(m => { m.beats[0].state.derived.predictionGap = 999999; });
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
    expect(() => generateCheckModel({ focus: "unknown", scenario: CHECK_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateCheckModel({ focus: CHECK_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateCheckModel({ focus: CHECK_FOCUSES[0], scenario: CHECK_SCENARIOS[0], gradeBand: "35" }, "bad", -1)).toThrow();
    const m = generateCheckModel({ focus: CHECK_FOCUSES[0], scenario: CHECK_SCENARIOS[0], gradeBand: "35" }, "test");
    expect(() => checkAnswer(m.guided.state, "unknown")).toThrow();
    expect(() => checkClaim(m.guided.state, { type: "unknown", params: {} })).toThrow();
  });
  it("checks every criterion and uses observations, including zero and negative gaps", () => {
    const raw = { title: "Noor compares library rooms", criteria: [{ id: "quiet", label: "Offer a quiet room" }, { id: "entry", label: "Have a step-free entrance" }], candidates: [{ id: "a", label: "Maple room", met: ["entry"], neat: true }, { id: "b", label: "Oak room", met: ["quiet", "entry"], neat: false }], targetId: "a", predicted: 20, observed: 17 };
    const d = deriveCheck(raw);
    expect(d).toEqual({ metCount: { a: 1, b: 2 }, unmetCriteria: { a: ["Offer a quiet room"], b: [] }, firstUnmet: "Offer a quiet room", meetsAll: ["Oak room"], predictionGap: -3 });
    expect(checkAnswer({ ...raw, derived: d }, "prediction_gap")).toBe("3 minutes less than predicted");
    expect(deriveCheck({ ...raw, targetId: "b" }).firstUnmet).toBe("All checks met");
    expect(checkAnswer({ ...raw, observed: 20, derived: d }, "prediction_gap")).toBe("Same time as predicted");
    expect(checkAnswer({ ...raw, observed: 21, derived: d }, "prediction_gap")).toBe("1 minute more than predicted");
    expect(checkAnswer({ ...raw, candidates: [raw.candidates[0]!], derived: d }, "meets_all")).toBe("No option meets every check");
    expect(deriveCheck({ ...raw, candidates: [{ ...raw.candidates[0]!, met: [] }] }).metCount.a).toBe(0);
  });
  it("rejects missing targets, empty criteria, invalid evidence and duplicate references", () => {
    const base = generateCheckModel({ focus: "first_unmet", scenario: "poster-check", gradeBand: "35" }, "edges").guided.state;
    for (const change of [
      (s: typeof base) => { s.criteria = []; },
      (s: typeof base) => { s.candidates = []; },
      (s: typeof base) => { s.targetId = "missing"; },
      (s: typeof base) => { s.candidates[0]!.met = ["missing"]; },
      (s: typeof base) => { s.candidates[0]!.met = [s.criteria[0]!.id, s.criteria[0]!.id]; },
      (s: typeof base) => { s.criteria[1]!.id = s.criteria[0]!.id; },
      (s: typeof base) => { s.observed = -1; },
    ]) {
      const state = structuredClone(base); change(state);
      expect(checkStateSchema.safeParse(state).success).toBe(false);
      expect(() => deriveCheck(state)).toThrow();
    }
  });
});
