import { describe, expect, it } from "vitest";
import { hasStrongRtl, isolateMathRuns, normalizeDigits, parseLocaleNumber } from "../src/index.js";

const LRI = "\u2066";
const PDI = "\u2069";

describe("isolateMathRuns", () => {
  it("leaves text without right-to-left characters unchanged", () => {
    for (const text of ["What is 3 + 4?", "8 + 5 = ?", "Wie viel ist 12 − 5?", "३ + ४ = ?", "3 + 4 は？"]) {
      expect(isolateMathRuns(text)).toBe(text);
    }
  });

  it("isolates expressions inside Arabic text and keeps trailing punctuation outside", () => {
    expect(isolateMathRuns("كم يساوي 3 + 4؟")).toBe(`كم يساوي ${LRI}3 + 4${PDI}؟`);
    expect(isolateMathRuns("احسب 12 − 5 = ?")).toBe(`احسب ${LRI}12 − 5 =${PDI} ?`);
    expect(isolateMathRuns("الناتج -3.")).toBe(`الناتج ${LRI}-3${PDI}.`);
    expect(isolateMathRuns("كم يساوي ٣ × ٤؟")).toBe(`كم يساوي ${LRI}٣ × ٤${PDI}؟`);
  });

  it("does not wrap plain numbers that need no isolation", () => {
    expect(isolateMathRuns("لدي 5 تفاحات")).toBe("لدي 5 تفاحات");
  });

  it("detects strong right-to-left text", () => {
    expect(hasStrongRtl("مرحبا")).toBe(true);
    expect(hasStrongRtl("שלום")).toBe(true);
    expect(hasStrongRtl("नमस्ते 3 + 4")).toBe(false);
  });
});

describe("locale digits", () => {
  it("normalizes Devanagari, Bengali and full-width digits", () => {
    expect(normalizeDigits("१२३")).toBe("123");
    expect(normalizeDigits("৪৫")).toBe("45");
    expect(normalizeDigits("１２．５")).toBe("12.5");
  });

  it("parses numbers typed with locale digits", () => {
    expect(parseLocaleNumber("१.५", "hi")).toEqual({ ok: true, value: 1.5 });
    expect(parseLocaleNumber("１２．５", "ja")).toEqual({ ok: true, value: 12.5 });
    expect(parseLocaleNumber("－３", "ja")).toEqual({ ok: true, value: -3 });
    expect(parseLocaleNumber("2,5", "de")).toEqual({ ok: true, value: 2.5 });
    expect(parseLocaleNumber("٢٫٥", "ar")).toEqual({ ok: true, value: 2.5 });
  });
});
