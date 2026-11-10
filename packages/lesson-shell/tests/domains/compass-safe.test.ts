import { describe, expect, it } from "vitest";
import { generateSafeModel, safeModelSchema, safeStateSchema, deriveSafe, safeAnswer, safeClaim, SAFE_FOCUSES, SAFE_SCENARIOS } from "../../src/teaching/domains/compass-safe.js";
import { COMPASS_GRADE_BANDS } from "../../src/teaching/domains/compass-schema.js";

describe("compass safe models", () => {
  for (const gradeBand of COMPASS_GRADE_BANDS) for (const focus of SAFE_FOCUSES) for (const scenario of SAFE_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}`, () => {
    for (const variant of [0, 1]) {
      const spec = { focus, scenario, gradeBand }, model = generateSafeModel(spec, "test", variant);
      expect(model).toEqual(generateSafeModel(spec, "test", variant));
      expect(safeModelSchema.safeParse(model).success).toBe(true);
      const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception, model.misconception.fresh, ...model.apply.options].map(b => b.state);
      for (const state of states) {
        expect(state.derived).toEqual(deriveSafe(state));
        expect(state.title).not.toMatch(/fictional|bookmark|with support/i);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = safeAnswer(task.state, task.ask), wrong = task.choices.filter((_, i) => i !== task.correct);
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
      for (const beat of model.beats) {
        expect(beat.state).not.toEqual(model.guided.state);
        expect(beat.caption).not.toContain(safeAnswer(model.guided.state, focus));
        expect(beat.caption.length).toBeLessThanOrEqual(280);
      }
      for (const beat of model.misconception.reteach) expect(model.beats.map(b => b.caption)).not.toContain(beat.caption);
      expect(safeClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(model.guided.state.title).not.toBe(model.misconception.fresh.state.title);
      expect(safeAnswer(model.guided.state, focus)).not.toBe(safeAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model)).not.toMatch(/\ba (8|11|18|8\d)\b/);
      expect(JSON.stringify(model.apply)).not.toContain('"correct"');
      expect(model.apply.options.length).toBeGreaterThanOrEqual(2);

      for (const state of states) {
        const chosen = state.options.find(o => o.id === state.derived.safestId)!;
        expect(chosen.sharesPrivate).toBe(false);
        expect(chosen.followsRule).toBe(true);
        expect(chosen.asksTrustedHelp || chosen.pausesToCheck).toBe(true);
        expect(chosen.helper).toBe(state.availableHelper);
        expect(state.note).toMatch(/pretend|fictional/i);
      }
      for (const [i, beat] of model.beats.entries()) {
        expect(beat.state.options.some(p => beat.caption.toLowerCase().includes(p.label.toLowerCase()))).toBe(true);
        expect(beat.caption).not.toContain("proposed");
        if (i) expect(beat.state.examined.length).toBeGreaterThan(model.beats[i-1]!.state.examined.length);
      }
      expect(JSON.stringify(model)).not.toMatch(/diagnos|ADHD|autism|disorder|IEP|deficit|handle it yourself/i);

      const mutate = (fn: (m: any) => void) => { const changed = structuredClone(model); fn(changed); expect(safeModelSchema.safeParse(changed).success).toBe(false); };
      mutate(m => { m.beats[0].state.derived.safestOption = "Invented proposal"; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "garden", label: "Garden", nouns: {} }]; });
      mutate(m => { m.apply.options[0].correct = true; });
      mutate(m => { m.family = "COM-L04"; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "Answer"; });
      mutate(m => { m.beats[1].id = m.beats[0].id; });
      mutate(m => { const wrong = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); wrong[1].misconception = wrong[0].misconception; });
      mutate(m => { m.guided.choices[(m.guided.correct + 1) % 3].feedback = m.guided.choices[m.guided.correct].label; });
    }
  });
  it("rejects unknown specs, questions and claim types", () => {
    expect(() => generateSafeModel({ focus: "unknown", scenario: SAFE_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateSafeModel({ focus: SAFE_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateSafeModel({ focus: SAFE_FOCUSES[0], scenario: SAFE_SCENARIOS[0], gradeBand: "35" }, "bad", -1)).toThrow();
    const m = generateSafeModel({ focus: SAFE_FOCUSES[0], scenario: SAFE_SCENARIOS[0], gradeBand: "35" }, "test");
    expect(() => safeAnswer(m.guided.state, "unknown")).toThrow();
    expect(() => safeClaim(m.guided.state, { type: "unknown", params: {} })).toThrow();
    const empty = { ...m.guided.state, options: [], examined: [] };
    expect(safeStateSchema.safeParse(empty).success).toBe(false);
    expect(deriveSafe(empty).safestOption).toBeNull();
  });
  it("rejects hazards before ranking pause, help and reversibility, never speed", () => {
    const base = generateSafeModel({ focus: "safest", scenario: "password-message", gradeBand: "912" }, "engine").beats[0]!.state;
    const d = deriveSafe(base);
    expect(d.safestId).toBe("check");
    expect(d.rejectedOptions.map(o => o.reason)).toEqual(["private", "alone"]);
    const flipSpeed = { ...base, options: base.options.map(o => ({ ...o, fast: !o.fast })) };
    expect(deriveSafe(flipSpeed)).toEqual(d);
    const tie = { ...base, options: base.options.map(o => o.id === "wait" ? { ...o, reversible: true } : o) };
    expect(deriveSafe(tie).safestId).toBe("check");
    const unsafe = { ...base, options: base.options.slice(0, 2) };
    expect(deriveSafe(unsafe).safestOption).toBeNull();
    expect(safeAnswer(unsafe, "safest")).toBe("Pause with a trusted adult");
    const brokenRule = { ...base, options: base.options.map(o => ({ ...o, sharesPrivate: false, followsRule: false })) };
    expect(deriveSafe(brokenRule).rejectedOptions.every(o => o.reason === "rule")).toBe(true);
    const changed = generateSafeModel({ focus: "reject_reason", scenario: "password-message", gradeBand: "912" }, "engine").guided.state;
    expect(deriveSafe(changed).rejectedOptions.find(o => o.id === "check")!.reason).toBe("helper");
  });
  it("rejects invalid option, helper and examined references", () => {
    const base = generateSafeModel({ focus: "safest", scenario: "kitchen-spill", gradeBand: "35" }, "edges").guided.state;
    for (const change of [
      (s: typeof base) => { s.options[0]!.helper = "Someone"; },
      (s: typeof base) => { s.options[1]!.id = s.options[0]!.id; },
      (s: typeof base) => { s.options[1]!.label = s.options[0]!.label; },
      (s: typeof base) => { s.targetId = "missing"; },
      (s: typeof base) => { s.examined = ["missing"]; },
      (s: typeof base) => { s.examined = ["fast", "fast"]; },
    ]) {
      const state = structuredClone(base); change(state);
      expect(safeStateSchema.safeParse(state).success).toBe(false);
      expect(() => deriveSafe(state)).toThrow();
    }
  });
});
