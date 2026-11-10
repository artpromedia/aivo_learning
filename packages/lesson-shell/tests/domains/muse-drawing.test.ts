import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generateDrawingModel, drawingModelSchema, deriveDrawing, drawingAnswer, renderDrawing, DRAWING_FOCUSES } from "../../src/teaching/domains/muse-drawing.js";

workshopCases({ kind: "drawing_stages", focuses: DRAWING_FOCUSES, generate: generateDrawingModel, schema: drawingModelSchema, derive: deriveDrawing, answer: drawingAnswer, render: renderDrawing, invalidateCreate: d => { d.outer = 1; d.detail = 4; } });

it("keeps the first wrong proportion visible, then openly repairs it before details", () => {
  const m = generateDrawingModel({ focus: "line_weight", scenario: "garden", gradeBand: "prek2" }, "revision");
  expect(m.beats[0]!.state.data.drawnUnits).toBe(m.beats[0]!.state.data.referenceUnits + 1);
  expect(m.beats[1]!.state.data.drawnUnits).toBe(m.beats[1]!.state.data.referenceUnits);
  expect(m.beats[0]!.state.derived.correction).toBe(-1);
  expect(m.beats[1]!.state.derived.correction).toBe(0);
  expect(m.beats[1]!.caption).toContain("shorten");
});

it("constructs a room back wall and corner rays around one interior vanishing point", () => {
  const m = generateDrawingModel({ focus: "one_point", scenario: "garden", gradeBand: "68" }, "room");
  const p = m.guided.state.data.guidePoints[0]!, marks = m.guided.state.visual.find(p => p.label === "Construction guides")!.marks;
  expect(marks.some(mark => mark.type === "rect" && mark.x < p.x && mark.x + mark.w > p.x && mark.y < p.y && mark.y + mark.h > p.y)).toBe(true);
  expect(marks.filter(mark => mark.type === "line" && mark.width === .7)).toHaveLength(4);
});
