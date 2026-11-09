import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generatePlanModel, planModelSchema, derivePlan, planAnswer, renderPlan, PLAN_FOCUSES } from "../../src/teaching/domains/muse-plan.js";

workshopCases({ kind: "plan_model", focuses: PLAN_FOCUSES, generate: generatePlanModel, schema: planModelSchema, derive: derivePlan, answer: planAnswer, render: renderPlan, invalidateCreate: d => { d.pathSquares = 1; d.metresPerSquare = 1; d.neededMetres = 5; } });

it("converts squares to real dimensions and checks supplied clearance separately", () => {
  const m = generatePlanModel({ focus: "scale_dimensions", scenario: "garden", gradeBand: "68" }, "scale", 1);
  expect(m.guided.state.derived.widthMetres).toBe(12);
  expect(m.guided.state.derived.pathMetres).toBe(2);
  expect(m.guided.state.derived.clearance).toBe(false);
  for (const option of m.create.options) expect(option.state.derived.clearance).toBe(true);
});

it("draws both the picture plan and model before revising a missing window", () => {
  const m = generatePlanModel({ focus: "plan_check", scenario: "garden", gradeBand: "prek2" }, "parts");
  const before = m.beats[0]!.state.visual[1]!.marks, after = m.beats[1]!.state.visual[1]!.marks;
  expect(before.filter(mark => mark.type === "text").map(mark => mark.text)).toEqual(["Plan", "Model"]);
  expect(before.filter(mark => mark.fill === "#93c5fd")).toHaveLength(1);
  expect(after.filter(mark => mark.fill === "#93c5fd")).toHaveLength(2);
});
