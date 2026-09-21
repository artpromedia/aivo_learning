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
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { expandedSources, expandedZones, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { correctChoiceIndexes, type RawAnswer } from "./score.js";
import type { AnswerReveal, Lesson, Step } from "./types.js";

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
      return { reachedGoal: true };
    case "range":
      return { value: answer.target };
    case "values":
      return { values: { ...answer.expected } };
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
  if (step.scene) return { sceneResponse: correctSceneResponse(step.scene) };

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
      return step.choices?.length ? { choiceIndex: 0 } : { acknowledged: true };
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
// Learner-safe wire projection + server-authorized reveal (A06 / C04)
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
//
// Deliberately KEPT, with the reason each is not a key leak:
//   hints / anotherWay / feedbackRight  scaffolds the ladder reveals in order;
//                                       a scaffold is not the answer
//   micSeed                             the modelled utterance for speak steps:
//                                       it is the STIMULUS ("hear the model")
//                                       and the caption line, and speak steps
//                                       are gently matched, never keyed
//   isCheck / noHintPenalty / tones     render + credit-rule metadata
//   scene.answer                        Stage steps grade client-side FIRST for
//                                       immediate manipulative feedback
//                                       (`@aivo/stage-engine` checkAnswer) and
//                                       the server re-checks the same rule;
//                                       echo patterns, range targets and
//                                       placement categories are also the
//                                       stimulus/affordance the scene renders.
//                                       Moving that check server-side is a
//                                       stage-engine change tracked
//                                       separately; it is NOT hidden here.
//
// Same-type return, like learning-svc's `redactStagePlanForClient`: the
// renderer's `Step`/`Lesson` types are unchanged, the fields are simply
// absent, so a client that still reads `choice.correct` gets `undefined`
// (never a wrong highlight) rather than a type error nobody looks at.

/** One step with every server-held key removed. */
export function projectStepForClient(step: Step): Step {
  const { answer: _answer, masteryDelta: _masteryDelta, choices, subjects, ...rest } = step;
  const projected: Step = { ...rest };
  if (choices) projected.choices = choices.map(({ correct: _correct, ...choice }) => choice);
  if (subjects) projected.subjects = subjects.map(({ correct: _correct, ...subject }) => subject);
  return projected;
}

/**
 * The lesson a learner client receives: identical to the stored lesson
 * except that no step carries an answer key. Apply it at EVERY wire exit
 * (prepare, resume, GET, `replacementSteps`); grade from the stored copy.
 */
export function projectLessonForClient(lesson: Lesson): Lesson {
  return { ...lesson, steps: lesson.steps.map(projectStepForClient) };
}

/** `replacementSteps` projection for the answer route. */
export function projectStepsForClient(steps: Step[]): Step[] {
  return steps.map(projectStepForClient);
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
    return { sceneResponse: correctSceneResponse(step.scene) };
  }
  switch (step.kind) {
    case "mcq":
    case "guided":
    case "exit": {
      const choiceIndexes = correctChoiceIndexes(step.choices);
      return choiceIndexes.length > 0 ? { choiceIndexes } : null;
    }
    case "order":
    case "pads":
      return step.answer?.length ? { order: [...step.answer] } : null;
    default:
      return null;
  }
}
