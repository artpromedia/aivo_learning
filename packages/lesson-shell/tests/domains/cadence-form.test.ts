import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateFormModel, deriveForm, formAnswer, formCreateValid, formStateSchema, formModelSchema } from "../../src/teaching/domains/cadence-form.js";
const outcomeCounts: Record<string, number> = {"form_name":3,"which_returns":3,"total_bars":3,"variation_or_new":3};
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "form_map");
describe("form_map", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as const) for (const row of rows) {
    const focus = row.spec.focus;
    it(`${gradeBand} ${row.skillId}: exact engine, distinct demo and transfer`, () => {
      const model = generateFormModel({ ...row.spec, gradeBand }, "test");
      expect(formModelSchema.safeParse(model).success).toBe(true);
      expect(generateFormModel({ ...row.spec, gradeBand }, "test")).toEqual(model);
      assertCadenceDemo(model, formAnswer, outcomeCounts[focus]!);
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(task.state.derived).toEqual(deriveForm(task.state));
        expect(task.choices[task.correct]!.label).toBe(formAnswer(task.state, task.ask));
        const answer = task.choices[task.correct]!.label.toLowerCase();
        for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(answer);
      }
      expect(model.create.options.every(option => formCreateValid(option.state))).toBe(true);
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
      const corrupted = structuredClone(model);
      corrupted.guided.state.derived.events[0]!.atBeat += 1;
      expect(formModelSchema.safeParse(corrupted).success).toBe(false);
      const wrong = structuredClone(model); wrong.guided.correct = (wrong.guided.correct + 1) % 3;
      expect(formModelSchema.safeParse(wrong).success).toBe(false);
    });
  }
  it("rejects empty material and unknown bindings", () => {
    expect(formStateSchema.safeParse({}).success).toBe(false);
    expect(() => generateFormModel({ ...rows[0]!.spec, scenario: "unknown" }, "test")).toThrow();
    expect(() => formAnswer(generateFormModel(rows[0]!.spec, "test").guided.state, "unknown")).toThrow();
  });
});
