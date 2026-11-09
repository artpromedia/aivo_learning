import { z } from "zod";
import { gridNotation, gridPose, gridSquare, gridProgramSchema, runCommandGrid } from "./pixel-command-grid.js";
import { GRID_FOCUSES } from "./pixel-grid-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

const cell = z.object({ x: z.number().int().min(0).max(6), y: z.number().int().min(0).max(6) }).strict();
export const gridStateSchema = z.object({
  squareLabels: z.enum(["landmark", "coordinates"]),
  program: gridProgramSchema, goal: cell.nullable(), cursor: z.number().int().min(0).max(40),
  parts: z.array(z.object({ from: z.number().int().min(1), to: z.number().int().min(1) }).strict()).max(4),
  candidates: z.array(gridProgramSchema).max(3),
  derived: z.object({
    position: z.object({ x: z.number(), y: z.number(), heading: z.enum(["east", "south", "west", "north"]) }).strict(),
    pose: z.string(), square: z.string(), cells: z.array(z.object({ x: z.number(), y: z.number(), label: z.string() }).strict()), moves: z.number(), blocked: z.number(), steps: z.number(),
    trace: z.array(z.object({ command: z.number(), notation: z.string(), pose: z.string(), position: z.object({ x: z.number(), y: z.number(), heading: z.enum(["east", "south", "west", "north"]) }).strict(), blocked: z.boolean() }).strict()),
    commands: z.array(z.object({ number: z.number(), notation: z.string(), current: z.boolean(), part: z.number() }).strict()),
    routes: z.array(z.string()),
  }).strict(),
}).strict();
export type GridState = z.infer<typeof gridStateSchema>;
export type GridAsk = "landing" | "checkpoint" | "plan" | "shortest";
export type GridClaim = "turn-moves";
export type CommandGridModel = PixelModel<GridState, GridAsk, GridClaim, typeof GRID_FOCUSES[number]>;

export function deriveGridState(state: Omit<GridState, "derived">) {
  const { program, cursor, goal, parts, candidates } = state;
  if (cursor > program.commands.length) throw new RangeError("Cursor beyond command list");
  if (goal && (goal.x >= program.width || goal.y >= program.height || program.obstacles?.some(o => o.x === goal.x && o.y === goal.y))) throw new RangeError("Invalid goal");
  if (program.commands.length === 0 ? parts.length !== 0 : parts[0]?.from !== 1 || parts.at(-1)?.to !== program.commands.length || parts.some((part, i) => part.to < part.from || (i > 0 && part.from !== parts[i - 1]!.to + 1))) throw new RangeError("Parts must partition the commands");
  for (const candidate of candidates) {
    runCommandGrid(candidate);
    if (candidate.width !== program.width || candidate.height !== program.height || JSON.stringify(candidate.start) !== JSON.stringify(program.start) || JSON.stringify(candidate.obstacles) !== JSON.stringify(program.obstacles)) throw new RangeError("Routes need the same world and start");
  }
  const result = runCommandGrid({ ...program, commands: program.commands.slice(0, cursor) });
  return {
    ...result, pose: gridPose(result.position, state.squareLabels), square: gridSquare(result.position, state.squareLabels),
    cells: Array.from({ length: program.width * program.height }, (_, index) => {
      const x = index % program.width, y = Math.floor(index / program.width);
      return { x, y, label: gridSquare({ x, y }, state.squareLabels) };
    }),
    trace: result.trace.map(row => ({ ...row, pose: gridPose(row.position, state.squareLabels) })),
    commands: program.commands.map((command, index) => ({ number: index + 1, notation: gridNotation(command), current: index + 1 === cursor, part: parts.findIndex(p => index + 1 >= p.from && index + 1 <= p.to) + 1 })),
    routes: candidates.map(route => route.commands.map(gridNotation).join("; ")),
  };
}
export function gridAnswer(state: GridState, ask: GridAsk): string {
  if (ask === "landing") return gridPose(runCommandGrid(state.program).position, state.squareLabels);
  if (ask === "checkpoint") return gridPose(runCommandGrid({ ...state.program, commands: state.program.commands.slice(0, state.parts[0]!.to) }).position, state.squareLabels);
  if (!state.goal || state.candidates.length !== 3) throw new Error("A route task needs a goal and three routes");
  const valid = state.candidates.map((route, index) => ({ index, route, result: runCommandGrid(route) })).filter(({ result }) => result.position.x === state.goal!.x && result.position.y === state.goal!.y && result.blocked === 0);
  const selected = ask === "shortest" ? valid.filter(c => c.route.commands.length === Math.min(...valid.map(v => v.route.commands.length))) : valid;
  if (selected.length !== 1) throw new Error("Route task must have one answer");
  return state.derived.routes[selected[0]!.index]!;
}
export function gridClaimHolds(state: GridState): boolean {
  const index = state.program.commands.findIndex(c => c.op === "turn");
  if (index < 0) throw new Error("A turn claim requires a turn");
  const before = runCommandGrid({ ...state.program, commands: state.program.commands.slice(0, index) }).position;
  const after = runCommandGrid({ ...state.program, commands: state.program.commands.slice(0, index + 1) }).position;
  return before.x !== after.x || before.y !== after.y;
}
export const commandGridModelSchema = pixelModelSchemaForKind<typeof gridStateSchema, ["landing", "checkpoint", "plan", "shortest"], ["turn-moves"], [...typeof GRID_FOCUSES]>("command_grid", {
  state: gridStateSchema, asks: ["landing", "checkpoint", "plan", "shortest"], claims: ["turn-moves"], focuses: [...GRID_FOCUSES],
  derive: deriveGridState, answer: gridAnswer, claim: gridClaimHolds,
  choiceStateSafe: state => state.cursor === 0 && state.derived.trace.length === 0 && (state.candidates.length === 3 ? state.program.commands.length === 0 && state.goal !== null : state.candidates.length === 0 && state.goal === null),
});
