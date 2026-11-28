import { describe, expect, it } from "vitest";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { getTutorShell } from "../src/registry.js";
import { isScoredKind, lessonSchema, type Lesson } from "../src/types.js";
import { scoreAnswer } from "../src/score.js";
import { buildSessionSummary } from "../src/summary.js";
import { initShellState } from "../src/machine.js";
import { standardRenderProfile } from "../src/adaptation.js";

describe("LJ WS4: teach before independent, guided semantics, homework fix, and localized summaries", () => {
  it("rejects any lesson with no non-scored teach step in the learn stage (C-B1)", () => {
    const noTeachLesson = {
      title: "Quiz-only lesson",
      objective: "Test schema rejection",
      why: "Schema must enforce teach before independent practice.",
      already: [],
      byEnd: "You will finish.",
      skillCode: "3.NF.1",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "Hi", hints: [] },
        {
          id: "s2",
          stage: "practice",
          kind: "mcq",
          prompt: "Pick 1/2",
          choices: [{ t: "1/2", correct: true }, { t: "1/4" }],
          hints: [],
        },
        { id: "s3", stage: "reflect", kind: "reflect", prompt: "Nice work", hints: [] },
      ],
      nextUp: "Next",
      homeworkTie: null,
    };
    const parsed = lessonSchema.safeParse(noTeachLesson);
    expect(parsed.success).toBe(false);
  });

  it("rejects any lesson with independent scored work before the learn-stage teach step (C-B1, C-B3)", () => {
    const scoredBeforeTeach = {
      title: "Scored-first lesson",
      objective: "Test ordering rejection",
      why: "Nothing scored before teaching.",
      already: [],
      byEnd: "You will finish.",
      skillCode: "3.NF.1",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "Hi", hints: [] },
        {
          id: "s2",
          stage: "learn",
          kind: "mcq",
          prompt: "Quiz before teach",
          choices: [{ t: "A", correct: true }, { t: "B" }],
          hints: [],
        },
        { id: "s3", stage: "learn", kind: "teach", prompt: "Now teach", hints: [] },
        { id: "s4", stage: "reflect", kind: "reflect", prompt: "Done", hints: [] },
      ],
      nextUp: "Next",
      homeworkTie: null,
    };
    const parsed = lessonSchema.safeParse(scoredBeforeTeach);
    expect(parsed.success).toBe(false);
  });

  it("every template including homework passes lessonSchema with teaching before scored practice (C-B3)", () => {
    for (const template of [...getAllTemplates(), HOMEWORK_TEMPLATE]) {
      const parsed = lessonSchema.safeParse(template.lesson);
      expect(
        parsed.success,
        `${template.id}: ${parsed.success ? "" : JSON.stringify(parsed.error.issues)}`,
      ).toBe(true);
    }
    const hwLearn = HOMEWORK_TEMPLATE.lesson.steps.find((s) => s.stage === "learn")!;
    expect(hwLearn.kind).toBe("teach");
    expect(isScoredKind(hwLearn.kind)).toBe(false);
    const hwGuided = HOMEWORK_TEMPLATE.lesson.steps.find((s) => s.stage === "guided")!;
    expect(hwGuided.kind).toBe("guided");
    expect(hwGuided.guidedWorkedExample?.pattern).toBe("i_start_you_finish");
  });

  it("scores guided steps separately as supported_guided rather than independent work (C-B2)", () => {
    const shell = getTutorShell("nova")!;
    const guidedStep = HOMEWORK_TEMPLATE.lesson.steps.find((s) => s.kind === "guided")!;
    const indepStep = HOMEWORK_TEMPLATE.lesson.steps.find((s) => s.stage === "practice")!;

    const guidedIdx = guidedStep.choices!.findIndex((c) => c.correct);
    const indepIdx = indepStep.choices!.findIndex((c) => c.correct);

    const guidedVerdict = scoreAnswer({
      step: guidedStep,
      shell,
      answer: { choiceIndex: guidedIdx },
      priorAttempts: 0,
      hintsUsed: 0,
    });
    expect(guidedVerdict.result).toBe("correct");
    expect(guidedVerdict.creditBasis).toBe("guided");
    expect(guidedVerdict.evidenceClassification).toBe("supported_guided");

    const indepVerdict = scoreAnswer({
      step: indepStep,
      shell,
      answer: { choiceIndex: indepIdx },
      priorAttempts: 0,
      hintsUsed: 0,
    });
    expect(indepVerdict.result).toBe("correct");
    expect(indepVerdict.creditBasis).toBeUndefined();
    expect(indepVerdict.evidenceClassification).toBe("independent");
    expect(indepVerdict.masteryDelta).toBeGreaterThan(guidedVerdict.masteryDelta);
  });

  it("rolls guided steps into supported summary counts and localizes summary lines to Spanish (C-B2, C-B7)", () => {
    const shell = getTutorShell("nova")!;
    const lesson: Lesson = HOMEWORK_TEMPLATE.lesson;
    const state = initShellState({
      now: new Date("2026-11-28T00:00:00Z"),
      mode: "homework",
      masteryStart: 50,
    });
    state.hintsUsed = 1;
    state.outcomes.push(
      {
        stepId: "hw3",
        kind: "guided",
        result: "correct",
        attempts: 1,
        hintsUsed: 0,
        masteryDelta: 4,
        starsDelta: 1,
        isCheck: false,
      },
      {
        stepId: "hw4",
        kind: "mcq",
        result: "correct",
        attempts: 1,
        hintsUsed: 0,
        masteryDelta: 8,
        starsDelta: 1,
        isCheck: true,
      },
    );

    const summaryEs = buildSessionSummary({
      learnerId: "learner-1",
      learnerName: "Maya",
      shell,
      lesson,
      state,
      renderProfile: standardRenderProfile(),
      now: new Date("2026-11-28T00:05:00Z"),
      completed: true,
      locale: "es-MX",
    });
    expect(summaryEs.independent).toEqual({ solo: 1, supported: 1 });
    expect(summaryEs.flagsUsed.some((f) => f.includes("Acertó 1 de 1"))).toBe(true);
    expect(summaryEs.flagsUsed.some((f) => f.includes("Usó 1 pista"))).toBe(true);
  });
});
