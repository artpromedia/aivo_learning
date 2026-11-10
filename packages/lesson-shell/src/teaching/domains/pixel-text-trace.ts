import { z } from "zod";

export type PixelValue = number | string | boolean;
export type PixelExpression =
  | { type: "literal"; value: PixelValue }
  | { type: "variable"; name: string }
  | { type: "input"; index: number }
  | { type: "binary"; operator: "add" | "subtract" | "multiply" | "equal" | "less" | "and"; left: PixelExpression; right: PixelExpression };
export type PixelInstruction =
  | { op: "set"; name: string; value: PixelExpression }
  | { op: "print"; value: PixelExpression }
  | { op: "repeat"; count: number; body: PixelInstruction[] }
  | { op: "if"; condition: PixelExpression; then: PixelInstruction[]; otherwise: PixelInstruction[] };
const valueSchema = z.union([z.number().finite().min(-1000000).max(1000000), z.string().max(80), z.boolean()]);
const nameSchema = z.string().regex(/^[a-z][a-z0-9]{0,15}$/);
export const pixelExpressionSchema: z.ZodType<PixelExpression> = z.lazy(() => z.discriminatedUnion("type", [
  z.object({ type: z.literal("literal"), value: valueSchema }).strict(),
  z.object({ type: z.literal("variable"), name: nameSchema }).strict(),
  z.object({ type: z.literal("input"), index: z.number().int().min(0).max(9) }).strict(),
  z.object({ type: z.literal("binary"), operator: z.enum(["add", "subtract", "multiply", "equal", "less", "and"]), left: pixelExpressionSchema, right: pixelExpressionSchema }).strict(),
]));
export const pixelInstructionSchema: z.ZodType<PixelInstruction> = z.lazy(() => z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), name: nameSchema, value: pixelExpressionSchema }).strict(),
  z.object({ op: z.literal("print"), value: pixelExpressionSchema }).strict(),
  z.object({ op: z.literal("repeat"), count: z.number().int().min(0).max(100), body: z.array(pixelInstructionSchema).max(40) }).strict(),
  z.object({ op: z.literal("if"), condition: pixelExpressionSchema, then: z.array(pixelInstructionSchema).max(40), otherwise: z.array(pixelInstructionSchema).max(40) }).strict(),
]));
export const textProgramSchema = z.object({ instructions: z.array(pixelInstructionSchema).max(40), inputs: z.array(valueSchema).max(10) }).strict();
export type TextProgram = z.infer<typeof textProgramSchema>;
export interface TextTraceRow { line: string; notation: string; variables: Record<string, PixelValue>; console: PixelValue[] }
export interface TextResult { trace: TextTraceRow[]; variables: Record<string, PixelValue>; console: PixelValue[]; steps: number }

export function expressionNotation(expression: PixelExpression): string {
  switch (expression.type) {
    case "literal": return JSON.stringify(expression.value);
    case "variable": return expression.name;
    case "input": return `input[${expression.index}]`;
    case "binary": {
      const symbols = { add: "+", subtract: "-", multiply: "*", equal: "==", less: "<", and: "and" };
      return `(${expressionNotation(expression.left)} ${symbols[expression.operator]} ${expressionNotation(expression.right)})`;
    }
  }
}

export function runTextTrace(input: TextProgram, stepLimit = 200, initial: Record<string, PixelValue> = {}): TextResult {
  const program = textProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  const variables: Record<string, PixelValue> = Object.create(null) as Record<string, PixelValue>;
  for (const [name, value] of Object.entries(initial)) variables[nameSchema.parse(name)] = valueSchema.parse(value);
  const console: PixelValue[] = [], trace: TextTraceRow[] = [];
  let steps = 0;
  const tick = () => { if (++steps > stepLimit) throw new RangeError("Program step limit exceeded"); };
  const evaluate = (expression: PixelExpression, depth = 0): PixelValue => {
    tick();
    if (depth > 16) throw new RangeError("Expression nesting limit exceeded");
    if (expression.type === "literal") return expression.value;
    if (expression.type === "variable") {
      if (!Object.hasOwn(variables, expression.name)) throw new TypeError(`Undefined variable: ${expression.name}`);
      return variables[expression.name]!;
    }
    if (expression.type === "input") {
      if (expression.index >= program.inputs.length) throw new RangeError("Missing input");
      return program.inputs[expression.index]!;
    }
    const left = evaluate(expression.left, depth + 1), right = evaluate(expression.right, depth + 1);
    if (expression.operator === "equal") return typeof left === typeof right && left === right;
    if (expression.operator === "and") {
      if (typeof left !== "boolean" || typeof right !== "boolean") throw new TypeError("Boolean operands required");
      return left && right;
    }
    if (expression.operator === "add" && typeof left === "string" && typeof right === "string") return valueSchema.parse(left + right);
    if (typeof left !== "number" || typeof right !== "number") throw new TypeError("Numeric operands required; no implicit conversion");
    if (expression.operator === "less") return left < right;
    return valueSchema.parse(expression.operator === "add" ? left + right : expression.operator === "subtract" ? left - right : left * right);
  };
  const snapshot = (line: string, notation: string) => trace.push({ line, notation, variables: { ...variables }, console: [...console] });
  const execute = (instructions: PixelInstruction[], path: string, depth: number) => {
    if (depth > 16) throw new RangeError("Program nesting limit exceeded");
    instructions.forEach((instruction, index) => {
      tick();
      const line = `${path}${index + 1}`;
      if (instruction.op === "set") {
        variables[instruction.name] = evaluate(instruction.value);
        snapshot(line, `${instruction.name} = ${expressionNotation(instruction.value)}`);
      } else if (instruction.op === "print") {
        console.push(evaluate(instruction.value));
        snapshot(line, `print ${expressionNotation(instruction.value)}`);
      } else if (instruction.op === "repeat") {
        snapshot(line, `repeat ${instruction.count}`);
        for (let i = 0; i < instruction.count; i++) { tick(); execute(instruction.body, `${line}.`, depth + 1); }
      } else {
        const result = evaluate(instruction.condition);
        if (typeof result !== "boolean") throw new TypeError("Condition must be Boolean");
        snapshot(line, `if ${expressionNotation(instruction.condition)}`);
        execute(result ? instruction.then : instruction.otherwise, `${line}.${result ? "T" : "F"}.`, depth + 1);
      }
    });
  };
  execute(program.instructions, "", 0);
  return { trace, variables: { ...variables }, console, steps };
}
