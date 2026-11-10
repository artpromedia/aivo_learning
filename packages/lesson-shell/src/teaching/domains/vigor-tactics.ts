import { z } from "zod";
import { sameVigorCell, vigorLineCells, type VigorCell } from "./vigor-grid.js";
import { vigorEqual, vigorModelSchemaForKind, type VigorSpec } from "./vigor-schema.js";
import { buildVigorStoryboard } from "./vigor-storyboard.js";

export const TACTICS_FOCUSES = ["open_pass", "support_space", "defensive_spot", "next_turn", "role"] as const;
export const TACTICS_SCENARIOS = ["passing-lanes", "cut-to-space", "goal-side", "possession-change", "opponent-read", "fielding-backup", "pressure-pass", "adapt-rules", "inclusive-rotation", "transfer-board"] as const;
const cell = z.object({ x: z.number().int().min(0).max(7), y: z.number().int().min(0).max(5) }).strict();
const player = z.object({ id: z.string().min(1), name: z.string().min(1).max(30), cell }).strict();
const spot = z.object({ id: z.string().min(1), cell }).strict();
const facts = z.object({ lanes: z.array(z.object({ teammate: z.string(), cells: z.array(cell), blockedBy: z.array(z.string()), open: z.boolean(), distanceSquared: z.number().int() }).strict()), openSpace: z.array(cell), defensiveLaneCells: z.array(cell), nearestOpenTeammate: z.string().nullable(), supportSpot: z.string().nullable(), defensiveSpot: z.string().nullable(), nextTurn: z.string().nullable(), role: z.enum(["Attack", "Defend", "Support"]) }).strict();
const rawState = z.object({ title: z.string().min(1).max(80), cols: z.number().int().min(3).max(8), rows: z.number().int().min(3).max(6), ownTeam: z.array(player.extend({ turns: z.number().int().min(0).max(20) }).strict()).min(3).max(6), opponents: z.array(player).min(2).max(6), ballHolder: z.string(), rolePlayer: z.string(), defensiveLane: z.tuple([z.string(), z.string()]), defenseTarget: z.enum(["goal", "receiver"]), goal: cell, supportCandidates: z.array(spot).length(3), defenseCandidates: z.array(spot).length(3), derived: facts }).strict();
export type TacticsState = z.infer<typeof rawState>;
export const tacticsSpotLabel = (c: VigorCell): string => `Column ${c.x + 1}, row ${c.y + 1}`;
const uniqueId = (items: { id: string }[]): string | null => items.length === 1 ? items[0]!.id : null;
export function deriveTactics(s: Omit<TacticsState, "derived">): TacticsState["derived"] {
  const players = [...s.ownTeam, ...s.opponents], holder = players.find(p => p.id === s.ballHolder), rolePlayer = s.ownTeam.find(p => p.id === s.rolePlayer);
  const [sender, receiver] = s.defensiveLane.map(id => s.opponents.find(p => p.id === id));
  if (!holder || !rolePlayer || !sender || !receiver || sender.id === receiver.id) throw new Error("Unknown board roles");
  const ownPossession = s.ownTeam.some(p => p.id === holder.id);
  const free = (c: VigorCell) => !players.some(p => sameVigorCell(p.cell, c));
  const laneTo = (c: VigorCell, receiverId?: string) => {
    const cells = vigorLineCells(holder.cell, c), interior = cells.slice(1, -1);
    const blockedBy = players.filter(p => p.id !== holder.id && p.id !== receiverId && interior.some(c => sameVigorCell(c, p.cell))).map(p => p.id);
    return { cells, blockedBy, open: !blockedBy.length };
  };
  const lanes = ownPossession ? s.ownTeam.filter(p => p.id !== holder.id).map(p => ({ teammate: p.id, ...laneTo(p.cell, p.id), distanceSquared: (p.cell.x - holder.cell.x) ** 2 + (p.cell.y - holder.cell.y) ** 2 })) : [];
  const open = lanes.filter(l => l.open), nearestDistance = Math.min(...open.map(l => l.distanceSquared));
  const nearestOpenTeammate = uniqueId(open.filter(l => l.distanceSquared === nearestDistance).map(l => ({ id: l.teammate })));
  const openSpace: VigorCell[] = [];
  for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) if (free({ x, y })) openSpace.push({ x, y });
  const supportSpot = ownPossession ? uniqueId(s.supportCandidates.filter(c => free(c.cell) && laneTo(c.cell).open)) : null;
  const defensiveLaneCells = vigorLineCells(sender.cell, s.defenseTarget === "goal" ? s.goal : receiver.cell);
  const defensiveCells = defensiveLaneCells.slice(1, -1);
  const defensiveSpot = uniqueId(s.defenseCandidates.filter(c => free(c.cell) && defensiveCells.some(p => sameVigorCell(p, c.cell))));
  const leastTurns = Math.min(...s.ownTeam.map(p => p.turns));
  const nextTurn = uniqueId(s.ownTeam.filter(p => p.turns === leastTurns));
  return { lanes, openSpace, defensiveLaneCells, nearestOpenTeammate, supportSpot, defensiveSpot, nextTurn, role: !ownPossession ? "Defend" : holder.id === rolePlayer.id ? "Attack" : "Support" };
}
export const tacticsStateSchema = rawState.superRefine((s, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message }), players = [...s.ownTeam, ...s.opponents];
  if (new Set(players.map(p => p.id)).size !== players.length || new Set(s.ownTeam.map(p => p.name)).size !== s.ownTeam.length || new Set(players.map(p => `${p.cell.x},${p.cell.y}`)).size !== players.length) issue("Players must have unique ids, own-team names and cells");
  for (const spots of [s.supportCandidates, s.defenseCandidates]) if (new Set(spots.map(c => c.id)).size !== 3 || new Set(spots.map(c => `${c.cell.x},${c.cell.y}`)).size !== 3) issue("Candidate spots must differ");
  if ([...players.map(p => p.cell), ...s.supportCandidates.map(c => c.cell), ...s.defenseCandidates.map(c => c.cell), s.goal].some(c => c.x >= s.cols || c.y >= s.rows)) issue("Cells must be on the board");
  try { if (!vigorEqual(s.derived, deriveTactics(s))) issue("Board facts must match engine"); } catch { issue("Invalid board roles"); }
});
export function tacticsAnswer(s: TacticsState, focus: string): string {
  const d = deriveTactics(s);
  if (focus === "role") return d.role;
  if (focus === "open_pass" && d.nearestOpenTeammate) return s.ownTeam.find(p => p.id === d.nearestOpenTeammate)!.name;
  if (focus === "next_turn" && d.nextTurn) return s.ownTeam.find(p => p.id === d.nextTurn)!.name;
  if (focus === "support_space" && d.supportSpot) return tacticsSpotLabel(s.supportCandidates.find(c => c.id === d.supportSpot)!.cell);
  if (focus === "defensive_spot" && d.defensiveSpot) return tacticsSpotLabel(s.defenseCandidates.find(c => c.id === d.defensiveSpot)!.cell);
  throw new Error("Question needs a unique board answer");
}
export const tacticsClaim = (s: TacticsState, c: { type: string; params: Record<string, string | number> }) => {
  if (Object.keys(c.params).join() !== "answer") throw new Error("Invalid claim parameters");
  return tacticsAnswer(s, c.type) === c.params.answer;
};
export const tacticsModelSchema = vigorModelSchemaForKind("tactics_board", { state: tacticsStateSchema, asks: [...TACTICS_FOCUSES], focuses: [...TACTICS_FOCUSES], claims: [...TACTICS_FOCUSES], derive: deriveTactics, answer: tacticsAnswer, claim: tacticsClaim, applyValid: () => true });
export function tacticsScene(scenario: string, variant: number, focus = "open_pass"): TacticsState {
  if (!TACTICS_SCENARIOS.includes(scenario as typeof TACTICS_SCENARIOS[number])) throw new Error("Unknown tactics scenario");
  const i = ((variant % 3) + 3) % 3, names = ["Mina", "Jori", "Tavi"], receivingCells = [{ x: 2, y: 2 }, { x: 4, y: 0 }, { x: 6, y: 4 }];
  const ownTeam = [{ id: "holder", name: "Aro", cell: { x: 0, y: 2 }, turns: 3 }, ...receivingCells.map((cell, j) => ({ id: `mate${j}`, name: names[(j + i) % 3]!, cell, turns: j }))];
  const opponents = [{ id: "blocker", name: "Opponent marker", cell: { x: 1, y: 2 } }, { id: "sender", name: "Opponent sender", cell: { x: 7, y: 0 } }, { id: "receiver", name: "Opponent receiver", cell: { x: 7, y: 5 } }];
  const titles: Record<string, string> = { "passing-lanes": "Passing-lane picture board", "cut-to-space": "Changing direction into space", "goal-side": "Goal-side lane diagram", "possession-change": "A change-of-possession board", "opponent-read": "Reading the opponent's lane", "fielding-backup": "Fielding and backup spaces", "pressure-pass": "Passing around a defender", "adapt-rules": "Adapting to a marked no-go lane", "inclusive-rotation": "An inclusive practice rotation", "transfer-board": "One spacing idea in two games" };
  const raw = { title: titles[scenario]!, cols: 8, rows: 6, ownTeam, opponents, ballHolder: focus === "role" && i === 2 ? "sender" : "holder", rolePlayer: focus === "role" && i === 1 ? "mate0" : "holder", defensiveLane: ["sender", "receiver"] as [string, string], defenseTarget: scenario === "goal-side" ? "goal" as const : "receiver" as const, goal: { x: 7, y: 4 }, supportCandidates: [{ id: "space", cell: [{ x: 2, y: 0 }, { x: 2, y: 4 }, { x: 3, y: 0 }][i]! }, { id: "chase_ball", cell: ownTeam[0]!.cell }, { id: "crowd_teammate", cell: receivingCells[0]! }], defenseCandidates: [{ id: "lane", cell: { x: 7, y: (scenario === "goal-side" ? [3, 2, 1] : [3, 2, 4])[i]! } }, { id: "chase_ball", cell: ownTeam[0]!.cell }, { id: "off_lane", cell: { x: 5, y: 1 } }] };
  return { ...raw, derived: deriveTactics(raw) };
}
export function tacticsChoices(s: TacticsState, focus: string) {
  const d = deriveTactics(s), answer = tacticsAnswer(s, focus);
  const wrong = focus === "open_pass" ? s.ownTeam.filter(p => p.id !== s.ballHolder && p.id !== d.nearestOpenTeammate).map(p => { const lane = d.lanes.find(l => l.teammate === p.id)!; return { label: p.name, misconception: lane.distanceSquared === Math.min(...d.lanes.map(l => l.distanceSquared)) ? "closest_is_always_open" : "ignore_lane_blocker", feedback: `${s.title}: ${p.name}'s lane ${lane.open ? "is open but another open teammate is nearer" : `crosses ${lane.blockedBy.map(id => s.opponents.find(p => p.id === id)?.name ?? "a teammate").join(" and ")}`}. ${lane.distanceSquared === Math.min(...d.lanes.map(l => l.distanceSquared)) ? "Being closest does not make a pass clear." : "A distant destination does not make the line between players clear."}` }; }) : focus === "next_turn" ? s.ownTeam.filter(p => p.id !== d.nextTurn && p.id !== "holder").map((p, i) => ({ label: p.name, misconception: i ? "strongest_takes_every_turn" : "ignore_turn_tally", feedback: `${s.title}: ${p.name} has had ${p.turns} turns. ${i ? "A stronger or more confident player does not get every turn." : "Check the tally, not just who is nearest the equipment."} ${answer} has had the fewest turns.` })) : focus === "role" ? ["Attack", "Defend", "Support"].filter(r => r !== answer).map(r => ({ label: r, misconception: r === "Attack" ? "everyone_chases_ball" : "ignore_possession", feedback: `${s.title}: ${r === "Attack" ? "Chasing the ball does not give every player the same job." : `The job is not ${r.toLowerCase()} just because that job mattered in the previous play.`} Check who holds the ball and whether the named player is that holder.` })) : (focus === "support_space" ? s.supportCandidates : s.defenseCandidates).filter(c => c.id !== (focus === "support_space" ? d.supportSpot : d.defensiveSpot)).map(c => ({ label: tacticsSpotLabel(c.cell), misconception: c.id, feedback: `${s.title}: ${c.id === "chase_ball" ? "That square already holds a player. Everyone gathering there removes space instead of making another lane." : focus === "support_space" ? "That square already holds a teammate; moving another marker there crowds the same lane." : "That empty square is outside the marked opponent-to-opponent line, so a marker there would not interrupt that pass."}` }));
  return [{ label: answer }, ...wrong];
}
export function generateTacticsModel(spec: VigorSpec, segment: string, variant = 0) {
  if (!TACTICS_FOCUSES.includes(spec.focus as typeof TACTICS_FOCUSES[number])) throw new Error("Unknown tactics focus");
  return tacticsModelSchema.parse(buildVigorStoryboard(spec, segment, variant, {
    kind: "tactics_board", family: "pe_team_games", construct: "Use a simplified still board to read marked passing cells, space, possession, and fair practice turns.", scene: (scenario, v) => tacticsScene(scenario, v, spec.focus), answer: tacticsAnswer, choices: tacticsChoices,
    prompt: (s, f) => f === "open_pass" ? "Which teammate is nearest to the ball holder with an open passing lane?" : f === "support_space" ? "Which empty candidate square gives the ball holder another clear lane?" : f === "defensive_spot" ? s.defenseTarget === "goal" ? "Which empty candidate square is between the opponent sender and the goal marker?" : "If the opponents pass along their marked lane, which empty candidate square would block it?" : f === "next_turn" ? "Who should have the next practice turn so the player with the fewest turns is included?" : `What is ${s.ownTeam.find(p => p.id === s.rolePlayer)!.name}'s job with this possession?`,
    hints: (s, f) => [f === "role" ? `Find the ball marker at ${tacticsSpotLabel([...s.ownTeam, ...s.opponents].find(p => p.id === s.ballHolder)!.cell).toLowerCase()}, then locate the named player.` : `On ${s.title}, find the ball marker and the outlined candidate squares.`, f === "next_turn" ? "Read each fictional player's turn tally, not how confident the player looks." : f === "role" ? "Check which team holds the ball and whether the named player holds it." : f === "defensive_spot" ? `Trace the marked line from the opponent sender to ${s.defenseTarget === "goal" ? "the goal marker" : "the opponent receiver"}.` : "Trace the marked cells between the ball and each possible destination.", f === "next_turn" ? "Compare the tallies from smallest to largest before choosing the next person." : f === "role" ? "Use the current possession, not the job from the previous picture." : "Set aside occupied squares and lines crossing another marker before comparing the remaining options."],
    explain: s => `${s.title}: ${spec.focus === "open_pass" ? `${tacticsAnswer(s, spec.focus)} is nearest among teammates whose marked lane crosses no other player.` : spec.focus === "support_space" ? `${tacticsAnswer(s, spec.focus)} is empty and has a clear marked lane from the ball holder.` : spec.focus === "defensive_spot" ? `${tacticsAnswer(s, spec.focus)} is empty and lies on the marked line to ${s.defenseTarget === "goal" ? "the goal" : "the opponent receiver"}.` : spec.focus === "next_turn" ? `${tacticsAnswer(s, spec.focus)} has ${s.ownTeam.find(p => p.id === deriveTactics(s).nextTurn)!.turns} turns, fewer than the other players, so goes next in this rotation.` : `${s.ownTeam.find(p => p.id === s.rolePlayer)!.name} has the ${tacticsAnswer(s, spec.focus).toLowerCase()} job because of who currently holds the ball.`}`,
    why: s => `The ball is with ${[...s.ownTeam, ...s.opponents].find(p => p.id === s.ballHolder)!.name}. Marked lane cells and turn tallies, not strength or chasing the ball, explain the choices on this board.`,
    apply: "Describe where a paper marker could go or watch a worked board. Use seated or wheeled planning options; no running, defending, or physical contact is required.", knowledge: "These questions check open lanes, useful spaces, possession roles, and inclusive turn-taking on a board.", safety: "Use paper markers instead of physical play. Optional games need clear space, agreed rules, accessible roles, and responsible adult guidance; never use contact to block a person.",
  }));
}
