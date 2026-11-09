/**
 * C03 fix-3 — the ONE independent-evidence rule every completion rollup
 * applies (learning-svc route + reconciler, web-local fold): a guided pass
 * (worked-example item) is excluded from the mastery fold on BOTH sides,
 * `correct` counts independent correct outcomes only, an all-guided session
 * makes no mastery claim, and the durable `masteryAfter` is the estimate
 * replayed over independent outcomes.
 */
import { describe, expect, it } from "vitest";
import { applyAnswer, initShellState, masteryScale } from "../src/machine.js";
import { independentMasteryEstimate, splitIndependentEvidence } from "../src/progress-evidence.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { StepOutcome } from "../src/types.js";

const lesson = NOVA_TEMPLATES[0].lesson;

function outcome(over: Partial<StepOutcome>): StepOutcome {
  return {
    stepId: "s",
    kind: "mcq",
    stage: "practice",
    result: "correct",
    attempts: 1,
    hintsUsed: 0,
    masteryDelta: 8,
    starsDelta: 1,
    response: {},
    isCheck: false,
    skillCode: lesson.skillCode,
    answeredAt: "2026-09-21T10:00:00Z",
    ...over,
  };
}

describe("splitIndependentEvidence", () => {
  it("excludes guided outcomes from both sides and counts independent correct/support only", () => {
    const split = splitIndependentEvidence([
      outcome({ stepId: "a", result: "correct" }),
      outcome({ stepId: "b", result: "correct", practice: "guided", practiceReason: "worked_example_narrated" }),
      outcome({ stepId: "c", result: "incorrect" }),
      outcome({ stepId: "d", result: "support" }),
      outcome({ stepId: "e", result: "accepted", kind: "speak" }), // ungraded
      outcome({ stepId: "f", result: "incorrect", practice: "guided", practiceReason: "worked_example_served" }),
    ]);
    expect(split.graded.map((o) => o.stepId)).toEqual(["a", "b", "c", "d", "f"]);
    expect(split.independent.map((o) => o.stepId)).toEqual(["a", "c", "d"]);
    expect(split.guided).toBe(2);
    expect(split.correct).toBe(1);
    expect(split.supports).toBe(1);
    expect(split.ratio).toBeCloseTo(1 / 3);
  });

  it("an all-guided (or ungraded) session makes no mastery claim: ratio null", () => {
    expect(splitIndependentEvidence([outcome({ result: "correct", practice: "guided" })]).ratio).toBeNull();
    expect(splitIndependentEvidence([outcome({ result: "accepted" })]).ratio).toBeNull();
    expect(splitIndependentEvidence([]).ratio).toBeNull();
  });
});

describe("independentMasteryEstimate", () => {
  it("replays the machine's fold without the guided passes; equals state.masteryEst when nothing was guided", () => {
    const graded = lesson.steps.filter((s) => (s.choices ?? []).some((c) => c.correct));
    let independent = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    let mixed = independent;
    graded.forEach((step, i) => {
      const at = new Date(Date.UTC(2026, 8, 21, 10, i + 1));
      const common = {
        lesson,
        step,
        clientEventId: `e-${step.id}`,
        now: at,
        outcome: { result: "correct" as const, masteryDelta: step.masteryDelta ?? 8, starsDelta: 1, advance: true },
        response: { choiceIndex: 0 },
        hintsUsedThisStep: 0,
        skillCode: lesson.skillCode,
      };
      independent = applyAnswer({ ...common, state: { ...independent, stepIndex: lesson.steps.indexOf(step) }, practice: null }).state;
      mixed = applyAnswer({
        ...common,
        state: { ...mixed, stepIndex: lesson.steps.indexOf(step) },
        practice: i === 0 ? { mode: "guided", reason: "worked_example_narrated" } : null,
      }).state;
    });
    // No guided work: the durable progress estimate IS the live estimate.
    expect(independentMasteryEstimate(lesson, independent)).toBe(independent.masteryEst);
    // One guided pass: the live estimate credited it (the verdict did), the
    // durable progress evidence does not.
    expect(mixed.masteryEst).toBe(independent.masteryEst);
    expect(independentMasteryEstimate(lesson, mixed)).toBeLessThan(mixed.masteryEst);
    // Exactly the machine's own fold (same per-step clamp/rounding) over the
    // independent outcomes alone: a session that never answered the guided
    // step lands on the same estimate.
    let withoutGuided = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    graded.slice(1).forEach((step, i) => {
      withoutGuided = applyAnswer({
        state: { ...withoutGuided, stepIndex: lesson.steps.indexOf(step) },
        lesson,
        step,
        clientEventId: `w-${step.id}`,
        now: new Date(Date.UTC(2026, 8, 21, 10, i + 1)),
        outcome: { result: "correct", masteryDelta: step.masteryDelta ?? 8, starsDelta: 1, advance: true },
        response: { choiceIndex: 0 },
        hintsUsedThisStep: 0,
        skillCode: lesson.skillCode,
        practice: null,
      }).state;
    });
    expect(independentMasteryEstimate(lesson, mixed)).toBe(withoutGuided.masteryEst);
    expect(masteryScale(lesson)).toBeGreaterThan(0);
  });
});
