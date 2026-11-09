import { describe, expect, it } from "vitest";
import {
  METRIC_FORMATS,
  formatAxisTicks,
  formatMetric,
  formatMetricOr,
  resolveFormatLocale,
} from "./metric-format.js";

describe("formatMetric — missing values never become numbers", () => {
  for (const bad of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    it(`formats ${String(bad)} to null for every kind`, () => {
      for (const f of Object.values(METRIC_FORMATS)) {
        expect(formatMetric(bad as number | null | undefined, f, "en-US")).toBeNull();
      }
    });
  }

  it("formatMetricOr prints the caller's state word instead of 0", () => {
    expect(formatMetricOr(null, METRIC_FORMATS.count, "en-US", "Unavailable")).toBe("Unavailable");
    expect(formatMetricOr(0, METRIC_FORMATS.count, "en-US", "Unavailable")).toBe("0");
  });
});

describe("formatMetric — metric-specific presentation", () => {
  it("counts are whole and grouped per locale", () => {
    expect(formatMetric(1234567, METRIC_FORMATS.count, "en-US")).toBe("1,234,567");
    expect(formatMetric(1234567, METRIC_FORMATS.count, "de-DE")).toBe("1.234.567");
    expect(formatMetric(2.6, METRIC_FORMATS.count, "en-US")).toBe("3");
  });

  it("percent values are carried as points (87 → 87%)", () => {
    expect(formatMetric(87, METRIC_FORMATS.percent, "en-US")).toBe("87%");
    expect(formatMetric(87.25, METRIC_FORMATS.percent1, "en-US")).toBe("87.3%");
    expect(formatMetric(0, METRIC_FORMATS.percent, "en-US")).toBe("0%");
  });

  it("currency uses the metric's code and locale placement", () => {
    expect(formatMetric(1234, METRIC_FORMATS.usd, "en-US")).toBe("$1,234");
    const fr = formatMetric(1234, METRIC_FORMATS.usd, "fr-FR");
    expect(fr).toMatch(/1\s?234/);
    expect(fr).toContain("$");
  });

  it("durations carry their unit", () => {
    expect(formatMetric(420, METRIC_FORMATS.durationMs, "en-US")).toBe("420 ms");
  });

  it("decimals keep fixed precision", () => {
    expect(formatMetric(3, METRIC_FORMATS.decimal1, "en-US")).toBe("3.0");
    expect(formatMetric(3.14159, { kind: "decimal", precision: 2 }, "en-US")).toBe("3.14");
  });

  it("signed deltas show the sign except at zero", () => {
    expect(formatMetric(12, METRIC_FORMATS.percent, "en-US", { signed: true })).toBe("+12%");
    expect(formatMetric(-3, METRIC_FORMATS.percent, "en-US", { signed: true })).toBe("-3%");
    expect(formatMetric(0, METRIC_FORMATS.percent, "en-US", { signed: true })).toBe("0%");
  });

  it("compact notation is opt-in", () => {
    expect(formatMetric(12_750_000, METRIC_FORMATS.count, "en-US", { compact: true })).toBe("13M");
    expect(formatMetric(12_750_000, METRIC_FORMATS.count, "en-US")).toBe("12,750,000");
  });

  it("an invalid currency code degrades instead of throwing", () => {
    expect(formatMetric(5, { kind: "currency", currency: "NOT-A-CODE" }, "en-US")).toBe("5");
  });
});

describe("resolveFormatLocale", () => {
  it("canonicalizes and falls back on junk", () => {
    expect(resolveFormatLocale("EN-us")).toBe("en-US");
    expect(resolveFormatLocale("ar")).toBe("ar");
    expect(resolveFormatLocale("")).toBe("en-US");
    expect(resolveFormatLocale(null)).toBe("en-US");
    expect(resolveFormatLocale("not a locale!!")).toBe("en-US");
  });

  it("every supported product locale formats", () => {
    for (const locale of ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) {
      expect(formatMetric(1000, METRIC_FORMATS.count, locale)).toBeTruthy();
    }
  });
});

describe("formatAxisTicks", () => {
  it("spans 0..max with formatted labels", () => {
    expect(formatAxisTicks(100, METRIC_FORMATS.percent, "en-US")).toEqual([
      { value: 0, label: "0%" },
      { value: 50, label: "50%" },
      { value: 100, label: "100%" },
    ]);
  });

  it("goes compact only when the full label is long", () => {
    const small = formatAxisTicks(500, METRIC_FORMATS.count, "en-US");
    expect(small.map((t) => t.label)).toEqual(["0", "250", "500"]);
    const big = formatAxisTicks(20_000_000, METRIC_FORMATS.count, "en-US");
    expect(big.map((t) => t.label)).toEqual(["0", "10M", "20M"]);
  });

  it("never yields a non-numeric axis for a degenerate max", () => {
    expect(formatAxisTicks(Number.NaN, METRIC_FORMATS.count, "en-US").map((t) => t.label)).toEqual(["0", "1", "2"]);
    expect(formatAxisTicks(1, METRIC_FORMATS.count, "en-US").map((t) => t.label)).toEqual(["0", "1", "2"]);
  });
});
