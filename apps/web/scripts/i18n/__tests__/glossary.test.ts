import { describe, it, expect } from "vitest";
import { glossaryViolations, DO_NOT_TRANSLATE, PROPER_NOUNS } from "../glossary";

describe("glossary — do-not-translate enforcement", () => {
  it("passes when brand terms survive verbatim", () => {
    expect(glossaryViolations("Welcome to AIVO Learning", "Bienvenido a AIVO Learning")).toEqual([]);
  });

  it("flags a translated acronym", () => {
    expect(glossaryViolations("Upload your IEP", "Sube tu plan educativo")).toEqual(["IEP"]);
  });

  it("preserves the brand across non-Latin scripts (boundary-aware)", () => {
    expect(glossaryViolations("Secured by AIVO", "AIVOによって保護されています")).toEqual([]);
  });

  it("keeps PIN and 504 intact", () => {
    expect(glossaryViolations("4-digit PIN and a 504 plan", "PIN de 4 dígitos y un plan 504")).toEqual([]);
    expect(glossaryViolations("4-digit PIN", "código de 4 dígitos")).toEqual(["PIN"]);
  });

  it("does not false-positive on ordinary words (proper nouns are hints, not gates)", () => {
    // "Cloud" is a PROPER_NOUN (model hint) but NOT a hard DNT term, so lowercase prose is fine.
    expect(glossaryViolations("a cloudy afternoon", "una tarde nublada")).toEqual([]);
    expect(PROPER_NOUNS).toContain("Cloud");
    expect(DO_NOT_TRANSLATE).not.toContain("Cloud");
  });
});
