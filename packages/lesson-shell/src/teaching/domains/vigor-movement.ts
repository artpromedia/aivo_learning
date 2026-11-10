import { z } from "zod";
import { vigorModelSchemaForKind } from "./vigor-schema.js";
import { buildVigorModel } from "./vigor-generator.js";
import type { VigorSpec } from "./vigor-schema.js";
const cell = z.object({ x: z.number().int(), y: z.number().int() }).strict();
const facts = z.object({ visited: z.array(cell), end: cell, steps: z.number().int(), turns: z.number().int(), pathway: z.enum(["straight", "angled", "zigzag"]), reachesGoal: z.boolean(), collisions: z.array(z.string()), inBounds: z.boolean() }).strict();
export const movementStateSchema = z.object({ title: z.string(), cols: z.number().int().min(1).max(8), rows: z.number().int().min(1).max(6), start: cell, goal: cell, blocked: z.array(cell.extend({ label: z.string().min(1) }).strict()), route: z.array(z.enum(["R", "L", "U", "D"])).min(1).max(40), level: z.enum(["high", "middle", "low"]), derived: facts }).strict().superRefine((s, ctx) => {
  if ([s.start, s.goal, ...s.blocked].some(c => c.x < 0 || c.x >= s.cols || c.y < 0 || c.y >= s.rows)) ctx.addIssue({ code: "custom", message: "Grid cells must be on board" });
});
export type MovementState = z.infer<typeof movementStateSchema>;
export const MOVEMENT_FOCUSES = ["route", "pathway", "steps"] as const;
export const MOVEMENT_SCENARIOS = ["open-court", "garden-path", "activity-room"] as const;
export function deriveMovement(s: Omit<MovementState, "derived">): MovementState["derived"] {
  let x = s.start.x, y = s.start.y;
  const visited = [{ x, y }];
  for (const move of s.route) { x += move === "R" ? 1 : move === "L" ? -1 : 0; y += move === "D" ? 1 : move === "U" ? -1 : 0; visited.push({ x, y }); }
  const turns = s.route.filter((m, i) => i > 0 && m !== s.route[i - 1]).length;
  return { visited, end: { x, y }, steps: s.route.length, turns, pathway: turns === 0 ? "straight" : turns === 1 ? "angled" : "zigzag", reachesGoal: x === s.goal.x && y === s.goal.y, collisions: s.blocked.filter(b => visited.some(c => c.x === b.x && c.y === b.y)).map(b => b.label), inBounds: visited.every(c => c.x >= 0 && c.x < s.cols && c.y >= 0 && c.y < s.rows) };
}
export function movementRouteLabel(s: MovementState): string {
  const runs: { move: string; count: number }[] = [];
  for (const move of s.route) { const last = runs.at(-1); if (last?.move === move) last.count++; else runs.push({ move, count: 1 }); }
  return runs.map(r => `${({ R: "Right", L: "Left", U: "Up", D: "Down" } as Record<string, string>)[r.move]} ${r.count}`).join(", then ");
}
export function movementAnswer(s: MovementState, ask: string): string {
  const d = deriveMovement(s);
  if (ask === "steps") return `${d.steps} steps`;
  if (ask === "pathway") return d.pathway[0]!.toUpperCase() + d.pathway.slice(1);
  if (ask === "route" && d.reachesGoal && d.inBounds && !d.collisions.length) return movementRouteLabel(s);
  throw new Error("Unsupported movement question");
}
export const movementClaim = (s: MovementState, c: { type: string; params: Record<string, string | number> }): boolean => movementAnswer(s, c.type) === c.params.answer;
export const movementModelSchema = vigorModelSchemaForKind("movement_pathway", { state: movementStateSchema, asks: [...MOVEMENT_FOCUSES], focuses: [...MOVEMENT_FOCUSES], claims: [...MOVEMENT_FOCUSES], derive: deriveMovement, answer: movementAnswer, claim: movementClaim, applyValid: () => true });
export function movementScene(scenario: string, variant: number): MovementState {
  const n = 2 + variant % 3;
  const route = variant % 3 === 0 ? Array(n).fill("R") : variant % 3 === 1 ? [...Array(n).fill("R"), "D"] : ["D", ...Array(n).fill("R"), "D"];
  const raw = { title: ({ "open-court": "Open court", "garden-path": "Garden path", "activity-room": "Activity room" } as Record<string,string>)[scenario]!, cols: 8, rows: 6, start: { x: 0, y: 0 }, goal: { x: n, y: variant % 3 === 0 ? 0 : variant % 3 === 1 ? 1 : 2 }, blocked: [{ x: 1, y: variant % 3 === 2 ? 2 : 1, label: "Waiting mover" }, { x: 5, y: 3, label: "Cone" }], route, level: "middle" as const };
  return { ...raw, derived: deriveMovement(raw) };
}
export function movementChoices(s: MovementState, focus: string): string[] {
  if (focus === "pathway") return ["Straight", "Angled", "Zigzag"];
  if (focus === "steps") return [movementAnswer(s, focus), `${s.derived.steps + 1} steps`, `${s.derived.steps + 2} steps`];
  const route = [...Array(s.goal.y || 1).fill("D"), ...Array(s.goal.x).fill("R"), ...(s.goal.y ? [] : ["U"])] as MovementState["route"];
  return [movementRouteLabel(s), movementRouteLabel({ ...s, route }), "Left 1"];
}
export function movementWrong(s: MovementState, focus: string, label: string): string {
  if (focus === "route") {
    if (label === "Left 1") return `${s.title}: moving left from the start leaves the grid. Check the boundary as well as the goal.`;
    const route = [...Array(s.goal.y || 1).fill("D"), ...Array(s.goal.x).fill("R"), ...(s.goal.y ? [] : ["U"])] as MovementState["route"];
    const d = deriveMovement({ ...s, route });
    return `${s.title}: that route reaches the goal but crosses ${d.collisions.join(", ")}. A clear endpoint is not enough; every cell must leave space for others.`;
  }
  const d = deriveMovement(s);
  return focus === "steps" ? `${s.title}: ${label === `${d.steps + 1} steps` ? "Counting the start as a move adds an extra step." : "Adding the start and goal again counts two extra steps."} Each arrow is one move, so there are ${d.steps} moves, not ${label}.` : `${s.title}: ${label} means ${label === "Straight" ? "no turns" : label === "Angled" ? "one turn" : "two or more turns"}. This route has ${d.turns} direction changes, so that name does not fit.`;
}
export function movementExplain(s: MovementState): string {
  const d = deriveMovement(s);
  const route = movementRouteLabel(s).toLowerCase().replace(/(right|left|up|down) (\d+)/g, "$1 $2 squares");
  return `On the ${s.title.toLowerCase()}, go ${route}. That is ${d.steps} moves with ${d.turns} ${d.turns === 1 ? "turn" : "turns"}. No square on this route has a mover or cone in it, so there is space for everyone.`;
}
export function movementWhy(s: MovementState): string {
  return `The waiting mover is at column ${s.blocked[0]!.x + 1}, row ${s.blocked[0]!.y + 1}. Trace each square: this route goes around that space instead of through it.`;
}
export function generateMovementModel(spec: VigorSpec, id: string, variant = 0) {
  return movementModelSchema.parse(buildVigorModel(spec, id, variant, { kind: "movement_pathway", family: "pe_movement_concepts", scenarios: MOVEMENT_SCENARIOS, scene: movementScene, answer: movementAnswer, derive: deriveMovement, choices: movementChoices, wrong: movementWrong, explain: s => `${movementExplain(s)}${spec.focus === "pathway" ? ` We call this ${deriveMovement(s).pathway}.` : ""}`, why: movementWhy, claimPrompt: (s, answer) => spec.focus === "route" ? `Mia says going ${answer.toLowerCase()} leaves room for the waiting mover on the ${s.title.toLowerCase()}. Is she right?` : spec.focus === "steps" ? `Mia counts ${answer} on the ${s.title.toLowerCase()} route. Is her count right?` : `Mia calls the ${s.title.toLowerCase()} route ${answer.toLowerCase()}. Does that name fit its turns?`, prompt: f => f === "route" ? "Which route reaches the goal without touching a mover or cone? Trace each arrow on the grid." : f === "steps" ? "How many grid moves are in this route?" : "What pathway name fits the changes of direction?", evidence: s => `${s.title}: trace ${movementRouteLabel(s).toLowerCase()}. Count ${deriveMovement(s).steps} moves and ${deriveMovement(s).turns} turns.`, hint: "Follow each arrow from the start. Check the grid and the spaces used by others." }));
}
