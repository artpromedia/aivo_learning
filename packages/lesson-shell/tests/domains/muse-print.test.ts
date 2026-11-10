import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generatePrintModel, printModelSchema, derivePrint, printAnswer, renderPrint, PRINT_FOCUSES } from "../../src/teaching/domains/muse-print.js";

workshopCases({ kind: "print_matrix", focuses: PRINT_FOCUSES, generate: generatePrintModel, schema: printModelSchema, derive: derivePrint, answer: printAnswer, render: renderPrint, invalidateCreate: d => { d.dx = 1; } });

it("shows actual mirror reversal and a second-layer registration error then repair", () => {
  const m = generatePrintModel({ focus: "edition", scenario: "harbor", gradeBand: "68" }, "mirror");
  const s = m.guided.state;
  expect(s.derived.impression).toEqual(s.data.matrix.map(([x, y]) => [5 - x, y]));
  expect(s.derived.impression).not.toEqual(s.data.matrix);
  expect(m.beats[1]!.state.data.dx).toBe(1);
  expect(m.beats[2]!.state.data.dx).toBe(0);
  expect(m.beats[1]!.state.visual[1]).not.toEqual(m.beats[2]!.state.visual[1]);
  expect(s.data.pulls).toHaveLength(5);
});
