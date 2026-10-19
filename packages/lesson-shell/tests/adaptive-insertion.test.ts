/**
 * Adaptive insertion (A06 / R4 / J4 / J5): a repeated help request changes
 * the served lesson structurally and versioned, from authored material only,
 * returns to the same item, and an exposed answer is never independent again.
 */
import { describe, expect, it } from "vitest";
import { decideAdaptiveAction } from "@aivo/pedagogy";
import { initShellState } from "../src/machine.js";
import {
  adaptiveLedgerOf,
  applyAdaptation,
  composeAdaptation,
  isItemExposed,
  itemHistoryFor,
  rootItemId,
  stepAffordancesFor,
  type AdaptiveContext,
} from "../src/adaptive-insertion.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { Lesson, LessonShellState, Step } from "../src/types.js";

const T0 = new Date("2026-10-19T10:00:00.000Z");
const lesson: Lesson = NOVA_TEMPLATES[0]!.lesson;

function atStep(predicate: (s: Step) => boolean): { state: LessonShellState; step: Step } {
  const index = lesson.steps.findIndex(predicate);
  if (index < 0) throw new Error("no matching step in the template");
  const state = { ...initShellState({ now: T0, mode: "lesson", masteryStart: 50 }), stepIndex: index };
  return { state, step: lesson.steps[index]! };
}

function ctxFor(state: LessonShellState, step: Step, extra: Partial<AdaptiveContext> = {}): AdaptiveContext {
  return { lesson, state, step, canReadAloud: true, permittedResponseMethods: ["tap", "type", "voice"], ...extra };
}

describe("adaptive insertion", () => {
  it("J4: second 'another way' inserts a NEW representation before the item, bumps the plan version, and returns to it", () => {
    const { state, step } = atStep((s) => (s.choices ?? []).some((c) => c.correct) && Boolean(s.anotherWay));
    const ctx1 = ctxFor(state, step, { representations: { concreteExample: "Two pizzas cut differently…" } });
    const first = decideAdaptiveAction({ signal: "explain_another_way", step: stepAffordancesFor(ctx1), history: itemHistoryFor(state, step.id), prerequisiteAvailable: false });
    expect(first.action).toBe("alternate_explanation");
    const c1 = composeAdaptation(ctx1, first, { nextPlanVersion: 1 })!;
    expect(c1.insertedSteps).toEqual([]);
    expect(c1.supportText).toBe(step.anotherWay);
    const a1 = applyAdaptation({ lesson, state, step, decision: first, composed: c1, requestId: "r1", at: T0.toISOString() });
    expect(a1.structural).toBe(false);
    expect(a1.planVersion).toBe(0);

    const ctx2 = ctxFor(a1.state, step, { representations: { concreteExample: "Two pizzas cut differently…" } });
    const second = decideAdaptiveAction({ signal: "explain_another_way", step: stepAffordancesFor(ctx2), history: itemHistoryFor(a1.state, step.id), prerequisiteAvailable: false });
    expect(second.structural).toBe(true);
    expect(second.action).toBe("concrete_example");
    const c2 = composeAdaptation(ctx2, second, { nextPlanVersion: 1 })!;
    const a2 = applyAdaptation({ lesson: a1.lesson, state: a1.state, step, decision: second, composed: c2, requestId: "r2", at: T0.toISOString() });
    expect(a2.structural).toBe(true);
    expect(a2.planVersion).toBe(1);
    expect(a2.remaining![0]!.id).toBe(`${step.id}~a1-example`);
    expect(a2.remaining![1]!.id).toBe(step.id); // the item itself is next: never abandoned
    expect(a2.lesson.steps[state.stepIndex]!.id).toBe(`${step.id}~a1-example`);
    const ledger = adaptiveLedgerOf(a2.state);
    expect(ledger.items[step.id]!.representationsNotHelpful).toEqual(["alternate_explanation"]);
    expect(ledger.reteachesInSession).toBe(1);
  });

  it("only offers what exists: no concrete example → the policy never picks one", () => {
    const { state, step } = atStep((s) => (s.choices ?? []).some((c) => c.correct));
    const aff = stepAffordancesFor(ctxFor(state, step));
    expect(aff.hasConcreteExample).toBe(false);
    const d = decideAdaptiveAction({
      signal: "explain_again",
      step: aff,
      history: { ...itemHistoryFor(state, step.id), representationsTried: ["alternate_explanation"] },
      prerequisiteAvailable: false,
    });
    expect(d.action).not.toBe("concrete_example");
    expect(composeAdaptation(ctxFor(state, step), d, { nextPlanVersion: 1 })).not.toBeNull();
  });

  it("try-with-me on a check exposes the item: later passes are not independent", () => {
    const { state, step } = atStep((s) => s.isCheck === true && (s.choices ?? []).some((c) => c.correct));
    const ctx = ctxFor(state, step);
    const d = decideAdaptiveAction({ signal: "try_with_me", step: stepAffordancesFor(ctx), history: itemHistoryFor(state, step.id), prerequisiteAvailable: false });
    expect(d.exposesAnswer).toBe(true);
    const composed = composeAdaptation(ctx, d, { nextPlanVersion: 1 })!;
    expect(composed.insertedSteps[0]!.masteryDelta).toBe(0);
    const applied = applyAdaptation({ lesson, state, step, decision: d, composed, requestId: "r", at: T0.toISOString() });
    expect(isItemExposed(applied.state, step.id)).toBe(true);
    expect(isItemExposed(applied.state, `${step.id}~recheck`)).toBe(true);
    expect(itemHistoryFor(applied.state, step.id).answerExposed).toBe(true);
  });

  it("a prerequisite branch is bridge-labelled and its check never credits the target", () => {
    const { state, step } = atStep((s) => (s.choices ?? []).some((c) => c.correct));
    const check: Step = {
      id: "pre-1", stage: "practice", kind: "mcq", prompt: "A fence is a boundary. What does it do?",
      choices: [{ t: "Separates inside from outside", correct: true }, { t: "Makes plants grow" }], hints: [],
    };
    const ctx = ctxFor(state, step, { prerequisite: { skillId: "aivo.sci.boundary-idea", title: "A boundary separates inside from outside", chunks: ["A boundary is an edge."], check } });
    const decision = { ...decideAdaptiveAction({ signal: "explain_again", step: stepAffordancesFor(ctx), history: { ...itemHistoryFor(state, step.id), representationsTried: ["alternate_explanation", "concrete_example", "diagram_model", "smaller_chunks", "worked_example"] }, prerequisiteAvailable: true }) };
    expect(decision.action).toBe("targeted_prerequisite");
    const composed = composeAdaptation(ctx, decision, { nextPlanVersion: 3 })!;
    expect(composed.insertedSteps.map((s) => s.objectiveRole)).toEqual(["bridge", "bridge"]);
    expect(composed.insertedSteps[1]!.isCheck).toBe(true);
    expect(composed.insertedSteps[1]!.constructId).toBe("aivo.sci.boundary-idea");
    expect(composed.returnStepId).toBe(step.id);
  });

  it("a diagram on a check uses the check-safe description (no answer leak)", () => {
    const { state, step } = atStep((s) => s.isCheck === true && (s.choices ?? []).some((c) => c.correct));
    const ctx = ctxFor(state, step, {
      representations: {
        diagram: {
          title: "Model of a plant cell",
          labels: [{ label: "Cell wall", description: "support" }],
          accessibleDescription: "The thick outer layer is the CELL WALL.",
          checkSafeDescription: "A boxy cell with a thick outer layer.",
          modelDisclaimer: "This is a model.",
        },
      },
    });
    const d = decideAdaptiveAction({ signal: "show_me", step: stepAffordancesFor(ctx), history: itemHistoryFor(state, step.id), prerequisiteAvailable: false });
    expect(d.action).toBe("diagram_model");
    const card = composeAdaptation(ctx, d, { nextPlanVersion: 1 })!.insertedSteps[0]!;
    expect(JSON.stringify(card)).not.toMatch(/CELL WALL/);
  });

  it("derived ids map back to their root item", () => {
    expect(rootItemId("cl7~a2-diagram")).toBe("cl7");
    expect(rootItemId("cl7")).toBe("cl7");
  });
});
