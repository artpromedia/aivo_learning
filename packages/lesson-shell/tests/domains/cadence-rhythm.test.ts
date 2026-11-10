import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { describe, expect, it } from "vitest";
import { generateRhythmModel, rhythmModelSchema, deriveRhythm, rhythmAnswer, rhythmClaim, rhythmCreateValid, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "../../src/teaching/domains/cadence-rhythm.js";
import type { CadenceGradeBand } from "../../src/teaching/domains/cadence-schema.js";

const outcomeCounts: Record<string, number> = {"missing_value":3,"beats_in_note":3,"complete_bar":3,"starts_on_count":3,"beats_per_bar":3,"meter_change":3,"beats_in_bar":3,"long_beat":3,"tuplet_count":3,"layer_coincidence":3,"swung_pattern":2,"attacks_in_beat":3};
describe("CADENCE rhythm", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as CadenceGradeBand[]) for (const focus of RHYTHM_FOCUSES) for (const scenario of RHYTHM_SCENARIOS) for (const variant of [0, 1, 2]) {
    it(`${gradeBand} ${focus} ${scenario} variant ${variant}`, () => {
      const spec = { focus, scenario, gradeBand }, model = generateRhythmModel(spec, "test", variant);
      expect(generateRhythmModel(spec, "test", variant)).toEqual(model);
      expect(rhythmModelSchema.safeParse(model).success).toBe(true);
      assertCadenceDemo(model, rhythmAnswer, outcomeCounts[focus]!);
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

it("derives mixed meters, unequal groups, rational tuplets, intersecting layers and swing timing", () => {
  const model = (focus: string) => generateRhythmModel({ focus, scenario: "simple-march", gradeBand: "912" }, "advanced");
  const mixed = model("meter_change");
  expect(mixed.guided.state.derived.firstMeterChange).toBe(2);
  expect(mixed.misconception.fresh.state.derived.firstMeterChange).toBe(3);
  expect(mixed.guided.state.derived.meterTimeline!.map(m => m.beats)).toEqual([4, 3, 4]);
  expect(mixed.misconception.fresh.state.derived.meterTimeline!.map(m => m.beats)).toEqual([4, 4, 3]);
  expect(mixed.guided.state.derived.events.map(e => e.atBeat)).toEqual([0, 4, 7]);
  expect(model("beats_in_bar").guided.state.derived.meterTimeline![1]!.beats).toBe(3);
  const unequal = model("long_beat");
  expect(unequal.guided.state.beatGroups).toEqual([2, 2, 3]); expect(unequal.guided.state.derived.longGroup).toBe(3);
  expect(unequal.misconception.fresh.state.derived.longGroup).toBe(1);
  expect(unequal.guided.state.derived.events.map(e => e.beats)).toEqual([1, 1, 1.5]);
  const tuplet = model("tuplet_count").guided.state.derived;
  expect(tuplet.events).toHaveLength(3); expect(tuplet.events.map(e => e.atBeat)).toEqual([0, 1 / 3, 2 / 3]);
  expect(tuplet.events.reduce((n, e) => n + e.beats, 0)).toBe(1);
  expect(model("layer_coincidence").guided.state.derived.coincidences).toEqual([1]);
  expect(model("layer_coincidence").misconception.fresh.state.derived.coincidences).toEqual([4]);
  const swing = model("swung_pattern").guided.state.derived;
  expect(swing.swung).toBe("A"); expect(swing.events[0]!.beats).toBe(2 / 3); expect(swing.events[2]!.beats).toBe(0.5);
  for (const [focus, edit] of [
    ["meter_change", (s: any) => { s.queryBar = 8; }],
    ["meter_change", (s: any) => { s.barMeters = []; }],
    ["meter_change", (s: any) => { s.barMeters[1].groups = [2, 2]; }],
    ["long_beat", (s: any) => { s.beatGroups = [2, 2]; }],
    ["tuplet_count", (s: any) => { s.tuplet.notes = 0; }],
    ["tuplet_count", (s: any) => { delete s.tuplet; }],
    ["tuplet_count", (s: any) => { s.beatGroups = [2, 2, 3]; }],
    ["layer_coincidence", (s: any) => { s.layers.first = [0, 6]; }],
    ["layer_coincidence", (s: any) => { s.layers.second = []; }],
    ["swung_pattern", (s: any) => { s.feels[1].ratio = [2, 1]; }],
    ["swung_pattern", (s: any) => { s.feels[1].ratio = [1, 2]; }],
  ] as const) { const m = model(focus); edit(m.guided.state); expect(rhythmModelSchema.safeParse(m).success).toBe(false); }
  const forged = model("layer_coincidence"); forged.guided.state.derived.coincidences = [6]; expect(rhythmModelSchema.safeParse(forged).success).toBe(false);
});
