import type { PixelExpression, PixelInstruction, TextProgram } from "./pixel-text-trace.js";

export const TRACE_FOCUSES = ["memory-update", "branch-path", "value-types", "nested-rules", "control-choice"] as const;
export type TraceFocus = typeof TRACE_FOCUSES[number];
export const TRACE_SCENARIOS = [
  { id: "shell-counter", input: 2, add: 1 }, { id: "book-counter", input: 3, add: 2 },
  { id: "lamp-counter", input: 5, add: 1 }, { id: "seed-counter", input: 6, add: 2 },
  { id: "ticket-counter", input: 8, add: 1 }, { id: "bell-counter", input: 9, add: 2 },
] as const;
export type TraceScenario = typeof TRACE_SCENARIOS[number];
const literal = (value: number): PixelExpression => ({ type: "literal", value });
const variable = (name: string): PixelExpression => ({ type: "variable", name });
const binary = (operator: "add" | "less" | "equal", left: PixelExpression, right: PixelExpression): PixelExpression => ({ type: "binary", operator, left, right });
const add = (n: number): PixelInstruction => ({ op: "set", name: "stars", value: binary("add", variable("stars"), literal(n)) });
export function traceProgram(scenario: TraceScenario, focus: TraceFocus): TextProgram {
  const first: PixelInstruction = { op: "set", name: "stars", value: { type: "input", index: 0 } };
  if (focus === "value-types") return { inputs: [String(scenario.input)], instructions: [first, { op: "set", name: "target", value: literal(scenario.input) },
    { op: "if", condition: binary("equal", variable("stars"), variable("target")), then: [{ op: "print", value: variable("target") }], otherwise: [{ op: "print", value: variable("stars") }] }] };
  const rule: PixelInstruction = { op: "if", condition: binary("less", variable("stars"), literal(scenario.input + scenario.add + 1)),
    then: focus === "nested-rules" ? [{ op: "if", condition: binary("equal", variable("stars"), literal(scenario.input + scenario.add)), then: [add(1)], otherwise: [add(2)] }] : [add(1)], otherwise: [add(2)] };
  const body: PixelInstruction[] = [first, add(scenario.add)];
  if (focus === "branch-path") body.push(rule);
  if (focus === "nested-rules" || focus === "control-choice") body.push({ op: "repeat", count: 2, body: [rule] });
  body.push({ op: "print", value: variable("stars") });
  return { inputs: [scenario.input], instructions: body };
}
