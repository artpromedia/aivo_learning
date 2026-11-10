import { z } from "zod";
import { pixelInstructionSchema, runTextTrace, type PixelValue, type TextResult } from "./pixel-text-trace.js";

export const blockProgramSchema = z.object({
  initial: z.record(z.union([z.number().finite().min(-1000000).max(1000000), z.string().max(80), z.boolean()])).optional(),
  hats: z.array(z.object({ event: z.enum(["start", "tap", "message"]), body: z.array(pixelInstructionSchema).max(40) }).strict()).max(8),
  events: z.array(z.enum(["start", "tap", "message"])).max(12),
}).strict();
export type BlockProgram = z.infer<typeof blockProgramSchema>;
export interface BlockEventRow { event: string; trigger: number; handler: number; result: TextResult }
export interface BlockResult { events: BlockEventRow[]; variables: Record<string, PixelValue>; console: PixelValue[]; steps: number }

export function runBlockEvents(input: BlockProgram, stepLimit = 200): BlockResult {
  const program = blockProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  let variables: Record<string, PixelValue> = runTextTrace({ instructions: [], inputs: [] }, 1, program.initial ?? {}).variables, steps = 0;
  const events: BlockEventRow[] = [], console: PixelValue[] = [];
  for (const [trigger, event] of program.events.entries()) {
    if (++steps > stepLimit) throw new RangeError("Event step limit exceeded");
    for (let index = 0; index < program.hats.length; index++) {
      const hat = program.hats[index]!;
      if (hat.event !== event) continue;
      if (++steps > stepLimit || (steps === stepLimit && hat.body.length > 0)) throw new RangeError("Event step limit exceeded");
      const result: TextResult = hat.body.length === 0
        ? { trace: [], variables: { ...variables }, console: [], steps: 0 }
        : runTextTrace({ instructions: hat.body, inputs: [] }, stepLimit - steps, variables);
      steps += result.steps;
      variables = { ...result.variables };
      console.push(...result.console);
      events.push({ event, trigger: trigger + 1, handler: index + 1, result });
    }
  }
  return { events, variables, console, steps };
}
