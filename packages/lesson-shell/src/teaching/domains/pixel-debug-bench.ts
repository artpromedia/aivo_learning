import { z } from "zod";
import { debugProgramSchema, runDebugTests, type DebugProgram } from "./pixel-debug-test.js";
import { expressionNotation, runTextTrace, type PixelInstruction } from "./pixel-text-trace.js";
import { pixelEqual } from "./pixel-schema.js";
import { outputNotation } from "./pixel-trace-model.js";
import { counterProgram } from "./pixel-debug-scenarios.js";

export const repairSchema = z.object({ edits: z.array(z.discriminatedUnion("op", [
  z.object({ op: z.literal("condition-limit"), value: z.number().int().min(0).max(100) }).strict(),
  z.object({ op: z.literal("add-output"), value: z.number().int().min(0).max(100) }).strict(),
])).min(1).max(2) }).strict();
export type DebugRepair = z.infer<typeof repairSchema>;
export const debugBenchSchema = z.object({
  program: debugProgramSchema,
  rule: z.object({ limit: z.number().int().min(1).max(99), boost: z.number().int().min(1).max(20) }).strict(),
  repairs: z.array(repairSchema).length(3), plans: z.array(z.array(z.number().int().min(0).max(7)).min(1).max(8)).length(3),
}).strict();
export type DebugBench = z.infer<typeof debugBenchSchema>;
export function applyDebugRepair(program: DebugProgram, input: DebugRepair): DebugProgram {
  const repair = repairSchema.parse(input), next = debugProgramSchema.parse(program);
  if (new Set(repair.edits.map(e => e.op)).size !== repair.edits.length) throw new TypeError("Repair must change distinct places");
  for (const edit of repair.edits) {
    if (edit.op === "condition-limit") {
      const instruction = next.instructions[1];
      if (instruction?.op !== "if" || instruction.condition.type !== "binary" || instruction.condition.operator !== "less") throw new TypeError("Repair needs a less-than condition");
      instruction.condition.right = { type: "literal", value: edit.value };
    } else {
      const instruction = next.instructions.at(-1);
      if (instruction?.op !== "print") throw new TypeError("Repair needs an output line");
      instruction.value = { type: "binary", operator: "add", left: instruction.value, right: { type: "literal", value: edit.value } };
    }
  }
  return next;
}
export function repairNotation(program: DebugProgram, repair: DebugRepair): string {
  const next = applyDebugRepair(program, repair);
  return repair.edits.map(edit => {
    const instruction = edit.op === "condition-limit" ? next.instructions[1]! : next.instructions.at(-1)!;
    if (instruction.op === "if") return `if ${expressionNotation(instruction.condition)}`;
    if (instruction.op === "print") return `print ${expressionNotation(instruction.value)}`;
    throw new TypeError("Unsupported repair notation");
  }).join("; ");
}
export function debugProgramLines(body: PixelInstruction[], depth = 0): string[] {
  if (depth > 16) throw new RangeError("Program nesting limit exceeded");
  return body.flatMap(i => {
    const indent = "  ".repeat(depth);
    if (i.op === "set") return [`${indent}${i.name} = ${expressionNotation(i.value)}`];
    if (i.op === "print") return [`${indent}print ${expressionNotation(i.value)}`];
    if (i.op === "repeat") return [`${indent}repeat ${i.count}`, ...debugProgramLines(i.body, depth + 1)];
    return [`${indent}if ${expressionNotation(i.condition)}`, ...debugProgramLines(i.then, depth + 1), `${indent}else`, ...debugProgramLines(i.otherwise, depth + 1)];
  });
}
export function runDebugBench(input: DebugBench) {
  const bench = debugBenchSchema.parse(input), base = runDebugTests(bench.program);
  const reference = counterProgram(bench.rule.limit + 1, bench.rule.boost);
  for (const test of bench.program.cases) {
    if (test.inputs.length !== 1 || typeof test.inputs[0] !== "number" || !Number.isInteger(test.inputs[0]) || test.inputs[0] < 0 || test.inputs[0] > 100) throw new TypeError("Counter tests need one whole-number input from 0 to 100");
    if (!pixelEqual(test.expected, runTextTrace({ instructions: reference, inputs: test.inputs }).console)) throw new TypeError("Expected output must match the fixture rule");
  }
  const oldPassing = base.cases.filter(c => c.passed).map(c => c.id);
  const repairs = bench.repairs.map(repair => {
    const result = runDebugTests(applyDebugRepair(bench.program, repair));
    return { result, changes: repair.edits.length, kept: oldPassing.filter(id => result.cases.some(c => c.id === id && c.passed)).length, label: repairNotation(bench.program, repair) };
  });
  const safe = repairs.map((r, index) => ({ ...r, index })).filter(r => r.result.passed === r.result.total && r.kept === oldPassing.length);
  const minimum = Math.min(...safe.map(r => r.changes)), minimal = safe.filter(r => r.changes === minimum);
  if (minimal.length !== 1) throw new TypeError("A bench needs one minimal regression-safe repair");
  const fixed = applyDebugRepair(bench.program, bench.repairs[minimal[0]!.index]!);
  const plans = bench.plans.map(indices => {
    if (new Set(indices).size !== indices.length || indices.some(i => !bench.program.cases[i])) throw new TypeError("Check plan contains unknown or repeated tests");
    const cases = indices.map(i => bench.program.cases[i]!);
    const result = runDebugTests({ ...fixed, cases });
    return { label: `Check inputs ${cases.map(c => c.inputs.map(v => JSON.stringify(v)).join(", ")).join(", ")}.`, complete: cases.length === bench.program.cases.length && result.passed === result.total };
  });
  return { base, repairs, plans, minimal: minimal[0]!.index, oldPassing: oldPassing.length,
    caseLabels: bench.program.cases.map(c => `input ${c.inputs.map(v => JSON.stringify(v)).join(", ")}`),
    requirement: `Use whole-number inputs. For inputs up to ${bench.rule.limit}, add ${bench.rule.boost}. For larger inputs, keep the input. Print the result.`,
    outputs: base.cases.flatMap(c => [outputNotation(c.expected), outputNotation(c.actual)]),
  };
}
