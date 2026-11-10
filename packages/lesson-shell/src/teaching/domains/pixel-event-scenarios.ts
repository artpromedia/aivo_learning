import type { BlockProgram } from "./pixel-block-events.js";
import type { PixelExpression, PixelInstruction } from "./pixel-text-trace.js";

export const EVENT_FOCUSES = ["repeat-cards", "trigger-and-branch", "reuse-handler"] as const;
export type EventFocus = typeof EVENT_FOCUSES[number];
export interface EventScenario { id: string; stars: number; repeat: number; row: number; world: { width: number; height: number } }
export const EVENT_SCENARIOS: readonly EventScenario[] = [
  { id: "garden-bells", stars: 0, repeat: 2, row: 0, world: { width: 7, height: 4 } },
  { id: "parade-lights", stars: 1, repeat: 2, row: 1, world: { width: 7, height: 4 } },
  { id: "library-lanterns", stars: 2, repeat: 3, row: 2, world: { width: 7, height: 4 } },
  { id: "station-signals", stars: 3, repeat: 2, row: 0, world: { width: 7, height: 4 } },
  { id: "market-music", stars: 4, repeat: 2, row: 1, world: { width: 7, height: 4 } },
  { id: "park-lamps", stars: 5, repeat: 3, row: 2, world: { width: 7, height: 4 } },
];
const literal = (value: number): PixelExpression => ({ type: "literal", value });
const variable = (name: string): PixelExpression => ({ type: "variable", name });
const add = (name: string): PixelInstruction => ({ op: "set", name, value: { type: "binary", operator: "add", left: variable(name), right: literal(1) } });
export function eventProgram(scenario: EventScenario, focus: EventFocus, demo: boolean): BlockProgram {
  return {
    initial: { stars: scenario.stars, x: 0, y: scenario.row },
    events: demo || focus === "reuse-handler" ? ["start", "tap", "tap"] : focus === "trigger-and-branch" ? ["start"] : ["start", "tap"],
    hats: [
      { event: "start", body: [{ op: "print", value: variable("stars") }] },
      { event: "tap", body: [{ op: "if", condition: { type: "binary", operator: "less", left: variable("stars"), right: literal(scenario.stars + (focus === "trigger-and-branch" ? scenario.repeat : 10)) },
        then: [{ op: "repeat", count: scenario.repeat, body: [add("stars"), add("x")] }], otherwise: [add("y")] }, { op: "print", value: variable("stars") }] },
    ],
  };
}
