import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateChordModel, deriveChord, chordAnswer, chordCreateValid, chordStateSchema, chordModelSchema } from "../../src/teaching/domains/cadence-chord.js";
const outcomeCounts: Record<string, number> = {"chord_tones":3,"roman":3,"quality":3,"function":3,"cadence":3,"common_tone":3,"texture_count":3,"applied_target":3,"chord_source":3,"key_evidence":3};
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "chord_stack");
describe("chord_stack", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as const) for (const row of rows) {
    const focus = row.spec.focus;
    it(`${gradeBand} ${row.skillId}: exact engine, distinct demo and transfer`, () => {
      const model = generateChordModel({ ...row.spec, gradeBand }, "test");
      expect(chordModelSchema.safeParse(model).success).toBe(true);
      expect(generateChordModel({ ...row.spec, gradeBand }, "test")).toEqual(model);
      assertCadenceDemo(model, chordAnswer, outcomeCounts[focus]!);
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(task.state.derived).toEqual(deriveChord(task.state));
        expect(task.choices[task.correct]!.label).toBe(chordAnswer(task.state, task.ask));
        const answer = task.choices[task.correct]!.label.toLowerCase();
        for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(answer);
      }
      expect(model.create.options.every(option => chordCreateValid(option.state))).toBe(true);
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
      const corrupted = structuredClone(model);
      corrupted.guided.state.derived.events[0]!.atBeat += 1;
      expect(chordModelSchema.safeParse(corrupted).success).toBe(false);
      const wrong = structuredClone(model); wrong.guided.correct = (wrong.guided.correct + 1) % 3;
      expect(chordModelSchema.safeParse(wrong).success).toBe(false);
    });
  }
  it("rejects empty material and unknown bindings", () => {
    expect(chordStateSchema.safeParse({}).success).toBe(false);
    expect(() => generateChordModel({ ...rows[0]!.spec, scenario: "unknown" }, "test")).toThrow();
    expect(() => chordAnswer(generateChordModel(rows[0]!.spec, "test").guided.state, "unknown")).toThrow();
  });
});
