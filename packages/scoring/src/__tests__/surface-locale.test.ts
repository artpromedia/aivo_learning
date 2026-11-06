/** K-T3: stage-surface exact scoring reads typed numbers in the answer's locale. */
import { describe, expect, it } from "vitest";
import { scoreSurfaceResponse, type SurfaceScoringSpec } from "../index.js";

const exact = (correctAnswer: string | number, answerLocale?: string): SurfaceScoringSpec => ({
  mode: "exact",
  correctAnswer,
  ...(answerLocale ? { answerLocale } : {}),
});

describe("scoreSurfaceResponse exact mode", () => {
  it("is unchanged with no answer locale or English (pin)", () => {
    const cases: Array<[string | number, string]> = [
      [0.5, "0.5"], [0.5, "0,5"], ["7", "07"], ["7", " 7 "], ["Cat", "cat"], [12, "١٢"], ["1,234", "1234"],
    ];
    for (const [key, answer] of cases) {
      const before = scoreSurfaceResponse(exact(key), { surfaceId: "s", answer });
      expect(scoreSurfaceResponse(exact(key, "en"), { surfaceId: "s", answer })).toEqual(before);
      expect(scoreSurfaceResponse(exact(key, "en-US"), { surfaceId: "s", answer, responseLanguage: "en" })).toEqual(before);
    }
    expect(scoreSurfaceResponse(exact(0.5), { surfaceId: "s", answer: "0,5" }).correct).toBe(false);
  });

  it("compares a typed number by value in a non-English answer locale", () => {
    expect(scoreSurfaceResponse(exact(0.5, "de"), { surfaceId: "s", answer: "0,5" }).correct).toBe(true);
    expect(scoreSurfaceResponse(exact("3.5", "fr"), { surfaceId: "s", answer: "3,5" }).correct).toBe(true);
    expect(scoreSurfaceResponse(exact(12, "ar"), { surfaceId: "s", answer: "١٢" }).correct).toBe(true);
    expect(scoreSurfaceResponse(exact(12, "hi"), { surfaceId: "s", answer: "१२" }).correct).toBe(true);
    expect(scoreSurfaceResponse(exact(1234, "ja"), { surfaceId: "s", answer: "１，２３４" }).correct).toBe(true);
    expect(scoreSurfaceResponse(exact(0.5, "de"), { surfaceId: "s", answer: "0,6" }).correct).toBe(false);
  });

  it("never reads an ambiguous number or a choice id as a match", () => {
    // "1.5" in German is ambiguous, so it never matches 15 (or 1.5 by value).
    expect(scoreSurfaceResponse(exact(15, "de"), { surfaceId: "s", answer: "1.5" }).correct).toBe(false);
    // An identical string still matches, exactly as before.
    expect(scoreSurfaceResponse(exact(1.5, "de"), { surfaceId: "s", answer: "1.5" }).correct).toBe(true);
    expect(scoreSurfaceResponse(exact("12", "ar"), { surfaceId: "s", selectedChoiceId: "١٢" }).correct).toBe(false);
  });

  it("lets the learner's response language add digits in an English item", () => {
    expect(scoreSurfaceResponse(exact(3, "en"), { surfaceId: "s", answer: "३", responseLanguage: "hi" }).correct).toBe(true);
  });
});
