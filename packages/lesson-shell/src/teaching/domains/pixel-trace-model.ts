import { z } from "zod";
import { expressionNotation, runTextTrace, textProgramSchema, type PixelInstruction, type PixelValue, type TextProgram } from "./pixel-text-trace.js";
import { pixelEqual, pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";
import { TRACE_FOCUSES } from "./pixel-trace-scenarios.js";

const variableSchema = z.object({ name: z.string(), value: z.string() }).strict();
const rowSchema = z.object({ line: z.string(), notation: z.string(), variables: z.array(variableSchema), console: z.array(z.string()) }).strict();
export const traceStateSchema = z.object({ language: z.literal("tiny"), program: textProgramSchema, cursor: z.number().int().min(0).max(200), derived: z.object({
  lines: z.array(z.object({ line: z.string(), notation: z.string(), current: z.boolean() }).strict()), inputs: z.array(z.string()), variables: z.array(variableSchema), console: z.array(z.string()), currentLine: z.string().nullable(), trace: z.array(rowSchema),
}).strict() }).strict();
export type TraceState = z.infer<typeof traceStateSchema>;
export const TRACE_CLAIMS = ["assign-compares", "else-also-runs", "string-is-number"] as const;
export type TraceClaim = typeof TRACE_CLAIMS[number];
export type TraceModel = PixelModel<TraceState, "output", TraceClaim, typeof TRACE_FOCUSES[number]>;
const variablesFor = (variables: Record<string, PixelValue>) => Object.entries(variables).map(([name, value]) => ({ name, value: JSON.stringify(value) }));
export const outputNotation = (values: PixelValue[]) => values.length ? values.map(value => JSON.stringify(value)).join(" · ") : "∅";
function listing(body: PixelInstruction[], prefix = "", depth = 0): TraceState["derived"]["lines"] {
  if (depth > 16) throw new RangeError("Program nesting limit exceeded");
  return body.flatMap((instruction, index) => {
    const line = `${prefix}${index + 1}`, indent = "  ".repeat(depth);
    const notation = instruction.op === "set" ? `${instruction.name} = ${expressionNotation(instruction.value)}` : instruction.op === "print" ? `print ${expressionNotation(instruction.value)}` : instruction.op === "repeat" ? `repeat ${instruction.count}` : `if ${expressionNotation(instruction.condition)}`;
    const row = { line, notation: indent + notation, current: false };
    return instruction.op === "repeat" ? [row, ...listing(instruction.body, `${line}.`, depth + 1)] : instruction.op === "if" ? [row, ...listing(instruction.then, `${line}.T.`, depth + 1), { line: `${line}.else`, notation: indent + "else", current: false }, ...listing(instruction.otherwise, `${line}.F.`, depth + 1)] : [row];
  });
}
export function deriveTraceState(state: Omit<TraceState, "derived">): TraceState["derived"] {
  const result = runTextTrace(state.program);
  if (state.cursor > result.trace.length) throw new RangeError("Cursor beyond text trace");
  const source = listing(state.program.instructions);
  const trace = result.trace.slice(0, state.cursor).map(r => ({ line: String(source.findIndex(l => l.line === r.line) + 1), notation: r.notation, variables: variablesFor(r.variables), console: r.console.map(v => JSON.stringify(v)) }));
  const last = trace.at(-1), currentLine = last?.line ?? null;
  return { lines: source.map((l, index) => ({ ...l, line: String(index + 1), current: String(index + 1) === currentLine })), inputs: (state.program.inputs ?? []).map((v, index) => `input[${index}] = ${JSON.stringify(v)}`), variables: last?.variables ?? [], console: last?.console ?? [], currentLine, trace };
}
export function traceAnswer(state: TraceState): string { return outputNotation(runTextTrace(state.program).console); }
export function bothBranches(program: TextProgram): TextProgram {
  const walk = (body: PixelInstruction[]): PixelInstruction[] => body.flatMap(i => i.op === "if" ? [...walk(i.then), ...walk(i.otherwise)] : i.op === "repeat" ? [{ ...i, body: walk(i.body) }] : [i]);
  return { ...program, instructions: walk(program.instructions) };
}
export function comparisonProgram(program: TextProgram): TextProgram {
  const instruction = program.instructions[1];
  if (instruction?.op !== "set" || instruction.value.type !== "binary" || instruction.value.operator !== "add") throw new TypeError("Expected an assignment update");
  return { ...program, instructions: [program.instructions[0]!, { ...instruction, value: { type: "binary", operator: "equal", left: instruction.value.left, right: instruction.value } }, ...program.instructions.slice(2)] };
}
export function traceClaimHolds(state: TraceState, claim: TraceModel["misconception"]["claim"]): boolean {
  if (claim.type === "assign-compares") return pixelEqual(runTextTrace(state.program).console, runTextTrace(comparisonProgram(state.program)).console);
  if (claim.type === "else-also-runs") return pixelEqual(runTextTrace(state.program).console, runTextTrace(bothBranches(state.program)).console);
  const input = state.program.inputs?.[0];
  if (typeof input !== "string" || !/^\d+$/.test(input)) throw new TypeError("Expected a numeric string input");
  return runTextTrace({ inputs: [], instructions: [{ op: "print", value: { type: "binary", operator: "equal", left: { type: "literal", value: input }, right: { type: "literal", value: Number(input) } } }] }).console[0] === true;
}
export const textTraceModelSchema = pixelModelSchemaForKind<typeof traceStateSchema, ["output"], [...typeof TRACE_CLAIMS], [...typeof TRACE_FOCUSES]>("text_trace", {
  state: traceStateSchema, asks: ["output"], claims: [...TRACE_CLAIMS], focuses: [...TRACE_FOCUSES], derive: deriveTraceState, answer: traceAnswer, claim: traceClaimHolds,
  choiceStateSafe: state => state.cursor === 0 && state.derived.currentLine === null && state.derived.variables.length === 0 && state.derived.console.length === 0 && state.derived.trace.length === 0,
});
