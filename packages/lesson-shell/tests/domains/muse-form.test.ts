import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generateFormModel, formModelSchema, deriveForm, formAnswer, renderForm, FORM_FOCUSES } from "../../src/teaching/domains/muse-form.js";

workshopCases({ kind: "form_builder", focuses: FORM_FOCUSES, generate: generateFormModel, schema: formModelSchema, derive: deriveForm, answer: formAnswer, render: renderForm, invalidateCreate: d => { d.base.x = 200; } });

it("shows an unsupported mass tipping before a broad-base revision in three views", () => {
  const m = generateFormModel({ focus: "stability", scenario: "garden", gradeBand: "prek2" }, "mass");
  expect(m.beats[0]!.state.derived.stable).toBe(false);
  expect(m.beats[0]!.state.visual.map(p => p.label).join(" ")).toMatch(/tip/i);
  expect(m.beats[1]!.state.derived.stable).toBe(true);
  for (const view of ["front", "side", "top"]) expect(m.beats[1]!.state.visual.map(p => p.label).join(" ").toLowerCase()).toContain(view);
  expect(m.guided.state.notes.join(" ")).toContain("not proof that a real sculpture is safe");
});
