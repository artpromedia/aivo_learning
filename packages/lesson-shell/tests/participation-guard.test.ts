import { describe, expect, it } from "vitest";
import { applyAnswer, initShellState } from "../src/machine.js";
import { splitIndependentEvidence } from "../src/progress-evidence.js";
import { getTutorShell, TUTOR_SHELLS } from "../src/registry.js";
import { isGradedStep, scoreAnswer } from "../src/score.js";
import { ECHO_TEMPLATES } from "../src/templates/echo.js";
import { FORGE_TEMPLATES } from "../src/templates/forge.js";
import { HARMONY_TEMPLATES } from "../src/templates/harmony.js";
import { MUSE_TEMPLATES } from "../src/templates/muse.js";
import { VIGOR_TEMPLATES } from "../src/templates/vigor.js";
import { stepSchema, type LessonTemplate, type Step } from "../src/types.js";

const now = new Date("2026-01-01T00:00:00Z");
const checker = { kind: "language_acceptance", accept: ["blue"] } as const;

function attempt(template: LessonTemplate, step: Step, answer: { text?: string; transcript?: string; choiceIndex?: number }) {
  const { skillCode, tutorSlug } = template;
  expect(stepSchema.safeParse(step).success).toBe(true);
  const lesson = { ...template.lesson, steps: template.lesson.steps.map((item) => item.id === step.id ? step : item) };
  const shell = getTutorShell(tutorSlug)!;
  const stepIndex = lesson.steps.findIndex((item) => item.id === step.id);
  const state = { ...initShellState({ now, masteryStart: 50, mode: "lesson" }), stepIndex };
  const outcome = scoreAnswer({ step, shell, answer, priorAttempts: 0, hintsUsed: 0 });
  const event = { state, lesson, step, now, outcome, clientEventId: "event-1", response: answer, hintsUsedThisStep: 0, skillCode };
  const next = applyAnswer(event);
  const replay = applyAnswer({ ...event, state: next.state });
  expect(outcome).toMatchObject({ result: "accepted", advance: true, starsDelta: 0, masteryDelta: 0 });
  expect(outcome.subjectCheck).toBeUndefined();
  expect(next.nextStepIndex).toBe(stepIndex + 1);
  expect(next.state.masteryEst).toBe(50);
  expect(next.state.outcomes).toHaveLength(1);
  expect(splitIndependentEvidence(next.state.outcomes).graded).toHaveLength(0);
  expect(replay.duplicate).toBe(true);
  expect(replay.state).toEqual(next.state);
  return outcome;
}

describe("unscored participation on the lesson answer path", () => {
  for (const template of [ECHO_TEMPLATES[0]!, HARMONY_TEMPLATES[0]!, VIGOR_TEMPLATES[0]!, FORGE_TEMPLATES[0]!, MUSE_TEMPLATES[0]!]) {
    it(`${template.tutorSlug}: every check-in choice advances exactly once without mastery credit`, () => {
      const step = template.lesson.steps.find((item) => item.kind === "checkin")!;
      expect(step.choices?.length).toBeGreaterThan(0);
      for (const choiceIndex of step.choices!.keys()) attempt(template, step, { choiceIndex });
    });
  }

  it("Muse accepts all options on an authored choice with a structural key", () => {
    const template = MUSE_TEMPLATES[0]!;
    const step = template.lesson.steps.find((item) => item.kind === "mcq")!;
    expect(step.choices?.some((choice) => choice.correct)).toBe(true);
    for (const choiceIndex of step.choices!.keys()) attempt(template, step, { choiceIndex });
  });

  for (const response of [{ text: "blue" }, { text: "green" }, { transcript: "blue" }, { transcript: "green" }]) {
    it(`a check-in with a stored subject checker stays unscored for ${JSON.stringify(response)}`, () => {
      const template = HARMONY_TEMPLATES[0]!;
      const step = { ...template.lesson.steps.find((item) => item.kind === "checkin")!, subjectCheck: checker };
      attempt(template, step, response);
    });

    it(`a movement counter with a stored checker stays self-reported for ${JSON.stringify(response)}`, () => {
      const template = VIGOR_TEMPLATES.find((entry) => entry.lesson.steps.some((item) => item.kind === "move"))!;
      const step = { ...template.lesson.steps.find((item) => item.kind === "move")!, subjectCheck: checker };
      const out = attempt(template, step, response);
      expect(out.responseInterpretation).toMatchObject({ version: "movement-interpretation/v1", status: "unscored" });
    });

    it(`Muse ignores a stored subject checker for ${JSON.stringify(response)}`, () => {
      const template = MUSE_TEMPLATES[0]!;
      const step = { ...template.lesson.steps.find((item) => item.kind === "mcq")!, subjectCheck: checker };
      expect(isGradedStep(step, TUTOR_SHELLS.muse)).toBe(false);
      attempt(template, step, response);
    });
  }
});
