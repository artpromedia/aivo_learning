import { describe, it, expect, beforeEach } from "vitest";
import {
  formatNumber,
  formatPercent,
  formatCurrency,
  formatDate,
  formatRelativeTime,
  formatList,
  formatUnit,
  pluralCategory,
  pluralCategories,
  withLatinDigits,
  makeFormatters,
  __clearFormatterCache,
} from "./format.js";

beforeEach(() => __clearFormatterCache());

describe("number + currency formatting respects locale conventions", () => {
  it("uses the locale's decimal/grouping separators", () => {
    expect(formatNumber(1234.5, "en")).toBe("1,234.5");
    expect(formatNumber(1234.5, "de")).toBe("1.234,5");
    expect(formatNumber(1234.5, "fr")).toMatch(/1\s?234,5/u); // fr uses a narrow no-break space
  });

  it("preserves USD while localizing presentation (price stays canonical)", () => {
    expect(formatCurrency(3999, "USD", "en")).toBe("$39.99");
    // de/fr place the symbol after and use a decimal comma; assert structure, not exact glyph.
    expect(formatCurrency(3999, "USD", "de")).toMatch(/39,99/);
    expect(formatCurrency(3999, "USD", "de")).toMatch(/\$/);
  });

  it("formats percentages from a ratio", () => {
    expect(formatPercent(0.42, "en")).toBe("42%");
  });

  it("formats units (the brief's '60 minutes' example) per locale", () => {
    expect(formatUnit(60, "minute", "en")).toBe("60 minutes");
    expect(formatUnit(1, "minute", "en")).toBe("1 minute");
  });
});

describe("date + relative-time formatting", () => {
  const d = new Date(Date.UTC(2026, 2, 4, 12, 0, 0)); // 2026-03-04 — the brief's ambiguous date

  it("never renders an ambiguous numeric date — month names differ by locale", () => {
    const en = formatDate(d, "en", { dateStyle: "long", timeZone: "UTC" });
    const de = formatDate(d, "de", { dateStyle: "long", timeZone: "UTC" });
    expect(en).toContain("2026");
    expect(de).toContain("2026");
    expect(en).not.toBe(de); // "March 4, 2026" vs "4. März 2026"
  });

  it("formats relative time per locale", () => {
    expect(formatRelativeTime(-3, "day", "en")).toBe("3 days ago");
    expect(formatRelativeTime(-3, "day", "es")).toMatch(/hace 3 días/);
  });
});

describe("list formatting", () => {
  it("joins with the locale's conjunction", () => {
    expect(formatList(["Nova", "Sage", "Lingua"], "en")).toBe("Nova, Sage, and Lingua");
  });
});

describe("plural rules — Arabic has the full six categories", () => {
  it("selects CLDR categories correctly", () => {
    expect(pluralCategory(1, "en")).toBe("one");
    expect(pluralCategory(2, "en")).toBe("other");
    expect(pluralCategory(0, "ar")).toBe("zero");
    expect(pluralCategory(2, "ar")).toBe("two");
  });

  it("exposes the category set per locale", () => {
    expect(pluralCategories("ja")).toEqual(["other"]); // CJK: single category
    expect(pluralCategories("ar").length).toBeGreaterThanOrEqual(5);
  });
});

describe("Latin-digit override for codes/PINs", () => {
  it("appends the latn numbering system so codes/PINs/IDs stay Western-digit", () => {
    expect(withLatinDigits("ar")).toBe("ar-u-nu-latn");
    // Deterministic regardless of the host ICU's default Arabic numbering system.
    expect(new Intl.NumberFormat(withLatinDigits("ar")).resolvedOptions().numberingSystem).toBe(
      "latn",
    );
    expect(formatNumber(2026, withLatinDigits("ar"), { useGrouping: false })).toBe("2026");
  });
});

describe("makeFormatters bundle", () => {
  it("binds every formatter to one locale", () => {
    const f = makeFormatters("en");
    expect(f.number(1000)).toBe("1,000");
    expect(f.currency(500, "USD")).toBe("$5.00");
    expect(f.pluralCategory(1)).toBe("one");
  });
});
