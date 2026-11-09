import { z } from "zod";

export const gridCommandSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("move"), steps: z.number().int().min(0).max(6) }).strict(),
  z.object({ op: z.literal("turn"), direction: z.enum(["left", "right"]) }).strict(),
  z.object({ op: z.literal("wait") }).strict(),
]);
export const gridProgramSchema = z.object({
  width: z.number().int().min(1).max(7), height: z.number().int().min(1).max(7),
  start: z.object({ x: z.number().int().min(0).max(6), y: z.number().int().min(0).max(6), heading: z.enum(["east", "south", "west", "north"]) }).strict(),
  commands: z.array(gridCommandSchema).max(40),
  obstacles: z.array(z.object({ x: z.number().int().min(0).max(6), y: z.number().int().min(0).max(6) }).strict()).max(20).optional(),
}).strict();
export type GridProgram = z.infer<typeof gridProgramSchema>;
export type GridPosition = GridProgram["start"];
export interface GridTraceRow { command: number; notation: string; position: GridPosition; blocked: boolean }
export interface GridResult { trace: GridTraceRow[]; position: GridPosition; moves: number; blocked: number; steps: number }
const headings = ["east", "south", "west", "north"] as const;
const vectors = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

export function runCommandGrid(input: GridProgram, stepLimit = 160): GridResult {
  const program = gridProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  if (program.start.x >= program.width || program.start.y >= program.height) throw new RangeError("Start is outside the grid");
  const obstacles = program.obstacles ?? [];
  if (obstacles.some(cell => cell.x >= program.width || cell.y >= program.height || (cell.x === program.start.x && cell.y === program.start.y))) throw new RangeError("Invalid obstacle");
  if (new Set(obstacles.map(cell => `${cell.x},${cell.y}`)).size !== obstacles.length) throw new RangeError("Duplicate obstacle");
  let position = { ...program.start }, steps = 0, moves = 0, blocked = 0;
  const trace: GridTraceRow[] = [];
  const tick = () => { if (++steps > stepLimit) throw new RangeError("Command step limit exceeded"); };
  program.commands.forEach((command, index) => {
    tick();
    let hit = false;
    if (command.op === "turn") {
      position.heading = headings[(headings.indexOf(position.heading) + (command.direction === "right" ? 1 : 3)) % 4]!;
    } else if (command.op === "move") {
      for (let i = 0; i < command.steps; i++) {
        tick();
        const [dx, dy] = vectors[headings.indexOf(position.heading)]!;
        const x = position.x + dx, y = position.y + dy;
        if (x < 0 || y < 0 || x >= program.width || y >= program.height || obstacles.some(cell => cell.x === x && cell.y === y)) { blocked++; hit = true; }
        else { position = { ...position, x, y }; moves++; }
      }
    }
    trace.push({ command: index + 1, notation: gridNotation(command), position: { ...position }, blocked: hit });
  });
  return { trace, position: { ...position }, moves, blocked, steps };
}

export function gridNotation(command: z.infer<typeof gridCommandSchema>): string {
  return command.op === "move" ? `move ${command.steps}` : command.op === "turn" ? `turn ${command.direction}` : "wait";
}
export function gridSquare(position: Pick<GridPosition, "x" | "y">, labels: "landmark" | "coordinates" = "coordinates"): string {
  return labels === "landmark" ? `${"ABCDEFG"[position.x]}${position.y + 1}` : `(${position.x}, ${position.y})`;
}
export function gridPose(position: GridPosition, labels: "landmark" | "coordinates" = "coordinates"): string {
  const arrows = { east: "→", south: "↓", west: "←", north: "↑" };
  return `${gridSquare(position, labels)} ${arrows[position.heading]}`;
}
