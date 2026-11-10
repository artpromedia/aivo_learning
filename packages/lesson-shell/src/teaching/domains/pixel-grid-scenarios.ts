import type { GridProgram } from "./pixel-command-grid.js";

export const GRID_FOCUSES = ["sequence", "follow-cards", "precise-steps", "plan", "decompose", "improve-route", "compare-routes"] as const;
export type GridFocus = typeof GRID_FOCUSES[number];
export interface GridScenario {
  id: string; program: GridProgram; goal: { x: number; y: number };
  parts: { from: number; to: number }[];
}
const route = (id: string, x: number, y: number, a: number, b: number): GridScenario => ({
  id, program: {
    width: 7, height: 6, start: { x, y, heading: "east" }, obstacles: [{ x: 6, y: 5 }],
    commands: [{ op: "move", steps: a }, { op: "turn", direction: "right" }, { op: "move", steps: b }],
  },
  goal: { x: x + a, y: y + b }, parts: [{ from: 1, to: 1 }, { from: 2, to: 3 }],
});
const twoCards = (id: string, x: number, y: number): GridScenario => ({
  id, program: { width: 5, height: 4, start: { x, y, heading: "east" }, obstacles: [], commands: [{ op: "move", steps: 1 }, { op: "turn", direction: "right" }] },
  goal: { x: x + 1, y }, parts: [{ from: 1, to: 1 }, { from: 2, to: 2 }],
});
export const GRID_SCENARIOS: readonly GridScenario[] = [
  twoCards("two-cards-home", 0, 0), twoCards("two-cards-garden", 1, 1), twoCards("two-cards-library", 2, 2),
  route("parcel-corner", 0, 0, 2, 1), route("garden-corner", 1, 1, 1, 2), route("library-corner", 0, 1, 3, 2),
  route("station-corner", 1, 0, 3, 3), route("market-corner", 2, 1, 2, 1), route("park-corner", 0, 2, 1, 2),
];
export function scenariosForGridFocus(focus: GridFocus): readonly GridScenario[] {
  return GRID_SCENARIOS.filter(s => focus === "sequence" ? s.id.startsWith("two-cards") : !s.id.startsWith("two-cards"));
}
