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
 *     answer.tolerance        range   — evaluation-only band around the target
 *     answer.expected         values  — the named values the interface is judged on
 *     bandActivity.missing    coordplot — the corner the learner must find
 *
 *   VISIBLE TEACHING TARGET / STIMULUS (kept, deliberately)
 *     answer.options/question/reduced  choice — what the chips render
 *     answer.pattern          echo    — the beat the learner HEARS then echoes;
 *                                       the whole activity is "listen, repeat"
 *     answer.target           range   — "make a 90° angle": the instruction
 *                                       itself names the target; the server
 *                                       still decides within what tolerance
 *     sources / zones / manipulatives / container / pads / cards / code /
 *     bandActivity.given/points/…      — the manipulatives on the board
 *
 * Every renderer types its scene as `ClientSceneSpec`, so reading a key is a
 * COMPILE error, not a runtime `undefined`. A stored `SceneSpec` is
 * assignable to `ClientSceneSpec` (it has more), never the other way round.
 */
import type { SceneAnswer, SceneBandActivity, SceneSpec } from "./scene-spec.js";

/** The scene answer as a learner client sees it: shape + stimulus, no key. */
export type ClientSceneAnswer =
  | {
      kind: "choice";
      options: Array<number | string>;
      question?: string;
      /** Option-index subset under the reducedChoices render flag (keeps the correct option — the server guarantees it, the client never learns which). */
      reduced?: number[];
    }
  | { kind: "count" }
  | { kind: "placement" }
  | { kind: "echo"; pattern: number[] }
  | { kind: "range"; target: number }
  | { kind: "values" }
  | { kind: "goal" }
  | { kind: "none" };

export type ClientSceneAnswerKind = ClientSceneAnswer["kind"];

/** Band payloads with the coordplot's missing corner removed. */
export type ClientBandActivity =
  | Exclude<SceneBandActivity, { kind: "coordplot" }>
  | { kind: "coordplot"; given: Array<[number, number]> };

export type ClientSceneSpec = Omit<SceneSpec, "answer" | "bandActivity"> & {
  answer: ClientSceneAnswer;
  bandActivity?: ClientBandActivity;
};

/** The stripped scene answer (pure; the stored answer is never mutated). */
export function projectSceneAnswerForClient(answer: SceneAnswer): ClientSceneAnswer {
  switch (answer.kind) {
    case "choice": {
      const { correct: _correct, ...rest } = answer;
      return rest;
    }
    case "count":
      return { kind: "count" };
    case "placement":
      return { kind: "placement" };
    case "echo":
      return { kind: "echo", pattern: [...answer.pattern] };
    case "range":
      return { kind: "range", target: answer.target };
    case "values":
      return { kind: "values" };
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
 * that the scoring rule is reduced to its shape + visible stimulus. Apply it
 * at every wire exit (the lesson projection does, for every scene-backed
 * step); grade from the stored spec.
 */
export function projectSceneForClient(scene: SceneSpec): ClientSceneSpec {
  const { answer, bandActivity, ...rest } = scene;
  const projected: ClientSceneSpec = { ...rest, answer: projectSceneAnswerForClient(answer) };
  if (bandActivity) projected.bandActivity = projectBandActivityForClient(bandActivity);
  return projected;
}

/**
 * Field names that are a scoring key INSIDE a scene answer, per kind. This
 * is the contract the deep payload tests assert against (packages/lesson-shell,
 * learning-svc, apps/web): a scene subtree on the wire must carry none of
 * them, and MUST still carry the stimulus listed in `SCENE_VISIBLE_TARGETS`.
 */
export const SCENE_SERVER_HELD_ANSWER_FIELDS: Readonly<Record<SceneAnswer["kind"], readonly string[]>> = {
  choice: ["correct"],
  count: ["target"],
  placement: [],
  echo: [],
  range: ["tolerance"],
  values: ["expected"],
  goal: [],
  none: [],
};

/** Answer fields that stay on the wire ON PURPOSE (visible teaching targets). */
export const SCENE_VISIBLE_TARGETS: Readonly<Record<SceneAnswer["kind"], readonly string[]>> = {
  choice: ["options"],
  count: [],
  placement: [],
  echo: ["pattern"],
  range: ["target"],
  values: [],
  goal: [],
  none: [],
};

const ANSWER_KINDS: ReadonlySet<string> = new Set(Object.keys(SCENE_SERVER_HELD_ANSWER_FIELDS));

/**
 * Deep scan of ANY value for scene scoring keys: every path at which a
 * server-held scene field appears. Kind-aware (a `range` answer's `target`
 * is a visible teaching target, a `count` answer's is the key), so a test
 * built on it neither exempts scene subtrees nor flags the stimulus.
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
  for (const [k, v] of Object.entries(record)) found.push(...sceneKeyPaths(v, path ? `${path}.${k}` : k));
  return found;
}
