import { expect, it } from "vitest";
import { deriveMovement, movementScene } from "../../src/teaching/domains/vigor-movement.js";
import { deriveLabel, labelScene } from "../../src/teaching/domains/vigor-label.js";
it("tracks boundaries, occupied cells, goals, and direction changes rather than appearance", () => {
  const s = movementScene("open-court", 0);
  expect(deriveMovement(s)).toMatchObject({ steps: 2, turns: 0, pathway: "straight", reachesGoal: true, collisions: [], inBounds: true });
  expect(deriveMovement({ ...s, route: ["D", "R", "R", "U"] })).toMatchObject({ turns: 2, pathway: "zigzag", collisions: ["Waiting mover"], reachesGoal: true });
  expect(deriveMovement({ ...s, route: ["L"] })).toMatchObject({ inBounds: false, reachesGoal: false });
  expect(deriveMovement({ ...s, route: [] })).toMatchObject({ visited: [s.start], steps: 0, turns: 0, end: s.start });
});
it("keeps pack size separate from per-serving amounts and handles zero eaten servings and ties", () => {
  const s = labelScene("snack-labels", 0);
  expect(deriveLabel(s)).toMatchObject({ perServingComparison: "Second food", packTotals: [{ sugar: 6, fiber: 6, protein: 9, sodium: 240 }, { sugar: 12, fiber: 16, protein: 16, sodium: 400 }], difference: { sugar: 1, fiber: 2, protein: 1, sodium: 20 } });
  s.foods[0]!.servingsEaten = 0;
  s.foods[1]!.perServing.fiber = s.foods[0]!.perServing.fiber;
  expect(deriveLabel(s)).toMatchObject({ perServingComparison: "Same amount", eatenTotals: [{ sugar: 0, fiber: 0, protein: 0, sodium: 0 }, { sugar: 3, fiber: 2, protein: 4, sodium: 100 }] });
});
