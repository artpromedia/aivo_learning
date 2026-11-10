import { describe, expect, it } from "vitest";
import { generateMovementModel, movementModelSchema, deriveMovement, movementAnswer, MOVEMENT_FOCUSES, MOVEMENT_SCENARIOS } from "../../src/teaching/domains/vigor-movement.js";
import { generateLabelModel, labelModelSchema, deriveLabel, labelAnswer, LABEL_FOCUSES, LABEL_SCENARIOS } from "../../src/teaching/domains/vigor-label.js";
import type { VigorGradeBand } from "../../src/teaching/domains/vigor-schema.js";

for (const kind of ["movement_pathway", "label_compare"] as const) describe(kind, () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as VigorGradeBand[]) for (const focus of kind === "movement_pathway" ? MOVEMENT_FOCUSES : LABEL_FOCUSES) for (const scenario of kind === "movement_pathway" ? MOVEMENT_SCENARIOS : LABEL_SCENARIOS) for (const variant of [0, 1, 2]) it(`${gradeBand} ${focus} ${scenario} variant ${variant}: deterministic, engine-checked and unscored`, () => {
    const spec = { focus, scenario, gradeBand }, model = kind === "movement_pathway" ? generateMovementModel(spec, "test", variant) : generateLabelModel(spec, "test", variant);
    expect(model).toEqual(kind === "movement_pathway" ? generateMovementModel(spec, "test", variant) : generateLabelModel(spec, "test", variant));

    const schema = kind === "movement_pathway" ? movementModelSchema : labelModelSchema;
    expect(schema.safeParse(model).success).toBe(true);
    for (const t of [model.guided, model.misconception.fresh]) {
      const expected = "route" in t.state ? movementAnswer(t.state, t.ask) : labelAnswer(t.state, t.ask);
      expect(t.choices[t.correct]!.label).toBe(expected);
      expect(t.prompt.toLowerCase()).not.toContain(expected.toLowerCase());
      for (const h of t.hints) expect(h.toLowerCase()).not.toContain(expected.toLowerCase());
      t.choices.forEach((c, i) => { if (i === t.correct) expect(c.feedback).toBeUndefined(); else { expect(c.feedback).toContain(t.state.title); expect(c.misconception).toBeTruthy(); } });
    }
    expect(model.misconception.feedbackYes).not.toBe(model.misconception.feedbackNo);
    for (const t of [model.guided, model.misconception.fresh]) {
      const wrong = t.choices.filter((_, i) => i !== t.correct);
      expect(new Set(wrong.map(c => c.feedback)).size).toBe(wrong.length);
    }
    const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception.fresh, ...model.apply.options].map(b => b.state);
    for (const state of states) expect(state.derived).toEqual("route" in state ? deriveMovement(state) : deriveLabel(state));
    expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
    expect(model.guided.choices[model.guided.correct]!.label).not.toBe(model.misconception.fresh.choices[model.misconception.fresh.correct]!.label);
    expect(model.apply.options.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
    expect(JSON.stringify(model.apply)).not.toContain('"correct"');
    const mutate = (fn: (m: any) => void) => { const m = structuredClone(model); fn(m); expect(schema.safeParse(m).success).toBe(false); };
    mutate(m => { m.beats[0].state.derived.extra = true; });
    mutate(m => { if (kind === "label_compare") m.beats[0].state.foods[0].servingsPerPack = -1; else m.beats[0].state.cols = 9; });
    mutate(m => { m.beats[0].state.derived["route" in m.beats[0].state ? "steps" : "perServingComparison"] = 999; });
    mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
    mutate(m => { m.guided.choices[m.guided.correct].feedback = "No"; });
    mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
    mutate(m => { m.misconception.fresh = m.guided; });
    mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
    mutate(m => { m.themes = [{ variant: "flowers", label: "Flowers", nouns: {} }]; });
    mutate(m => { m.apply.options[0].correct = true; });
  });
});
