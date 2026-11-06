import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "./index.js";
import {
  NUMERAL_CONVENTIONS,
  foldNumeralDigits,
  foldNumeralInput,
  isNonEnglishNumeralContext,
  localeNumeralsEqual,
  numeralConventionFor,
  parseLocaleNumeral,
} from "./numerals.js";

const value = (input: string, answerLocale: string, inputLocale?: string) => {
  const r = parseLocaleNumeral(input, { answerLocale, inputLocale });
  return r.status === "valid" ? r.value : r.status;
};

describe("numeral conventions", () => {
  it("has one row per supported locale and never reuses a decimal mark for grouping", () => {
    expect(Object.keys(NUMERAL_CONVENTIONS).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    for (const convention of Object.values(NUMERAL_CONVENTIONS)) {
      expect(convention.decimal.some((d) => convention.grouping.includes(d))).toBe(false);
    }
  });

  it("reads an unknown or regional tag through the registry", () => {
    expect(numeralConventionFor("pt-BR").locale).toBe("pt");
    expect(numeralConventionFor("xx").locale).toBe("en");
    expect(numeralConventionFor(undefined).locale).toBe("en");
  });

  it("treats only a supported non-English locale as a language input", () => {
    expect(isNonEnglishNumeralContext(undefined)).toBe(false);
    expect(isNonEnglishNumeralContext({})).toBe(false);
    expect(isNonEnglishNumeralContext({ answerLocale: "en", inputLocale: "en-US" })).toBe(false);
    expect(isNonEnglishNumeralContext({ answerLocale: "xx" })).toBe(false);
    expect(isNonEnglishNumeralContext({ answerLocale: "de" })).toBe(true);
    expect(isNonEnglishNumeralContext({ answerLocale: "en", inputLocale: "hi" })).toBe(true);
  });
});

describe("decimal comma with thousands separators (de, fr, es, pt)", () => {
  it("reads the decimal comma", () => {
    for (const locale of ["de", "fr", "es", "pt"]) {
      expect(value("0,5", locale)).toBe(0.5);
      expect(value("-3,25", locale)).toBe(-3.25);
    }
  });

  it("reads each locale's thousands separator", () => {
    expect(value("1.234,5", "de")).toBe(1234.5);
    expect(value("1 234,5", "de")).toBe(1234.5);
    expect(value("1.234.567", "es")).toBe(1234567);
    expect(value("1.234,5", "pt")).toBe(1234.5);
    // French groups with a (narrow) no-break space — every space variant is a group.
    expect(value("1 234,5", "fr")).toBe(1234.5);
    expect(value("1\u202f234,5", "fr")).toBe(1234.5);
    expect(value("1\u00a0234\u00a0567", "fr")).toBe(1234567);
  });

  it("never reads a lone grouping mark as a decimal point", () => {
    expect(value("1.5", "de")).toBe("ambiguous");
    expect(value("3.5", "es")).toBe("ambiguous");
    expect(value("12.34", "pt")).toBe("ambiguous");
    // "." is not a French separator at all.
    expect(value("1.5", "fr")).toBe("ambiguous");
  });

  it("rejects malformed groups and doubled decimals", () => {
    expect(value("1.23.4", "de")).toBe("invalid");
    expect(value("1,2,3", "de")).toBe("invalid");
    expect(value("12.34,5", "de")).toBe("invalid");
    expect(value("5,", "de")).toBe("invalid");
    expect(value("drei", "de")).toBe("invalid");
    expect(value("  ", "de")).toBe("empty");
  });
});

describe("Arabic-Indic and Eastern Arabic-Indic digits (ar)", () => {
  it("folds both digit scripts and reads the Arabic separators", () => {
    expect(value("٣", "ar")).toBe(3);
    expect(value("۳", "ar")).toBe(3);
    expect(value("١٢٫٥", "ar")).toBe(12.5);
    expect(value("١٬٢٣٤", "ar")).toBe(1234);
    expect(value("۱۲۳۴٫۵", "ar")).toBe(1234.5);
  });

  it("also reads Latin digits the way Arabic-speaking regions type them", () => {
    expect(value("12.5", "ar")).toBe(12.5);
    expect(value("1,234", "ar")).toBe(1234);
  });

  it("strips bidi marks that ride along in RTL input", () => {
    expect(value("\u200f١٢٫٥\u200f", "ar")).toBe(12.5);
  });
});

describe("full-width digits (ja, zh)", () => {
  it("folds full-width digits and IME punctuation", () => {
    for (const locale of ["ja", "zh"]) {
      expect(value("１２", locale)).toBe(12);
      expect(value("１．５", locale)).toBe(1.5);
      expect(value("１，２３４", locale)).toBe(1234);
      expect(value("－３", locale)).toBe(-3);
      expect(value("1,234.5", locale)).toBe(1234.5);
    }
  });
});

describe("Devanagari digits (hi)", () => {
  it("folds Devanagari digits and reads Indian and international grouping", () => {
    expect(value("७", "hi")).toBe(7);
    expect(value("१२.५", "hi")).toBe(12.5);
    expect(value("१,२३,४५६", "hi")).toBe(123456);
    expect(value("12,34,567", "hi")).toBe(1234567);
    expect(value("123,456", "hi")).toBe(123456);
  });
});

describe("ambiguous input and how the expected answer's locale decides", () => {
  it('reads "1,234" by the answer locale, not by guessing', () => {
    expect(value("1,234", "en")).toBe(1234);
    expect(value("1,234", "de")).toBe(1.234);
    expect(value("1,234", "fr")).toBe(1.234);
    expect(value("1.234", "de")).toBe(1234);
    expect(value("1.234", "en")).toBe(1.234);
    expect(value("1.234,5", "en")).toBe("invalid");
    expect(value("12,34", "en")).toBe("ambiguous");
  });

  it("never lets the learner's language re-read a separator", () => {
    // An English item answered by a German speaker: the comma is still English grouping.
    expect(value("1,234", "en", "de")).toBe(1234);
    expect(value("0,5", "en", "de")).toBe("ambiguous");
    // A Hindi speaker's digits are read in an English item (digits are never ambiguous).
    expect(value("३", "en", "hi")).toBe(3);
    // An Arabic speaker's own decimal mark is unambiguous anywhere; without
    // an Arabic input locale it is not an English separator.
    expect(value("١٫٥", "en", "ar")).toBe(1.5);
    expect(value("١٫٥", "en")).toBe("ambiguous");
  });

  it("folds every digit script lesson-shell normalizeDigits folds (FE-T1), in any locale", () => {
    for (const locale of ["de", "fr", "es", "pt", "ja", "zh", "ko", "ar", "hi"]) {
      expect(value("٤٥", locale), locale).toBe(45);
      expect(value("۴۵", locale), locale).toBe(45);
      expect(value("४५", locale), locale).toBe(45);
      expect(value("৪৫", locale), locale).toBe(45);
      expect(value("４５", locale), locale).toBe(45);
    }
  });

  it("returns a canonical ASCII spelling", () => {
    const r = parseLocaleNumeral("−1.234,50", { answerLocale: "de" });
    expect(r).toEqual({ status: "valid", value: -1234.5, canonical: "-1234.50", locale: "de" });
  });
});

describe("helpers", () => {
  it("folds only the digit scripts of the given locales", () => {
    expect(foldNumeralDigits("٣ + ३ = ６", "ar")).toBe("3 + ३ = ６");
    expect(foldNumeralDigits("٣ + ३ = ６", "ar", "hi", "ja")).toBe("3 + 3 = 6");
    expect(foldNumeralDigits("٣", "en")).toBe("٣");
  });

  it("folds the full-width ASCII block a ja/zh IME types, bidi marks and space variants", () => {
    expect(foldNumeralInput("１２＋３＝？（ｘ）")).toBe("12+3=?(x)");
    expect(foldNumeralInput("\u200f١٢\u200e")).toBe("12");
    expect(foldNumeralInput("1\u202f234\u00a0567")).toBe("1 234 567");
    expect(foldNumeralInput("\u22123")).toBe("-3");
  });

  it("compares values in the answer locale; null when a side is unreadable", () => {
    expect(localeNumeralsEqual("0,5", 0.5, { answerLocale: "de" })).toBe(true);
    expect(localeNumeralsEqual("0,5", "0,50", { answerLocale: "fr" })).toBe(true);
    expect(localeNumeralsEqual("١٢", "12", { answerLocale: "ar" })).toBe(true);
    expect(localeNumeralsEqual("0,6", 0.5, { answerLocale: "de" })).toBe(false);
    expect(localeNumeralsEqual("0,51", 0.5, { answerLocale: "de" }, 0.02)).toBe(true);
    expect(localeNumeralsEqual("1.5", 1.5, { answerLocale: "de" })).toBeNull();
    expect(localeNumeralsEqual("cat", "dog", { answerLocale: "de" })).toBeNull();
  });

  it("reads a key string as canonical ASCII first (math is never translated)", () => {
    // A German item keeps the authored key "3.5"; the learner types "3,5".
    expect(localeNumeralsEqual("3,5", "3.5", { answerLocale: "de" })).toBe(true);
    // A reviewer-localized key still works.
    expect(localeNumeralsEqual("3,5", "3,5", { answerLocale: "de" })).toBe(true);
    // The canonical key is never re-read as German grouping.
    expect(localeNumeralsEqual("1.234", "1.234", { answerLocale: "de" })).toBe(false);
  });
});
