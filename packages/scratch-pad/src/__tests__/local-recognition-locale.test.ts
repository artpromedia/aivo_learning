/** K-T3: typed scratch-pad numbers are matched in the expected answer's locale. */
import { describe, expect, it } from "vitest";
import { recognizeSnapshotLocal } from "../local-recognition.js";
import type { ScratchPadCanvasSnapshot, ScratchPadRecognitionType } from "../types.js";

const typed = (value: string): ScratchPadCanvasSnapshot => ({
  strokes: [],
  objects: [{ id: "t1", kind: "typed_text_block", x: 0, y: 0, value }],
});
const match = (
  recognitionType: ScratchPadRecognitionType,
  text: string,
  expected: string | string[],
  locale: { answerLocale?: string; inputLocale?: string } = {},
) => recognizeSnapshotLocal({ recognitionType, snapshot: typed(text), expected, ...locale }).result.match;

describe("recognizeSnapshotLocal typed text", () => {
  it("is unchanged with no locale or English (pin)", () => {
    const corpus: Array<[ScratchPadRecognitionType, string, string]> = [
      ["number", "12", "12"], ["number", "0,5", "0.5"], ["number", "١٢", "12"], ["number", " 12 ", "12"],
      ["math_expression", "3+4=7", "3+4=7"], ["math_expression", "٣+٤=٧", "3+4=7"], ["word", "Cat", "cat"],
    ];
    for (const [type, text, expected] of corpus) {
      const before = recognizeSnapshotLocal({ recognitionType: type, snapshot: typed(text), expected });
      expect(recognizeSnapshotLocal({ recognitionType: type, snapshot: typed(text), expected, answerLocale: "en" })).toEqual(before);
    }
    expect(match("number", "0,5", "0.5")).toBe(false);
  });

  it("matches a typed number by value in a non-English answer locale", () => {
    expect(match("number", "0,5", "0.5", { answerLocale: "de" })).toBe(true);
    expect(match("number", "1 234", "1234", { answerLocale: "fr" })).toBe(true);
    expect(match("number", "١٢", "12", { answerLocale: "ar" })).toBe(true);
    expect(match("number", "１２", "12", { answerLocale: "ja" })).toBe(true);
    expect(match("number", "१२", ["11", "12"], { answerLocale: "hi" })).toBe(true);
    expect(match("number", "1.5", "15", { answerLocale: "de" })).toBe(false);
  });

  it("folds native digits in a typed expression, and never touches words", () => {
    expect(match("math_expression", "٣+٤=٧", "3+4=7", { answerLocale: "ar" })).toBe(true);
    expect(match("math_expression", "３＋４＝７", "3+4=7", { answerLocale: "zh" })).toBe(true);
    expect(match("word", "gato", "cat", { answerLocale: "es" })).toBe(false);
  });

  it("uses compareTypedMath for math_expression equivalence and returns null for unreadable input", () => {
    expect(match("math_expression", "0.5", "1/2")).toBe(true);
    expect(match("math_expression", "2/4", "1/2")).toBe(true);
    expect(match("math_expression", "50%", "1/2")).toBe(true);
    expect(match("math_expression", "1 1/2", "3/2")).toBe(true);
    expect(match("math_expression", "3/4", "1/2")).toBe(false);
    expect(match("math_expression", "1//2", "1/2")).toBeNull();
    expect(match("math_expression", "٠.٥", "1/2", { answerLocale: "ar" })).toBe(true);
  });
});

