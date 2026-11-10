import { describe, expect, it } from "vitest";
import { generateCompositionModel, compositionModelSchema, deriveComposition, compositionAnswer, COMPOSITION_FOCUSES, COMPOSITION_SCENARIOS } from "../../src/teaching/domains/muse-composition.js";
import { generateColorModel, colorModelSchema, deriveColor, colorAnswer, COLOR_FOCUSES, COLOR_SCENARIOS } from "../../src/teaching/domains/muse-color.js";
import { generateMuseSegment } from "../../src/teaching/domains/muse.js";
import { MUSE_TOPIC_MAP } from "../../src/teaching/domains/muse-topic-map.js";
import type { MuseGradeBand } from "../../src/teaching/domains/muse-schema.js";
import { museScoredAnswerTokens } from "../../src/teaching/domains/muse-copy.js";
import type { Lesson } from "../../src/types.js";

for (const kind of ["composition_canvas", "color_lab"] as const) describe(kind, () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as MuseGradeBand[]) for (const focus of kind === "composition_canvas" ? COMPOSITION_FOCUSES : COLOR_FOCUSES) for (const scenario of kind === "composition_canvas" ? COMPOSITION_SCENARIOS : COLOR_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}: deterministic, engine-checked and unscored`, () => {
    const spec = { focus, scenario, gradeBand }, model = kind === "composition_canvas" ? generateCompositionModel(spec, "test") : generateColorModel(spec, "test");
    expect(model).toEqual(kind === "composition_canvas" ? generateCompositionModel(spec, "test") : generateColorModel(spec, "test"));
    if (kind === "color_lab") {
      const first = model.beats[0]!.state, second = model.beats[1]!.state;
      expect(Object.keys(first).filter(key => key !== "derived" && JSON.stringify((first as any)[key]) !== JSON.stringify((second as any)[key]))).toHaveLength(1);
    }
    const schema = kind === "composition_canvas" ? compositionModelSchema : colorModelSchema;
    expect(schema.safeParse(model).success).toBe(true);
    for (const t of [model.guided, model.misconception.fresh]) {
      const expected = "shapes" in t.state ? compositionAnswer(t.state, t.ask) : colorAnswer(t.state, t.ask);
      expect(t.choices[t.correct]!.label).toBe(expected);
      expect(t.prompt.toLowerCase()).not.toContain(expected.toLowerCase());
      for (const h of t.hints) expect(h.toLowerCase()).not.toContain(expected.toLowerCase());
      t.choices.forEach((c, i) => { if (i === t.correct) expect(c.feedback).toBeUndefined(); else { expect(c.feedback?.toLowerCase().startsWith(t.state.title.toLowerCase())).toBe(false); expect(c.misconception).toBeTruthy(); } });
    }
    const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception.fresh, ...model.create.options].map(b => b.state);
    for (const state of states) expect(state.derived).toEqual("shapes" in state ? deriveComposition(state) : deriveColor(state));
    expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
    expect(model.guided.choices[model.guided.correct]!.label).not.toBe(model.misconception.fresh.choices[model.misconception.fresh.correct]!.label);
    expect(model.create.options.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
    expect(JSON.stringify(model.create)).not.toContain('"correct"');
    const mutate = (fn: (m: any) => void) => { const m = structuredClone(model); fn(m); expect(schema.safeParse(m).success).toBe(false); };
    mutate(m => { m.beats[0].state.derived.extra = true; });
    mutate(m => { if (kind === "color_lab") m.beats[0].state.wheel.reverse(); else m.beats[0].state.shapes[0].x = -1; });
    mutate(m => { m.beats[0].state.derived["shapes" in m.beats[0].state ? "positive" : "contrast"] = 999; });
    mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
    mutate(m => { m.guided.choices[m.guided.correct].feedback = "No"; });
    mutate(m => { const wrong = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); wrong[1].feedback = wrong[0].feedback; });
    mutate(m => { const wrong = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); wrong[1].misconception = wrong[0].misconception; });
    mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
    mutate(m => { m.misconception.fresh = m.guided; });
    mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
    mutate(m => { m.themes = [{ variant: "flowers", label: "Flowers", nouns: {} }]; });
    mutate(m => { m.create.options[0].correct = true; });
  });
});
it("preserves valid creative alternatives across variants", () => {
  for (const focus of COMPOSITION_FOCUSES) for (const variant of [0, 1, 2]) {
    const model = generateCompositionModel({ focus, scenario: "garden", gradeBand: "35" }, "variants", variant);
    expect(new Set(model.create.options.map(p => p.label)).size).toBe(2);
  }
});
it("rejects invalid creative techniques even when their derived facts are recomputed", () => {
  for (const focus of ["balance", "space"] as const) {
    const model = generateCompositionModel({ focus, scenario: "garden", gradeBand: "35" }, "create");
    const state = model.create.options[0]!.state;
    if (focus === "balance") state.shapes[0]!.value = 0;
    else { state.shapes[0]!.w = 8; state.shapes[0]!.h = 8; }
    state.derived = deriveComposition(state);
    expect(compositionModelSchema.safeParse(model).success).toBe(false);
  }
  for (const palette of [[], ["Red", "Green", "Blue"]] as const) {
    const model = generateColorModel({ focus: "analogous", scenario: "garden", gradeBand: "35" }, "create");
    model.create.options[0]!.state.palette = [...palette];
    expect(colorModelSchema.safeParse(model).success).toBe(false);
  }
  const model = generateColorModel({ focus: "analogous", scenario: "garden", gradeBand: "35" }, "wrap");
  expect(colorAnswer({ ...model.guided.state, palette: ["Red-violet", "Red", "Red-orange"] }, "analogous")).toBe("Three neighboring hues");
});
it("rejects ambiguous color plans and unordered value scales", () => {
  for (const focus of ["palette_plan", "value_scale", "color_choice"] as const) {
    const model = generateColorModel({ focus, scenario: "garden", gradeBand: "35" }, "ambiguous");
    const state = model.guided.state;
    if (focus === "palette_plan") state.palette = ["Red", "Green", "Blue"];
    if (focus === "value_scale") state.samples = [1, 7, 3, 5, 9];
    if (focus === "color_choice") state.assignments!.forEach(p => { p.hue = state.first; });
    expect(colorModelSchema.safeParse(model).success).toBe(false);
  }
  const model = generateColorModel({ focus: "value_scale", scenario: "garden", gradeBand: "35" }, "ordered-create");
  model.create.options[0]!.state.samples = [1, 7, 3, 5, 9];
  expect(colorModelSchema.safeParse(model).success).toBe(false);
  const monochrome = generateColorModel({ focus: "monochrome", scenario: "garden", gradeBand: "35" }, "flat");
  monochrome.guided.state.samples = [5, 5, 5, 5, 5];
  expect(colorModelSchema.safeParse(monochrome).success).toBe(false);
  delete monochrome.guided.state.samples;
  expect(colorModelSchema.safeParse(monochrome).success).toBe(false);
});
it("fails closed for unknown content and avoided answers", () => {
  const row = MUSE_TOPIC_MAP.find(r => r.kind === "color_lab")!;
  expect(generateMuseSegment({ ...row, spec: { ...row.spec, focus: "unknown" } }, { segmentId: "bad" })).toBeNull();
  const avoid = new Set(["Orange", "Green", "Lighter value", "Darker value", "Warm group", "Cool group", "Strong value difference", "Small value difference", "Left side", "Right side", "Violet", "Red", "Blue", "Yellow"]);
  expect(generateMuseSegment({ kind: "color_lab", focus: "mix", scenario: "paint-swatches", gradeBand: "35" }, { segmentId: "avoid", avoid })).toBeNull();
  expect(generateMuseSegment({ kind: "color_lab", focus: "shadow", scenario: "paint-swatches", gradeBand: "35" }, { segmentId: "avoid-derived", avoid: new Set(["Orange"]) })).toBeNull();
});
it("ties hue misconceptions to the actual swatches rather than just the scene title", () => {
  for (const focus of ["temperature", "color_mood", "monochrome", "complement"] as const) for (const variant of [0, 1]) {
    const model = generateColorModel({ focus, scenario: "garden", gradeBand: "35" }, "hue-evidence", variant);
    expect(colorModelSchema.safeParse(model).success).toBe(true);
    for (const task of [model.guided, model.misconception.fresh]) for (const choice of task.choices.filter((_, i) => i !== task.correct)) expect(choice.feedback).toContain(task.state.first);
  }
});
it("collects nested scored answers without using learning steps", () => {
  const lesson = { steps: [
    { id: "teach", stage: "learn", kind: "teach", choices: [{ t: "Violet", correct: true }] },
    { id: "practice", stage: "practice", kind: "mcq", choices: [{ t: "Red", correct: true }, { t: "Green", correct: false }], scene: { answer: { target: { hue: "Blue", values: [3, 4] } } } },
  ] } as unknown as Lesson;
  expect(museScoredAnswerTokens(lesson)).toEqual(new Set(["red", "blue", "3", "4"]));
  expect(museScoredAnswerTokens({ steps: [] } as unknown as Lesson)).toEqual(new Set());
});
