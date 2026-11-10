import { expect, it } from "vitest";
import { wcagContrast } from "../../src/teaching/domains/muse-layout.js";
import { workshopCases } from "./muse-workshop-cases.js";
import { generateLayoutModel, layoutModelSchema, deriveLayout, layoutAnswer, renderLayout, LAYOUT_FOCUSES } from "../../src/teaching/domains/muse-layout.js";

workshopCases({ kind: "layout_hierarchy", focuses: LAYOUT_FOCUSES, generate: generateLayoutModel, schema: layoutModelSchema, derive: deriveLayout, answer: layoutAnswer, render: renderLayout, invalidateCreate: d => { d.physicalWidths[2] = 1; } });

it("computes WCAG luminance, symmetry and the normal-text AA boundary", () => {
  expect(wcagContrast([0,0,0], [255,255,255])).toBe(21);
  expect(wcagContrast([255,255,255], [0,0,0])).toBe(21);
  expect(wcagContrast([118,118,118], [255,255,255])).toBeGreaterThan(4.5);
  expect(wcagContrast([119,119,119], [255,255,255])).toBeLessThan(4.5);
});

it("checks the actual preview text size rather than a detached proof label", () => {
  const m = generateLayoutModel({ focus: "output_proof", scenario: "garden", gradeBand: "68" }, "type");
  const data = structuredClone(m.guided.state.data);
  data.blocks.find(b => b.id === "details")!.font = 10;
  expect(deriveLayout(data).outputReady).toBe(false);
  expect(layoutAnswer(data, "output_proof")).toBe("The proof needs larger text");
});
