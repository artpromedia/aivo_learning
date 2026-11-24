import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";
import { scoreAnswer } from "../src/score.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import type { Step } from "../src/types.js";

const step = {
  id: "n1",
  kind: "speak",
  stage: "show",
  prompt: "Explain the nucleus",
  hints: [],
  micSeed: "The nucleus stores DNA",
  masteryDelta: 8,
} as Step;
const score = (response: Record<string, unknown>, extra: Partial<Step> = {}) =>
  scoreAnswer({
    step: { ...step, ...extra },
    shell: { scoringMode: "graded" },
    answer: response,
    priorAttempts: 0,
    hintsUsed: 0,
  });
describe("N1 invalid notation and unqualified speech (T01–T03)", () => {
  it("keeps choice and tap-count scoring available on a step with a numeric scene", () => {
    const scene = { answer: { kind: "count", target: 3 } } as NonNullable<
      Step["scene"]
    >;
    expect(
      score(
        { choiceIndex: 0 },
        { kind: "mcq", choices: [{ t: "Three", correct: true }], scene },
      ),
    ).toMatchObject({ result: "correct", advance: true });
    // C7: a tap count on a movement step still lands and advances, but as
    // participation — it used to be a `correct` verdict with full credit on
    // a graded shell.
    expect(
      score({ count: 3 }, { kind: "move", moves: 3, scene }),
    ).toMatchObject({ result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0 });
    expect(
      score(
        { choiceIndex: 1 },
        { kind: "mcq", choices: [{ t: "Three", correct: true }], scene },
      ).responseInterpretation,
    ).toBeUndefined();
  });
  it("does not accept truncated numeric prefixes", () => {
    const scene = { answer: { kind: "count", target: 3 } } as NonNullable<
      Step["scene"]
    >;
    expect(evaluateSceneAnswer(scene, { value: "3cats" })).toBe("incorrect");
    expect(evaluateSceneAnswer(scene, { value: "3.9" })).toBe("incorrect");
    expect(evaluateSceneAnswer(scene, { value: "٣" })).toBe("correct");
  });
  it("asks for notation clarification with no knowledge penalty or credit", () => {
    const scene = {
      answer: { kind: "range", target: 3, tolerance: 0 },
    } as NonNullable<Step["scene"]>;
    expect(
      score({ sceneResponse: { value: "3,5" } }, { kind: "manipulate", scene }),
    ).toMatchObject({
      result: "accepted",
      masteryDelta: 0,
      advance: false,
      responseInterpretation: { status: "ambiguous", raw: "3,5" },
    });
  });
  it("does not count clarification as a wrong attempt or reveal a hint", () => {
    const numeric = {
      ...step,
      kind: "manipulate",
      scene: { answer: { kind: "count", target: 3 } },
    } as Step;
    const now = new Date();
    const state = initShellState({ mode: "lesson", masteryStart: 0, now });
    const outcome = score({ sceneResponse: { value: "3cats" } }, numeric);
    const result = applyAnswer({
      state,
      lesson: { steps: [numeric] } as any,
      step: numeric,
      clientEventId: "format-A",
      now,
      outcome,
      response: { sceneResponse: { value: "3cats" } },
      hintsUsedThisStep: 0,
      skillCode: "synthetic",
    });
    expect(result.state.attempts).toBe(state.attempts);
    expect(result.state.hintsUsed).toBe(state.hintsUsed);
    expect(result.state.phase).toBe("idle");
  });
  it("records speech without claiming semantic or pronunciation validity", () => {
    for (const transcript of [
      "purple dancing tractor",
      "nucleus",
      "The nucleus does not store DNA",
      "The nucleus stores DNA",
      "DNA is stored in the nucleus",
    ]) {
      expect(score({ transcript }), transcript).toMatchObject({
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 0,
        advance: true,
      });
    }
    expect(score({ saidAloud: true })).toMatchObject({
      result: "accepted",
      masteryDelta: 0,
    });
    expect(
      scoreAnswer({
        step,
        shell: { scoringMode: "gentle" },
        answer: { transcript: "hello" },
        priorAttempts: 0,
        hintsUsed: 0,
      }).masteryDelta,
    ).toBe(0);
  });
});
