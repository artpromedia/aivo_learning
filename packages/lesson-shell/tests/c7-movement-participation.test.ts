/**
 * C7 — PE participation is separate from demonstrated motor skill.
 *
 * A `move` step submits only the learner's own tap count. Nobody observed the
 * movement and a client can send any number, so the scorer records it as
 * participation: accepted, always advancing, zero mastery, zero stars — for a
 * full count, a partial count, no count, an inflated count, in every scoring
 * mode and for every stored lesson shape. Correct knowledge responses keep
 * their credit. A valid miss in a gentle shell advances as a try, without
 * mastery, stars or a negative prompt.
 *
 * The route-level regression (the real answer handler on the grade 3–5
 * marching template) is
 * services/learning-svc/tests/c7-pe-movement-participation.integration.test.ts.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack/scenes";
import { correctAnswerFor } from "../src/answer-key.js";
import { compileHomeworkProgramTemplate } from "../src/homework-program.js";
import { applyAnswer, initShellState, masteryScale } from "../src/machine.js";
import { independentMasteryEstimate, isMovementParticipationOutcome, splitIndependentEvidence } from "../src/progress-evidence.js";
import { getTutorShell, HOMEWORK_SHELL } from "../src/registry.js";
import { sceneToStep } from "../src/scene-steps.js";
import {
  ENCOURAGE,
  isGradedStep,
  isMovementParticipationStep,
  MOVEMENT_PARTICIPATION_REASON,
  scoreAnswer,
  type RawAnswer,
} from "../src/score.js";
import { VIGOR_TEMPLATES } from "../src/templates/vigor.js";
import { stepSchema, type Step, type StepOutcome } from "../src/types.js";

const MARCH = VIGOR_TEMPLATES.find((t) => t.id === "vigor.march-at-your-pace.v1")!;
const VIGOR = getTutorShell("vigor")!;
const stepOf = (id: string): Step => MARCH.lesson.steps.find((s) => s.id === id)!;
const score = (step: Step, answer: RawAnswer, shell: { scoringMode: "graded" | "gentle" | "unscored_reflective" } = VIGOR, over: { priorAttempts?: number; hintsUsed?: number } = {}) =>
  scoreAnswer({ step, shell, answer, priorAttempts: over.priorAttempts ?? 0, hintsUsed: over.hintsUsed ?? 0 });

const SHELLS = [
  { name: "gentle (Vigor)", shell: VIGOR },
  { name: "graded (homework desk)", shell: HOMEWORK_SHELL },
  { name: "unscored reflective", shell: { scoringMode: "unscored_reflective" as const } },
];

describe("C7: the grade 3–5 marching template's movement rounds", () => {
  it("is the authored shape the audit pinned: two move rounds, each authored with masteryDelta 10", () => {
    expect(MARCH.gradeBand).toBe("3-5");
    const moves = MARCH.lesson.steps.filter((s) => s.kind === "move");
    expect(moves.map((s) => [s.id, s.moves, s.masteryDelta])).toEqual([["vm5", 6, 10], ["vm7", 5, 10]]);
    for (const step of moves) expect(isMovementParticipationStep(step)).toBe(true);
  });

  for (const { name, shell } of SHELLS) {
    it(`${name}: a full count, a partial count, zero, an inflated count and no count all earn zero mastery and zero stars, and all advance`, () => {
      for (const step of MARCH.lesson.steps.filter((s) => s.kind === "move")) {
        const submissions: Array<[string, RawAnswer]> = [
          ["full count", { count: step.moves! }],
          ["the server's own key", correctAnswerFor(step)],
          ["partial count", { count: 2 }],
          ["zero", { count: 0 }],
          ["inflated count", { count: 9999 }],
          ["acknowledged only", { acknowledged: true }],
          ["empty response", {}],
        ];
        for (const [label, answer] of submissions) {
          const out = score(step, answer, shell);
          expect(out, `${step.id} · ${label}`).toMatchObject({
            result: "accepted",
            masteryDelta: 0,
            starsDelta: 0,
            advance: true,
            revealHint: null,
            revealAnotherWay: null,
            scoringVersion: "response-validity/v1",
            responseInterpretation: {
              version: "movement-interpretation/v1",
              status: "unscored",
              reason: "participation_only",
            },
          });
          expect(out.creditBasis, `${step.id} · ${label}`).toBeUndefined();
        }
      }
    });
  }

  it("no retry, hint or exposure history changes the participation record", () => {
    const step = stepOf("vm5");
    for (const over of [{ priorAttempts: 3 }, { hintsUsed: 2 }, { priorAttempts: 1, hintsUsed: 1 }]) {
      expect(score(step, { count: 1 }, VIGOR, over)).toMatchObject({ result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true });
    }
    expect(
      scoreAnswer({ step, shell: VIGOR, answer: { count: 6 }, priorAttempts: 0, hintsUsed: 0, answerExposed: true }),
    ).toMatchObject({ result: "accepted", masteryDelta: 0, starsDelta: 0 });
  });

  it("names how the movement was reported, and never as observed", () => {
    const step = stepOf("vm5");
    const capture = (answer: RawAnswer) => (score(step, answer).responseInterpretation as { capture: string }).capture;
    expect(capture({ count: 6 })).toBe("self_reported_count");
    expect(capture({ count: 0 })).toBe("self_reported_count");
    expect(capture({ acknowledged: true })).toBe("attestation");
    expect(capture({})).toBe("none");
    expect(MOVEMENT_PARTICIPATION_REASON).toBe("movement_self_report");
  });

  it("keeps the encouraging feedback, and says a round is done only when the tally reached it", () => {
    for (const step of MARCH.lesson.steps.filter((s) => s.kind === "move")) {
      expect(score(step, { count: step.moves! }).feedback).toBe(step.feedbackRight);
      for (const answer of [{ count: 1 }, { count: 0 }, { acknowledged: true }, {}] as RawAnswer[]) {
        const feedback = score(step, answer).feedback;
        expect(ENCOURAGE as readonly string[]).toContain(feedback);
        expect(feedback).not.toBe(step.feedbackRight);
        expect(feedback.toLowerCase()).not.toMatch(/wrong|incorrect|fail|try again/);
      }
    }
  });

  it("is not a graded step in any scoring mode", () => {
    for (const { shell } of SHELLS) expect(isGradedStep(stepOf("vm5"), shell)).toBe(false);
    expect(isGradedStep(stepOf("vm8"), VIGOR)).toBe(true);
  });
});

describe("C7: the knowledge and decision questions of the same lesson still score", () => {
  it("Vigor scores the correct choice and records a valid miss as tried, including on a resumed retry", () => {
    for (const [id, delta] of [["vm4", 10], ["vm8", 14], ["vm10", 6]] as const) {
      const step = stepOf(id);
      expect(score(step, correctAnswerFor(step)), id).toMatchObject({ result: "correct", masteryDelta: delta, starsDelta: 1, advance: true });
      const wrongIndex = step.choices!.findIndex((c) => !c.correct);
      expect(wrongIndex).toBeGreaterThanOrEqual(0);
      for (const priorAttempts of [0, 1]) {
        expect(score(step, { choiceIndex: wrongIndex }, VIGOR, { priorAttempts, hintsUsed: priorAttempts }), id).toEqual({
          result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0,
          revealHint: null, revealAnotherWay: null, feedback: "Thanks for trying.",
          scoringVersion: "response-validity/v1",
          responseInterpretation: { version: "gentle-attempt/v1", status: "unscored", reason: "tried" },
        });
      }
    }
  });

  it("a whole lesson answered with full counts earns exactly what its knowledge questions earn", () => {
    const lesson = MARCH.lesson;
    const run = (answerFor: (step: Step) => RawAnswer) => {
      let state = initShellState({ now: new Date("2026-11-23T10:00:00Z"), mode: "lesson", masteryStart: 50 });
      lesson.steps.forEach((step, i) => {
        const answer = answerFor(step);
        const outcome = score(step, answer);
        state = applyAnswer({
          state, lesson, step, clientEventId: `e-${step.id}`, now: new Date(Date.UTC(2026, 10, 23, 10, i + 1)),
          outcome, response: answer, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
        }).state;
      });
      return state;
    };
    const fullCounts = run((step) => correctAnswerFor(step));
    const noMovement = run((step) => (step.kind === "move" ? { acknowledged: true } : correctAnswerFor(step)));
    // Three stars: the form check, the show-what-you-know check, the exit ticket.
    expect(fullCounts.stars).toBe(3);
    expect(noMovement.stars).toBe(3);
    expect(fullCounts.masteryEst).toBe(noMovement.masteryEst);
    expect(fullCounts.completedAt).not.toBeNull();
    expect(noMovement.completedAt).not.toBeNull();
    const moved = fullCounts.outcomes.filter((o) => o.kind === "move");
    expect(moved).toHaveLength(2);
    for (const o of moved) expect(o).toMatchObject({ result: "accepted", masteryDelta: 0, starsDelta: 0 });
    // The movement rounds are not graded evidence, independent or otherwise.
    const evidence = splitIndependentEvidence(fullCounts.outcomes);
    expect(evidence.graded.map((o) => o.stepId)).toEqual(["vm4", "vm8", "vm10"]);
    expect(evidence.independent.some((o) => o.kind === "move")).toBe(false);
    expect(independentMasteryEstimate(lesson, fullCounts)).toBe(fullCounts.masteryEst);
  });
});

describe("C7: every stored lesson shape of a movement counter", () => {
  it("a generated scene step (5 frog jumps) is participation however the count arrives", () => {
    const jumps = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.sceneId === "vigor-5-frog-jumps")!);
    expect(jumps.kind).toBe("move");
    const submissions: RawAnswer[] = [
      { count: 5 },
      { count: 2 },
      { sceneResponse: { value: 5 } },
      { sceneResponse: { value: 1 } },
      // An unreadable tally never holds the learner on a movement step.
      { sceneResponse: { value: "3cats" } },
      { sceneResponse: {} },
      { acknowledged: true },
    ];
    for (const answer of submissions) {
      for (const { shell } of SHELLS) {
        const out = score(jumps, answer, shell);
        expect(out, JSON.stringify(answer)).toMatchObject({ result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true });
        expect(out.responseInterpretation, JSON.stringify(answer)).toMatchObject({ version: "movement-interpretation/v1", status: "unscored" });
      }
    }
  });

  it("an older stored step — no target, no delta, or a large delta — is participation", () => {
    const base = { id: "old-move", stage: "practice", kind: "move", prompt: "Do your stretches — tap after each one.", hints: [] };
    const shapes: Step[] = [
      stepSchema.parse(base),
      stepSchema.parse({ ...base, moves: 3 }),
      stepSchema.parse({ ...base, moves: 3, masteryDelta: 25, isCheck: true }),
      stepSchema.parse({ ...base, moves: 20, masteryDelta: 12, noHintPenalty: true, hints: ["Rest is training too."], anotherWay: "Try it seated." }),
    ];
    for (const step of shapes) {
      for (const answer of [{ count: step.moves ?? 1 }, { count: 0 }, {}] as RawAnswer[]) {
        for (const { shell } of SHELLS) {
          expect(score(step, answer, shell)).toMatchObject({
            result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true, revealHint: null, revealAnotherWay: null,
          });
        }
      }
    }
  });

  it("the PE homework attempt step never turns a short count into a miss on the graded homework desk", () => {
    const homework = compileHomeworkProgramTemplate({
      tutorSlug: "vigor",
      domainKey: "PHYSICAL_EDUCATION",
      taskText: "Do your wall push-ups and log how your arms feel.",
    });
    const attempt = homework.lesson.steps.find((s) => s.id === "hw-attempt")!;
    expect(attempt.kind).toBe("move");
    for (const answer of [{ count: attempt.moves! }, { count: 1 }, { count: 0 }, { acknowledged: true }] as RawAnswer[]) {
      expect(score(attempt, answer, HOMEWORK_SHELL), JSON.stringify(answer)).toMatchObject({
        result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true, revealHint: null,
      });
    }
  });

  it("a movement delta a session recorded before this rule never reaches the durable estimate", () => {
    const lesson = MARCH.lesson;
    const outcome = (over: Partial<StepOutcome>): StepOutcome => ({
      stepId: "s", kind: "mcq", stage: "practice", result: "correct", attempts: 1, hintsUsed: 0,
      masteryDelta: 0, starsDelta: 0, response: {}, isCheck: false, skillCode: lesson.skillCode,
      answeredAt: "2026-11-01T10:00:00Z", ...over,
    });
    const knowledge = [
      outcome({ stepId: "vm4", kind: "guided", stage: "guided", masteryDelta: 10, starsDelta: 1 }),
      outcome({ stepId: "vm8", kind: "mcq", stage: "show", masteryDelta: 14, starsDelta: 1, isCheck: true }),
    ];
    // The stored outcome shape the scorer wrote before: accepted, half-weight, a star.
    const legacyMove = outcome({ stepId: "vm5", kind: "move", result: "accepted", masteryDelta: 5, starsDelta: 1, response: { count: 6 } });
    expect(isMovementParticipationOutcome(legacyMove)).toBe(true);
    expect(isMovementParticipationOutcome(knowledge[0]!)).toBe(false);
    const withLegacy = { masteryStart: 50, outcomes: [knowledge[0]!, legacyMove, knowledge[1]!] };
    const without = { masteryStart: 50, outcomes: knowledge };
    expect(independentMasteryEstimate(lesson, withLegacy)).toBe(independentMasteryEstimate(lesson, without));
    expect(independentMasteryEstimate(lesson, without)).toBe(
      Math.round(Math.round(50 + 10 * masteryScale(lesson)) + 14 * masteryScale(lesson)),
    );
    // The stored outcome itself is left as it was recorded.
    expect(legacyMove).toMatchObject({ masteryDelta: 5, starsDelta: 1 });
    expect(splitIndependentEvidence(withLegacy.outcomes).graded.map((o) => o.stepId)).toEqual(["vm4", "vm8"]);
  });
});

describe("C7: speech participation and scored responses in gentle tutors", () => {
  const speak: Step = { id: "sp1", stage: "guided", kind: "speak", prompt: "Say sun", micSeed: "sun", hints: ["Stretch the sound."], feedbackRight: "Lovely sound!", masteryDelta: 12 };

  for (const slug of ["echo", "harmony", "forge"] as const) {
    it(`${slug}: an unqualified spoken, typed or tapped response is accepted with a star and no mastery`, () => {
      const shell = getTutorShell(slug)!;
      expect(shell.scoringMode).toBe("gentle");
      expect(score(speak, { transcript: "zzz" }, shell)).toEqual({
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: "Your response is saved. We can check the idea another way.",
        responseInterpretation: { version: "speech-interpretation/v1", raw: "zzz", status: "unscored", reason: "qualified_scorer_required", capture: "transcript" },
        scoringVersion: "response-validity/v1",
      });
      expect(score(speak, { text: "sun" }, shell)).toEqual({
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: "Your response is saved. We can check the idea another way.",
        responseInterpretation: { version: "speech-interpretation/v1", raw: "sun", status: "unscored", reason: "qualified_scorer_required", capture: "typed" },
        scoringVersion: "response-validity/v1",
      });
      expect(score(speak, { saidAloud: true }, shell)).toEqual({
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: "Your response is saved. We can check the idea another way.",
        responseInterpretation: { version: "speech-interpretation/v1", raw: null, status: "unscored", reason: "participation_only", capture: "tap_attestation" },
        scoringVersion: "response-validity/v1",
      });
    });

    it(`${slug}: correct scene speech keeps half credit and a valid miss advances without credit`, () => {
      const shell = getTutorShell(slug)!;
      const scene = { answer: { kind: "count", target: 3 } } as NonNullable<Step["scene"]>;
      const scored: Step = { ...speak, scene };
      expect(score(scored, { sceneResponse: { value: 3 } }, shell)).toEqual({
        result: "accepted",
        masteryDelta: 6,
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: "Lovely sound!",
        scoringVersion: "response-validity/v1",
        responseInterpretation: expect.objectContaining({ version: "numeric-interpretation/v1", status: "valid" }),
      });
      expect(score(scored, { sceneResponse: { value: 2 } }, shell)).toEqual({
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 0,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: "Thanks for trying.",
        scoringVersion: "response-validity/v1",
        responseInterpretation: { version: "gentle-attempt/v1", status: "unscored", reason: "tried" },
      });
      expect(score(scored, { sceneResponse: { value: "unreadable" } }, shell)).toMatchObject({
        advance: false, masteryDelta: 0, starsDelta: 0,
        responseInterpretation: { version: "numeric-interpretation/v1" },
      });
    });
  }

  it("a graded tutor's unqualified speech is still recorded with no star and no mastery", () => {
    expect(score(speak, { transcript: "sun" }, { scoringMode: "graded" })).toEqual({
      result: "accepted",
      masteryDelta: 0,
      starsDelta: 0,
      revealHint: null,
      revealAnotherWay: null,
      advance: true,
      feedback: "Your response is saved. We can check the idea another way.",
      responseInterpretation: { version: "speech-interpretation/v1", raw: "sun", status: "unscored", reason: "qualified_scorer_required", capture: "transcript" },
      scoringVersion: "response-validity/v1",
    });
  });
});
