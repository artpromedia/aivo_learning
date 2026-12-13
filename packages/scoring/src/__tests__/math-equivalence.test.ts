import { describe, expect, it } from "vitest";
import { compareTypedMath, normalizeTypedMath } from "../math-equivalence.js";
import { scoreSurfaceResponse } from "../index.js";

describe("typed math equivalence", () => {
  it.each([
    ["1/2", "0.5"],
    ["0.5", "1/2"],
    ["2/4", "1/2"],
    ["1 / 2", ".5"],
    [".5", "1/2"],
    ["−3", "-3"],
    ["–3", "-3"],
    ["‐3", "-3"],
    ["1 1/2", "3/2"],
  ])("compares %s with %s by value", (response, accepted) => {
    expect(compareTypedMath(response, accepted)).toEqual({ status: "equivalent" });
  });

  it.each([
    ["3x4", "12"],
    ["3×4", "12"],
    ["3·4", "12"],
    ["12÷4", "3"],
  ])("compares expressions %s with %s when explicitly enabled", (response, accepted) => {
    expect(compareTypedMath(response, accepted, { allowExpressions: true })).toEqual({ status: "equivalent" });
  });

  it.each([
    ["3x4", "12"],
    ["3×4", "12"],
    ["3·4", "12"],
    ["12÷4", "3"],
  ])("does not accept expression response %s by default", (response, accepted) => {
    expect(compareTypedMath(response, accepted)).toEqual({ status: "not_equivalent" });
  });

  it("accepts numeric answer forms and does not restrict accepted answers", () => {
    expect(compareTypedMath("3×4", "12")).toEqual({ status: "not_equivalent" });
    expect(compareTypedMath("12/4", "3")).toEqual({ status: "equivalent" });
    expect(compareTypedMath("−1/2", "-0.5")).toEqual({ status: "equivalent" });
    expect(compareTypedMath("50%", "0.5")).toEqual({ status: "equivalent" });
    expect(compareTypedMath("12", "3×4")).toEqual({ status: "equivalent" });
  });

  it("normalizes compatibility forms, symbols, and whitespace", () => {
    expect(normalizeTypedMath("  ３ × ４  ")).toBe("3 * 4");
    expect(normalizeTypedMath("3 x 4")).toBe("3*4");
  });

  it("keeps a declared x as a variable", () => {
    expect(compareTypedMath("3x4", "12x", { variables: ["x"] })).toEqual({ status: "equivalent" });
    expect(compareTypedMath("3x4", "12", { variables: ["x"] })).toEqual({ status: "not_equivalent" });
  });

  it("reports an equivalent unreduced fraction when simplest form is required", () => {
    expect(compareTypedMath("2/4", "1/2", { requireSimplified: true })).toEqual({
      status: "not_simplified",
    });
  });

  it.each(["abc", "", "   ", null, 0.5])("reports unreadable response %s", (response) => {
    expect(compareTypedMath(response, "1/2")).toEqual({ status: "unreadable" });
  });
});

describe("typed math surface scoring", () => {
  it("scores equivalent numeric forms as correct", () => {
    const result = scoreSurfaceResponse(
      { mode: "exact", correctAnswer: "1/2", math: {} },
      { surfaceId: "math", answer: "0.5" },
    );
    expect(result).toMatchObject({ correct: true, score: 1, outcome: "scored" });
  });

  it("marks unreadable typed math unknown and asks the learner to retry", () => {
    const result = scoreSurfaceResponse(
      { mode: "exact", correctAnswer: "1/2", math: {} },
      { surfaceId: "math", answer: "abc" },
    );
    expect(result).toMatchObject({
      correct: null,
      score: 0,
      outcome: "unreadable",
      feedback: "I couldn't read that answer — try typing it again.",
    });
  });

  it("scores process work as participation, not correctness", () => {
    const result = scoreSurfaceResponse(
      { mode: "process" },
      { surfaceId: "draw", inkStrokes: [{}] },
    );
    expect(result).toMatchObject({
      correct: null,
      score: 0.5,
      outcome: "participation",
      participation: "engaged",
    });
  });

  it("reports no participation when a process response has no work", () => {
    const result = scoreSurfaceResponse({ mode: "process" }, { surfaceId: "draw" });
    expect(result).toMatchObject({
      correct: null,
      score: 0,
      outcome: "participation",
      participation: "none",
    });
  });
});
