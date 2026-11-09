import { describe, expect, it } from "vitest";
import { CATEGORY_CASES, TREND_CASES } from "./chart-cases.js";
import {
  categoryPresentation,
  hasObservations,
  isolatedIndices,
  markerIndices,
  observedSegments,
  tickIndices,
  validateCategoryData,
  validateTrendSeries,
} from "./chart-series.js";

const trendCase = (id: string) => TREND_CASES.find((c) => c.id === id)!;
const categoryCase = (id: string) => CATEGORY_CASES.find((c) => c.id === id)!;

describe("observedSegments — gaps break runs, never become zero", () => {
  it("splits on null and non-finite values", () => {
    expect(observedSegments([1, 2, null, 3, Number.NaN, 4, 5, 6])).toEqual([
      { start: 0, end: 1 },
      { start: 3, end: 3 },
      { start: 5, end: 7 },
    ]);
  });

  it("an all-null series has no segments and no observations", () => {
    const c = trendCase("all-null");
    expect(observedSegments(c.series[0].values)).toEqual([]);
    expect(hasObservations(c.series[0].values)).toBe(false);
  });

  it("observed zeros ARE observations", () => {
    const c = trendCase("all-zero");
    expect(hasObservations(c.series[0].values)).toBe(true);
    expect(observedSegments(c.series[0].values)).toEqual([{ start: 0, end: 31 }]);
  });
});

describe("markerIndices — reducing density never erases data", () => {
  it("UX-06 regression: 32 labels, only index 1 observed → index 1 is marked", () => {
    const c = trendCase("sparse-isolated-index-1");
    expect(c.labels).toHaveLength(32);
    expect(isolatedIndices(c.series[0].values)).toEqual([1]);
    expect(markerIndices(c.series[0].values, 16)).toEqual([1]);
    // Even a zero budget keeps the isolated observation.
    expect(markerIndices(c.series[0].values, 0)).toEqual([1]);
  });

  for (const c of TREND_CASES) {
    it(`${c.id}: every mandatory point keeps a marker at any budget`, () => {
      c.series.forEach((s, si) => {
        for (const budget of [0, 4, 16, 64]) {
          const marks = markerIndices(s.values, budget);
          for (const i of c.mustMark[si]) expect(marks).toContain(i);
          // Markers only ever sit on observed points.
          for (const i of marks) expect(Number.isFinite(s.values[i] as number)).toBe(true);
        }
      });
    });
  }

  for (const c of CATEGORY_CASES) {
    it(`${c.id}: category presentation matches the rendering fixture`, () => {
      expect(categoryPresentation(c.data)).toBe(c.presentation);
    });
  }

  it("samples interior points up to the budget", () => {
    const values = Array.from({ length: 100 }, (_, i) => i);
    const marks = markerIndices(values, 10);
    expect(marks[0]).toBe(0);
    expect(marks[marks.length - 1]).toBe(99);
    expect(marks.length).toBeLessThanOrEqual(10);
    expect(new Set(marks).size).toBe(marks.length);
  });
});

describe("tickIndices", () => {
  it("keeps both endpoints and caps the count", () => {
    expect(tickIndices(32, 5)).toEqual([0, 8, 16, 23, 31]);
    expect(tickIndices(3, 5)).toEqual([0, 1, 2]);
    expect(tickIndices(1, 5)).toEqual([0]);
    expect(tickIndices(0, 5)).toEqual([]);
    expect(tickIndices(10, 1)).toEqual([0, 9]);
  });
});

describe("validateTrendSeries — the builder boundary", () => {
  it("accepts every catalog trend case", () => {
    for (const c of TREND_CASES) {
      expect(validateTrendSeries(c, { dayKeys: "iso", contiguousDays: true }).ok, c.id).toBe(true);
    }
  });

  it("flags labels/values misalignment", () => {
    const r = validateTrendSeries({ labels: ["a", "b", "c"], series: [{ label: "S", values: [1, 2] }] });
    expect(r.ok).toBe(false);
    expect(r.issues).toContainEqual({ code: "length_mismatch", series: "S", expected: 3, actual: 2 });
  });

  it("flags NaN/Infinity that a presentation fallback leaked", () => {
    const r = validateTrendSeries({ labels: ["a", "b"], series: [{ label: "S", values: [Number.NaN, Number.POSITIVE_INFINITY] }] });
    expect(r.issues.map((i) => i.code)).toEqual(["non_finite", "non_finite"]);
  });

  it("treats null as a legitimate gap unless the source guarantees completeness", () => {
    const input = { labels: ["a", "b"], series: [{ label: "S", values: [1, null] }] };
    expect(validateTrendSeries(input).ok).toBe(true);
    expect(validateTrendSeries(input, { allowGaps: false }).issues).toEqual([{ code: "unexpected_gap", series: "S", index: 1 }]);
  });

  it("flags negative counts, duplicate labels and bad day keys", () => {
    const r = validateTrendSeries(
      { labels: ["2026-01-01", "2026-01-01", "2026-02-31", "2026-01-05"], series: [{ label: "S", values: [1, -1, 2, 3] }] },
      { dayKeys: "iso", contiguousDays: true },
    );
    const codes = r.issues.map((i) => i.code);
    expect(codes).toContain("duplicate_label");
    expect(codes).toContain("day_order");
    expect(codes).toContain("invalid_day_key");
    expect(codes).toContain("negative_value");
  });

  it("enforces contiguity only when asked (no silent padding)", () => {
    const input = { labels: ["2026-01-01", "2026-01-03"], series: [{ label: "S", values: [1, 2] }] };
    expect(validateTrendSeries(input, { dayKeys: "iso" }).ok).toBe(true);
    expect(validateTrendSeries(input, { dayKeys: "iso", contiguousDays: true }).issues).toEqual([
      { code: "non_contiguous_days", index: 1 },
    ]);
  });

  it("accepts MM-DD keys when the panel carries month-day labels", () => {
    expect(validateTrendSeries({ labels: ["01-01", "01-02"], series: [] }, { dayKeys: "month-day" }).ok).toBe(true);
    expect(validateTrendSeries({ labels: ["Jan 1"], series: [] }, { dayKeys: "month-day" }).ok).toBe(false);
  });
});

describe("validateCategoryData + categoryPresentation", () => {
  it("accepts every catalog category case", () => {
    for (const c of CATEGORY_CASES) expect(validateCategoryData(c.data).ok, c.id).toBe(true);
  });

  it("flags empty/duplicate labels and non-finite values", () => {
    const r = validateCategoryData([
      { label: "", value: 1 },
      { label: "A", value: Number.NaN },
      { label: "A", value: 2 },
    ]);
    expect(r.issues.map((i) => i.code)).toEqual(["empty_label", "non_finite", "duplicate_label"]);
  });

  it("all-zero is empty, never a zero-height chart", () => {
    expect(categoryPresentation(categoryCase("all-zero").data)).toBe("empty");
  });

  it("many categories → ranked comparison, never a merged donut", () => {
    expect(categoryPresentation(categoryCase("many-categories").data, { partToWhole: true })).toBe("ranked");
  });

  it("long labels with several categories → ranked list keeps names + values", () => {
    expect(categoryPresentation(categoryCase("long-labels").data)).toBe("ranked");
  });

  it("a small valid part-to-whole may be a donut; otherwise bars", () => {
    const small = categoryCase("large-numbers").data;
    expect(categoryPresentation(small, { partToWhole: true })).toBe("donut");
    expect(categoryPresentation(small)).toBe("bars");
    expect(categoryPresentation([{ label: "A", value: -1 }])).toBe("invalid");
  });
});
