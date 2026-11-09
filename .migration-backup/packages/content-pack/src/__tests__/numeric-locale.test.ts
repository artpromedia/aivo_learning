/**
 * K-T3: typed numeric answers read in the expected answer's locale.
 * English (or no locale) must interpret every input exactly as before.
 */
import { describe, expect, it } from "vitest";
import { interpretNumeric, type NumericGrammar } from "../numeric-interpretation.js";
import { evaluateSceneAnswer } from "../scene-answer.js";
import { sceneSpecSchema, type SceneSpecInput } from "../scene-spec.js";

function scene(overrides: Partial<SceneSpecInput>): ReturnType<typeof sceneSpecSchema.parse> {
  return sceneSpecSchema.parse({
    sceneId: "t",
    tutor: "nova",
    band: "k5",
    theme: "space",
    skill: "K.OA.A.2",
    primitive: "manipulate",
    prompt: "p",
    manipulatives: [{ sprite: "astronaut", group: "a", count: 2 }],
    container: { art: "cargo-bay", slots: 2 },
    answer: { kind: "count", target: 2 },
    scaffolds: [],
    ...overrides,
  } as SceneSpecInput);
}

/** Every English-path input the existing suites use, plus edge cases. */
const ENGLISH_CORPUS: Array<number | string | undefined> = [
  "3", "3cats", "3.9", "", " ", "3/1", "NaN", "Infinity", "٣", "−0", "1,234", "3,5", "٣٫٥",
  "12,34", "1 234,5", "1/2", "1/0", "1e999", "1e-999", "9007199254740993", "50%", "50 cm",
  "1.00000000000000000001", "３", "३", "0.5", "-2.25", 4, 3.9, -0, Number.NaN, undefined,
];
const GRAMMARS: Array<NumericGrammar | undefined> = [
  undefined,
  { version: "numeric/v1", decimal: "," },
  { version: "numeric/v1", decimal: ".", grouping: "," },
  { version: "numeric/v1", decimal: ",", grouping: "space" },
  { version: "numeric/v1", decimal: "٫" },
  { version: "numeric/v1", decimal: ".", fraction: true, percent: true, exponent: true },
  { version: "numeric/v1", decimal: ".", canonicalUnit: "m", units: [{ label: "cm", multiplier: 0.01 }] },
];

describe("English is unchanged (pin)", () => {
  it("interprets every input identically with no locale, en, or en-US", () => {
    for (const raw of ENGLISH_CORPUS) {
      for (const grammar of GRAMMARS) {
        for (const construct of ["count", "range"] as const) {
          const before = interpretNumeric(raw, construct, grammar);
          expect(interpretNumeric(raw, construct, grammar, { answerLocale: "en" }), String(raw)).toEqual(before);
          expect(interpretNumeric(raw, construct, grammar, { answerLocale: "en-US", inputLocale: "en" })).toEqual(before);
          expect(interpretNumeric(raw, construct, grammar, {})).toEqual(before);
          expect(before).not.toHaveProperty("locale");
        }
      }
    }
  });

  it("grades choice, count and range scenes identically", () => {
    const scenes = [
      scene({ answer: { kind: "choice", options: [4, 5, 6], correct: 5 } }),
      scene({ answer: { kind: "count", target: 1234 } }),
      scene({ bandActivity: { kind: "angle", start: 40 }, answer: { kind: "range", target: 0.5, tolerance: 0 } }),
    ];
    for (const s of scenes) {
      for (const value of ENGLISH_CORPUS) {
        const before = evaluateSceneAnswer(s, { value });
        expect(evaluateSceneAnswer(s, { value }, { answerLocale: "en" })).toBe(before);
        expect(evaluateSceneAnswer(s, { value }, { answerLocale: "en", inputLocale: "en" })).toBe(before);
      }
    }
  });
});

describe("non-English answer locales", () => {
  const range = scene({ bandActivity: { kind: "angle", start: 40 }, answer: { kind: "range", target: 0.5, tolerance: 0 } });
  const count = scene({ answer: { kind: "count", target: 1234 } });

  it("reads the decimal comma and thousands separators (de, fr, es, pt)", () => {
    for (const answerLocale of ["de", "fr", "es", "pt"]) {
      expect(evaluateSceneAnswer(range, { value: "0,5" }, { answerLocale })).toBe("correct");
    }
    expect(evaluateSceneAnswer(count, { value: "1.234" }, { answerLocale: "de" })).toBe("correct");
    expect(evaluateSceneAnswer(count, { value: "1 234" }, { answerLocale: "fr" })).toBe("correct");
    expect(evaluateSceneAnswer(count, { value: "1\u202f234" }, { answerLocale: "fr" })).toBe("correct");
  });

  it("folds Arabic-Indic, full-width and Devanagari digits", () => {
    expect(evaluateSceneAnswer(range, { value: "٠٫٥" }, { answerLocale: "ar" })).toBe("correct");
    expect(evaluateSceneAnswer(count, { value: "١٬٢٣٤" }, { answerLocale: "ar" })).toBe("correct");
    expect(evaluateSceneAnswer(count, { value: "１２３４" }, { answerLocale: "ja" })).toBe("correct");
    expect(evaluateSceneAnswer(range, { value: "０．５" }, { answerLocale: "zh" })).toBe("correct");
    expect(evaluateSceneAnswer(count, { value: "१,२३४" }, { answerLocale: "hi" })).toBe("correct");
  });

  it('reads "1,234" by the expected answer\'s locale', () => {
    const target1234 = scene({ bandActivity: { kind: "angle", start: 40 }, answer: { kind: "range", target: 1234, tolerance: 0 } });
    const target1_234 = scene({ bandActivity: { kind: "angle", start: 40 }, answer: { kind: "range", target: 1.234, tolerance: 0 } });
    // English keeps the item-owned default grammar: an undeclared comma is ambiguous.
    expect(interpretNumeric("1,234", "range").status).toBe("ambiguous");
    expect(interpretNumeric("1,234", "range", undefined, { answerLocale: "de" })).toMatchObject({ status: "valid", value: 1.234, locale: "de" });
    expect(evaluateSceneAnswer(target1_234, { value: "1,234" }, { answerLocale: "de" })).toBe("correct");
    expect(evaluateSceneAnswer(target1234, { value: "1,234" }, { answerLocale: "de" })).toBe("incorrect");
    // A German learner in an English item: the English reading stands.
    expect(interpretNumeric("1,234", "range", undefined, { answerLocale: "en", inputLocale: "de" }).status).toBe("ambiguous");
  });

  it("never reads a lone grouping mark as a decimal: ambiguous, so never graded wrong", () => {
    const r = interpretNumeric("1.5", "range", undefined, { answerLocale: "de" });
    expect(r).toMatchObject({ status: "ambiguous", reason: "grouping_or_decimal", locale: "de" });
    expect(interpretNumeric("1.5", "range", undefined, { answerLocale: "fr" }).status).toBe("ambiguous");
  });

  it("keeps the count and precision rules after reading the locale", () => {
    expect(interpretNumeric("3,9", "count", undefined, { answerLocale: "de" }).status).toBe("invalid");
    expect(interpretNumeric("50%", "range", undefined, { answerLocale: "de" }).status).toBe("unsupported");
    expect(interpretNumeric("1/2", "range", undefined, { answerLocale: "de" }).status).toBe("unsupported");
  });

  it("lets an authored grammar win over the answer locale", () => {
    const grammar: NumericGrammar = { version: "numeric/v1", decimal: "." };
    expect(interpretNumeric("3.5", "range", grammar, { answerLocale: "de" })).toMatchObject({ status: "valid", value: 3.5 });
    expect(interpretNumeric("3,5", "range", grammar, { answerLocale: "de" }).status).toBe("ambiguous");
    // The locale still contributes its digits.
    expect(interpretNumeric("३", "count", undefined, { answerLocale: "en", inputLocale: "hi" })).toMatchObject({ status: "valid", value: 3 });
    expect(interpretNumeric("३", "count").status).not.toBe("valid");
  });

  it("matches numeric choice options typed in native digits", () => {
    const choice = scene({ answer: { kind: "choice", options: [4, 5, 6], correct: 5 } });
    expect(evaluateSceneAnswer(choice, { value: "٥" }, { answerLocale: "ar" })).toBe("correct");
    expect(evaluateSceneAnswer(choice, { value: "５" }, { answerLocale: "ja" })).toBe("correct");
    expect(evaluateSceneAnswer(choice, { value: "५" }, { answerLocale: "en", inputLocale: "hi" })).toBe("correct");
    expect(evaluateSceneAnswer(choice, { value: "٤" }, { answerLocale: "ar" })).toBe("incorrect");
    expect(evaluateSceneAnswer(choice, { value: "٥" })).toBe("incorrect");
  });
});
