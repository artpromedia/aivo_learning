/**
 * Chart DATA contract (UX pack 2026-10-19, A-2 / UX-06). Pure, shared by both
 * admin surfaces. UI-specific pixel geometry stays app-owned; this module
 * owns truth: which values may be drawn, which points must stay visible, and
 * whether a series is well-formed enough to draw at all.
 *
 * Rules encoded here:
 *
 *   - An unobserved point (`null`) is a GAP. It is never turned into 0 to make
 *     a line continuous, and it never becomes "NaN"/"undefined" in a label.
 *   - Reducing marker density must not erase data: every isolated observation
 *     and both ends of every observed segment always keep a marker. (The
 *     inspected trend charts drew lines only for segments of 2+ points and
 *     markers only at sampled indices, so a lone observation at index 1 of a
 *     32-day series rendered as nothing at all.)
 *   - A malformed series (labels and values misaligned, non-finite numbers,
 *     out-of-order day keys) is a contract violation at the BUILDER boundary.
 *     The builder reports it as an unreadable panel instead of letting the
 *     component draw something plausible-looking and wrong.
 */

export type SeriesValue = number | null;

/** A contiguous run of observed (renderable) points, inclusive indices. */
export interface ObservedSegment {
  start: number;
  end: number;
}

function observed(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Split a series into contiguous observed runs. Non-renderable entries
 * (null, NaN, ±Infinity) break the run — they are gaps, not zeros.
 */
export function observedSegments(values: ReadonlyArray<SeriesValue>): ObservedSegment[] {
  const segments: ObservedSegment[] = [];
  let start = -1;
  for (let i = 0; i < values.length; i++) {
    if (observed(values[i])) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      segments.push({ start, end: i - 1 });
      start = -1;
    }
  }
  if (start !== -1) segments.push({ start, end: values.length - 1 });
  return segments;
}

/** Indices of observations with no observed neighbour (a segment of length 1). */
export function isolatedIndices(values: ReadonlyArray<SeriesValue>): number[] {
  return observedSegments(values)
    .filter((s) => s.start === s.end)
    .map((s) => s.start);
}

/**
 * Which points get a marker when density must be reduced.
 *
 * Mandatory (always kept, even over budget): both ends of every observed
 * segment — which includes every isolated observation. Then interior
 * observed points are sampled at an even stride so the total stays near
 * `maxMarkers`. Returned sorted ascending, unique.
 */
export function markerIndices(values: ReadonlyArray<SeriesValue>, maxMarkers = 16): number[] {
  const segments = observedSegments(values);
  const keep = new Set<number>();
  for (const s of segments) {
    keep.add(s.start);
    keep.add(s.end);
  }
  const interior: number[] = [];
  for (const s of segments) {
    for (let i = s.start + 1; i < s.end; i++) interior.push(i);
  }
  const budget = Math.max(0, Math.trunc(maxMarkers) - keep.size);
  if (budget > 0 && interior.length > 0) {
    if (interior.length <= budget) {
      for (const i of interior) keep.add(i);
    } else {
      const stride = interior.length / budget;
      for (let k = 0; k < budget; k++) keep.add(interior[Math.floor(k * stride)]);
    }
  }
  return [...keep].sort((a, b) => a - b);
}

/**
 * Evenly spaced label indices for an axis with `count` labels, always
 * including the first and last, capped at `maxTicks` (≥ 2). Used to thin
 * x-axis labels at narrow widths without dropping the range endpoints.
 */
export function tickIndices(count: number, maxTicks: number): number[] {
  const n = Math.max(0, Math.trunc(count));
  if (n === 0) return [];
  if (n === 1) return [0];
  const cap = Math.max(2, Math.trunc(maxTicks));
  if (n <= cap) return Array.from({ length: n }, (_, i) => i);
  const out = new Set<number>();
  for (let k = 0; k < cap; k++) out.add(Math.round((k * (n - 1)) / (cap - 1)));
  return [...out].sort((a, b) => a - b);
}

/** True when the series carries at least one renderable observation. */
export function hasObservations(values: ReadonlyArray<SeriesValue>): boolean {
  return values.some(observed);
}

// ---------------------------------------------------------------------------
// Validation at the builder boundary
// ---------------------------------------------------------------------------

export type SeriesIssueCode =
  | "length_mismatch" //    a series has a different length than the labels
  | "non_finite" //         NaN / ±Infinity (a presentation fallback leaked)
  | "unexpected_gap" //     null where the owning source guarantees completeness
  | "negative_value" //     a count/share below zero
  | "duplicate_label" //    two points/categories claim the same label
  | "empty_label" //        a category with no name
  | "invalid_day_key" //    a label that is not a YYYY-MM-DD day key
  | "day_order" //          day keys not strictly ascending
  | "non_contiguous_days"; // a missing day where the source guarantees a dense series

export interface SeriesIssue {
  code: SeriesIssueCode;
  /** Series label (trend) — absent for label-level and category issues. */
  series?: string;
  index?: number;
  expected?: number;
  actual?: number;
}

export interface SeriesValidation {
  ok: boolean;
  issues: SeriesIssue[];
}

export interface TrendValidationOptions {
  /**
   * Gaps (null) are legitimate unobserved points (default true). Set false
   * ONLY where the owning service guarantees a complete series — a null
   * there is a contract violation, not a gap to draw.
   */
  allowGaps?: boolean;
  /** Values are counts/shares and must be ≥ 0 (default true). */
  nonNegative?: boolean;
  /** Labels are ISO day keys (YYYY-MM-DD, or MM-DD when `dayKeyFormat` says so). */
  dayKeys?: "iso" | "month-day" | false;
  /** Day keys must be consecutive calendar days (requires dayKeys: "iso"). */
  contiguousDays?: boolean;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_DAY = /^(\d{2})-(\d{2})$/;

function isoDayMs(key: string): number | null {
  const m = ISO_DAY.exec(key);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(ms);
  // Reject roll-overs like 2026-02-31.
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return ms;
}

/** Validate a multi-series trend before it reaches a chart. */
export function validateTrendSeries(
  input: { labels: readonly string[]; series: ReadonlyArray<{ label: string; values: ReadonlyArray<SeriesValue> }> },
  opts: TrendValidationOptions = {},
): SeriesValidation {
  const { allowGaps = true, nonNegative = true, dayKeys = false, contiguousDays = false } = opts;
  const issues: SeriesIssue[] = [];
  const n = input.labels.length;

  const seen = new Set<string>();
  let prevMs: number | null = null;
  input.labels.forEach((label, index) => {
    if (seen.has(label)) issues.push({ code: "duplicate_label", index });
    seen.add(label);
    if (dayKeys === "iso") {
      const ms = isoDayMs(label);
      if (ms === null) {
        issues.push({ code: "invalid_day_key", index });
        prevMs = null;
        return;
      }
      if (prevMs !== null) {
        if (ms <= prevMs) issues.push({ code: "day_order", index });
        else if (contiguousDays && ms - prevMs !== 86_400_000) issues.push({ code: "non_contiguous_days", index });
      }
      prevMs = ms;
    } else if (dayKeys === "month-day" && !MONTH_DAY.test(label)) {
      issues.push({ code: "invalid_day_key", index });
    }
  });

  for (const s of input.series) {
    if (s.values.length !== n) {
      issues.push({ code: "length_mismatch", series: s.label, expected: n, actual: s.values.length });
    }
    s.values.forEach((v, index) => {
      if (v === null || v === undefined) {
        if (!allowGaps) issues.push({ code: "unexpected_gap", series: s.label, index });
        return;
      }
      if (typeof v !== "number" || !Number.isFinite(v)) {
        issues.push({ code: "non_finite", series: s.label, index });
        return;
      }
      if (nonNegative && v < 0) issues.push({ code: "negative_value", series: s.label, index });
    });
  }
  return { ok: issues.length === 0, issues };
}

/** Validate category data (bars / donut slices) before it reaches a chart. */
export function validateCategoryData(
  data: ReadonlyArray<{ label: string; value: number }>,
  opts: { nonNegative?: boolean } = {},
): SeriesValidation {
  const { nonNegative = true } = opts;
  const issues: SeriesIssue[] = [];
  const seen = new Set<string>();
  data.forEach((d, index) => {
    if (!d.label || d.label.trim() === "") issues.push({ code: "empty_label", index });
    else if (seen.has(d.label)) issues.push({ code: "duplicate_label", index });
    seen.add(d.label);
    if (typeof d.value !== "number" || !Number.isFinite(d.value)) issues.push({ code: "non_finite", index });
    else if (nonNegative && d.value < 0) issues.push({ code: "negative_value", index });
  });
  return { ok: issues.length === 0, issues };
}

/** The reason code a builder attaches when it withholds a malformed series. */
export const INVALID_SERIES_REASON = "invalid_series";

/**
 * Presentation guidance for a category dataset (UX pack A-2: "part-to-whole
 * views only for valid totals and a manageable set of categories").
 *
 *   - "donut"   — a valid part-to-whole: total > 0, ≤ maxSlices categories;
 *   - "bars"    — too many categories for a ring: compare with explicit counts;
 *   - "ranked"  — so many (or such long-labelled) categories that a compact
 *                 ranked list with visible values reads better than bars;
 *   - "empty"   — nothing to draw (all zero / no categories);
 *   - "invalid" — the data fails validation; do not draw it.
 */
export type CategoryPresentation = "donut" | "bars" | "ranked" | "empty" | "invalid";

export function categoryPresentation(
  data: ReadonlyArray<{ label: string; value: number }>,
  opts: { partToWhole?: boolean; maxSlices?: number; maxBars?: number; longLabelChars?: number } = {},
): CategoryPresentation {
  const { partToWhole = false, maxSlices = 6, maxBars = 8, longLabelChars = 18 } = opts;
  if (!validateCategoryData(data).ok) return "invalid";
  const total = data.reduce((s, d) => s + d.value, 0);
  if (data.length === 0 || total === 0) return "empty";
  const longLabels = data.some((d) => d.label.length > longLabelChars);
  if (data.length > maxBars || (longLabels && data.length > 4)) return "ranked";
  if (partToWhole && data.length <= maxSlices) return "donut";
  return "bars";
}
