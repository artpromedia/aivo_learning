/**
 * The canonical "what would a correct answer look like" for a shell step.
 *
 * This is the inverse of `score.ts`'s `isAnswerCorrect`, and it exists
 * because that inverse kept being re-implemented. Four copies had drifted:
 * the learning-svc integration suites handled neither scene-backed steps nor
 * `move`, and the lesson-shell eval handled scenes but silently fell through
 * to `{}` for the `range` and `values` answer kinds — which scores
 * *incorrect*, not "unscored". Every copy carried a "keep in sync" comment
 * and none of them were.
 *
 * The `never` assertions below are the actual guard: adding a step kind or a
 * scene answer kind without teaching this function about it is a COMPILE
 * error, not a test that mysteriously starts submitting empty responses.
 *
 * `e2e/` keeps its own copy (`e2e/utils/steps.ts`) on purpose — that package
 * is outside the pnpm workspace and cannot import workspace code.
 */
import { createHash } from "crypto";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
// The client entry, not the package root: the root loads every seeded
// curriculum pack (over 100 MB of source), and this module is re-exported from
// the lesson-shell index, so a root import puts all of it in the web build.
import { canonicalProofOrder, isP4ActivityKind } from "@aivo/content-pack/client";
import { expandedSources, expandedZones, shortestCodePlan, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { projectSceneForClient, type SceneProjectionOptions } from "@aivo/content-pack/scene-client";
import { correctChoiceIndexes, effectiveScaffolds, type RawAnswer } from "./score.js";
import { STEP_SERVER_HELD_COPY_FIELDS, type AnswerReveal, type ClientLesson, type ClientStep, type Lesson, type LessonShellState, type Step } from "./types.js";
import { WORK_TURN_IN_CONTRACT } from "./work-mode.js";
import { teachingWireOf, type TeachingWire } from "./teaching-runtime.js";
import { learnerStudioTask, GROUPED_BOARD_TEMPLATES, groupedBoardWireOrder, groupedPlacementsToWire, maskGroupedBoardScene, projectActivityForClient } from "./generated-activity-contract.js";

/**
 * A correct placement: every non-distractor source goes to the first zone
 * that accepts its category and still has capacity. Mirrors the acceptance
 * rule in `isPlacementComplete` — greedy is sufficient because zones accept
 * by category, so any assignment satisfying capacity satisfies the rule.
 */
function correctPlacementsFor(scene: SceneSpec): number[] {
  const sources = expandedSources(scene);
  const zones = expandedZones(scene);
  const load = new Array<number>(zones.length).fill(0);
  return sources.map((source) => {
    if (source.category === "x") return -1; // distractors stay home
    const zi = zones.findIndex(
      (zone, i) =>
        (zone.accepts === "*" || zone.accepts === source.category) &&
        load[i] < (zone.capacity ?? 1),
    );
    if (zi >= 0) load[zi] += 1;
    return zi;
  });
}

/** The response a learner who gets this scene right would submit. */
export function correctSceneResponse(scene: SceneSpec): SceneResponse {
  const answer = scene.answer;
  switch (answer.kind) {
    case "assign":
      return {
        assigned: answer.accepted
          ? Object.fromEntries(Object.entries(answer.accepted).map(([key, values]) => [key, values[0]]))
          : {},
      };
    case "path": {
      const activity = scene.bandActivity;
      if (activity?.kind !== "flow") throw new Error("path answer needs flow activity");
      if (typeof answer.from !== "string" || typeof answer.to !== "string") return { path: [] };
      if (![answer.from, answer.to].every(id => activity.nodes.some(node => node.id === id))) throw new Error("path answer needs valid flow endpoints");
      const required = answer.mustVisit ?? [];
      const advance = (node: string, index: number) => {
        while (index < required.length && required[index] === node) index++;
        return index;
      };
      const queue = [{ path: [answer.from], visited: advance(answer.from, 0) }];
      const seen = new Set<string>();
      for (let i = 0; i < queue.length; i++) {
        const { path, visited } = queue[i];
        const end = path[path.length - 1];
        const state = JSON.stringify([end, visited]);
        if (seen.has(state)) continue;
        seen.add(state);
        if (end === answer.to && visited === required.length) return { path };
        if (path.length - 1 >= (answer.maxSteps ?? 2000)) continue;
        for (const edge of activity.edges) {
          const next = edge.from === end ? edge.to : !edge.directed && edge.to === end ? edge.from : undefined;
          if (next !== undefined) queue.push({ path: [...path, next], visited: advance(next, visited) });
        }
      }
      throw new Error("path answer has no valid route");
    }
    case "program":
      if (!answer.solution) return { program: [] };
      return { program: structuredClone(answer.solution) };
    case "none":
      return {}; // unscored — every response is accepted
    case "choice":
      return { value: answer.correct };
    case "count":
      return { value: answer.target };
    case "placement":
      return { placements: correctPlacementsFor(scene) };
    case "echo":
      return { echoed: [...answer.pattern] };
    case "goal":
      // The raw plan, simulated server-side; a bare `reachedGoal` is a
      // self-report the server no longer trusts.
      return { plan: shortestCodePlan(scene) };
    case "range":
      return { value: answer.target };
    case "values":
      return scene.bandActivity && isP4ActivityKind(scene.bandActivity.kind)
        ? {
            values: { ...answer.expected },
            ...(answer.proofGraph ? { proofSteps: canonicalProofOrder(answer.proofGraph) } : {}),
            bandConfig: answer.solution,
          }
        : {
            values: { ...answer.expected },
            ...(answer.proofGraph ? { proofSteps: canonicalProofOrder(answer.proofGraph) } : {}),
          };
    case "sequence":
      return { sequence: [...(answer.accept?.[0] ?? [])] };
    case "assignments":
      return {
        assignments: Object.fromEntries(
          Object.entries(answer.accept ?? {}).map(([key, values]) => [key, values[0]!]),
        ),
      };
    default: {
      const exhaustive: never = answer;
      throw new Error(
        `correctSceneResponse: unhandled scene answer kind ${JSON.stringify(exhaustive)}`,
      );
    }
  }
}

/**
 * The correct (or accepted) answer for a step, shaped exactly as the shell
 * client submits it. Scene-backed steps answer through the scene rule for
 * ANY step kind — that is the priority `score.ts` gives `sceneResponse`.
 */
export function correctAnswerFor(step: Step): RawAnswer {
  if (step.scene) {
    const sceneResponse = correctSceneResponse(step.scene);
    // A grouped board's sources are served in piece-id order, and a client
    // submits its placement in that order (the runtime maps it back).
    const order = groupedBoardWireOrder(step);
    if (order && Array.isArray(sceneResponse.placements)) return { sceneResponse: { ...sceneResponse, placements: groupedPlacementsToWire(order, sceneResponse.placements) } };
    return { sceneResponse };
  }

  switch (step.kind) {
    case "mcq":
    case "guided":
    case "exit": {
      const idx = (step.choices ?? []).findIndex((c) => c.correct);
      return { choiceIndex: idx >= 0 ? idx : 0 };
    }
    case "order":
    case "pads":
      return { order: [...(step.answer ?? [])] };
    case "move":
      // Learner-paced movement: the client submits once the target is reached.
      return { count: step.moves ?? 1 };
    case "speak":
      return { transcript: step.micSeed ?? "here is my whole answer out loud" };
    case "manipulate":
      // A manipulate step with no scene cannot be satisfied (score.ts returns
      // false outright); submit the empty snapshot and let it score honestly
      // rather than faking a pass.
      return { sceneResponse: {} };
    case "checkin":
    case "reflect":
    case "story":
      return step.choices?.length ? { choiceIndex: 0 } : { acknowledged: true };
    case "game": {
      if (step.choices?.length) {
        const idx = step.choices.findIndex((c) => c.correct);
        return { choiceIndex: idx >= 0 ? idx : 0 };
      }
      if (step.answer?.length) return { order: [...step.answer] };
      return { acknowledged: true };
    }
    case "welcome":
    case "teach":
    case "intake":
    case "ink":
      return { acknowledged: true };
    default: {
      const exhaustive: never = step.kind;
      throw new Error(`correctAnswerFor: unhandled step kind ${String(exhaustive)}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Learner-safe wire projection + server-authorized reveal (A06 / C03 / C04)
// ---------------------------------------------------------------------------
//
// The stored lesson carries every step's answer key because the SERVER
// grades from it (`isAnswerCorrect`). The lesson a learner client renders
// must not: a key on the wire lets any client mark itself right, and the
// tutor agent's live decisions used to trust exactly that self-report.
//
// Step-level keys stripped here:
//   choices[].correct   mcq / guided / exit / checkin / reflect
//   subjects[].correct  homework intake chips (never graded, never needed)
//   answer              non-scene order / pads ordering
//   masteryDelta        what a step is WORTH; the verdict reports what was earned
//   scene.answer.*      the scene scoring rule, reduced to its shape + stimulus
//                       by `projectSceneForClient` (C03): the keyed choice,
//                       the target count, the range tolerance, the expected
//                       values and the coordplot's missing corner stay here.
//                       The Stage no longer grades locally — every check
//                       submits the raw interaction snapshot and renders the
//                       server verdict; local engine feedback is uncredited.
//
// Held back since C03 fix-3 (each restates the key on part of the catalogue
// — 52 `feedbackRight`, 17 `anotherWay`, 4 `hints[]` name exactly the correct
// choice; the band scenes' `win`/`nudge`/`another` state the expected value):
//   feedbackRight                       arrives as the verdict's `feedback`
//   hints / anotherWay                  arrive through the server ladder
//                                       (`hint_requested` → nextStuckSupport,
//                                       `another_way_requested`), or on the
//                                       wrong-answer verdict (`revealHint` /
//                                       `revealAnotherWay`); both record the
//                                       hint level the credit rule runs on.
//                                       The client keeps `hintCount` and
//                                       `hasAnotherWay` for its ladder UI.
//   scene.win / nudge / another         same channels (`sceneToStep` maps
//                                       them to feedbackRight / hints /
//                                       anotherWay on the stored step)
//
// Deliberately KEPT, with the reason each is not a key leak:
//   micSeed                             the modelled utterance for speak steps:
//                                       it is the STIMULUS ("hear the model")
//                                       and the caption line, and speak steps
//                                       are gently matched, never keyed
//   isCheck / noHintPenalty / tones     render + credit-rule metadata
//   scene.answer.options/question       what the choice chips render
//   reduced / scene.answer.reduced      ONLY when the session's render profile
//                                       has `reducedChoices` on (the
//                                       accommodation that renders the
//                                       subset). The subset is guaranteed to
//                                       contain the key, so for every other
//                                       learner it is an elimination hint and
//                                       is stripped (C03 F3).
//   scene.answer.pattern (echo)         the beat the learner HEARS, then echoes:
//                                       the visible teaching target of a
//                                       listen-and-repeat activity
//   scene.answer.target (range)         "make a 90° angle" — the instruction
//                                       names it; within what tolerance is
//                                       the server's decision
//   scene sources/zones/pads/cards/     the manipulatives on the board
//     code/bandActivity.given
//
// Explicit types: `projectStepForClient` returns `ClientStep`, so a renderer
// that reads `choice.correct` or `scene.answer.correct` is a compile error,
// and the server helpers below (`revealFor`, `correctAnswerFor`) refuse a
// client step at the type level. A stored `Step` is assignable to a
// `ClientStep`, never the reverse.

/**
 * Per-learner projection switches. Pass the session's render profile (or
 * the one flag): the projection runs at every wire exit where the profile
 * is known — prepare, resume, GET, the session list, `replacementSteps`.
 */
export type ClientProjectionOptions = SceneProjectionOptions & { showWorkTurnIn?: boolean };

/** Use one projection policy for prepare, resume, session reads and replacement
 * steps. Rollback leaves existing V1 cache and draft identities untouched. */
export function learnerProjectors(v2: boolean) {
  function step(stored: Step, opts?: ClientProjectionOptions): ClientStep {
    const projected = projectStepForClient(stored, opts);
    if (v2 && projected.studioTask) projected.studioTask = learnerStudioTask(projected.studioTask);
    return projected;
  }
  function steps(stored: Step[], opts?: ClientProjectionOptions): ClientStep[] {
    return stored.map((item) => step(item, opts));
  }
  function lesson(stored: Lesson, opts?: ClientProjectionOptions): ClientLesson {
    return { ...stored, steps: steps(stored.steps, opts) };
  }
  return { lesson, step, steps };
}

// COPY RULE: a scene's `skill` is adult-facing ("never shown raw to
// learners" — content-pack scene-spec.ts) and the seeds name the grade the
// scene is pitched at ("Fractions · Grade 3", "Phonics · K") or lead with a
// standards code ("K.OA.A.2", "6.NS fractions"). The Stage prints this field
// to the child ("{pack} · {scene.skill}"), so the learner wire carries only
// the topic. The template registry applies the same label to the stored
// copy, so wire and store agree for every lesson served today; the wire
// projection applies it again for rows stored before that.
const GRADE_SEGMENT =
  /^(?:k|kindergarten|pre-?k|g\d+|(?:grade|year|level)[\s-]*\d+(?:\s*[-–]\s*\d+)?|\d+(?:st|nd|rd|th)[\s-]*grade|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]*grade)$/i;
const GRADE_PHRASE =
  /\b(?:(?:grade|year|level)[\s-]*\d+(?:\s*[-–]\s*\d+)?|grade[\s-]*level|\d+(?:st|nd|rd|th)[\s-]*grade|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]*grade)\b/gi;
/** A standards-code token ("K.OA.A.2", "6.NS", "RI.6.1", "8.F", "A-CED") or the "/" between two. */
const STANDARDS_CODE_TOKEN = /^(?:\/|[\w-]*\d[\w-]*(?:\.[\w-]+)+|[A-Z]+(?:\.[A-Za-z0-9-]+)+|[A-Z]+-[A-Z0-9]+(?:-[A-Z0-9]+)*)$/;

function scrubGradeWords(label: string, leadingCode: boolean): string {
  const segments = label
    .split(/\s*·\s*/)
    .filter((segment) => !GRADE_SEGMENT.test(segment.trim()))
    .map((segment) => segment.replace(GRADE_PHRASE, " ").replace(/\s{2,}/g, " ").trim());
  if (leadingCode && segments.length > 0) {
    const tokens = segments[0]!.split(/\s+/);
    while (tokens.length > 0 && STANDARDS_CODE_TOKEN.test(tokens[0]!)) tokens.shift();
    segments[0] = tokens.join(" ");
  }
  return segments
    .map((segment) => segment.replace(/^[\s—–-]+|[\s—–-]+$/g, ""))
    .filter((segment) => segment.length > 0)
    .join(" · ");
}

/**
 * The learner-safe label for a scene's `skill`: the topic with every grade
 * marker and a leading standards code removed ("Fractions · Grade 3" →
 * "Fractions", "K.OA.A.2" → the scene title "Add within 5"); the scene's
 * title (scrubbed the same way) when nothing else is left, "" when neither
 * names anything. Idempotent.
 */
export function learnerSceneSkill(scene: Pick<SceneSpec, "skill" | "title">): string {
  return scrubGradeWords(scene.skill, true) || scrubGradeWords(scene.title ?? "", false);
}

/** Generated segment IDs carry private grade/delivery provenance. Keep wire IDs stable across cursor round trips. */
function clientTeachingSegmentId(segmentId: string): string {
  if (/^teach-[a-f0-9]{64}$/.test(segmentId)) return segmentId;
  return `teach-${createHash("sha256").update(segmentId).digest("hex")}`;
}

/** Project legacy persisted cursors as well as cursors submitted with an already-public segment ID. */
export function teachingWireForClient(state: Pick<LessonShellState, "teaching">): TeachingWire {
  const wire = teachingWireOf(state);
  const cursor = wire.teachingCursor;
  return {
    ...wire,
    teachingCursor: cursor?.segmentId
      ? { ...cursor, segmentId: clientTeachingSegmentId(cursor.segmentId) }
      : cursor,
  };
}

/**
 * The teaching wire for a lesson about to be served: the saved cursor is
 * returned only while it still belongs to the studio on its step.
 *
 * A cursor is saved against a segment. The segment on that step can since
 * have changed (the final answer-isolation re-check served a parallel
 * example, or a stored payload that is no longer valid was left off), and a
 * position inside one model means nothing in another: "beat 3 of the guided
 * stage" of a model the learner never saw. So:
 *   - the step is gone → no cursor;
 *   - the server left that step's studio off this serve (`withheldStudioStepIds`:
 *     a stored payload that is no longer a valid segment) → no cursor;
 *   - the step carries a segment and the cursor names a different one → no
 *     cursor (the studio starts from its own defaults);
 *   - the step carries a segment and the cursor names none (an older
 *     client) → it is kept, and the served segment's public id is filled in,
 *     so a client that checks segment identity can adopt it.
 * Anything else is returned as saved: a lesson-level program's worked models
 * carry no segment id, and a cursor is durable for whatever step a client
 * saved it on.
 */
export function teachingWireForLesson(
  state: Pick<LessonShellState, "teaching">,
  lesson: Pick<Lesson, "steps">,
  options: { withheldStudioStepIds?: ReadonlySet<string> } = {},
): TeachingWire {
  const wire = teachingWireForClient(state);
  const cursor = wire.teachingCursor;
  if (!cursor) return wire;
  const step = lesson.steps.find((candidate) => candidate.id === cursor.stepId);
  if (!step || options.withheldStudioStepIds?.has(cursor.stepId)) return { ...wire, teachingCursor: null };
  if (!step.teaching) return wire;
  const served = clientTeachingSegmentId(step.teaching.segmentId);
  if (cursor.segmentId && cursor.segmentId !== served) return { ...wire, teachingCursor: null };
  return { ...wire, teachingCursor: { ...cursor, segmentId: served } };
}

/** One step with every server-held key — and every server-served copy field — removed. */
export function projectStepForClient(step: Step, opts: ClientProjectionOptions = {}): ClientStep {
  const {
    answer: _answer,
    masteryDelta: _masteryDelta,
    feedbackRight: _feedbackRight,
    anotherWay,
    hints,
    choices,
    subjects,
    scene,
    teaching,
    reduced,
    // teaching-program/v1: the contingent reteach branch carries a keyed
    // follow-up item — server-held until the branch is actually inserted
    // (then it is projected like any other replacement step).
    misconceptionReteach: _misconceptionReteach,
    // scored-lesson/v1: which wrong values show which misconception.
    responseMisconceptions: _responseMisconceptions,
    // LS2: the subject checker's spec holds the accepted answers.
    subjectCheck: _subjectCheck,
    // LJ WS6: rubric + model_review criteria stay server-held.
    rubricReview: _rubricReview,
    // generated-activity/v1: the rubric is server-held; the rest of the
    // work contract is what a client mounts its workspace from.
    activity,
    turnIn: _turnIn,
    ...rest
  } = step as Step & { turnIn?: unknown };
  // The ladder UI counts the rungs the SERVER will serve (the step's own,
  // else its scene's — see `effectiveScaffolds`).
  const served = effectiveScaffolds({ hints, anotherWay, feedbackRight: undefined, scene });
  const projected: ClientStep = { ...rest, hintCount: served.hints.length, hasAnotherWay: Boolean(served.anotherWay) };
  if (opts.showWorkTurnIn === true && step.workMode === "show_work") {
    projected.turnIn = { offered: true, contract: WORK_TURN_IN_CONTRACT };
  }
  // `misconception` is server-held with `correct`: naming the misconception a
  // choice shows would mark that choice as not the key.
  if (_subjectCheck) projected.subjectResponseKind = _subjectCheck.kind;
  if (choices) projected.choices = choices.map(({ correct: _correct, misconception: _misconception, ...choice }) => choice);
  if (subjects) projected.subjects = subjects.map(({ correct: _correct, misconception: _misconception, ...subject }) => subject);
  if (reduced && opts.reducedChoices) projected.reduced = [...reduced];
  if (scene) {
    const clientScene = { ...projectSceneForClient(scene, opts), skill: learnerSceneSkill(scene) };
    // A generated sort or model: the scene's categories and zone rules are
    // the key. They stay on the server (maskGroupedBoardScene).
    projected.scene = activity && GROUPED_BOARD_TEMPLATES.includes(activity.template.id) ? maskGroupedBoardScene(clientScene, groupedBoardWireOrder(step)) : clientScene;
  }
  if (teaching) projected.teaching = { ...teaching, segmentId: clientTeachingSegmentId(teaching.segmentId) };
  if (activity) projected.activity = projectActivityForClient(activity);
  return projected;
}

/**
 * Deep scan of ANY wire value for step-level copy the server holds back
 * (`feedbackRight`, `anotherWay`, `hints`), on every object that is a step
 * (string `id` + string `kind`). The companion of `sceneKeyPaths`: the deep
 * payload tests run both over every wire exit, so a scaffold line that names
 * the key can never precede the answer again.
 */
export function stepCopyPaths(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => stepCopyPaths(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const found: string[] = [];
  if (typeof record.id === "string" && typeof record.kind === "string") {
    for (const field of STEP_SERVER_HELD_COPY_FIELDS) if (field in record) found.push(path ? `${path}.${field}` : field);
  }
  for (const [k, v] of Object.entries(record)) found.push(...stepCopyPaths(v, path ? `${path}.${k}` : k));
  return found;
}

/**
 * The lesson a learner client receives: identical to the stored lesson
 * except that no step carries an answer key or a scene scoring rule. Apply
 * it at EVERY wire exit (prepare, resume, GET, the session list,
 * `replacementSteps`); grade from the stored copy.
 */
export function projectLessonForClient(lesson: Lesson, opts: ClientProjectionOptions = {}): ClientLesson {
  return { ...lesson, steps: lesson.steps.map((step) => projectStepForClient(step, opts)) };
}

/** `replacementSteps` projection for the answer route. */
export function projectStepsForClient(steps: Step[], opts: ClientProjectionOptions = {}): ClientStep[] {
  return steps.map((step) => projectStepForClient(step, opts));
}

/**
 * What the solve-together state may show, derived from the STORED step.
 * Null when the step has nothing honest to reveal (unscored kinds, an
 * exit ticket without a keyed choice, a `none` scene, a manipulate step
 * with no scene). The runtime attaches this to a `support` verdict only.
 */
export function revealFor(step: Step): AnswerReveal | null {
  if (step.scene) {
    if (step.scene.answer.kind === "none") return null;
    const sceneResponse = correctSceneResponse(step.scene);
    // A grouped board's sources are served in piece-id order: so is its reveal.
    const order = groupedBoardWireOrder(step);
    if (order && Array.isArray(sceneResponse.placements)) return { sceneResponse: { ...sceneResponse, placements: groupedPlacementsToWire(order, sceneResponse.placements) } };
    return { sceneResponse };
  }
  switch (step.kind) {
    case "mcq":
    case "guided":
    case "exit": {
      const choiceIndexes = correctChoiceIndexes(step.choices);
      return choiceIndexes.length > 0 ? { choiceIndexes } : null;
    }
    case "game": {
      const choiceIndexes = correctChoiceIndexes(step.choices);
      if (choiceIndexes.length > 0) return { choiceIndexes };
      return step.answer?.length ? { order: [...step.answer] } : null;
    }
    case "order":
    case "pads":
      return step.answer?.length ? { order: [...step.answer] } : null;
    default:
      return null;
  }
}
