/**
 * Shared pure helpers for the customer-admin view-model builders.
 * No React, no network — unit-tested with synthetic source results.
 *
 * Redesign invariants enforced here:
 *   - `provenanceOf` carries the CUSTOMER category alongside the internal
 *     source string; components render only the category (WS-H);
 *   - service failures never become attention items — the old
 *     one-warning-per-source helper is gone; incidents are derived once in
 *     the registry and rendered by the data status banner (WS-B);
 *   - the incident banner projection is customer-safe by construction: no
 *     failure domains, request ids, or internal source keys survive it.
 */
import {
  INVALID_SERIES_REASON,
  METRIC_FORMATS,
  isCountable,
  isReadable,
  validateCategoryData,
  validateTrendSeries,
  type AdminSourceResult,
  type MetricFormat,
  type OperationalIncident,
  MAX_PRIMARY_KPIS,
  sortAttentionBy,
} from "@aivo/admin-contracts";
import { categoryKeyOf } from "./source-categories";
import type {
  AttentionItemView,
  BarsPanelView,
  DonutPanelView,
  IncidentBannerView,
  IntlText,
  KpiView,
  MetricValue,
  TrendPanelView,
} from "./types";

/** Provenance spread for any view carrying source facts. */
export function provenanceOf(result: AdminSourceResult<unknown>): {
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory: IntlText;
} {
  return {
    source: result.source,
    readAt: result.readAt,
    ...(result.sourceAsOf ? { sourceAsOf: result.sourceAsOf } : {}),
    ...(result.snapshotAt ? { snapshotAt: result.snapshotAt } : {}),
    sourceCategory: { key: categoryKeyOf(result.customerSafeCategory) },
  };
}

/**
 * Format a count for display, honoring the successful-zero rule: a number
 * renders ONLY from a countable result; every other state yields null and
 * the card shows its state word. Deterministic en-US grouping — the visual
 * layer localizes numerals where the locale requires it.
 */
export function countValue<T>(
  result: AdminSourceResult<T> | undefined,
  pick: (data: T) => number | null | undefined,
): string | null {
  if (!result || !isCountable(result)) return null;
  const n = pick(result.data);
  if (n === null || n === undefined || Number.isNaN(n)) return null;
  return n.toLocaleString("en-US");
}

/** Same, but the raw number (for thresholds), null-propagating. */
export function countOf<T>(
  result: AdminSourceResult<T> | undefined,
  pick: (data: T) => number | null | undefined,
): number | null {
  if (!result || !isCountable(result)) return null;
  const n = pick(result.data);
  return n === null || n === undefined || Number.isNaN(n) ? null : n;
}

/**
 * Build a KPI from one source. `value` stays null whenever the state makes
 * a number dishonest; state travels so the card renders the state word.
 */
export function kpiFrom<T>(
  result: AdminSourceResult<T> | undefined,
  view: Omit<KpiView, "value" | "metric" | "state" | "source" | "readAt" | "sourceAsOf" | "snapshotAt" | "sourceCategory">,
  pick: (data: T) => number | null | undefined,
): KpiView | null {
  if (!result) return null; // source absent for this role — no widget at all
  const n = countOf(result, pick);
  return {
    ...view,
    value: countValue(result, pick),
    ...(n === null ? {} : { metric: metricOf(n) }),
    state: result.state,
    ...provenanceOf(result),
  };
}

/**
 * Raw number + format for locale-aware rendering, or undefined for a value
 * that must not render as a number (null / NaN / ±Infinity).
 */
export function metricOf(value: number | null | undefined, format: MetricFormat = METRIC_FORMATS.count): MetricValue | undefined {
  return typeof value === "number" && Number.isFinite(value) ? { value, format } : undefined;
}

// ---------------------------------------------------------------------------
// Series contract at the builder boundary (UX pack A-2)
// ---------------------------------------------------------------------------

/**
 * A daily trend from admin-svc arrives as a DENSE window of ISO day keys
 * with null for unobserved days. Anything else (misaligned values or
 * observation counts, non-finite numbers, missing/out-of-order days) is
 * withheld as an unreadable panel with a reason — never drawn as a
 * plausible wrong line, and gaps are never turned into zeros.
 */
export function withTrendContract(panel: TrendPanelView): TrendPanelView {
  if (!isReadable(panel.state) || panel.labels.length === 0) return panel;
  const check = validateTrendSeries(
    { labels: panel.labels, series: panel.series.map((s) => ({ label: s.label.key, values: s.values })) },
    { dayKeys: "iso", contiguousDays: true, allowGaps: true },
  );
  const observationsAligned = panel.observations === undefined || panel.observations.length === panel.labels.length;
  if (check.ok && observationsAligned) return panel;
  return {
    ...panel,
    state: "unavailable",
    reasonCode: INVALID_SERIES_REASON,
    insight: { key: "admin.dashboard.insight.notReadable" },
    labels: [],
    series: panel.series.map((s) => ({ ...s, values: [] })),
    ...(panel.observations ? { observations: [] } : {}),
  };
}

/** Category contract: every plotted value finite and non-negative. */
export function withCategoryContract<P extends BarsPanelView | DonutPanelView>(panel: P): P {
  if (!isReadable(panel.state)) return panel;
  const points = panel.kind === "bars" ? panel.data : panel.slices;
  const blocking = validateCategoryData(points.map((d, i) => ({ label: `#${i}`, value: d.value }))).issues.filter(
    (i) => i.code === "non_finite" || i.code === "negative_value",
  );
  if (blocking.length === 0) return panel;
  return {
    ...panel,
    state: "unavailable",
    reasonCode: INVALID_SERIES_REASON,
    insight: { key: "admin.dashboard.insight.notReadable" },
    ...(panel.kind === "bars" ? { data: [] } : { slices: [] }),
  };
}

/** Final KPI list: drop nulls, cap at six IN THE BUILDER (never CSS). */
export function finalizeKpis(kpis: Array<KpiView | null>): KpiView[] {
  return kpis.filter((k): k is KpiView => k !== null).slice(0, MAX_PRIMARY_KPIS);
}

/** Sort + return attention items using the shared severity ordering. */
export function finalizeAttention(items: AttentionItemView[]): AttentionItemView[] {
  return sortAttentionBy(items);
}

// ---------------------------------------------------------------------------
// Incident banner projection (WS-B/WS-C)
// ---------------------------------------------------------------------------

/** Non-reversible signature so internal incident identity never reaches the client. */
export function incidentSignature(incident: OperationalIncident): string {
  const input = `${incident.id}|${incident.customerCategory}|${incident.affectedSourceKeys.join(",")}`;
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Project parent incidents into the customer-safe banner views. `entries`
 * supplies the per-key result states so per-category status (stale vs
 * unavailable, verified-at) is honest; `categoryOf` maps internal source
 * keys to the customer category vocabulary.
 */
export function incidentBannerViews(
  incidents: ReadonlyArray<OperationalIncident>,
  entries: ReadonlyArray<{ key: string; result: AdminSourceResult<unknown> }>,
  categoryOf: (key: string) => string | undefined,
): IncidentBannerView[] {
  const byKey = new Map(entries.map((e) => [e.key, e.result]));
  return incidents.map((incident) => {
    const areas = new Map<
      string,
      { status: "stale" | "unavailable"; lastSuccessfulAt?: string }
    >();
    for (const key of incident.affectedSourceKeys) {
      const category = categoryKeyOf(categoryOf(key));
      const result = byKey.get(key);
      const stale = result?.state === "stale";
      const verifiedAt = stale ? (result?.snapshotAt ?? result?.sourceAsOf) : undefined;
      const existing = areas.get(category);
      if (!existing) {
        areas.set(category, {
          status: stale ? "stale" : "unavailable",
          ...(verifiedAt ? { lastSuccessfulAt: verifiedAt } : {}),
        });
      } else if (!stale) {
        // Any hard-unavailable member downgrades the whole category.
        areas.set(category, { status: "unavailable" });
      } else if (existing.status === "stale" && verifiedAt && (!existing.lastSuccessfulAt || verifiedAt > existing.lastSuccessfulAt)) {
        areas.set(category, { status: "stale", lastSuccessfulAt: verifiedAt });
      }
    }
    return {
      signature: incidentSignature(incident),
      customerCategory: incident.customerCategory,
      affectedCount: incident.affectedCount,
      showingStale: incident.showingStale,
      fullyUnavailable: incident.fullyUnavailable,
      retryable: incident.retryable,
      ...(incident.retryAfterMs !== undefined ? { retryAfterMs: incident.retryAfterMs } : {}),
      ...(incident.supportReference ? { supportReference: incident.supportReference } : {}),
      ...(incident.lastSuccessfulAt ? { lastSuccessfulAt: incident.lastSuccessfulAt } : {}),
      detectedAt: incident.detectedAt,
      affectedAreas: [...areas.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([categoryKey, area]) => ({
          category: { key: categoryKey },
          status: area.status,
          ...(area.lastSuccessfulAt ? { lastSuccessfulAt: area.lastSuccessfulAt } : {}),
        })),
    };
  });
}
