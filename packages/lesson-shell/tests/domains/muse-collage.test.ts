import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generateCollageModel, collageModelSchema, deriveCollage, collageAnswer, renderCollage, COLLAGE_FOCUSES } from "../../src/teaching/domains/muse-collage.js";

workshopCases({ kind: "collage_board", focuses: COLLAGE_FOCUSES, generate: generateCollageModel, schema: collageModelSchema, derive: deriveCollage, answer: collageAnswer, render: renderCollage, invalidateCreate: d => { d.pieces[1].x = 65; } });

it("retains sources, layer order and the remaining square in creative plans", () => {
  const m = generateCollageModel({ focus: "cut_space", scenario: "market", gradeBand: "35" }, "sources");
  for (const option of m.create.options) {
    expect(option.state.data.pieces.every(p => p.source.length > 0)).toBe(true);
    expect(option.state.data.remainder!.source).toContain("MUSE");
    expect(option.state.derived.cutoutsPresent).toBe(option.state.data.cutouts.length);
    expect(option.state.notes.some(n => n.startsWith("Layer "))).toBe(true);
  }
});
