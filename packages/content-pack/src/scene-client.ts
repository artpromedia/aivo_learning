/**
 * ClientSceneSpec — the scene a LEARNER CLIENT renders (C03).
 *
 * A stored `SceneSpec` carries both the stimulus/affordances the Stage
 * renders AND the private scoring rule the server evaluates. Before A06's
 * follow-up the whole spec went to the wire because `@aivo/stage-engine`
 * graded manipulative scenes client-side for immediate feedback; a learner
 * could read `answer.correct` (or `answer.target`, `answer.expected`,
 * `bandActivity.missing`) off the payload and submit it through legitimate
 * server grading.
 *
 * This module is the explicit client/server split:
 *
 *   SERVER-HELD (stripped by `projectSceneForClient`, never on the wire)
 *     answer.correct          choice  — the keyed option
 *     answer.target           count   — the number the learner must count to
 *     answer.numericGrammar   count   — count renderers use a whole-integer pad
 *                                       only, so count grammar stays server-side
 *     answer.tolerance        range   — evaluation-only band around the target
 *     answer.expected         values  — the named values the interface is judged on
 *     answer.solution         values  — the P4 learner config used for authorized reveal
 *     bandActivity.missing    coordplot — the corner the learner must find
 *     win / nudge / another   copy    — post-verdict and hint copy. Authored
 *                                       band copy states the value the fields
 *                                       above hide ("x = 4. You solved…",
 *                                       "(2, 4) placed", "…so m = 2"), so it
 *                                       travels only where the server already
 *                                       charges for it: `win` as the verdict's
 *                                       `feedback`, `nudge`/`another` as the
 *                                       `hint_requested` / wrong-answer reveal
 *                                       (`revealHint` / `revealAnotherWay`),
 *                                       which record the hint level server-side.
 *
 *   VISIBLE TEACHING TARGET / STIMULUS (kept, deliberately)
 *     answer.options/question  choice — what the chips render
 *     answer.reduced           choice — ONLY for a learner whose render
 *                                       profile has `reducedChoices` on: the
 *                                       subset is guaranteed to contain the
 *                                       key, so for anyone else it is a hint
 *                                       (eliminate the options outside it)
 *                                       and is stripped
 *     answer.pattern          echo    — the beat the learner HEARS then echoes;
 *                                       the whole activity is "listen, repeat"
 *     answer.target           range   — "make a 90° angle": the instruction
 *                                       itself names the target; the server
 *                                       still decides within what tolerance
 *     answer.numericGrammar   range   — input notation only (decimal/grouping
 *                                       marks, fraction/percent/exponent flags,
 *                                       unit labels; `.strict()` schema carries
 *                                       no answer value) so range keypads offer
 *                                       fraction keys only when the grader
 *                                       accepts fractions
 *     sources / zones / manipulatives / container / pads / cards / code /
 *     bandActivity.given/points/…      — the manipulatives on the board
 *
 * Every renderer types its scene as `ClientSceneSpec`, so reading a key is a
 * COMPILE error, not a runtime `undefined`. A stored `SceneSpec` is
 * assignable to `ClientSceneSpec` (it has more), never the other way round.
 */
import type { NumericGrammar } from "./numeric-interpretation.js";
import type { SceneAnswer, SceneBandActivity, SceneScienceActivity, SceneSpec } from "./scene-spec.js";
export * from "./p7-activities.js";

/** Per-learner projection switches (from the session's render profile). */
export interface SceneProjectionOptions {
  /**
   * The learner's render profile has the reducedChoices accommodation on:
   * the choice `reduced` subset travels. Off (the default): it is stripped —
   * a subset guaranteed to contain the key eliminates options for free.
   */
  reducedChoices?: boolean;
}

/** The scene answer as a learner client sees it: shape + stimulus, no key. */
export type ClientSceneAnswer =
  | { kind: "assign" }
  | { kind: "path" }
  | { kind: "program" }
  | {
      kind: "choice";
      options: Array<number | string>;
      question?: string;
      /** Option-index subset, present ONLY under the reducedChoices render flag (keeps the correct option — the server guarantees it, the client never learns which). */
      reduced?: number[];
    }
  | { kind: "count" }
  | { kind: "placement" }
  | { kind: "echo"; pattern: number[] }
  | { kind: "range"; target: number; numericGrammar?: NumericGrammar }
  | { kind: "values" }
  | { kind: "sequence" }
  | { kind: "assignments" }
  | { kind: "goal" }
  | { kind: "none" };

export type ClientSceneAnswerKind = ClientSceneAnswer["kind"];

/** Band payloads with the coordplot's missing corner removed. */
export type ClientBandActivity =
  | Exclude<SceneBandActivity, { kind: "coordplot" }>
  | { kind: "coordplot"; given: Array<[number, number]> };

/**
 * Scene copy that never precedes the answer on the wire: `win` is delivered
 * as the verdict's `feedback`, `nudge` / `another` through the server's
 * support ladder (`hint_requested` → `nextStuckSupport`, or the wrong-answer
 * `revealHint` / `revealAnotherWay`), which also records the hint level the
 * credit rule runs on. `greet` (the opening line) and `oops` (the miss line)
 * stay: they are authored to name no value, and the copy scanners guard that.
 */
export const SCENE_SERVER_HELD_COPY_FIELDS = ["win", "nudge", "another"] as const;
export type SceneServerHeldCopyField = (typeof SCENE_SERVER_HELD_COPY_FIELDS)[number];

export type ClientSceneSpec = Omit<SceneSpec, "answer" | "bandActivity" | "scienceActivity" | SceneServerHeldCopyField> & {
  answer: ClientSceneAnswer;
  bandActivity?: ClientBandActivity;
  scienceActivity?: SceneScienceActivity;
};

function cloneNumericGrammar(grammar?: NumericGrammar): NumericGrammar | undefined {
  if (!grammar) return undefined;
  return {
    ...grammar,
    ...(grammar.units ? { units: grammar.units.map((u) => ({ ...u })) } : {}),
  };
}

/** The stripped scene answer (pure; the stored answer is never mutated). */
export function projectSceneAnswerForClient(answer: SceneAnswer, opts: SceneProjectionOptions = {}): ClientSceneAnswer {
  switch (answer.kind) {
    case "assign": return { kind: "assign" };
    case "path": return { kind: "path" };
    case "program": return { kind: "program" };
    case "choice": {
      const { correct: _correct, reduced, ...rest } = answer;
      return opts.reducedChoices && reduced ? { ...rest, reduced: [...reduced] } : rest;
    }
    case "count":
      return { kind: "count" };
    case "placement":
      return { kind: "placement" };
    case "echo":
      return { kind: "echo", pattern: [...answer.pattern] };
    case "range": {
      const numericGrammar = cloneNumericGrammar(answer.numericGrammar);
      return numericGrammar ? { kind: "range", target: answer.target, numericGrammar } : { kind: "range", target: answer.target };
    }
    case "values":
      return { kind: "values" };
    case "sequence":
      return { kind: "sequence" };
    case "assignments":
      return { kind: "assignments" };
    case "goal":
      return { kind: "goal" };
    case "none":
      return { kind: "none" };
    default: {
      const exhaustive: never = answer;
      throw new Error(`projectSceneAnswerForClient: unhandled scene answer kind ${JSON.stringify(exhaustive)}`);
    }
  }
}

function projectBandActivityForClient(activity: SceneBandActivity): ClientBandActivity {
  if (activity.kind === "coordplot") {
    return { kind: "coordplot", given: activity.given.map(([x, y]) => [x, y] as [number, number]) };
  }
  return activity;
}

/**
 * The scene a learner client receives: identical to the stored spec except
 * that the scoring rule is reduced to its shape + visible stimulus and the
 * post-verdict / hint copy (`win`, `nudge`, `another`) is held back for the
 * verdict and the server ladder. Apply it at every wire exit (the lesson
 * projection does, for every scene-backed step); grade from the stored spec.
 */
export function projectSceneForClient(scene: SceneSpec, opts: SceneProjectionOptions = {}): ClientSceneSpec {
  const { answer, bandActivity, scienceActivity, win: _win, nudge: _nudge, another: _another, ...rest } = scene;
  const projected: ClientSceneSpec = { ...rest, answer: projectSceneAnswerForClient(answer, opts) };
  if (bandActivity) projected.bandActivity = projectBandActivityForClient(bandActivity);
  if (scienceActivity) projected.scienceActivity = scienceActivity;
  return projected;
}

/**
 * Field names that are a scoring key INSIDE a scene answer, per kind. This
 * is the contract the deep payload tests assert against (packages/lesson-shell,
 * learning-svc, apps/web): a scene subtree on the wire must carry none of
 * them, and MUST still carry the stimulus listed in `SCENE_VISIBLE_TARGETS`.
 */
export const SCENE_SERVER_HELD_ANSWER_FIELDS: Readonly<Record<SceneAnswer["kind"], readonly string[]>> = {
  assign: ["accepted"],
  path: ["from", "to", "maxSteps", "mustVisit"],
  program: ["hiddenTests", "solution"],
  choice: ["correct"],
  count: ["target"],
  placement: [],
  echo: [],
  range: ["tolerance"],
  values: ["expected", "proofGraph", "solution"],
  sequence: ["accept"],
  assignments: ["accept", "allowExtra"],
  goal: [],
  none: [],
};

/** Answer fields that stay on the wire ON PURPOSE (visible teaching targets). */
export const SCENE_VISIBLE_TARGETS: Readonly<Record<SceneAnswer["kind"], readonly string[]>> = {
  assign: [],
  path: [],
  program: [],
  choice: ["options"],
  count: [],
  placement: [],
  echo: ["pattern"],
  range: ["target"],
  values: [],
  sequence: [],
  assignments: [],
  goal: [],
  none: [],
};

const ANSWER_KINDS: ReadonlySet<string> = new Set(Object.keys(SCENE_SERVER_HELD_ANSWER_FIELDS));

/**
 * Deep scan of ANY value for scene scoring keys: every path at which a
 * server-held scene field appears — the kind-aware answer fields, the
 * coordplot's missing corner, and the scene's `win` / `nudge` / `another`
 * copy (a scene spec is recognised by `sceneId` + `primitive`). Kind-aware
 * (a `range` answer's `target` is a visible teaching target, a `count`
 * answer's is the key), so a test built on it neither exempts scene
 * subtrees nor flags the stimulus.
 */
export function sceneKeyPaths(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => sceneKeyPaths(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const found: string[] = [];
  const kind = record.kind;
  if (typeof kind === "string" && ANSWER_KINDS.has(kind) && /(^|\.)answer$/.test(path)) {
    for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[kind as SceneAnswer["kind"]]) {
      if (field in record) found.push(`${path}.${field}`);
    }
  }
  if (kind === "coordplot" && /(^|\.)bandActivity$/.test(path) && "missing" in record) {
    found.push(`${path}.missing`);
  }
  // A scene spec (sceneId + primitive) carrying its post-verdict / hint copy
  // before the answer: the value the answer fields hide, in prose.
  if (typeof record.sceneId === "string" && typeof record.primitive === "string") {
    for (const field of SCENE_SERVER_HELD_COPY_FIELDS) {
      if (field in record) found.push(`${path}.${field}`);
    }
  }
  for (const [k, v] of Object.entries(record)) found.push(...sceneKeyPaths(v, path ? `${path}.${k}` : k));
  return found;
}
