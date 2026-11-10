import { describe, expect, it } from "vitest";
import { generateRoutineModel, routineModelSchema, routineStateSchema, deriveRoutine, routineAnswer, ROUTINE_FOCUSES, ROUTINE_SCENARIOS } from "../../src/teaching/domains/compass-routine.js";
import { COMPASS_GRADE_BANDS } from "../../src/teaching/domains/compass-schema.js";

describe("compass routine models", () => {
  for (const gradeBand of COMPASS_GRADE_BANDS) for (const focus of ROUTINE_FOCUSES) for (const scenario of ROUTINE_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}`, () => {
    for (const variant of [0, 1]) {
      const spec = { focus, scenario, gradeBand }, model = generateRoutineModel(spec, "test", variant);
      expect(model).toEqual(generateRoutineModel(spec, "test", variant));
      expect(routineModelSchema.safeParse(model).success).toBe(true);
      const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception, model.misconception.fresh, ...model.apply.options].map(b => b.state);
      for (const state of states) expect(state.derived).toEqual(deriveRoutine(state));
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = routineAnswer(task.state, task.ask);
        expect(task.choices[task.correct]!.label).toBe(answer);
        expect(task.prompt.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const hint of task.hints) expect(hint.toLowerCase()).not.toContain(answer.toLowerCase());
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        task.choices.forEach((choice, i) => {
          if (i === task.correct) {
            expect(choice.feedback).toBeUndefined();
            expect(choice.misconception).toBeUndefined();
          } else {
            expect(choice.misconception).toBeTruthy();
            expect(choice.feedback!.toLowerCase()).toContain(task.state.title.toLowerCase());
            if (focus === "blocked_step") expect(task.state.derived.blockedSteps).not.toContain(choice.label);
          }
        });
      }
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(routineAnswer(model.guided.state, focus)).not.toBe(routineAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.apply)).not.toContain('"correct"');
      const mutate = (fn: (m: any) => void) => {
        const changed = structuredClone(model); fn(changed);
        expect(routineModelSchema.safeParse(changed).success).toBe(false);
      };
      mutate(m => { m.beats[0].state.derived.firstStep = "Tampered step"; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "garden", label: "Garden", nouns: {} }]; });
      mutate(m => { m.apply.options[0].correct = true; });
      mutate(m => { m.family = "COM-L04"; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "Answer"; });
      mutate(m => { m.beats[1].id = m.beats[0].id; });
    }
  });
  it("rejects unknown specs and questions", () => {
    expect(() => generateRoutineModel({ focus: "unknown", scenario: ROUTINE_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateRoutineModel({ focus: ROUTINE_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
    const m = generateRoutineModel({ focus: ROUTINE_FOCUSES[0], scenario: ROUTINE_SCENARIOS[0], gradeBand: "35" }, "test");
    expect(() => routineAnswer(m.guided.state, "unknown")).toThrow();
  });
  it("uses concrete worked copy and distinct, non-revealing misconceptions in every scenario", () => {
    for (const gradeBand of COMPASS_GRADE_BANDS) for (const scenario of ROUTINE_SCENARIOS) for (const focus of ROUTINE_FOCUSES) {
      const model = generateRoutineModel({ gradeBand, scenario, focus }, "copy");
      const guidedAnswer = routineAnswer(model.guided.state, focus);
      for (const beat of model.beats) {
        expect(model.guided.state).not.toEqual(beat.state);
        expect(beat.caption).not.toContain(guidedAnswer);
      }
      for (const beat of model.misconception.reteach) expect(model.beats.map(b => b.caption)).not.toContain(beat.caption);
      expect(model.beats.length).toBeGreaterThanOrEqual(3);
      expect(model.beats.length).toBeLessThanOrEqual(6);
      for (const [i, beat] of model.beats.entries()) {
        expect(beat.state.title).not.toMatch(/fictional|bookmark|with support/i);
        expect(beat.state.steps.some(part => beat.caption.includes(part.label))).toBe(true);
        if (i) expect(beat.state).not.toEqual(model.beats[i - 1]!.state);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = task.choices[task.correct]!.label.toLowerCase(), wrong = task.choices.filter((_, i) => i !== task.correct);
        expect(new Set(wrong.map(c => c.misconception)).size).toBe(2);
        for (const choice of wrong) expect(choice.feedback!.toLowerCase()).not.toContain(answer);
      }
      const repeated = structuredClone(model);
      const wrong = repeated.guided.choices.filter((_, i) => i !== repeated.guided.correct);
      wrong[1]!.misconception = wrong[0]!.misconception;
      expect(routineModelSchema.safeParse(repeated).success).toBe(false);
      const leaked = structuredClone(model);
      leaked.guided.choices[(leaked.guided.correct + 1) % 3]!.feedback = leaked.guided.choices[leaked.guided.correct]!.label;
      expect(routineModelSchema.safeParse(leaked).success).toBe(false);
      if (gradeBand === "prek2") {
        const copy = [model.construct, ...model.beats.flatMap(b => [b.caption, b.why ?? ""]), model.guided.prompt, ...model.guided.hints, ...model.guided.choices.map(c => c.feedback ?? ""), model.apply.prompt, ...model.apply.reflectionStems].join(" ");
        expect(copy).not.toMatch(/bookmark|dependenc/i);
      }
    }
  });
  it("uses listed-index ties, validates proposed orders and keeps completed bookmarks", () => {
    const raw = { title: "Picture cards", steps: [{ id: "last", label: "Share the cards", needs: ["a", "b"] }, { id: "a", label: "Choose a card", needs: [] }, { id: "b", label: "Find a partner", needs: [] }], done: [] as string[], proposedOrder: ["b", "a", "last"] };
    expect(deriveRoutine(raw)).toEqual({ validOrder: ["Choose a card", "Find a partner", "Share the cards"], firstStep: "Choose a card", nextStep: "Choose a card", blockedSteps: ["Share the cards"], orderValid: true });
    expect(deriveRoutine({ ...raw, proposedOrder: ["last", "a", "b"] }).orderValid).toBe(false);
    expect(deriveRoutine({ ...raw, done: ["a"] }).nextStep).toBe("Find a partner");
    const completed = { ...raw, done: ["a", "b", "last"] };
    expect(deriveRoutine(completed).nextStep).toBe("All steps done");
    expect(deriveRoutine(completed).blockedSteps).toEqual([]);
    expect(routineAnswer({ ...completed, derived: deriveRoutine(completed) }, "blocked_step")).toBe("No steps blocked");
  });
  it("rejects empty routines, dangling needs, cycles, duplicate ids and impossible bookmarks", () => {
    const base = generateRoutineModel({ focus: "first_step", scenario: "art-start", gradeBand: "prek2" }, "edges").guided.state;
    for (const change of [
      (s: typeof base) => { s.steps = []; },
      (s: typeof base) => { s.steps[0]!.needs = ["missing"]; },
      (s: typeof base) => { s.steps[1]!.needs = [s.steps[0]!.id]; },
      (s: typeof base) => { s.steps[0]!.id = s.steps[1]!.id; },
      (s: typeof base) => { s.done = [s.steps[0]!.id]; },
    ]) {
      const state = structuredClone(base); change(state);
      expect(routineStateSchema.safeParse(state).success).toBe(false);
      expect(() => deriveRoutine(state)).toThrow();
    }
  });
});
