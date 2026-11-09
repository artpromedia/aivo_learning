/**
 * Measured readability — the FK implementation must rank real prose the way
 * the method promises (simple passage < academic passage), stay safe on
 * degenerate input, and extract only learner-facing prose from lesson
 * scripts (never ids, answer keys or emoji).
 */
import { describe, it, expect } from "vitest";
import {
  countSyllables,
  extractProseFromLesson,
  fleschKincaidGrade,
  readabilityBandFor,
  FK_GRADE_MAX,
} from "../adaptive/readability.js";

const GRADE2_PASSAGE =
  "The cat sat on the mat. The dog ran to the cat. They play in the sun. " +
  "The cat naps. The dog naps too. It is a good day.";

const GRADE9_PASSAGE =
  "Photosynthesis represents the fundamental biochemical process through which " +
  "vegetation converts electromagnetic radiation into chemical energy. " +
  "Chlorophyll molecules absorb particular wavelengths, initiating electron " +
  "transport chains that ultimately synthesize carbohydrates from atmospheric " +
  "carbon dioxide and water molecules.";

describe("fleschKincaidGrade", () => {
  it("scores 'the cat sat on the mat' style text low", () => {
    const grade = fleschKincaidGrade(GRADE2_PASSAGE);
    expect(grade).toBeLessThan(3);
  });

  it("ranks a grade-2-ish passage below a grade-9-ish academic passage", () => {
    const simple = fleschKincaidGrade(GRADE2_PASSAGE);
    const academic = fleschKincaidGrade(GRADE9_PASSAGE);
    expect(simple).toBeLessThan(academic);
    expect(academic).toBeGreaterThan(8);
  });

  it("returns 0 for empty and too-short text (never NaN, never negative)", () => {
    expect(fleschKincaidGrade("")).toBe(0);
    expect(fleschKincaidGrade("   ")).toBe(0);
    expect(fleschKincaidGrade("Nice work!")).toBe(0); // < 10 words
    expect(fleschKincaidGrade("!!! ??? ...")).toBe(0); // no words at all
  });

  it("clamps runaway grades to the ceiling", () => {
    // One endless sentence of long words drives the raw formula far past 18.
    const monster = Array(80).fill("incomprehensibility phenomenological").join(" ");
    const grade = fleschKincaidGrade(monster);
    expect(grade).toBeLessThanOrEqual(FK_GRADE_MAX);
    expect(grade).toBe(FK_GRADE_MAX);
  });
});

describe("countSyllables", () => {
  it("counts vowel groups with silent-e handling and a floor of 1", () => {
    expect(countSyllables("cat")).toBe(1);
    expect(countSyllables("table")).toBe(2); // -le keeps its syllable
    expect(countSyllables("make")).toBe(1); // silent e dropped
    expect(countSyllables("the")).toBe(1); // floor: never 0 for a real word
    expect(countSyllables("")).toBe(0);
  });
});

describe("readabilityBandFor", () => {
  it("maps grades onto the five reporting bands", () => {
    expect(readabilityBandFor(0)).toBe("K-1");
    expect(readabilityBandFor(1.9)).toBe("K-1");
    expect(readabilityBandFor(2)).toBe("2-3");
    expect(readabilityBandFor(3.9)).toBe("2-3");
    expect(readabilityBandFor(4)).toBe("4-5");
    expect(readabilityBandFor(5.99)).toBe("4-5");
    expect(readabilityBandFor(6)).toBe("6-8");
    expect(readabilityBandFor(8.5)).toBe("6-8");
    expect(readabilityBandFor(9)).toBe("9-12");
    expect(readabilityBandFor(18)).toBe("9-12");
    expect(readabilityBandFor(Number.NaN)).toBe("K-1"); // degenerate input stays safe
  });
});

describe("extractProseFromLesson", () => {
  const lesson = {
    title: "Comparing fractions",
    objective: "Compare two fractions with different denominators.",
    why: "Fractions share pizzas fairly.",
    already: ["You know halves.", "You know quarters."],
    byEnd: "By the end you'll compare fractions.",
    skillCode: "3.NF.d",
    steps: [
      {
        id: "s1",
        stage: "learn",
        kind: "teach",
        prompt: "Look at the two bars below.",
        simplePrompt: "Look at the bars.",
        chunks: ["A fraction names part of a whole.", "The bottom number counts the parts."],
        hints: [],
      },
      {
        id: "s2",
        stage: "practice",
        kind: "mcq",
        prompt: "Which fraction is bigger?",
        choices: [
          { t: "One half", e: "🍕", correct: true },
          { t: "One third" },
        ],
        hints: ["Draw both bars first."],
        answer: [0],
        visual: { type: "sentence", words: ["One", "half", "wins"], hot: [1] },
      },
    ],
    nextUp: "Adding fractions.",
    homeworkTie: null,
  };

  it("collects learner-facing prose fields", () => {
    const prose = extractProseFromLesson(lesson);
    expect(prose).toContain("Comparing fractions");
    expect(prose).toContain("Look at the two bars below.");
    expect(prose).toContain("A fraction names part of a whole.");
    expect(prose).toContain("One half");
    expect(prose).toContain("Draw both bars first.");
    expect(prose).toContain("Adding fractions.");
  });

  it("skips ids, answer keys, standard codes and emoji", () => {
    const prose = extractProseFromLesson(lesson);
    expect(prose).not.toContain("s1");
    expect(prose).not.toContain("3.NF.d");
    expect(prose).not.toContain("🍕");
    expect(prose).not.toContain("mcq");
  });

  it("accepts a full LessonTemplate wrapper and unknown shapes", () => {
    const template = { id: "tpl.v1", tutorSlug: "nova", version: 1, skillCode: "3.NF.d", difficultyBand: "on_grade", lesson };
    expect(extractProseFromLesson(template)).toContain("Comparing fractions");
    expect(extractProseFromLesson(null)).toBe("");
    expect(extractProseFromLesson(42)).toBe("");
    expect(extractProseFromLesson("plain text")).toBe("");
    expect(extractProseFromLesson({})).toBe("");
  });

  it("survives cyclic structures", () => {
    const cyclic: Record<string, unknown> = { prompt: "Hello there friend." };
    cyclic.self = cyclic;
    expect(extractProseFromLesson(cyclic)).toBe("Hello there friend.");
  });
});
