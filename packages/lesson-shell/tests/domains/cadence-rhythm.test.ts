import { describe, expect, it } from "vitest";
import { generateRhythmModel, rhythmModelSchema, deriveRhythm, rhythmAnswer, rhythmClaim, rhythmCreateValid, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "../../src/teaching/domains/cadence-rhythm.js";
import type { CadenceGradeBand } from "../../src/teaching/domains/cadence-schema.js";

describe("CADENCE rhythm", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as CadenceGradeBand[]) for (const focus of RHYTHM_FOCUSES) for (const scenario of RHYTHM_SCENARIOS) for (const variant of [0, 1, 2]) {
    it(`${gradeBand} ${focus} ${scenario} variant ${variant}`, () => {
      const spec = { focus, scenario, gradeBand }, model = generateRhythmModel(spec, "test", variant);
      expect(generateRhythmModel(spec, "test", variant)).toEqual(model);
      expect(rhythmModelSchema.safeParse(model).success).toBe(true);
      for (const task of [model.guided, model.misconception.fresh]) {
        const expected = rhythmAnswer(task.state, task.ask);
        expect(task.choices[task.correct]!.label).toBe(expected);
        expect(task.stage).toBe("guided"); expect(task.purpose).toBe("practice");
        for (const text of [task.prompt, ...task.hints]) {
          expect(text.toLowerCase()).not.toContain(expected.toLowerCase());
          expect(text).not.toContain("_");
        }
        const distractors = task.choices.filter((_, i) => i !== task.correct);
        expect(new Set(distractors.map(c => c.feedback)).size).toBe(2);
        expect(new Set(distractors.map(c => c.misconception)).size).toBe(2);
        expect(distractors.every(c => c.feedback && c.misconception)).toBe(true);
      }
      for (const item of [...model.beats, ...model.misconception.reteach, model.guided, model.misconception.fresh, ...model.create.options]) expect(item.state.derived).toEqual(deriveRhythm(item.state));
      expect(rhythmClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.create.options.every(o => rhythmCreateValid(o.state))).toBe(true);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(rhythmAnswer(model.guided.state, focus)).not.toBe(rhythmAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.create)).not.toContain('"correct"');
      const mutate = (edit: (m: any) => void) => {
        const changed = structuredClone(model); edit(changed);
        expect(rhythmModelSchema.safeParse(changed).success).toBe(false);
      };
      mutate(m => { m.beats[0].state.derived.extra = true; });
      mutate(m => { m.beats[0].state.derived.events[0].atBeat += 1; });
      mutate(m => { m.beats[0].state.extra = true; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "No"; });
      mutate(m => { const d = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); d[1].feedback = d[0].feedback; });
      mutate(m => { const d = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); d[1].misconception = d[0].misconception; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "flowers", label: "Flowers", nouns: {} }]; });
      mutate(m => { m.create.options[0].correct = true; });
      mutate(m => { m.guided.ask = "unknown"; });
      mutate(m => { m.misconception.claim.type = "unknown"; });
      mutate(m => { m.create.options[0].state.extra = true; });
    });
  }
  it("rejects unknown lesson requests", () => {
    expect(() => generateRhythmModel({ focus: "unknown", scenario: RHYTHM_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateRhythmModel({ focus: RHYTHM_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
  });
});

it("counts compound meter, dots, rests and tied attacks exactly", () => {
  const raw = { meter: { top: 6, bottom: 8 as const }, notes: [{ value: 3 as const, rest: false, tieToNext: true }, { value: 1 as const, rest: false }, { value: 2 as const, rest: true }, { value: 6 as const, rest: false }] };
  const d = deriveRhythm(raw);
  expect(d.unitsPerBar).toBe(12); expect(d.beatUnits).toBe(6);
  expect(d.noteUnits).toEqual([3, 1, 2, 6]); expect(d.barTotals).toEqual([12]);
  expect(d.complete).toBe(true); expect(d.remainingUnits).toBe(0);
  expect(d.counts).toEqual(["1", "1-la-ta", "1-li", "2"]);
  expect(d.events).toHaveLength(3);
  expect(d.events[0]!.beats).toBe(4 / 6); expect(d.events[1]!.atBeat).toBe(4 / 6);
  expect(d.events[1]!.midi).toBeUndefined(); expect(d.events[2]!.atBeat).toBe(1);
  expect(rhythmAnswer({ ...raw, derived: d }, "beats_per_bar")).toBe("2 large beats");
  expect(rhythmCreateValid({ ...raw, notes: [], derived: d })).toBe(false);
  expect(rhythmCreateValid({ ...raw, notes: [{ value: 4, rest: true, tieToNext: true }], derived: d } as any)).toBe(false);
  expect(() => rhythmAnswer({ ...raw, derived: d }, "missing_value")).toThrow();
  expect(() => rhythmAnswer({ ...raw, derived: d }, "unknown")).toThrow();
});
