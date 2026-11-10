import { gridNotation, gridPose, runCommandGrid, type GridProgram, type GridPosition } from "./pixel-command-grid.js";
import { commandGridModelSchema, deriveGridState, gridAnswer, gridClaimHolds, type CommandGridModel, type GridAsk, type GridState } from "./pixel-grid-model.js";
import { GRID_FOCUSES, scenariosForGridFocus, type GridFocus, type GridScenario } from "./pixel-grid-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import type { PixelSpec } from "./pixel-topic-map.js";
import type { PixelGradeBand } from "./pixel-schema.js";

const TITLES: Record<GridFocus, string> = {
  sequence: "Two cards in order", "follow-cards": "Follow each card", "precise-steps": "Make each step clear",
  plan: "Plan before running", decompose: "Split a route into parts", "improve-route": "Remove an extra step", "compare-routes": "Compare routes fairly",
};
const asks = (focus: GridFocus): GridAsk => focus === "decompose" ? "checkpoint" : focus === "plan" ? "plan" : focus === "improve-route" || focus === "compare-routes" ? "shortest" : "landing";
function routesFor(scenario: GridScenario, ask: GridAsk): GridProgram[] {
  if (ask !== "plan" && ask !== "shortest") return [];
  const program = scenario.program;
  const skipped = { ...program, commands: program.commands.slice(0, -1) };
  const other = ask === "shortest"
    ? { ...program, commands: [{ op: "wait" as const }, ...program.commands] }
    : { ...program, commands: program.commands.map(c => c.op === "turn" ? { ...c, direction: "left" as const } : c) };
  return [program, other, skipped];
}
function stateFor(scenario: GridScenario, cursor: number, ask: GridAsk, band: PixelGradeBand, task = false): GridState {
  const chooseRoute = task && (ask === "plan" || ask === "shortest");
  const raw = { squareLabels: band === "prek2" || band === "35" ? "landmark" as const : "coordinates" as const, program: chooseRoute ? { ...scenario.program, commands: [] } : scenario.program, cursor, goal: task && (ask === "landing" || ask === "checkpoint") ? null : scenario.goal, parts: chooseRoute ? [] : scenario.parts, candidates: routesFor(scenario, ask) };
  return { ...raw, derived: deriveGridState(raw) };
}
export function gridMisconceptions(focus: GridFocus): readonly string[] {
  const ask = asks(focus);
  return ask === "shortest" ? ["unnecessary-no-op", "skipped-last-card"] : ask === "plan" ? ["wrong-turn", "skipped-last-card"] : ask === "checkpoint" ? ["whole-goal-not-subgoal", "skipped-first-part"] : ["wrong-turn", "skipped-last-card"];
}
function taskFor(scenario: GridScenario, focus: GridFocus, band: PixelGradeBand, segmentId: string, id: string): CommandGridModel["guided"] {
  const ask = asks(focus), state = stateFor(scenario, 0, ask, band, true), answer = gridAnswer(state, ask);
  const pose = (position: GridPosition) => gridPose(position, state.squareLabels);
  const short = band === "prek2";
  let wrong: { label: string; feedback: string }[];
  if (ask === "plan" || ask === "shortest") {
    wrong = state.derived.routes.slice(1).map((label, i) => ({ label, feedback: i === 1
      ? `This route skips the last move card. It stops at ${pose(runCommandGrid(state.candidates[2]!).position)}, before the goal.`
      : ask === "shortest"
        ? `This route adds a wait card. Both reach the goal, but this one uses ${state.candidates[1]!.commands.length} cards instead of ${state.candidates[0]!.commands.length}.`
        : `This route turns left instead of right. It stops at ${pose(runCommandGrid(state.candidates[1]!).position)}, not the goal.` }));
  } else if (ask === "checkpoint") {
    wrong = [
      { label: pose(runCommandGrid(state.program).position), feedback: `That is the end of both parts. Part 1 stops after card ${state.parts[0]!.to}, before the turn.` },
      { label: pose(state.program.start), feedback: `That is the start at ${pose(state.program.start)}. Part 1 includes the first move card.` },
    ];
  } else {
    const flipped = { ...state.program, commands: state.program.commands.map(c => c.op === "turn" ? { ...c, direction: c.direction === "right" ? "left" as const : "right" as const } : c) };
    wrong = [
      { label: pose(runCommandGrid(flipped).position), feedback: `That follows a left turn. This grid has a right turn card. The arrow must turn the other way.` },
      { label: pose(runCommandGrid({ ...state.program, commands: state.program.commands.slice(0, -1) }).position), feedback: `That stops before the last card. Card ${state.program.commands.length} is ${gridNotation(state.program.commands.at(-1)!)}. Run that card too.` },
    ];
  }
  if (new Set([answer, ...wrong.map(w => w.label)]).size !== 3) throw new Error("Scenario needs distinct misconception outcomes");
  const correct = pixelChoicePosition(segmentId, id), choices: CommandGridModel["guided"]["choices"] = [...wrong];
  choices.splice(correct, 0, { label: answer });
  if (state.candidates.length) {
    const offset = pixelChoicePosition(segmentId, `${id}-routes`);
    state.candidates = [...state.candidates.slice(offset), ...state.candidates.slice(0, offset)];
    state.derived = deriveGridState(state);
  }
  const prompt = ask === "checkpoint" ? "Where does Part 1 stop? Include the arrow."
    : ask === "shortest" ? "Which route reaches the goal with the fewest cards?"
      : ask === "plan" ? "Which card plan reaches the goal?"
        : short ? "Run each card in your head. Where will the robot stop? Include the arrow." : "Trace the cards from the marked start. Which final square and heading will the robot have?";
  return { id, state, ask, choices, correct, prompt,
    hints: [ask === "checkpoint" ? "Only run the cards marked Part 1." : ask === "shortest" ? "Check the goal first. Then count cards, not squares." : "Start at the robot. Read each card once. A turn changes the arrow, not the square."],
    right: ask === "shortest" ? `Yes. ${answer} reaches the goal without the extra wait card.` : ask === "plan" ? `Yes. This order reaches the goal: ${answer}.` : `Yes. The cards lead to ${answer}.`,
  };
}
export function normalizePixelAnswer(value: string | number): string {
  return String(value).normalize("NFKC").trim().toLowerCase().replace(/\s+/g, "").replace(/\(([0-6]),([0-6])\)/g, (_, x, y) => `${"abcdefg"[Number(x)]}${Number(y) + 1}`).replace(/[.!?]+$/g, "");
}
export function generateCommandGridModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): CommandGridModel | null {
  if (spec.kind !== "command_grid" || !GRID_FOCUSES.includes(spec.focus as GridFocus)) return null;
  const focus = spec.focus as GridFocus, available = scenariosForGridFocus(focus);
  if (!available.some(s => s.id === spec.scenario)) return null;
  const scenarios = [...available.filter(s => s.id === spec.scenario), ...available.filter(s => s.id !== spec.scenario)];
  const excluded = new Set([...avoid].map(normalizePixelAnswer));
  for (const demo of scenarios) for (const guided of scenarios) for (const fresh of scenarios) {
    if (new Set([demo.id, guided.id, fresh.id]).size !== 3) continue;
    const ask = asks(focus);
    const beats = Array.from({ length: demo.program.commands.length + 1 }, (_, cursor) => {
      const state = stateFor(demo, cursor, ask, spec.gradeBand), row = state.derived.trace.at(-1);
      const caption = cursor === 0
        ? focus === "decompose" ? "Part 1 goes across. Part 2 turns, then goes down. Join the parts to reach the goal."
          : focus === "precise-steps" ? "Say how far to move. Say which way to turn. These cards give exact steps."
            : focus === "plan" ? "Mark the start and goal. Plan the cards before you run them."
              : ask === "shortest" ? "The goal stays the same. Compare routes from the same start."
                : "Start at the robot. The arrow shows its direction. Read the cards in order."
        : `${row!.notation}. ${row!.blocked ? "The way is blocked." : "Robot:"} ${state.derived.pose}.`;
      const why = cursor === demo.program.commands.length
        ? focus === "decompose" ? "Each part has a small goal. The end of Part 1 is the start of Part 2."
          : ask === "shortest" ? `The extra wait changes no square. The shorter route reaches the same goal with ${demo.program.commands.length} cards.`
            : "A move changes the square. A turn changes only the arrow. Card order matters."
        : undefined;
      return { id: `model-${cursor}`, state, caption, ...(why ? { why } : {}) };
    });
    const turn = demo.program.commands.findIndex(c => c.op === "turn");
    const before = stateFor(demo, turn, ask, spec.gradeBand), after = stateFor(demo, turn + 1, ask, spec.gradeBand);
    const claimState = stateFor(demo, 0, ask, spec.gradeBand);
    const model: CommandGridModel = {
      kind: "command_grid", family: "C01", focus, construct: TITLES[focus], beats,
      guided: taskFor(guided, focus, spec.gradeBand, segmentId, "guided"),
      misconception: {
        id: "turn-check", prompt: "A turn card moves the robot to a new square. Is that true here?", state: claimState,
        claim: { type: "turn-moves", params: {} }, claimHolds: gridClaimHolds(claimState),
        feedbackYes: `Look at the turn card. The square stays ${before.derived.square}. Only the arrow changes: ${before.derived.pose} to ${after.derived.pose}.`,
        feedbackNo: `Right. The square stays ${before.derived.square}. The turn changes the arrow: ${before.derived.pose} to ${after.derived.pose}.`,
        reteach: [{ id: "turn-before", state: before, caption: `Before the turn: ${before.derived.pose}.` }, { id: "turn-after", state: after, caption: `After the turn: ${after.derived.pose}.`, why: "The turn card has no move. Keep the robot on the same square." }],
        fresh: taskFor(fresh, focus, spec.gradeBand, segmentId, "fresh"),
      },
      themes: [{ variant: "plain", label: "Robot", nouns: {} }, { variant: "space", label: "Rover", nouns: { robot: "rover", Robot: "Rover" } }],
    };
    const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
    answers.push(gridAnswer(beats.at(-1)!.state, ask));
    answers.push(...[...beats, ...model.misconception.reteach].map(b => b.state.derived.pose));
    if (answers.some(a => excluded.has(normalizePixelAnswer(a)))) continue;
    const parsed = commandGridModelSchema.safeParse(model);
    if (parsed.success) return parsed.data;
  }
  return null;
}
