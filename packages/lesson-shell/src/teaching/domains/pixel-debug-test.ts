import { z } from "zod";
import { pixelInstructionSchema, runTextTrace, type TextResult } from "./pixel-text-trace.js";
import { pixelEqual } from "./pixel-schema.js";

const value = z.union([z.number().finite().min(-1000000).max(1000000), z.string().max(80), z.boolean()]);
export const debugProgramSchema = z.object({
  instructions: z.array(pixelInstructionSchema).max(40),
  cases: z.array(z.object({ id: z.string().min(1).max(40), inputs: z.array(value).max(10), expected: z.array(value).max(40) }).strict()).min(1).max(8),
}).strict();
export type DebugProgram = z.infer<typeof debugProgramSchema>;
export interface DebugCaseResult { id: string; expected: (number | string | boolean)[]; actual: (number | string | boolean)[]; passed: boolean; error: string | null; trace: TextResult["trace"] }
export interface DebugResult { cases: DebugCaseResult[]; passed: number; total: number }

export function runDebugTests(input: DebugProgram, stepLimit = 200): DebugResult {
  const program = debugProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  if (new Set(program.cases.map(c => c.id)).size !== program.cases.length) throw new TypeError("Test ids must be distinct");
  const cases = program.cases.map(test => {
    try {
      const result = runTextTrace({ instructions: program.instructions, inputs: test.inputs }, stepLimit);
      return { id: test.id, expected: [...test.expected], actual: result.console, passed: pixelEqual(result.console, test.expected), error: null, trace: result.trace };
    } catch (error) {
      return { id: test.id, expected: [...test.expected], actual: [], passed: false, error: error instanceof Error ? error.message : "Program could not run", trace: [] };
    }
  });
  return { cases, passed: cases.filter(test => test.passed).length, total: cases.length };
}
