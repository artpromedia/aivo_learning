import { describe, expect, it } from "vitest";
import { generateStaffModel, staffModelSchema, deriveStaff, staffAnswer, staffClaim, staffCreateValid, STAFF_FOCUSES, STAFF_SCENARIOS } from "../../src/teaching/domains/cadence-staff.js";
import type { CadenceGradeBand } from "../../src/teaching/domains/cadence-schema.js";

describe("CADENCE staff", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as CadenceGradeBand[]) for (const focus of STAFF_FOCUSES) for (const scenario of STAFF_SCENARIOS) for (const variant of [0, 1, 2]) {
    it(`${gradeBand} ${focus} ${scenario} variant ${variant}`, () => {
      const spec = { focus, scenario, gradeBand }, model = generateStaffModel(spec, "test", variant);
      expect(generateStaffModel(spec, "test", variant)).toEqual(model);
      expect(staffModelSchema.safeParse(model).success).toBe(true);
      for (const task of [model.guided, model.misconception.fresh]) {
        const expected = staffAnswer(task.state, task.ask);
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
      for (const item of [...model.beats, ...model.misconception.reteach, model.guided, model.misconception.fresh, ...model.create.options]) expect(item.state.derived).toEqual(deriveStaff(item.state));
      expect(staffClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.create.options.every(o => staffCreateValid(o.state))).toBe(true);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(staffAnswer(model.guided.state, focus)).not.toBe(staffAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.create)).not.toContain('"correct"');
      const mutate = (edit: (m: any) => void) => {
        const changed = structuredClone(model); edit(changed);
        expect(staffModelSchema.safeParse(changed).success).toBe(false);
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
    expect(() => generateStaffModel({ focus: "unknown", scenario: STAFF_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateStaffModel({ focus: STAFF_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
  });
});

it("carries accidentals only for a matching letter and octave until a bar line", () => {
  const raw = { clef: "treble" as const, keyFifths: 1, notes: [
    { step: 1, accidental: "natural" as const, units: 4 as const, bar: 1 },
    { step: 1, accidental: "none" as const, units: 4 as const, bar: 1 },
    { step: 8, accidental: "none" as const, units: 4 as const, bar: 1 },
    { step: 1, accidental: "none" as const, units: 4 as const, bar: 2 },
  ] };
  const d = deriveStaff(raw);
  expect(d.letters).toEqual(["F", "F", "F", "F"]);
  expect(d.effectiveAccidentals).toEqual(["natural", "natural", "sharp", "sharp"]);
  expect(d.names).toEqual(["F4", "F4", "F♯5", "F♯4"]);
  expect(d.midi).toEqual([65, 65, 78, 66]); expect(d.keyName).toBe("G major");
  expect(d.events.map(e => e.atBeat)).toEqual([0, 1, 2, 4]);
  expect(deriveStaff({ ...raw, clef: "bass", keyFifths: -1, notes: [{ step: 2, accidental: "none", units: 4, bar: 1 }, { step: 2, accidental: "none", units: 4, bar: 1 }] }).names).toEqual(["B♭2", "B♭2"]);
  expect(staffCreateValid({ ...raw, notes: [], derived: d })).toBe(false);
  expect(staffCreateValid({ ...raw, keyFifths: 5, derived: d })).toBe(false);
  expect(() => staffAnswer({ ...raw, derived: d }, "unknown")).toThrow();
});
