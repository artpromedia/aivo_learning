import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generatePaintModel, paintModelSchema, derivePaint, paintAnswer, renderPaint, PAINT_FOCUSES } from "../../src/teaching/domains/muse-painting.js";

workshopCases({ kind: "paint_layers", focuses: PAINT_FOCUSES, generate: generatePaintModel, schema: paintModelSchema, derive: derivePaint, answer: paintAnswer, render: renderPaint, invalidateCreate: d => { d.harmonyB = [0, 180, 300]; } });

it("changes the rendered stroke canvas after every group and separates screen practice from physical handling", () => {
  const m = generatePaintModel({ focus: "watercolor_effects", scenario: "harbor", gradeBand: "35" }, "passes");
  expect(m.beats).toHaveLength(5);
  for (let i = 1; i < m.beats.length; i++) expect(m.beats[i]!.state.visual[0]!.marks).not.toEqual(m.beats[i - 1]!.state.visual[0]!.marks);
  expect(m.guided.state.notes.join(" ")).toMatch(/do not certify physical paint handling/);
  expect(m.guided.state.notes.join(" ")).toContain("nonhazardous");
  expect(m.guided.state.visual.some(p => p.label === "Trial 1")).toBe(true);
});

it("records non-color illumination observations and three actual neutral-reference recipes in creative plans", () => {
  const lit = generatePaintModel({ focus: "colored_illumination", scenario: "harbor", gradeBand: "912" }, "light");
  for (const p of lit.guided.state.visual.filter(p => p.label.startsWith("Study "))) expect(p.notes).toHaveLength(3);
  const neutral = generatePaintModel({ focus: "observed_neutrals", scenario: "garden", gradeBand: "35" }, "neutral");
  for (const option of neutral.create.options) option.state.data.references.forEach((rgb, i) => expect(option.state.data.samples[i]!.rgb).toEqual(rgb));
  expect(neutral.create.options[0]!.state.data.references).not.toEqual(neutral.create.options[1]!.state.data.references);
});
