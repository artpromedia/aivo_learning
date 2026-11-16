import { describe, expect, it } from "vitest";
import { applyAnswer, initShellState } from "../src/machine.js";
import {
  composeReteachSteps,
  diagnoseCheckFailure,
  hasReteachFor,
  planContinuation,
  recordReteach,
  settleRecheck,
  trimChallengeSteps,
} from "../src/reteach.js";
import { buildSessionSummary } from "../src/summary.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { standardRenderProfile } from "../src/adaptation.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { Lesson, LessonShellState, Step, StepOutcome } from "../src/types.js";

const lesson = NOVA_TEMPLATES[0].lesson;
const T0 = new Date("2026-07-01T10:00:00.000Z");

function freshState(): LessonShellState {
  return initShellState({ now: T0, mode: "lesson", masteryStart: 50 });
}

/** The lesson's first check step and its index. */
function firstCheck(l: Lesson): { step: Step; index: number } {
  const index = l.steps.findIndex((s) => s.isCheck && (s.choices?.length ?? 0) > 0);
  if (index < 0) throw new Error("template has no choice-bearing check step");
  return { step: l.steps[index], index };
}

function outcomeFor(step: Step, result: StepOutcome["result"], over: Partial<StepOutcome> = {}): StepOutcome {
  return {
    stepId: step.id,
    kind: step.kind,
    stage: step.stage,
    result,
    attempts: 1,
    hintsUsed: 0,
    masteryDelta: 0,
    starsDelta: 0,
    response: {},
    isCheck: Boolean(step.isCheck),
    skillCode: lesson.skillCode,
    answeredAt: T0.toISOString(),
    ...over,
  };
}

/** State positioned just past the failed check (post-applyAnswer). */
function stateAfterFailedCheck(check: { step: Step; index: number }, priorOutcomes: StepOutcome[] = []): LessonShellState {
  return {
    ...freshState(),
    stepIndex: check.index + 1,
    outcomes: [...priorOutcomes, outcomeFor(check.step, "support")],
  };
}

describe("diagnoseCheckFailure", () => {
  const { step } = firstCheck(lesson);

  it("flags a concept gap when earlier steps also needed solve-together", () => {
    const earlier = lesson.steps.filter((s) => s.id !== step.id).slice(0, 2);
    const state = {
      ...freshState(),
      outcomes: [...earlier.map((s) => outcomeFor(s, "support")), outcomeFor(step, "support")],
    };
    expect(diagnoseCheckFailure(state, step).type).toBe("concept_gap");
  });

  it("flags hint dependence when the ladder carried the learner", () => {
    const state = { ...freshState(), hintsUsed: 3, outcomes: [outcomeFor(step, "support")] };
    expect(diagnoseCheckFailure(state, step).type).toBe("hint_dependent");
  });

  it("defaults to a modality mismatch for an isolated miss", () => {
    const state = { ...freshState(), outcomes: [outcomeFor(step, "support")] };
    expect(diagnoseCheckFailure(state, step).type).toBe("modality_mismatch");
  });
});

describe("composeReteachSteps", () => {
  const { step } = firstCheck(lesson);

  it("builds reteach → guided rep → re-check of the SAME objective from authored content only", () => {
    const steps = composeReteachSteps({
      lesson,
      failedStep: step,
      diagnosis: { type: "modality_mismatch", evidence: "" },
    });
    expect(steps).not.toBeNull();
    const [teach, guided, recheck] = steps!;
    expect(teach.kind).toBe("teach");
    expect(teach.id).toBe(`${step.id}~reteach-teach`);
    // Guided rep re-presents the same question with support and no mastery credit.
    expect(guided.kind).toBe("guided");
    expect(guided.choices).toEqual(step.choices);
    expect(guided.masteryDelta).toBe(0);
    // The re-check keeps the objective: same choices, same mastery weight, still a check.
    expect(recheck.id).toBe(`${step.id}~recheck`);
    expect(recheck.isCheck).toBe(true);
    expect(recheck.choices).toEqual(step.choices);
    expect(recheck.masteryDelta).toBe(step.masteryDelta);
    expect(recheck.noHintPenalty).toBe(true);
  });
});

describe("planContinuation — ADAPT/RETEACH branch", () => {
  const check = firstCheck(lesson);

  it("branches to reteach when a check resolves as support", () => {
    const state = stateAfterFailedCheck(check);
    const plan = planContinuation({ lesson, state, step: check.step, result: "support", now: T0 });
    expect(plan?.kind).toBe("reteach");
    expect(plan!.steps[0].id).toBe(`${check.step.id}~reteach-teach`);
    // The remainder of the lesson is preserved after the branch.
    const tailIds = plan!.steps.slice(-1 * (lesson.steps.length - state.stepIndex)).map((s) => s.id);
    expect(tailIds).toEqual(lesson.steps.slice(state.stepIndex).map((s) => s.id));
    // The branch is recorded on the durable state (open until the re-check lands).
    expect(plan!.state.reteach?.entries).toHaveLength(1);
    expect(plan!.state.reteach!.entries[0]).toMatchObject({
      stepId: check.step.id,
      skillCode: lesson.skillCode,
      recheckStepId: `${check.step.id}~recheck`,
      passed: null,
    });
  });

  it("does not branch on a passed check", () => {
    const state = { ...freshState(), stepIndex: check.index + 1, outcomes: [outcomeFor(check.step, "correct")] };
    const plan = planContinuation({ lesson, state, step: check.step, result: "correct", now: T0 });
    expect(plan?.kind ?? null).not.toBe("reteach");
  });

  it("fades: reteaches a skill at most once per session", () => {
    const once = recordReteach(stateAfterFailedCheck(check), {
      stepId: check.step.id,
      skillCode: lesson.skillCode,
      diagnosis: "modality_mismatch",
      at: T0.toISOString(),
      recheckStepId: `${check.step.id}~recheck`,
    });
    expect(hasReteachFor(once, lesson.skillCode)).toBe(true);
    const plan = planContinuation({ lesson, state: once, step: check.step, result: "support", now: T0 });
    expect(plan?.kind ?? null).not.toBe("reteach");
  });

  it("never re-branches off a failed re-check", () => {
    const recheckStep: Step = { ...check.step, id: `${check.step.id}~recheck` };
    const state = stateAfterFailedCheck({ step: recheckStep, index: check.index });
    const plan = planContinuation({ lesson, state, step: recheckStep, result: "support", now: T0 });
    expect(plan?.kind ?? null).not.toBe("reteach");
  });
});

describe("re-check settlement (machine integration)", () => {
  const check = firstCheck(lesson);

  it("closes the ledger entry with the independent-pass verdict", () => {
    const open = recordReteach(freshState(), {
      stepId: check.step.id,
      skillCode: lesson.skillCode,
      diagnosis: "hint_dependent",
      at: T0.toISOString(),
      recheckStepId: `${check.step.id}~recheck`,
    });
    const passed = settleRecheck(open, `${check.step.id}~recheck`, "correct");
    expect(passed.reteach!.entries[0].passed).toBe(true);
    const failed = settleRecheck(open, `${check.step.id}~recheck`, "support");
    expect(failed.reteach!.entries[0].passed).toBe(false);
    // Unrelated steps leave the ledger untouched.
    expect(settleRecheck(open, "some-other-step", "correct")).toBe(open);
  });

  it("applyAnswer settles a pending re-check on advance", () => {
    // Lesson whose current step IS the re-check.
    const recheckStep: Step = { ...check.step, id: `${check.step.id}~recheck`, noHintPenalty: true };
    const patched: Lesson = {
      ...lesson,
      steps: [...lesson.steps.slice(0, check.index + 1), recheckStep, ...lesson.steps.slice(check.index + 1)],
    };
    const open = {
      ...recordReteach(freshState(), {
        stepId: check.step.id,
        skillCode: lesson.skillCode,
        diagnosis: "concept_gap",
        at: T0.toISOString(),
        recheckStepId: recheckStep.id,
      }),
      stepIndex: check.index + 1,
    };
    const res = applyAnswer({
      state: open,
      lesson: patched,
      step: recheckStep,
      clientEventId: "e-recheck",
      now: T0,
      outcome: { result: "correct", masteryDelta: 8, starsDelta: 1, advance: true },
      response: { choiceIndex: 0 },
      hintsUsedThisStep: 0,
      skillCode: patched.skillCode,
    });
    expect(res.state.reteach!.entries[0].passed).toBe(true);
  });
});

describe("summary evidence", () => {
  const check = firstCheck(lesson);

  it("tells adults the check was retaught and how the reassessment landed", () => {
    const state = settleRecheck(
      recordReteach(freshState(), {
        stepId: check.step.id,
        skillCode: lesson.skillCode,
        diagnosis: "modality_mismatch",
        at: T0.toISOString(),
        recheckStepId: `${check.step.id}~recheck`,
      }),
      `${check.step.id}~recheck`,
      "correct",
    );
    const summary = buildSessionSummary({
      learnerId: "l1",
      learnerName: "Sam",
      shell: TUTOR_SHELLS.nova,
      lesson,
      state,
      renderProfile: standardRenderProfile(),
      now: T0,
      completed: true,
    });
    expect(summary.flagsUsed).toContain(
      "Missed a check, was retaught another way, then passed it independently",
    );
  });
});

describe("challenge trim (unchanged behaviour, canonical home)", () => {
  it("still trims challenge practice steps after two solve-togethers", () => {
    const supports = lesson.steps.slice(0, 2).map((s) => outcomeFor(s, "support"));
    const state = { ...freshState(), stepIndex: 2, outcomes: supports };
    const trimmed = trimChallengeSteps(lesson, state);
    const hadChallenges = lesson.steps
      .slice(2)
      .some((s) => s.stage === "practice" && (s.difficultyTier === "challenge" || (s.brainWhy ?? "").toLowerCase().includes("challenge")));
    if (hadChallenges) {
      expect(trimmed).not.toBeNull();
      expect(trimmed!.length).toBeLessThan(lesson.steps.length - 2);
    } else {
      expect(trimmed).toBeNull();
    }
  });
});

describe("D-6 & D-8 — fresh re-check and independent check isolation", () => {
  const check = firstCheck(lesson);

  it("uses an eligible freshRecheck item with its own root id when supplied (D-6)", () => {
    const fresh: Step = {
      ...check.step,
      id: "fresh-alt-1",
      prompt: "Brand new puzzle that checks the exact same objective",
      simplePrompt: "New puzzle: pick the right answer",
      choices: [{ t: "Forty-two", correct: true }, { t: "Fourteen" }, { t: "Twenty-four" }],
    };
    const state = stateAfterFailedCheck(check);
    const plan = planContinuation({ lesson, state, step: check.step, result: "support", freshRecheck: fresh, now: T0 });
    expect(plan?.kind).toBe("reteach");
    const recheck = plan!.steps[2];
    expect(recheck.id).toBe("fresh-alt-1~recheck");
    expect(recheck.choices).toEqual(fresh.choices);
    expect(plan!.state.reteach!.entries[0].recheckStepId).toBe("fresh-alt-1~recheck");
  });

  it("falls back to the same-item guided re-check when freshRecheck is already present or exposed (D-6)", () => {
    const state = stateAfterFailedCheck(check);
    const alreadyInLesson = lesson.steps.find((s) => s.id !== check.step.id && (s.choices?.length ?? 0) > 0)!;
    const plan = planContinuation({ lesson, state, step: check.step, result: "support", freshRecheck: alreadyInLesson, now: T0 });
    expect(plan!.steps[2].id).toBe(`${check.step.id}~recheck`);
    expect(plan!.state.reteach!.entries[0].recheckStepId).toBe(`${check.step.id}~recheck`);
  });

  it("gives an adaptive independent_check fresh item its own root so prior exposure on the failed item does not stick (D-8)", async () => {
    const { composeAdaptation, isItemExposed, markItemExposed } = await import("../src/adaptive-insertion.js");
    const exposedState = markItemExposed(freshState(), check.step.id);
    expect(isItemExposed(exposedState, check.step.id)).toBe(true);
    expect(isItemExposed(exposedState, `${check.step.id}~recheck`)).toBe(true);
    const fresh: Step = {
      ...check.step,
      id: "cl-fresh-1",
      prompt: "Fresh independent item with distinct root",
      choices: [{ t: "Correct fresh", correct: true }, { t: "Other" }],
    };
    const adapted = composeAdaptation(
      { lesson, state: exposedState, step: check.step, freshCheck: fresh, canReadAloud: true },
      { action: "independent_check", disposition: "apply", reasonCodes: ["item-answer-exposed"], exposesAnswer: false, strategyKey: null, detail: "" },
      { nextPlanVersion: 1 },
    );
    expect(adapted).not.toBeNull();
    expect(adapted!.insertedSteps[0].id).toBe("cl-fresh-1~a1-fresh-check");
    expect(isItemExposed(exposedState, adapted!.insertedSteps[0].id)).toBe(false);
  });
});
