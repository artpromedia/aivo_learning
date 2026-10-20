/**
 * Locale-aware, metric-aware number formatting (UX pack 2026-10-19, A-2 /
 * UX-07). SHARED by both admin surfaces so a chart's axis ticks, its totals,
 * its legend, its insight sentence and its "View as table" output all format
 * the SAME number the SAME way.
 *
 * Two rules this module exists to enforce:
 *
 *   1. The metric DEFINITION decides the presentation — a percentage, a
 *      count, a duration and a currency amount differ in unit and precision,
 *      and that difference travels in the view model as a `MetricFormat`
 *      rather than being re-guessed by each component.
 *   2. A missing value is never dressed up as a number. `null`, `undefined`,
 *      `NaN` and ±Infinity all format to `null`, so the caller renders its
 *      state word ("Unavailable", "No observations") instead of "0",
 *      "NaN" or "undefined".
 *
 * Pure: no React, no DOM, no ambient locale — the caller passes the locale
 * it actually renders in (next-intl's active locale on the customer console,
 * the control plane's pinned "en-US").
 */

export type MetricKind =
  /** Whole things: learners, accounts, messages. Never fractional. */
  | "count"
  /** Percentage POINTS (0–100), e.g. 87 → "87%". */
  | "percent"
  /** A currency amount in major units (dollars, not cents). */
  | "currency"
  /** A duration measured in milliseconds. */
  | "duration_ms"
  /** A continuous measure shown with fixed fractional precision. */
  | "decimal";

export const METRIC_KINDS: readonly MetricKind[] = ["count", "percent", "currency", "duration_ms", "decimal"] as const;

export interface MetricFormat {
  kind: MetricKind;
  /** ISO 4217 code; required meaning only for `currency` (defaults to USD). */
  currency?: string;
  /**
   * Maximum fraction digits. Defaults per kind: count 0, percent 0,
   * currency 0, duration_ms 0, decimal 1. A count ignores this — counts
   * are whole by definition.
   */
  precision?: number;
}

export interface FormatOptions {
  /**
   * Compact notation ("1.2K", "3.4M") for space-constrained ticks. Exact
   * values (tables, totals) must not use it — compact loses information.
   */
  compact?: boolean;
  /** Prefix a sign for positive values (deltas). */
  signed?: boolean;
}

export const DEFAULT_FORMAT_LOCALE = "en-US";

/** Well-known formats so builders name a metric instead of re-deriving options. */
export const METRIC_FORMATS = {
  count: { kind: "count" },
  percent: { kind: "percent" },
  percent1: { kind: "percent", precision: 1 },
  usd: { kind: "currency", currency: "USD" },
  durationMs: { kind: "duration_ms" },
  decimal1: { kind: "decimal", precision: 1 },
} as const satisfies Record<string, MetricFormat>;

const DEFAULT_PRECISION: Record<MetricKind, number> = {
  count: 0,
  percent: 0,
  currency: 0,
  duration_ms: 0,
  decimal: 1,
};

/**
 * Canonicalize an untrusted locale tag. An invalid or empty tag falls back
 * to `fallback` rather than throwing inside a render.
 */
export function resolveFormatLocale(locale: string | null | undefined, fallback: string = DEFAULT_FORMAT_LOCALE): string {
  if (!locale) return fallback;
  try {
    const [canonical] = Intl.getCanonicalLocales(locale);
    if (!canonical) return fallback;
    return Intl.NumberFormat.supportedLocalesOf([canonical]).length > 0 ? canonical : fallback;
  } catch {
    return fallback;
  }
}

/** True for a value that may be rendered as a number. */
export function isRenderableNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clampPrecision(p: number | undefined, kind: MetricKind): number {
  if (kind === "count") return 0;
  const raw = p ?? DEFAULT_PRECISION[kind];
  if (!Number.isFinite(raw)) return DEFAULT_PRECISION[kind];
  return Math.max(0, Math.min(6, Math.trunc(raw)));
}

function numberFormatOptions(format: MetricFormat, options: FormatOptions): Intl.NumberFormatOptions {
  const digits = clampPrecision(format.precision, format.kind);
  const base: Intl.NumberFormatOptions = {
    minimumFractionDigits: format.kind === "decimal" ? digits : 0,
    maximumFractionDigits: digits,
    ...(options.compact ? { notation: "compact", compactDisplay: "short" } : {}),
    ...(options.signed ? { signDisplay: "exceptZero" } : {}),
  };
  switch (format.kind) {
    case "percent":
      return { ...base, style: "percent" };
    case "currency":
      return { ...base, style: "currency", currency: (format.currency ?? "USD").toUpperCase() };
    case "duration_ms":
      return { ...base, style: "unit", unit: "millisecond", unitDisplay: "short" };
    default:
      return base;
  }
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(locale: string, format: MetricFormat, options: FormatOptions): Intl.NumberFormat {
  const key = `${locale}|${format.kind}|${format.currency ?? ""}|${format.precision ?? ""}|${options.compact ? 1 : 0}|${options.signed ? 1 : 0}`;
  let nf = formatterCache.get(key);
  if (!nf) {
    try {
      nf = new Intl.NumberFormat(locale, numberFormatOptions(format, options));
    } catch {
      // An unknown currency code or unit must not take the page down.
      // Keep the metric's own precision; only the unit/currency is dropped.
      const digits = clampPrecision(format.precision, format.kind);
      nf = new Intl.NumberFormat(locale, { ...numberFormatOptions({ kind: "decimal", precision: digits }, options), minimumFractionDigits: 0 });
    }
    formatterCache.set(key, nf);
  }
  return nf;
}

/**
 * Format one metric value for display, or `null` when the value is not a
 * renderable number (the caller then shows its state word — never "0").
 */
export function formatMetric(
  value: number | null | undefined,
  format: MetricFormat,
  locale: string,
  options: FormatOptions = {},
): string | null {
  if (!isRenderableNumber(value)) return null;
  const resolved = resolveFormatLocale(locale);
  // Percent is carried as POINTS (87 = 87%); Intl's percent style expects a ratio.
  const input = format.kind === "percent" ? value / 100 : format.kind === "count" ? Math.round(value) : value;
  return formatterFor(resolved, format, options).format(input);
}

/**
 * Format with a caller-supplied word for the non-renderable case — the
 * convenience for table cells and summaries that must always print text.
 */
export function formatMetricOr(
  value: number | null | undefined,
  format: MetricFormat,
  locale: string,
  missingLabel: string,
  options: FormatOptions = {},
): string {
  return formatMetric(value, format, locale, options) ?? missingLabel;
}

/**
 * Axis tick values for a 0-based value axis, formatted for the metric.
 * Ticks are evenly spaced from 0 to `max` (inclusive); `count` is the number
 * of tick marks (≥ 2). Compact notation is applied only when the formatted
 * full value would exceed `compactAbove` characters, so small axes stay exact.
 */
export function formatAxisTicks(
  max: number,
  format: MetricFormat,
  locale: string,
  opts: { count?: number; compactAbove?: number } = {},
): Array<{ value: number; label: string }> {
  const count = Math.max(2, Math.trunc(opts.count ?? 3));
  const rawTop = isRenderableNumber(max) && max > 0 ? max : 1;
  // Whole-number axes need at least one unit per gap, or rounding repeats a tick.
  const top = format.kind === "count" ? Math.max(Math.ceil(rawTop), count - 1) : rawTop;
  const compactAbove = opts.compactAbove ?? 6;
  const fullTop = formatMetric(top, format, locale) ?? "";
  const compact = fullTop.length > compactAbove;
  return Array.from({ length: count }, (_, i) => {
    const raw = (top * i) / (count - 1);
    const value = format.kind === "count" ? Math.round(raw) : raw;
    return { value, label: formatMetric(value, format, locale, { compact }) ?? "" };
  });
}
