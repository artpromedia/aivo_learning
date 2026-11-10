import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generatePitchModel, PITCH_SCENARIOS, derivePitch, pitchAnswer, pitchCreateValid, pitchStateSchema, pitchModelSchema } from "../../src/teaching/domains/cadence-pitch.js";
const outcomeCounts: Record<string, number> = {"direction":3,"step_or_leap":3,"interval_name":3,"highest_note":3,"scale_degree":3,"ends_on_tonic":2,"matches_reference":2,"scale_type":3,"transposition":3};
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "pitch_contour");
describe("pitch_contour", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as const) for (const row of rows) {
    const focus = row.spec.focus;
    it(`${gradeBand} ${row.skillId}: exact engine, distinct demo and transfer`, () => {
      const model = generatePitchModel({ ...row.spec, gradeBand }, "test");
      expect(pitchModelSchema.safeParse(model).success).toBe(true);
      expect(generatePitchModel({ ...row.spec, gradeBand }, "test")).toEqual(model);
      assertCadenceDemo(model, pitchAnswer, outcomeCounts[focus]!);
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(task.state.derived).toEqual(derivePitch(task.state));
        expect(task.choices[task.correct]!.label).toBe(pitchAnswer(task.state, task.ask));
        const answer = task.choices[task.correct]!.label.toLowerCase();
        for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(answer);
      }
      expect(model.create.options.every(option => pitchCreateValid(option.state))).toBe(true);
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
      const corrupted = structuredClone(model);
      corrupted.guided.state.derived.events[0]!.atBeat += 1;
      expect(pitchModelSchema.safeParse(corrupted).success).toBe(false);
      const wrong = structuredClone(model); wrong.guided.correct = (wrong.guided.correct + 1) % 3;
      expect(pitchModelSchema.safeParse(wrong).success).toBe(false);
    });
  }
  it("rejects empty material and unknown bindings", () => {
    expect(pitchStateSchema.safeParse({}).success).toBe(false);
    expect(() => generatePitchModel({ ...rows[0]!.spec, scenario: "unknown" }, "test")).toThrow();
    expect(() => pitchAnswer(generatePitchModel(rows[0]!.spec, "test").guided.state, "unknown")).toThrow();
  });
});

it("derives exact written positions without putting a pitch name into the practice equivalent", () => {
  const base = generatePitchModel({ focus: "highest_note", scenario: PITCH_SCENARIOS[0]!, gradeBand: "68" }, "positions").guided.state;
  const state = { ...base, notes: [60, 61, 64, 79].map(midi => ({ midi, beats: 1 })) };
  const d = derivePitch(state);
  expect(d.notation).toEqual([{ step: -2, sign: "none" }, { step: -2, sign: "♯" }, { step: 0, sign: "none" }, { step: 9, sign: "none" }]);
  expect(pitchStateSchema.safeParse({ ...state, derived: d }).success).toBe(true);
});
