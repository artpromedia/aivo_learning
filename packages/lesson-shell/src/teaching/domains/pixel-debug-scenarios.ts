import { runTextTrace, type PixelInstruction } from "./pixel-text-trace.js";
import type { DebugProgram } from "./pixel-debug-test.js";

export const DEBUG_FOCUSES = ["find-mismatch", "minimal-repair", "next-check", "isolate-cause"] as const;
export type DebugFocus = typeof DEBUG_FOCUSES[number];
export const DEBUG_SCENARIOS = [
  { id: "shell-check", limit: 3, boost: 2, subject: "shell counter" },
  { id: "book-check", limit: 5, boost: 3, subject: "book counter" },
  { id: "lamp-check", limit: 7, boost: 2, subject: "toy lamp simulation" },
  { id: "seed-check", limit: 9, boost: 4, subject: "seed counter" },
  { id: "sensor-check", limit: 11, boost: 3, subject: "toy sensor simulation" },
  { id: "bell-check", limit: 13, boost: 2, subject: "bell counter" },
] as const;
export type DebugScenario = typeof DEBUG_SCENARIOS[number];
export function counterProgram(limit: number, boost: number): PixelInstruction[] {
  return [
    { op: "set", name: "value", value: { type: "input", index: 0 } },
    { op: "if", condition: { type: "binary", operator: "less", left: { type: "variable", name: "value" }, right: { type: "literal", value: limit } },
      then: [{ op: "set", name: "result", value: { type: "binary", operator: "add", left: { type: "variable", name: "value" }, right: { type: "literal", value: boost } } }],
      otherwise: [{ op: "set", name: "result", value: { type: "variable", name: "value" } }] },
    { op: "print", value: { type: "variable", name: "result" } },
  ];
}
export function debugFixture(scenario: DebugScenario): DebugProgram {
  const reference = counterProgram(scenario.limit + 1, scenario.boost);
  return { instructions: counterProgram(scenario.limit, scenario.boost), cases: [scenario.limit - 1, scenario.limit, scenario.limit + 1].map((input, index) => ({
    id: `case-${index}`, inputs: [input], expected: runTextTrace({ instructions: reference, inputs: [input] }).console,
  })) };
}
