import { describe, expect, it } from "vitest";
import {
  buildDeterministicGameTemplate,
  buildDeterministicStoryTemplate,
  correctAnswerFor,
  GAME_STEP_SET_KINDS,
  gateStoryOrGameLesson,
  isGradedStep,
  isScoredKind,
  lessonSchema,
  projectLessonForClient,
  revealFor,
  scoreAnswer,
  STEP_KINDS,
  STORY_STEP_SET_KINDS,
} from "../src/index.js";

describe("WS7 §4 story and game step sets", () => {
  it("exposes story and game in STEP_KINDS with truthful scoring classification", () => {
    expect(STEP_KINDS).toContain("story");
    expect(STEP_KINDS).toContain("game");
    expect(isScoredKind("story")).toBe(false);
    expect(isScoredKind("game")).toBe(true);
    expect(STORY_STEP_SET_KINDS).toContain("story");
    expect(GAME_STEP_SET_KINDS).toContain("game");
  });

  it("buildDeterministicStoryTemplate validates cleanly against lessonSchema and passes all gates", () => {
    const tpl = buildDeterministicStoryTemplate({ interestTheme: "soccer" });
    const parsed = lessonSchema.safeParse(tpl.lesson);
    expect(parsed.success, JSON.stringify(parsed.success ? "" : parsed.error.issues)).toBe(true);

    const gate = gateStoryOrGameLesson(tpl.lesson);
    expect(gate.passed, JSON.stringify(gate.errors)).toBe(true);

    const storySteps = tpl.lesson.steps.filter((s) => s.kind === "story");
    expect(storySteps.length).toBeGreaterThanOrEqual(2);
    expect(storySteps[0]!.storyBeat?.paragraphs.length).toBeGreaterThan(0);

    // Story steps are unscored narrative beats
    expect(isGradedStep(storySteps[0]!, { scoringMode: "standard" })).toBe(false);
    expect(correctAnswerFor(storySteps[0]!)).toEqual({ acknowledged: true });
  });

  it("buildDeterministicGameTemplate validates cleanly against lessonSchema, strips keys on wire, and scores game rounds", () => {
    const tpl = buildDeterministicGameTemplate({ interestTheme: "soccer" });
    const parsed = lessonSchema.safeParse(tpl.lesson);
    expect(parsed.success, JSON.stringify(parsed.success ? "" : parsed.error.issues)).toBe(true);

    const gate = gateStoryOrGameLesson(tpl.lesson);
    expect(gate.passed, JSON.stringify(gate.errors)).toBe(true);

    const gameSteps = tpl.lesson.steps.filter((s) => s.kind === "game");
    expect(gameSteps.length).toBeGreaterThanOrEqual(3);
    expect(gameSteps[0]!.gameRound?.mechanic).toBe("match_pair");

    // Wire projection strips answer keys from game steps
    const projected = projectLessonForClient(tpl.lesson);
    const wireGameStep = projected.steps.find((s) => s.kind === "game")!;
    expect(wireGameStep.choices?.every((c) => !("correct" in c))).toBe(true);

    // Server-side scoring and reveal work cleanly on game steps
    const round1 = gameSteps[0]!;
    const correctAns = correctAnswerFor(round1);
    expect(correctAns).toEqual({ choiceIndex: 0 });
    expect(revealFor(round1)).toEqual({ choiceIndexes: [0] });

    const rightVerdict = scoreAnswer({
      step: round1,
      shell: { scoringMode: "standard" },
      answer: { choiceIndex: 0 },
      priorAttempts: 0,
      hintsUsed: 0,
    });
    expect(rightVerdict.result).toBe("correct");

    const wrongVerdict = scoreAnswer({
      step: round1,
      shell: { scoringMode: "standard" },
      answer: { choiceIndex: 1 },
      priorAttempts: 0,
      hintsUsed: 0,
    });
    expect(wrongVerdict.result).toBe("incorrect");
  });

  it("rejects a game step with no keyed choice, order answer, scene, or evidenceForm", () => {
    const tpl = buildDeterministicGameTemplate();
    const broken = {
      ...tpl.lesson,
      steps: tpl.lesson.steps.map((s) =>
        s.id === "game-s3" ? { ...s, choices: [{ t: "3/6" }, { t: "2/6" }] } : s,
      ),
    };
    const parsed = lessonSchema.safeParse(broken);
    expect(parsed.success).toBe(false);
  });
});
