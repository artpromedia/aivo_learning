/**
 * Shared pure helpers for the customer-admin view-model builders.
 * No React, no network — unit-tested with synthetic source results.
 */
import {
  isCountable,
  isReadable,
  sortAttentionBy,
  MAX_PRIMARY_KPIS,
  type AdminSourceResult,
} from "@aivo/admin-contracts";
import type { AttentionItemView, IntlText, KpiView } from "./types";

/** Provenance spread for any view carrying source facts. */
export function provenanceOf(result: AdminSourceResult<unknown>): {
  source: string;
  readAt: string;
  sourceAsOf?: string;
} {
  return {
    source: result.source,
    readAt: result.readAt,
    ...(result.sourceAsOf ? { sourceAsOf: result.sourceAsOf } : {}),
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
  view: Omit<KpiView, "value" | "state" | "source" | "readAt" | "sourceAsOf">,
  pick: (data: T) => number | null | undefined,
): KpiView | null {
  if (!result) return null; // source absent for this role — no widget at all
  return {
    ...view,
    value: countValue(result, pick),
    state: result.state,
    ...provenanceOf(result),
  };
}

/**
 * Attention item for an unreadable source (SPEC §10): warning severity so a
 * broken read is visible work, with a drill-down to retry from. Silent for
 * `permission_limited` (no number, no leak) and for absent sources.
 */
export function pushUnreadableAttention(
  items: AttentionItemView[],
  key: string,
  result: AdminSourceResult<unknown> | undefined,
  view: { consoleLabel: IntlText; href: string; scope: IntlText },
): void {
  if (!result) return;
  if (isReadable(result.state)) return;
  if (result.state === "permission_limited") return;
  items.push({
    id: `unreadable-${key}`,
    severity: "warning",
    title: { key: "admin.dashboard.attention.sourceUnreadable", params: { source: result.source } },
    impact: {
      key:
        result.state === "not_configured"
          ? "admin.dashboard.attention.sourceNotConfigured"
          : "admin.dashboard.attention.sourceUnavailableImpact",
    },
    scope: view.scope,
    source: result.source,
    readAt: result.readAt,
    href: view.href,
    consoleLabel: view.consoleLabel,
  });
}

/** Final KPI list: drop nulls, cap at six IN THE BUILDER (never CSS). */
export function finalizeKpis(kpis: Array<KpiView | null>): KpiView[] {
  return kpis.filter((k): k is KpiView => k !== null).slice(0, MAX_PRIMARY_KPIS);
}

/** Sort + return attention items using the shared severity ordering. */
export function finalizeAttention(items: AttentionItemView[]): AttentionItemView[] {
  return sortAttentionBy(items);
}
