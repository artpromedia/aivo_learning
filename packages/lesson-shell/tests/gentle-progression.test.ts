import { describe, expect, it } from "vitest";
import { applyAnswer, initShellState } from "../src/machine.js";
import { splitIndependentEvidence } from "../src/progress-evidence.js";
import { getTutorShell } from "../src/registry.js";
import { gentleAttemptValidity, scoreAnswer, type RawAnswer } from "../src/score.js";
import { getTemplatesForTutor } from "../src/templates/index.js";
import type { LessonTemplate, Step } from "../src/types.js";

const now = new Date("2026-01-01T00:00:00Z");
const tutors = ["echo", "harmony", "vigor", "forge"] as const;
const templates = tutors.flatMap((slug) => getTemplatesForTutor(slug));
const forge = templates.find((t) => t.lesson.steps.some((step) => step.scene?.answer.kind === "placement"))!;
const placement = forge.lesson.steps.find((step) => step.scene?.answer.kind === "placement")!;

function tryAnswer(t: LessonTemplate, step: Step, answer: RawAnswer, priorAttempts = 0) {
  const shell = getTutorShell(t.tutorSlug)!;
  const outcome = scoreAnswer({ shell, step, answer, priorAttempts, hintsUsed: 0 });
  const stepIndex = t.lesson.steps.findIndex((s) => s.id === step.id);
  const state = { ...initShellState({ mode: "lesson", masteryStart: 50, now }), stepIndex, attempts: priorAttempts };
  const input = { state, lesson: t.lesson, step, outcome, now, response: answer, clientEventId: "one", hintsUsedThisStep: 0, skillCode: t.skillCode };
  const next = applyAnswer(input);
  return { outcome, state, next, replay: () => applyAnswer({ ...input, state: next.state }) };
}

function tried(t: LessonTemplate, step: Step, answer: RawAnswer, priorAttempts = 0) {
  const { outcome, state, next, replay } = tryAnswer(t, step, answer, priorAttempts);
  expect(outcome).toMatchObject({
    result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null,
    responseInterpretation: { status: "unscored", reason: "tried" },
  });
  expect(outcome.feedback).toBe("Thanks for trying.");
  expect(gentleAttemptValidity(outcome.responseInterpretation)).toEqual({ validity: "unscored", reasonCode: "tried", countsTowardMastery: false });
  expect(next.nextStepIndex).toBe(next.completedLesson ? null : state.stepIndex + 1);
  expect(next.state).toMatchObject({ phase: "idle", masteryEst: 50, stars: 0, hintsUsed: 0 });
  expect(next.state.outcomes).toHaveLength(1);
  expect(next.state.outcomes[0]?.responseInterpretation).toEqual(outcome.responseInterpretation);
  expect(splitIndependentEvidence(next.state.outcomes).graded).toHaveLength(0);
  expect(replay()).toMatchObject({ duplicate: true, state: next.state });
}

describe("gentle progression across the registered tutor rotations", () => {
  for (const t of templates) {
    it(`${t.id} checks every offered choice against the server key`, () => {
      const keyed = t.lesson.steps.filter((step) => step.choices?.some((c) => c.correct));
      expect(keyed.length).toBeGreaterThan(0);
      for (const step of keyed) {
        for (const [choiceIndex, choice] of step.choices!.entries()) {
          if (choice.correct) {
            const { outcome } = tryAnswer(t, step, { choiceIndex });
            expect(outcome).toMatchObject({ result: "correct", advance: true, starsDelta: 1 });
            expect(outcome.masteryDelta).toBeGreaterThan(0);
            expect(gentleAttemptValidity(outcome.responseInterpretation)).toEqual({});
          } else {
            tried(t, step, { choiceIndex });
            tried(t, step, { choiceIndex }, 1);
          }
        }
      }
    });
  }

  it("checks complete orders and the Forge board without crediting misses", () => {
    for (const t of templates) {
      for (const step of t.lesson.steps.filter((s) => s.kind === "order")) {
        const order = [...step.answer!];
        expect(tryAnswer(t, step, { order }).outcome.result).toBe("correct");
        tried(t, step, { order: [...order].reverse() });
        for (const invalid of [[], order.slice(1), order.map(() => order[0]!)]) {
          expect(tryAnswer(t, step, { order: invalid }, 1).outcome.advance).toBe(false);
        }
      }
    }
    const places = placement.scene!.sources!.map((s) => s.category === "x" ? -1 : 0);
    expect(tryAnswer(forge, placement, { sceneResponse: { placements: places } }).outcome.result).toBe("correct");
    tried(forge, placement, { sceneResponse: { placements: places.map((_, i) => i === places.indexOf(-1) ? 0 : -1) } });
    for (const invalid of [[], [-1, -1, -1], [9, -1, -1]]) {
      expect(tryAnswer(forge, placement, { sceneResponse: { placements: invalid } }, 1).outcome.advance).toBe(false);
    }
  });

  it("missing and forged choices cannot progress, earn support credit or consume a hint", () => {
    const t = templates[0]!;
    const step = t.lesson.steps.find((s) => s.choices?.some((c) => c.correct))!;
    for (const answer of [{}, { choiceIndex: -1 }, { choiceIndex: 0.5 }, { choiceIndex: step.choices!.length }]) {
      const { outcome, next, state } = tryAnswer(t, step, answer, 1);
      expect(outcome).toMatchObject({ advance: false, starsDelta: 0, masteryDelta: 0, responseInterpretation: { status: "needs_clarification" } });
      expect(next.state.outcomes).toEqual([]);
      expect(next.state).toMatchObject({ stepIndex: state.stepIndex, phase: "idle", hintsUsed: 0 });
    }
  });

  it("keeps the registered checker authoritative without showing a corrective prompt on a gentle miss", () => {
    const t = templates[0]!;
    const step = { ...t.lesson.steps.find((s) => s.kind === "mcq")!, subjectCheck: { kind: "language_acceptance" as const, accept: ["blue"] } };
    tried(t, step, { text: "green" });
    expect(tryAnswer(t, step, { text: "blue" }).outcome.result).toBe("correct");
  });
});
