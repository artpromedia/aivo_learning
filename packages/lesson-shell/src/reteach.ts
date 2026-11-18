/**
 * Deterministic CHECK → ADAPT/RETEACH branch.
 *
 * The learning contract requires the runtime to keep the grade-level
 * objective intact while changing HOW the material is presented: when a
 * learner fails to demonstrate a checked skill independently, the lesson
 * must diagnose why, reteach through another modality or scaffold, and
 * reassess the SAME objective — never silently march past a failed check
 * and never lower the objective.
 *
 * This module is that branch, shared by both lesson-shell runtimes
 * (learning-svc and the web in-process store) through the existing
 * `replacementSteps` continuation protocol. It is fully deterministic —
 * no model call is required for the lesson to adapt — and composes reteach
 * steps ONLY from authored content already in the lesson script (teach
 * chunks, anotherWay representations, hints, simplified prompts). It never
 * invents pedagogy.
 *
 * Trigger: an `isCheck` step resolved as "support" — the solve-together
 * ladder had to carry the learner, so the check was NOT passed
 * independently. (A first wrong answer is a retry, not a failed check.)
 *
 * Fading: at most one reteach branch per skill per session. The branch and
 * its re-check outcome are recorded in the durable state's `reteach` ledger,
 * so adults see "retaught, then passed independently" (or didn't) instead of
 * a silently repeated loop.
 */
import type { AnswerResult, Lesson, LessonShellState, Step } from "./types.js";
import { isChallengeStep } from "./compose.js";
import { isItemExposed, rootItemId } from "./adaptive-insertion.js";
import { scoredAnswersOfSteps, teachingShowsAnswer } from "./teaching-isolation.js";

/** Why the check failed, derived from evidence already in the session state. */
export const CHECK_FAILURE_TYPES = [
  /** Needed the hint ladder throughout — the model/guided phase didn't stick. */
  "hint_dependent",
  /** Struggled across earlier stages too — the core concept hasn't landed. */
  "concept_gap",
  /** Cruised earlier but missed the check — the representation didn't click. */
  "modality_mismatch",
  /**
   * teaching-program/v1: a guided task the learner did not get on the first
   * try, whose authored misconception branch (`step.misconceptionReteach`)
   * reteaches through a DIFFERENT model and a FRESH supported item.
   */
  "misconception",
] as const;
export type CheckFailureType = (typeof CHECK_FAILURE_TYPES)[number];

export interface CheckFailureDiagnosis {
  type: CheckFailureType;
  /** Adult-facing evidence line (logs / educator surfaces; never learner UI). */
  evidence: string;
}

/** One reteach branch taken this session (durable, in LessonShellState). */
export interface ReteachEntry {
  /** The failed check step. */
  stepId: string;
  skillCode: string;
  diagnosis: CheckFailureType;
  at: string;
  /** The reassessment step inserted by the branch. */
  recheckStepId: string;
  /** Set when the re-check lands: passed (correct) or not. */
  passed: boolean | null;
  /**
   * C03: set when the re-check's pass was GUIDED practice — the item's key
   * was narrated by the served explainer's worked example — so adult
   * surfaces read "passed with the worked example", never "independently".
   */
  practice?: "guided";
}

export interface ContinuationPlan {
  kind: "reteach" | "trim";
  /** The new remaining steps, replacing lesson.steps[state.stepIndex..]. */
  steps: Step[];
  /** Reteach only: what the branch diagnosed. */
  diagnosis: CheckFailureDiagnosis | null;
  /** State with the reteach ledger recorded (unchanged for `trim`). */
  state: LessonShellState;
}

/**
 * Diagnose a failed check from the outcomes ledger. Deterministic and
 * evidence-based — each type maps to a different reteach emphasis.
 */
export function diagnoseCheckFailure(state: LessonShellState, failedStep: Step): CheckFailureDiagnosis {
  const stepHints = Math.max(state.hintLevel, 0);
  const priorSupports = state.outcomes.filter((o) => o.result === "support" && o.stepId !== failedStep.id).length;
  if (priorSupports >= 2) {
    return {
      type: "concept_gap",
      evidence: `Needed solve-together on ${priorSupports} earlier steps before the check.`,
    };
  }
  if (stepHints >= 2 || state.hintsUsed >= 3) {
    return {
      type: "hint_dependent",
      evidence: `Used ${Math.max(stepHints, state.hintsUsed)} hints; couldn't complete the check without the ladder.`,
    };
  }
  return {
    type: "modality_mismatch",
    evidence: "Worked earlier steps independently but missed the check — trying another representation.",
  };
}

/** Whether this session already retaught this skill (fade rule: once). */
export function hasReteachFor(state: LessonShellState, skillCode: string): boolean {
  return Boolean(state.reteach?.entries.some((e) => e.skillCode === skillCode));
}

/** Record a taken reteach branch on the durable state (pure). */
export function recordReteach(
  state: LessonShellState,
  entry: Omit<ReteachEntry, "passed">,
): LessonShellState {
  const entries = [...(state.reteach?.entries ?? []), { ...entry, passed: null }];
  return { ...state, reteach: { entries } };
}

/** Close a reteach entry with the re-check verdict (pure; no-op when the
 *  answered step is not a pending re-check). */
export function settleRecheck(
  state: LessonShellState,
  stepId: string,
  result: AnswerResult,
  practice?: "guided" | "independent" | null,
): LessonShellState {
  if (!state.reteach?.entries.some((e) => e.recheckStepId === stepId && e.passed === null)) return state;
  return {
    ...state,
    reteach: {
      entries: state.reteach.entries.map((e) =>
        e.recheckStepId === stepId && e.passed === null
          ? { ...e, passed: result === "correct", ...(practice === "guided" ? { practice: "guided" as const } : {}) }
          : e,
      ),
    },
  };
}

/** The lesson's first teach-stage step other than `exclude` (modality source). */
function findTeachStep(lesson: Lesson, excludeId: string): Step | null {
  return lesson.steps.find((s) => s.kind === "teach" && s.id !== excludeId) ?? null;
}

/**
 * Compose the reteach sequence for a failed check: re-model through another
 * modality → one guided rep → re-check the SAME objective. Authored content
 * only; returns null when the lesson carries no alternate material to reteach
 * with (rare: authored templates all carry hints/anotherWay).
 */
export function composeReteachSteps(input: {
  lesson: Lesson;
  failedStep: Step;
  diagnosis: CheckFailureDiagnosis;
  freshRecheck?: Step | null;
  /**
   * scored-lesson/v1: the candidate is a scored lesson's RESERVE form. The
   * completeness gate already held it to the whole lesson, the reteach
   * included, with the form's own disclosure rule (what states THIS key),
   * so the conservative matcher below is not asked again. That matcher
   * reads every number in the teaching material as a possible answer, which
   * refuses any numeric form beside a lesson that mentions the same digit.
   */
  freshRecheckVetted?: boolean;
  state?: LessonShellState;
}): Step[] | null {
  const { lesson, failedStep, diagnosis, freshRecheck, state } = input;
  const teachSource = findTeachStep(lesson, failedStep.id);
  const anotherWay = failedStep.anotherWay ?? teachSource?.anotherWay ?? null;
  const deepestHint = failedStep.hints.length > 0 ? failedStep.hints[failedStep.hints.length - 1] : null;

  // The re-model card: lead with the representation the learner has NOT
  // already burned through. modality_mismatch leads with anotherWay;
  // concept_gap / hint_dependent re-present the teach chunks.
  const reteachBody =
    diagnosis.type === "modality_mismatch"
      ? anotherWay ?? deepestHint ?? teachSource?.prompt ?? null
      : teachSource?.prompt ?? anotherWay ?? deepestHint;
  if (!reteachBody) return null;

  const reteachTeach: Step = {
    id: `${failedStep.id}~reteach-teach`,
    stage: "learn",
    kind: "teach",
    title: "Let's look at it another way",
    prompt: reteachBody,
    ...(teachSource?.chunks?.length ? { chunks: teachSource.chunks } : {}),
    ...(teachSource?.visual && diagnosis.type !== "hint_dependent" ? { visual: teachSource.visual } : {}),
    hints: [],
    brainWhy: "We're trying this a new way before you show it again.",
  };

  // One guided rep of the same question with support available, so the
  // learner practices the retaught representation before being reassessed.
  const guidedRep: Step | null = failedStep.choices?.length
    ? {
        id: `${failedStep.id}~reteach-guided`,
        stage: "guided",
        kind: "guided",
        prompt: `Let's try it together: ${failedStep.simplePrompt ?? failedStep.prompt}`,
        ...(failedStep.visual ? { visual: failedStep.visual } : {}),
        choices: failedStep.choices,
        ...(failedStep.reduced ? { reduced: failedStep.reduced } : {}),
        hints: failedStep.hints,
        ...(anotherWay ? { anotherWay } : {}),
        masteryDelta: 0, // practice rep — mastery evidence comes from the re-check
        brainWhy: "One together first — then you'll show it on your own.",
      }
    : null;

  // Reassess the SAME objective: use a fresh, unexposed, non-leaked item
  // when one is available (D-6), otherwise fall back to re-checking the
  // same root item (which stays marked exposed / guided).
  // The first hint is penalty-free — a fair second look, not a lowered bar.
  const canUseFreshRecheck =
    Boolean(freshRecheck) &&
    (!state || !isItemExposed(state, freshRecheck!.id)) &&
    !lesson.steps.some((s) => rootItemId(s.id) === rootItemId(freshRecheck!.id)) &&
    (input.freshRecheckVetted === true || !teachingShowsAnswer(lesson, scoredAnswersOfSteps(lesson, [freshRecheck!])));
  const recheckSource = canUseFreshRecheck ? freshRecheck! : failedStep;
  const recheck: Step = {
    ...recheckSource,
    id: `${rootItemId(recheckSource.id)}~recheck`,
    prompt: recheckSource.simplePrompt ?? recheckSource.prompt,
    noHintPenalty: true,
    isCheck: true,
    ...(failedStep.objectiveRole ? { objectiveRole: failedStep.objectiveRole } : {}),
    ...(failedStep.constructId ? { constructId: failedStep.constructId } : {}),
    brainWhy: "Same skill, fresh try — you've got a new way to see it now.",
  };

  return [reteachTeach, ...(guidedRep ? [guidedRep] : []), recheck];
}

/**
 * The authored misconception branch to insert after `step`, or null. Fires
 * once per skill per session (the same fade rule as the check branch), only
 * when the step was not answered correctly on the first try, and never when
 * the branch's steps are already in the remaining script (a replayed answer).
 */
export function misconceptionBranchFor(
  lesson: Lesson,
  state: LessonShellState,
  step: Step,
  result: AnswerResult,
): Step[] | null {
  const plan = step.misconceptionReteach;
  if (!plan?.steps.length || state.completedAt) return null;
  if (hasReteachFor(state, lesson.skillCode)) return null;
  const outcome = [...state.outcomes].reverse().find((o) => o.stepId === step.id);
  const firstTry = result === "correct" && (outcome?.attempts ?? 1) <= 1;
  if (firstTry || (result !== "correct" && result !== "support")) return null;
  const steps = plan.steps as Step[];
  if (lesson.steps.some((s) => steps.some((b) => b.id === s.id))) return null;
  return steps;
}

/**
 * Adaptive continuation v1: after two solve-together results, remaining
 * unanswered challenge practice items are removed so a struggling learner
 * lands on the check having practiced the core path. Deterministic; callers
 * log the removal as a difficulty_adjusted event. (Moved here from the two
 * runtime copies — one definition, both backends.)
 */
export function trimChallengeSteps(lesson: Lesson, state: LessonShellState): Step[] | null {
  const supports = state.outcomes.filter((o) => o.result === "support").length;
  if (supports < 2) return null;
  const remaining = lesson.steps.slice(state.stepIndex);
  const trimmed = remaining.filter((step) => !(step.stage === "practice" && isChallengeStep(step)));
  return trimmed.length < remaining.length ? trimmed : null;
}

/**
 * The single continuation decision both runtimes call after an advancing
 * answer: a failed check branches to ADAPT/RETEACH (recorded in the durable
 * ledger); otherwise repeated struggle trims challenge steps. Returns null
 * when the lesson proceeds as authored.
 *
 * `state` must be the POST-applyAnswer state (stepIndex already advanced).
 */
export function planContinuation(input: {
  lesson: Lesson;
  state: LessonShellState;
  step: Step;
  result: AnswerResult;
  freshRecheck?: Step | null;
  /** See `composeReteachSteps`: the candidate is a scored lesson's gated reserve form. */
  freshRecheckVetted?: boolean;
  now: Date;
}): ContinuationPlan | null {
  const { lesson, state, step, result, freshRecheck, now } = input;

  // teaching-program/v1 contingent reteach: a guided task with an authored
  // misconception branch that the learner did not get on the first try
  // (solve-together, or correct only after a miss). The branch is a
  // different representation then a FRESH item — never the same item again.
  const branch = misconceptionBranchFor(lesson, state, step, result);
  if (branch) {
    const remaining = lesson.steps.slice(state.stepIndex);
    const recheck = branch[branch.length - 1]!;
    return {
      kind: "reteach",
      steps: [...branch, ...remaining],
      diagnosis: {
        type: "misconception",
        evidence: `Missed ${step.id} on the first try (${step.misconceptionReteach!.misconceptionId}); retaught with a different model and a new item.`,
      },
      state: recordReteach(state, {
        stepId: step.id,
        skillCode: lesson.skillCode,
        diagnosis: "misconception",
        at: now.toISOString(),
        recheckStepId: recheck.id,
      }),
    };
  }

  // ADAPT/RETEACH: failed check (needed solve-together on an isCheck step),
  // not yet retaught for this skill, and not at the end of the lesson.
  if (
    step.isCheck &&
    result === "support" &&
    !state.completedAt &&
    !hasReteachFor(state, lesson.skillCode) &&
    // Never re-branch off a re-check: its ledger entry already carries the evidence.
    !step.id.endsWith("~recheck")
  ) {
    const diagnosis = diagnoseCheckFailure(state, step);
    const reteachSteps = composeReteachSteps({ lesson, failedStep: step, diagnosis, freshRecheck, freshRecheckVetted: input.freshRecheckVetted, state });
    if (reteachSteps) {
      const remaining = lesson.steps.slice(state.stepIndex);
      const recheckStep = reteachSteps[reteachSteps.length - 1]!;
      return {
        kind: "reteach",
        steps: [...reteachSteps, ...remaining],
        diagnosis,
        state: recordReteach(state, {
          stepId: step.id,
          skillCode: lesson.skillCode,
          diagnosis: diagnosis.type,
          at: now.toISOString(),
          recheckStepId: recheckStep.id,
        }),
      };
    }
  }

  const trimmed = trimChallengeSteps(lesson, state);
  if (trimmed) return { kind: "trim", steps: trimmed, diagnosis: null, state };
  return null;
}
