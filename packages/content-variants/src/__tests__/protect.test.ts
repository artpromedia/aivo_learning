import { describe, expect, it } from "vitest";
import { detectProtectedSpans, glossaryTermsFrom, missingProtectedSpans, type ProtectContext } from "../server/protect.js";
import { GLOSSARY, OPTIONS } from "./fixtures.js";

const plain: ProtectContext = {
  glossaryTerms: OPTIONS.glossaryTerms,
  mathLike: false,
  codeLike: false,
  targetLanguage: null,
  worldLanguage: false,
  vocabEntry: false,
};
const texts = (text: string, ctx: Partial<ProtectContext> = {}) =>
  detectProtectedSpans(text, { ...plain, ...ctx }).map((s) => `${s.kind}:${s.text}`);

describe("never-translate detection", () => {
  it("protects math expressions, fractions, script digits and lone comparison signs", () => {
    expect(texts("Strip it: x + 3 − 3 = 7 − 3.")).toEqual(["math:x + 3 − 3 = 7 − 3"]);
    expect(texts("1/2 means 1 out of 2 equal parts.")).toEqual(["math:1/2"]);
    expect(texts("Water is H₂O. Area is 4 m².")).toEqual(["math:H₂O", "math:m²"]);
    expect(texts("Compare using >, < or =.")).toEqual(["math:>", "math:<", "math:="]);
  });

  it("does not protect bare numbers or words joined by operators", () => {
    expect(texts("2 ducks + 1 duck = how many ducks?")).toEqual(["math:="]);
    expect(texts("Say 3 numbers.")).toEqual([]);
    expect(texts("Use a well-known and/or e.g. example.")).toEqual([]);
  });

  it("protects single-letter variables only in math-like units", () => {
    expect(texts("Solve for x.", { mathLike: true })).toEqual(["variable:x"]);
    expect(texts("Solve for x.")).toEqual([]);
    expect(texts("I'm sure.", { mathLike: true })).toEqual([]);
  });

  it("protects code: backticks and identifiers everywhere, calls and members in coding units", () => {
    expect(texts("Run `print(x)` now.")).toEqual(["code:`print(x)`"]);
    expect(texts("Use turnLeft then move_forward.")).toEqual(["code:turnLeft", "code:move_forward"]);
    expect(texts("Call say() and robot.move.", { codeLike: true })).toEqual(["code:say()", "code:robot.move"]);
    expect(texts("Call say() and robot.move.")).toEqual([]);
  });

  it("protects glossary terms as whole, case-sensitive words, longest first", () => {
    expect(texts("Welcome to AIVO Learning, Nova!")).toEqual(["glossary:AIVO Learning", "glossary:Nova"]);
    expect(texts("A cloud and a compass.")).toEqual([]);
    expect(texts("Novaland")).toEqual([]);
  });

  it("reads the glossary's do-not-translate terms, tutor names and brand characters", () => {
    const terms = glossaryTermsFrom(GLOSSARY);
    expect(terms[0]).toBe("AIVO Learning");
    expect(terms).toEqual(expect.arrayContaining(["AIVO", "IEP", "Lingua", "Cloud", "Compass"]));
    expect(new Set(terms).size).toBe(terms.length);
  });

  it("protects quoted target-language text only in literacy and world-language units", () => {
    expect(texts('Say it with me: "sun".', { targetLanguage: "en" })).toEqual(["target_language:sun"]);
    expect(texts("Read 'cat', don't guess.", { targetLanguage: "en" })).toEqual(["target_language:cat"]);
    expect(texts('Say it with me: "sun".')).toEqual([]);
  });

  it("protects Spanish ¡…! and ¿…? spans and vocabulary heads in world-language units", () => {
    expect(texts("Say ¡Hola! and ¿Cómo estás?", { targetLanguage: "es", worldLanguage: true })).toEqual([
      "target_language:¡Hola!",
      "target_language:¿Cómo estás?",
    ]);
    expect(texts("hola — hello", { targetLanguage: "es", worldLanguage: true, vocabEntry: true })).toEqual(["target_language:hola"]);
  });

  it("keeps the outer span when spans nest", () => {
    expect(texts('Say "¡Hola, Lingua!"', { targetLanguage: "es", worldLanguage: true })).toEqual(["target_language:¡Hola, Lingua!"]);
  });

  it("protects placeholders and markup", () => {
    expect(texts("You have {count} stars <b>today</b>.")).toEqual(["placeholder:{count}", "placeholder:<b>", "placeholder:</b>"]);
  });

  it("finds spans a localized text dropped, counting repeats", () => {
    const spans = detectProtectedSpans("1/2 and 1/2 make 1. Ask Nova.", plain);
    expect(missingProtectedSpans("1/2 y 1/2 hacen 1. Pregunta a Nova.", spans)).toEqual([]);
    expect(missingProtectedSpans("1/2 y la mitad hacen 1. Pregunta a Nova.", spans).map((s) => s.text)).toEqual(["1/2"]);
    expect(missingProtectedSpans("1/2 y 1/2 hacen 1. Pregunta a la tutora.", spans).map((s) => s.text)).toEqual(["Nova"]);
  });
});
