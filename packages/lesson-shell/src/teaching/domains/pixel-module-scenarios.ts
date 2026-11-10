import type { ModuleProgram } from "./pixel-modules.js";

export const MODULE_FOCUSES = ["procedure-return", "parameter-copy", "print-return", "argument-count", "define-before-call", "component-chain", "object-method", "reuse-procedure"] as const;
export type ModuleFocus = typeof MODULE_FOCUSES[number];
export const MODULE_SCENARIOS = [
  { id: "garden-module", name: "water", input: 3, amount: 2, total: 10 },
  { id: "music-module", name: "echo", input: 7, amount: 3, total: 20 },
  { id: "reef-module", name: "swim", input: 12, amount: 4, total: 30 },
  { id: "space-module", name: "orbit", input: 18, amount: 5, total: 40 },
  { id: "art-module", name: "paint", input: 25, amount: 6, total: 50 },
  { id: "game-module", name: "jump", input: 33, amount: 7, total: 60 },
] as const;
export type ModuleScenario = typeof MODULE_SCENARIOS[number];
export function moduleProgram(s: ModuleScenario, focus: ModuleFocus): ModuleProgram {
  const value = { type: "variable" as const, name: "value" }, field = { type: "field" as const, name: "total" };
  const procedure: ModuleProgram["procedures"][number] = { name: s.name, params: ["value"], returns: "number", body: [{ op: "add", name: "value", amount: s.amount }, { op: "return", value }] };
  const p: ModuleProgram = { variables: { input: s.input }, object: { total: s.total }, procedures: [procedure], main: [{ op: "define", name: s.name }, { op: "call", name: s.name, args: [{ type: "variable", name: "input" }], to: "answer" }] };
  if (focus === "print-return") { procedure.returns = "void"; procedure.body[1] = { op: "print", value }; }
  if (focus === "argument-count") p.main[1] = { op: "call", name: s.name, args: [], to: "answer" };
  if (focus === "define-before-call") p.main.reverse();
  if (focus === "reuse-procedure") p.main.push({ op: "call", name: s.name, args: [{ type: "number", value: s.input + 1 }], to: "second" });
  if (focus === "component-chain") {
    p.procedures.push({ name: "compose", params: ["value"], returns: "number", body: [{ op: "call", name: s.name, args: [value], to: "part" }, { op: "add", name: "part", amount: s.amount }, { op: "return", value: { type: "variable", name: "part" } }] });
    p.main = [{ op: "define", name: s.name }, { op: "define", name: "compose" }, { op: "call", name: "compose", args: [{ type: "variable", name: "input" }], to: "answer" }];
  }
  if (focus === "object-method") procedure.body = [{ op: "addField", name: "value", field: "total" }, { op: "write", field: "total", value }, { op: "return", value: field }];
  return p;
}
