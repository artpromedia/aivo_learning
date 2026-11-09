import {
  METRIC_FORMATS,
  formatMetric,
  ageBetween as sharedAgeBetween,
  isReadable as sharedIsReadable,
  pctOf as sharedPctOf,
  snapshotOf as sharedSnapshotOf,
  utcTime as sharedUtcTime,
  worstState as sharedWorstState,
} from "@aivo/admin-contracts";
import type { Freshness } from "@/components/ui/FreshnessBadge";
import type { OverviewReadState, OverviewSourceResult } from "@/lib/platform-api/types";
import type { SnapshotView } from "./types";

/**
 * Provenance + freshness helpers (command-center spec, Phase 2/§9). Pure —
 * unit-tested with synthetic source results.
 *
 * The read-state semantics (readability, weakest-state inheritance, snapshot
 * roll-up, null-propagating percentage, source-age formatting) are the SHARED
 * dashboard contract in @aivo/admin-contracts — one meaning for both admin
 * surfaces, so the control plane and the customer console cannot drift. This
 * module delegates to it and keeps only platform-local presentation concerns
 * (the FreshnessBadge vocabulary and metric formatting).
 * OverviewReadState is the same literal union as the shared AdminReadState,
 * so delegation is type-transparent.
 */

/** Map a source read state onto the freshness badge vocabulary. */
export function freshnessOf(state: OverviewReadState): Freshness {
  switch (state) {
    case "ok":
    case "empty":
      return "live";
    case "stale":
      return "stale";
    case "partial":
      return "partial";
    case "estimated":
      return "estimated";
    default:
      // not_configured / permission_limited / unavailable — no number renders.
      return "unavailable";
  }
}

/** True when the read produced data an operator may count on. */
export function isReadable(state: OverviewReadState): boolean {
  return sharedIsReadable(state);
}

/**
 * Weakest-state inheritance for derived metrics: a figure computed from
 * several sources is only as trustworthy as its weakest input.
 */
export function worstState(...states: OverviewReadState[]): OverviewReadState {
  return sharedWorstState(...states);
}

/** Overall snapshot chip = worst-of across every source the role requested. */
export function snapshotOf(results: OverviewSourceResult<unknown>[], readAt: string): SnapshotView {
  return sharedSnapshotOf(results, readAt);
}

/** "09:12:44" (UTC) from an ISO timestamp — the toolbar's read-at clock. */
export function utcTime(iso: string): string {
  return sharedUtcTime(iso);
}

/** Compact age from a SOURCE timestamp relative to the read time. */
export function ageBetween(sourceIso: string | undefined, readAtIso: string): string | undefined {
  return sharedAgeBetween(sourceIso, readAtIso);
}

export function fmtInt(n: number, locale = Intl.NumberFormat().resolvedOptions().locale): string {
  return formatMetric(n, METRIC_FORMATS.count, locale) ?? "—";
}

export function fmtMoney(n: number, locale = Intl.NumberFormat().resolvedOptions().locale): string {
  return formatMetric(n, METRIC_FORMATS.usd, locale) ?? "—";
}

export function fmtMoneyCents(cents: number, locale?: string): string {
  return fmtMoney(cents / 100, locale);
}

/** Null-propagating percentage — a missing input yields null, never 0. */
export function pctOf(numerator: number | null, denominator: number | null): number | null {
  return sharedPctOf(numerator, denominator);
}
