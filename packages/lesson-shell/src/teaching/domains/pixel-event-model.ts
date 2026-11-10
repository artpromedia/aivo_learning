import { z } from "zod";
import { blockProgramSchema, runBlockEvents, type BlockProgram } from "./pixel-block-events.js";
import { expressionNotation, type PixelInstruction, type PixelValue } from "./pixel-text-trace.js";
import { gridSquare } from "./pixel-command-grid.js";
import { EVENT_FOCUSES } from "./pixel-event-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

const variableSchema = z.object({ name: z.string(), value: z.string() }).strict();
const spriteSchema = z.object({ x: z.number(), y: z.number(), square: z.string() }).strict();
const rowSchema = z.object({ event: z.string(), trigger: z.number(), handler: z.number(), line: z.string(), notation: z.string(), variables: z.array(variableSchema), console: z.array(z.string()), sprite: spriteSchema }).strict();
export const eventStateSchema = z.object({
  program: blockProgramSchema, world: z.object({ width: z.number().int().min(1).max(7), height: z.number().int().min(1).max(7) }).strict(), cursor: z.number().int().min(0).max(160),
  derived: z.object({
    sprite: spriteSchema, cells: z.array(z.object({ x: z.number(), y: z.number(), label: z.string() }).strict()), variables: z.array(variableSchema), console: z.array(z.string()), trace: z.array(rowSchema),
    blocks: z.array(z.object({ id: z.string(), notation: z.string(), current: z.boolean(), hat: z.boolean() }).strict()),
    triggers: z.array(z.object({ number: z.number(), notation: z.string(), current: z.boolean() }).strict()),
  }).strict(),
}).strict();
export type EventState = z.infer<typeof eventStateSchema>;
export type EventModel = PixelModel<EventState, "stars", "reset-on-tap", typeof EVENT_FOCUSES[number]>;

const variablesFor = (variables: Record<string, PixelValue>) => Object.entries(variables).map(([name, value]) => ({ name, value: JSON.stringify(value) }));
function spriteFor(variables: Record<string, PixelValue>, world: EventState["world"]) {
  const { x, y } = variables;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= world.width || y >= world.height) throw new RangeError("Sprite is outside the world");
  return { x, y, square: gridSquare({ x, y }, "landmark") };
}
export function eventTimeline(program: BlockProgram, world: EventState["world"]): z.infer<typeof rowSchema>[] {
  const run = runBlockEvents(program), rows: z.infer<typeof rowSchema>[] = [];
  const console: string[] = [];
  for (const entry of run.events) {
    for (const row of entry.result.trace) rows.push({ event: entry.event, trigger: entry.trigger, handler: entry.handler, line: `${entry.handler}.${row.line}`, notation: row.notation, variables: variablesFor(row.variables), console: [...console, ...row.console.map(v => JSON.stringify(v))], sprite: spriteFor(row.variables, world) });
    console.push(...entry.result.console.map(v => JSON.stringify(v)));
  }
  return rows;
}
function blocksFor(program: BlockProgram, current?: z.infer<typeof rowSchema>) {
  const blocks: EventState["derived"]["blocks"] = [];
  const walk = (body: PixelInstruction[], prefix: string, depth: number) => {
    if (depth > 16) throw new RangeError("Block nesting limit exceeded");
    body.forEach((instruction, index) => {
      const id = `${prefix}${index + 1}`, indent = "  ".repeat(depth);
      const notation = instruction.op === "set" ? `${instruction.name} = ${expressionNotation(instruction.value)}` : instruction.op === "print" ? `print ${expressionNotation(instruction.value)}` : instruction.op === "repeat" ? `repeat ${instruction.count}` : `if ${expressionNotation(instruction.condition)}`;
      blocks.push({ id, notation: indent + notation, current: current?.line === id, hat: false });
      if (instruction.op === "repeat") walk(instruction.body, `${id}.`, depth + 1);
      if (instruction.op === "if") {
        walk(instruction.then, `${id}.T.`, depth + 1);
        blocks.push({ id: `${id}.else`, notation: indent + "else", current: false, hat: false });
        walk(instruction.otherwise, `${id}.F.`, depth + 1);
      }
    });
  };
  program.hats.forEach((hat, index) => {
    blocks.push({ id: `hat-${index + 1}`, notation: `when ${hat.event}`, current: current?.handler === index + 1, hat: true });
    walk(hat.body, `${index + 1}.`, 0);
  });
  return blocks;
}
export function deriveEventState(state: Omit<EventState, "derived">): EventState["derived"] {
  const timeline = eventTimeline(state.program, state.world);
  if (state.cursor > timeline.length) throw new RangeError("Cursor beyond event trace");
  const trace = timeline.slice(0, state.cursor), current = trace.at(-1);
  const initial = runBlockEvents({ ...state.program, events: [] }).variables;
  return {
    sprite: current?.sprite ?? spriteFor(initial, state.world), variables: current?.variables ?? variablesFor(initial), console: current?.console ?? [], trace,
    cells: Array.from({ length: state.world.width * state.world.height }, (_, i) => { const x = i % state.world.width, y = Math.floor(i / state.world.width); return { x, y, label: gridSquare({ x, y }, "landmark") }; }),
    blocks: blocksFor(state.program, current), triggers: state.program.events.map((event, index) => ({ number: index + 1, notation: event, current: current?.trigger === index + 1 })),
  };
}
export function eventAnswer(state: EventState): string {
  const value = runBlockEvents(state.program).variables.stars;
  if (typeof value !== "number") throw new TypeError("Expected a numeric memory box");
  return String(value);
}
export function eventClaimHolds(state: EventState): boolean {
  const entries = runBlockEvents(state.program).events.filter(e => e.event === "tap");
  if (entries.length < 2 || !entries[1]!.result.trace.length || entries[0]!.result.variables.stars === state.program.initial?.stars) throw new Error("Claim needs two taps that change memory");
  return entries[1]!.result.trace[0]!.variables.stars === state.program.initial?.stars;
}
export const blockEventsModelSchema = pixelModelSchemaForKind<typeof eventStateSchema, ["stars"], ["reset-on-tap"], [...typeof EVENT_FOCUSES]>("block_events", {
  state: eventStateSchema, asks: ["stars"], claims: ["reset-on-tap"], focuses: [...EVENT_FOCUSES], derive: deriveEventState, answer: eventAnswer, claim: eventClaimHolds,
  choiceStateSafe: state => state.cursor === 0 && state.derived.trace.length === 0 && state.derived.blocks.every(b => !b.current),
});
