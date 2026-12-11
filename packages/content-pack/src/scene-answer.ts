/**
 * Deterministic SceneSpec answer evaluation — the ONLY way scene
 * correctness is decided, and it runs on the SERVER only (C03): the client
 * receives a `ClientSceneSpec` (scene-client.ts) that carries no keyed
 * choice, expected value, target count, tolerance or missing corner, so it
 * cannot call this with anything but a stimulus. Never a model, never ad hoc
 * in a component (GROUNDRULES; Session 4 §3).
 */
import type { SceneSpec } from "./scene-spec.js";
import { assignCorrect, isValidFlowPath, parsePixelText, pixelProgramPasses, type PixelProgram } from "./p7-activities.js";
import { foldNumeralInput, isNonEnglishNumeralContext } from "@aivo/i18n-contract/numerals";
import { interpretNumeric, type NumeralLocaleContext } from "./numeric-interpretation.js";
import { novaFractionCorrect, novaRepresentationCorrect } from "./nova-math.js";
import { validProofOrder } from "./math-workbench.js";
import { deriveBandValues, isP4ActivityKind } from "./science-engine.js";
export { deriveBandValues } from "./science-engine.js";
export { interpretNumeric } from "./numeric-interpretation.js";
export type { NumericGrammar, NumericInterpretation, NumeralLocaleContext } from "./numeric-interpretation.js";

/** One arrow chip of a code-grid plan (Pixel `code` scenes). */
export type CodeDirection = "u" | "d" | "l" | "r";

/**
 * Learner response snapshot for a scene, by answer kind. Every field is a
 * RAW interaction snapshot (what the learner picked, typed, placed, played
 * or planned) — never a verdict the client reached on its own. The server
 * evaluates the snapshot against the stored scene rule (C03).
 */
export interface SceneResponse {
  assigned?: Record<string, string | number>;
  path?: string[];
  program?: PixelProgram | string;
  /** choice: the picked option value. count/range: the entered number. */
  value?: number | string;
  /** placement: zone index each source landed in (-1 = not placed). */
  placements?: number[];
  /** echo: pad indexes the learner played back, in order. */
  echoed?: number[];
  /**
   * goal: the arrow plan the learner ran, in order. The SERVER simulates it
   * on the scene's board (`simulateCodePlan`); the client's own robot
   * animation is interaction feedback, never the verdict.
   */
  plan?: CodeDirection[];
  /**
   * goal (legacy, client-asserted): whether the client's simulation reached
   * the goal. NOT trusted for grading any more — a bare `reachedGoal` with no
   * `plan` grades incorrect, because it is a self-report, not a snapshot.
   * Kept on the type so persisted outcomes from earlier clients still parse.
   */
  reachedGoal?: boolean;
  /** values: the named values the learner settled on (m/b, x/y/area…). */
  values?: Record<string, number>;
  proofSteps?: string[];
  /** P4 band activities are re-derived by the server from this raw config. */
  bandConfig?: unknown;
  /** sequence: the authored item ids the learner ordered. */
  sequence?: string[];
  /** assignments: one selected value per authored dimension. */
  assignments?: Record<string, string>;
  /** Ungraded drafts retained with the response snapshot. */
  drafts?: Record<string, string>;
}

/** Board geometry for a code scene: [col,row], origin top-left. */
export interface CodeGrid {
  w: number;
  h: number;
  start: [number, number];
  goal: [number, number];
}

/**
 * The board a code scene plays on when it authors no `code.grid`: the
 * original 5×4 with Robo bottom-left and the star mid-board. ONE constant
 * for the renderer and the server so both simulate the same plan on the
 * same board.
 */
export const DEFAULT_CODE_GRID: CodeGrid = { w: 5, h: 4, start: [0, 3], goal: [2, 1] };

/** The board for a scene: its authored `code.grid`, else the default. */
export function codeGridOf(scene: Pick<SceneSpec, "code">): CodeGrid {
  const grid = scene.code?.grid;
  return grid ? { w: grid.w, h: grid.h, start: [grid.start[0], grid.start[1]], goal: [grid.goal[0], grid.goal[1]] } : DEFAULT_CODE_GRID;
}

/** One robot step, clamped to the board (walls stop the robot; no wrap). */
export function stepCodePosition([x, y]: [number, number], dir: CodeDirection, grid: CodeGrid): [number, number] {
  // Origin top-left: "up" (toward the top of the grid) decreases the row.
  const next: [number, number] =
    dir === "u" ? [x, y - 1] : dir === "d" ? [x, y + 1] : dir === "l" ? [x - 1, y] : [x + 1, y];
  return [Math.max(0, Math.min(grid.w - 1, next[0])), Math.max(0, Math.min(grid.h - 1, next[1]))];
}

/**
 * Deterministic simulation of a plan on the scene's board. Shared by the
 * server (the verdict) and the renderers (the robot animation), so the
 * animation the learner watches can never disagree with the grade.
 */
export function simulateCodePlan(
  scene: Pick<SceneSpec, "code">,
  plan: readonly CodeDirection[],
): { grid: CodeGrid; path: Array<[number, number]>; position: [number, number]; reachedGoal: boolean } {
  const grid = codeGridOf(scene);
  let position: [number, number] = [grid.start[0], grid.start[1]];
  const path: Array<[number, number]> = [position];
  for (const dir of plan) {
    position = stepCodePosition(position, dir, grid);
    path.push(position);
  }
  const reachedGoal = position[0] === grid.goal[0] && position[1] === grid.goal[1];
  return { grid, path, position, reachedGoal };
}

const CODE_DIRECTIONS: ReadonlySet<string> = new Set(["u", "d", "l", "r"]);

/** True when every entry of a submitted plan is a known arrow. */
export function isCodePlan(value: unknown): value is CodeDirection[] {
  return Array.isArray(value) && value.every((d) => typeof d === "string" && CODE_DIRECTIONS.has(d));
}

/**
 * A plan that reaches the goal on an open board: walk the column difference
 * then the row difference. The boards have no obstacles, so this is always
 * a correct answer (the server-side inverse of `simulateCodePlan`).
 */
export function shortestCodePlan(scene: Pick<SceneSpec, "code">): CodeDirection[] {
  const grid = codeGridOf(scene);
  const plan: CodeDirection[] = [];
  const dx = grid.goal[0] - grid.start[0];
  const dy = grid.goal[1] - grid.start[1];
  for (let i = 0; i < Math.abs(dx); i++) plan.push(dx > 0 ? "r" : "l");
  for (let i = 0; i < Math.abs(dy); i++) plan.push(dy > 0 ? "d" : "u");
  return plan;
}

export type SceneVerdict = "correct" | "incorrect" | "accepted";

/**
 * Evaluate a response against the scene's success rule. `accepted` means
 * the scene is unscored (`answer.kind: "none"`) — every answer advances.
 *
 * `locale` (K-T3): the expected answer's locale and the learner's response
 * language, read from the lesson's language fields. English or absent keeps
 * every rule exactly as before; a non-English locale reads typed numbers in
 * the answer locale (count/range) and folds native digits (choice).
 */
export function evaluateSceneAnswer(scene: SceneSpec, response: SceneResponse, locale?: NumeralLocaleContext): SceneVerdict {
  const answer = scene.answer;
  switch (answer.kind) {
    case "assign": return assignCorrect(answer.accepted, response.assigned) ? "correct" : "incorrect";
    case "path": return scene.bandActivity?.kind === "flow" && isValidFlowPath(scene.bandActivity, answer, response.path) ? "correct" : "incorrect";
    case "program": {
      const a = scene.bandActivity;
      if (a?.kind !== "program" || response.program === undefined) return "incorrect";
      const parsed = typeof response.program === "string" ? parsePixelText(response.program) : { ok: true as const, program: response.program };
      if (!parsed.ok) return "incorrect";
      return pixelProgramPasses(a, parsed.program, answer.hiddenTests) ? "correct" : "incorrect";
    }
    case "none":
      return "accepted";
    case "choice": {
      if (response.value === undefined) return "incorrect";
      // Numeric options may arrive as strings from a number pad — in a
      // non-English lesson, in the locale's own digits ("٣" for 3).
      const localized = isNonEnglishNumeralContext(locale);
      const normalize = (v: number | string) =>
        localized ? foldNumeralInput(String(v)).trim() : String(v);
      return normalize(response.value) === normalize(answer.correct) ? "correct" : "incorrect";
    }
    case "count": {
      const parsed = interpretNumeric(response.value, "count", answer.numericGrammar, locale);
      return parsed.status === "valid" && parsed.value === answer.target ? "correct" : "incorrect";
    }
    case "placement":
      return isPlacementComplete(scene, response.placements ?? []) ? "correct" : "incorrect";
    case "echo": {
      const echoed = response.echoed ?? [];
      return echoed.length === answer.pattern.length && echoed.every((p, i) => p === answer.pattern[i])
        ? "correct"
        : "incorrect";
    }
    case "goal":
      // The raw plan is simulated HERE. A client-asserted `reachedGoal`
      // without the plan is a self-report and never grades correct.
      if (!isCodePlan(response.plan) || response.plan.length === 0) return "incorrect";
      return simulateCodePlan(scene, response.plan).reachedGoal ? "correct" : "incorrect";
    case "range": {
      const parsed = interpretNumeric(response.value, "range", answer.numericGrammar, locale);
      return parsed.status === "valid" && parsed.value !== null && Math.abs(parsed.value - answer.target) <= answer.tolerance ? "correct" : "incorrect";
    }
    case "values": {
      if (answer.proofGraph && !validProofOrder(answer.proofGraph, response.proofSteps ?? [])) return "incorrect";
      if (scene.bandActivity && isP4ActivityKind(scene.bandActivity.kind)) {
        const got = deriveBandValues(scene.bandActivity, response.bandConfig);
        if (!got) return "incorrect";
        const keys = Object.keys(answer.expected);
        return keys.length > 0 && keys.every((k) => got[k] === answer.expected[k])
          ? "correct"
          : "incorrect";
      }
      const got = response.values;
      if (!got) return "incorrect";
      if (scene.bandActivity?.kind === "novaMath") {
        const representation = novaRepresentationCorrect(scene.bandActivity.model, got);
        if (representation !== null) return representation ? "correct" : "incorrect";
      }
      if (answer.equivalence === "fraction") return novaFractionCorrect(answer.expected, got) ? "correct" : "incorrect";
      const keys = Object.keys(answer.expected);
      return (keys.length > 0 || !!answer.proofGraph) && keys.every((k) => got[k] === answer.expected[k])
        ? "correct"
        : "incorrect";
    }
    case "sequence": {
      const got = response.sequence ?? [];
      return answer.accept.some(
        (accepted) => accepted.length === got.length && accepted.every((item, i) => item === got[i]),
      )
        ? "correct"
        : "incorrect";
    }
    case "assignments": {
      const got = response.assignments;
      if (!got) return "incorrect";
      const keys = Object.keys(answer.accept);
      if (!keys.every(
        (key) =>
          Object.hasOwn(answer.accept, key) &&
          Object.hasOwn(got, key) &&
          answer.accept[key]!.includes(got[key]!),
      )) return "incorrect";
      if (!answer.allowExtra && Object.keys(got).some((key) => !Object.hasOwn(answer.accept, key))) return "incorrect";
      return "correct";
    }
  }
}

/** Per-dimension assignment evidence; drafts and extra dimensions are not graded here. */
export function evaluateAssignmentsByKey(
  accept: Record<string, string[]>,
  assignments: Record<string, string>,
): Record<string, boolean> {
  return Object.fromEntries(
    Object.entries(accept).map(([key, values]) => [
      key,
      Object.prototype.hasOwnProperty.call(assignments, key) && values.includes(assignments[key]!),
    ]),
  );
}

/**
 * Placement completion: every non-distractor source rests in a zone that
 * accepts its category, and no zone is over capacity. Works for both
 * dialects — hero scenes (manipulatives + container) are expanded by the
 * stage engine into sources/zones before play, so `placements` is always
 * indexed by source.
 */
export function isPlacementComplete(scene: SceneSpec, placements: number[]): boolean {
  const sources = expandedSources(scene);
  const zones = expandedZones(scene);
  if (sources.length === 0 || zones.length === 0) return false;

  const load = new Array<number>(zones.length).fill(0);
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i];
    const zoneIndex = placements[i] ?? -1;
    const isDistractor = source.category === "x";
    if (zoneIndex < 0) {
      if (isDistractor) continue; // distractors never need a home
      return false;
    }
    const zone = zones[zoneIndex];
    if (!zone) return false;
    if (zone.accepts !== "*" && zone.accepts !== source.category) return false;
    load[zoneIndex] += 1;
    if (load[zoneIndex] > (zone.capacity ?? 1)) return false;
  }
  return true;
}

/** Sources for play: explicit `sources`, or manipulative groups expanded. */
export function expandedSources(
  scene: Pick<SceneSpec, "sources" | "manipulatives">,
): Array<{ label: string; category: string }> {
  if (scene.sources?.length) {
    return scene.sources.map((s) => ({ label: s.label, category: s.category }));
  }
  return (scene.manipulatives ?? []).flatMap((group) =>
    Array.from({ length: group.count }, () => ({ label: group.sprite, category: group.group })),
  );
}

/** Zones for play: explicit `zones`, or the container's N any-slots. */
export function expandedZones(
  scene: Pick<SceneSpec, "zones" | "container">,
): Array<{ accepts: string; capacity?: number }> {
  if (scene.zones?.length) {
    return scene.zones.map((z) => ({ accepts: z.accepts, capacity: z.capacity }));
  }
  if (scene.container) {
    return Array.from({ length: scene.container.slots }, () => ({ accepts: "*" }));
  }
  return [];
}
