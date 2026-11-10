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
      t.choices.forEach((c, i) => { if (i === t.correct) expect(c.feedback).toBeUndefined(); else { expect(c.feedback).toContain(t.state.title.toLowerCase()); expect(c.misconception).toBeTruthy(); } });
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
    mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
    mutate(m => { m.misconception.fresh = m.guided; });
    mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
    mutate(m => { m.themes = [{ variant: "flowers", label: "Flowers", nouns: {} }]; });
    mutate(m => { m.create.options[0].correct = true; });
  });
});
it("fails closed for unknown content and avoided answers", () => {
  const row = MUSE_TOPIC_MAP.find(r => r.kind === "color_lab")!;
  expect(generateMuseSegment({ ...row, spec: { ...row.spec, focus: "unknown" } }, { segmentId: "bad" })).toBeNull();
  const avoid = new Set(["Orange", "Green", "Lighter value", "Darker value", "Warm group", "Cool group", "Strong value difference", "Small value difference", "Left side", "Right side", "Violet", "Red", "Blue", "Yellow"]);
  expect(generateMuseSegment({ kind: "color_lab", focus: "mix", scenario: "paint-swatches", gradeBand: "35" }, { segmentId: "avoid", avoid })).toBeNull();
  expect(generateMuseSegment({ kind: "color_lab", focus: "shadow", scenario: "paint-swatches", gradeBand: "35" }, { segmentId: "avoid-derived", avoid: new Set(["Orange"]) })).toBeNull();
});
it("collects nested scored answers without using learning steps", () => {
  const lesson = { steps: [
    { id: "teach", stage: "learn", kind: "teach", choices: [{ t: "Violet", correct: true }] },
    { id: "practice", stage: "practice", kind: "mcq", choices: [{ t: "Red", correct: true }, { t: "Green", correct: false }], scene: { answer: { target: { hue: "Blue", values: [3, 4] } } } },
  ] } as unknown as Lesson;
  expect(museScoredAnswerTokens(lesson)).toEqual(new Set(["red", "blue", "3", "4"]));
  expect(museScoredAnswerTokens({ steps: [] } as unknown as Lesson)).toEqual(new Set());
});
