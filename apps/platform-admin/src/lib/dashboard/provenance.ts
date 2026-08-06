import type { Freshness } from "@/components/ui/FreshnessBadge";
import type { OverviewReadState, OverviewSourceResult } from "@/lib/platform-api/types";
import type { SnapshotState, SnapshotView } from "./types";

/**
 * Provenance + freshness helpers (command-center spec, Phase 2/§9). Pure —
 * unit-tested with synthetic source results.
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
  return state === "ok" || state === "empty" || state === "partial" || state === "estimated" || state === "stale";
}

/**
 * Weakest-state inheritance for derived metrics: a figure computed from
 * several sources is only as trustworthy as its weakest input.
 */
const STATE_RANK: Record<OverviewReadState, number> = {
  ok: 0,
  empty: 0,
  estimated: 1,
  stale: 2,
  partial: 3,
  not_configured: 4,
  permission_limited: 4,
  unavailable: 5,
};

export function worstState(...states: OverviewReadState[]): OverviewReadState {
  let worst: OverviewReadState = "ok";
  for (const s of states) if (STATE_RANK[s] > STATE_RANK[worst]) worst = s;
  return worst;
}

/** Overall snapshot chip = worst-of across every source the role requested. */
export function snapshotOf(results: OverviewSourceResult<unknown>[], readAt: string): SnapshotView {
  const missing = results.filter((r) => !isReadable(r.state)).map((r) => r.source);
  const reporting = results.length - missing.length;
  let state: SnapshotState = "live";
  if (results.length > 0 && missing.length === results.length) state = "unavailable";
  else if (missing.length > 0 || results.some((r) => r.state === "partial")) state = "partial";
  else if (results.some((r) => r.state === "stale")) state = "stale";
  return { state, reporting, total: results.length, missing, readAt };
}

/** "09:12:44" (UTC) from an ISO timestamp — the toolbar's read-at clock. */
export function utcTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(11, 19);
}

/** Compact age from a SOURCE timestamp relative to the read time. */
export function ageBetween(sourceIso: string | undefined, readAtIso: string): string | undefined {
  if (!sourceIso) return undefined;
  const s = Date.parse(sourceIso);
  const r = Date.parse(readAtIso);
  if (Number.isNaN(s) || Number.isNaN(r)) return undefined;
  const mins = Math.max(0, Math.round((r - s) / 60_000));
  if (mins < 1) return "<1m";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** Deterministic en-US formatting (server locale must not change a numeral). */
export function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

export function fmtMoney(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function fmtMoneyCents(cents: number): string {
  return fmtMoney(cents / 100);
}

/** Null-propagating percentage — a missing input yields null, never 0. */
export function pctOf(numerator: number | null, denominator: number | null): number | null {
  if (numerator == null || denominator == null) return null;
  if (denominator <= 0) return numerator > 0 ? null : 0;
  return Math.round((numerator / denominator) * 100);
}
