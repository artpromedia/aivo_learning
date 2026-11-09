/**
 * Chart edge-case catalog (UX pack 2026-10-19, A-2 acceptance).
 *
 * The SAME synthetic series shapes drive the rendering regression suites of
 * both chart kits (apps/web AdminCharts and apps/platform-admin ui/charts)
 * and the data-contract tests here, so "all-null", "singleton" or "sparse"
 * means one thing everywhere. Every value is synthetic and every label says
 * so; nothing here is product data and no production code path imports it.
 *
 * Each case names the truthful presentation it requires, so a regression
 * test asserts behavior, not markup.
 */
import type { CategoryPresentation, SeriesValue } from "./chart-series.js";

export interface TrendCase {
  id: string;
  /** What a truthful rendering must show. */
  expectation: string;
  labels: string[];
  series: Array<{ label: string; values: SeriesValue[] }>;
  /** Observed (index) points that must each carry a visible marker. */
  mustMark: number[][];
}

export interface CategoryCase {
  id: string;
  expectation: string;
  presentation: CategoryPresentation;
  data: Array<{ label: string; value: number }>;
}

/** 32 consecutive ISO day keys from 2026-01-01 (synthetic window). */
function dayKeys(count: number, startUtc = Date.UTC(2026, 0, 1)): string[] {
  return Array.from({ length: count }, (_, i) => new Date(startUtc + i * 86_400_000).toISOString().slice(0, 10));
}

const DAYS_32 = dayKeys(32);
const nulls = (n: number): SeriesValue[] => Array.from({ length: n }, () => null);

export const TREND_CASES: readonly TrendCase[] = [
  {
    id: "all-null",
    expectation: "No observations: render the empty/no-observation state, never a flat zero line.",
    labels: DAYS_32,
    series: [{ label: "Synthetic series A", values: nulls(32) }],
    mustMark: [[]],
  },
  {
    id: "all-zero",
    expectation: "Observed zeros: a real line at the baseline with exact zeros in the table.",
    labels: DAYS_32,
    series: [{ label: "Synthetic series A", values: DAYS_32.map(() => 0) }],
    mustMark: [[0, 31]],
  },
  {
    id: "singleton",
    expectation: "One label, one value: a visible marker, no line, value in the table.",
    labels: ["2026-01-01"],
    series: [{ label: "Synthetic series A", values: [7] }],
    mustMark: [[0]],
  },
  {
    id: "sparse-isolated-index-1",
    expectation:
      "32 labels, only index 1 observed: the isolated observation must render as a marker; every other day is a gap, not zero.",
    labels: DAYS_32,
    series: [{ label: "Synthetic series A", values: nulls(32).map((_, i) => (i === 1 ? 5 : null)) }],
    mustMark: [[1]],
  },
  {
    id: "mixed-gaps",
    expectation:
      "Multi-point segments draw lines; isolated points and every segment end keep markers; gaps stay gaps.",
    labels: DAYS_32,
    series: [
      {
        label: "Synthetic series A",
        // segments: [0..3], [6], [9..20], [24..25], [31]
        values: DAYS_32.map((_, i) =>
          (i >= 0 && i <= 3) || i === 6 || (i >= 9 && i <= 20) || (i >= 24 && i <= 25) || i === 31 ? (i % 7) + 1 : null,
        ),
      },
      {
        label: "Synthetic series B",
        // a second series whose gaps do not align with A's
        values: DAYS_32.map((_, i) => (i % 5 === 2 ? null : (i % 4) * 2)),
      },
    ],
    mustMark: [
      [0, 3, 6, 9, 20, 24, 25, 31],
      [0, 1, 3, 6, 8, 11, 13, 16, 18, 21, 23, 26, 28, 31],
    ],
  },
  {
    id: "large-numbers",
    expectation: "Values in the millions: axis ticks stay legible (compact where needed); the table shows exact values.",
    labels: dayKeys(7),
    series: [{ label: "Synthetic series A", values: [1_250_000, 1_340_500, 980_250, 2_400_000, 2_399_999, 3_100_000, 12_750_000] }],
    mustMark: [[0, 6]],
  },
] as const;

export const CATEGORY_CASES: readonly CategoryCase[] = [
  {
    id: "all-zero",
    expectation: "Every category is zero: an empty state, not a zero-height chart that looks like a rendering failure.",
    presentation: "empty",
    data: [
      { label: "Synthetic A", value: 0 },
      { label: "Synthetic B", value: 0 },
      { label: "Synthetic C", value: 0 },
    ],
  },
  {
    id: "long-labels",
    expectation:
      "Long category names: the full name and its exact value stay readable (wrapped, horizontal, or ranked list) — never truncated with the value hidden.",
    presentation: "ranked",
    data: [
      { label: "Synthetic Unified School District Northern Campus Annex", value: 128 },
      { label: "Synthetic Elementary Academy for Integrated Learning", value: 64 },
      { label: "Synthetic Middle School of Science and Technology", value: 32 },
      { label: "Synthetic High School Early College Program Site", value: 16 },
      { label: "Synthetic Alternative Education Center West", value: 8 },
    ],
  },
  {
    id: "many-categories",
    expectation:
      "Twelve categories: a comparison view (ranked list or horizontal bars) with explicit counts; no merged 'other' bucket.",
    presentation: "ranked",
    data: Array.from({ length: 12 }, (_, i) => ({ label: `Synthetic category ${String.fromCharCode(65 + i)}`, value: (12 - i) * 3 })),
  },
  {
    id: "large-numbers",
    expectation: "Values in the millions: values remain exact in labels/tables; ticks may be compact.",
    presentation: "bars",
    data: [
      { label: "Synthetic A", value: 12_750_000 },
      { label: "Synthetic B", value: 3_100_000 },
      { label: "Synthetic C", value: 980_250 },
    ],
  },
  {
    id: "singleton",
    expectation: "One category: its value is visible; a part-to-whole ring is a full ring, not a degenerate arc.",
    presentation: "bars",
    data: [{ label: "Synthetic A", value: 42 }],
  },
] as const;
