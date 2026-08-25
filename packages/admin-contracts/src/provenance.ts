/**
 * Pure provenance helpers shared by both admin dashboards (SPEC §3).
 *
 * Framework-neutral by construction: no React, no DOM, no Intl side effects
 * that vary by runtime locale. These helpers answer the questions every
 * rendered figure must answer — is this readable? how trustworthy is a value
 * derived from these inputs? what does the page-level snapshot say? — and they
 * are unit-tested once here so the two surfaces cannot drift.
 */
import type {
  AdminReadState,
  AdminSnapshotState,
  AdminSnapshotView,
  AdminSourceResult,
} from "./dashboard.js";

// ---------------------------------------------------------------------------
// Readability / countability
// ---------------------------------------------------------------------------

/**
 * States whose data an administrator may count on. `stale`, `partial` and
 * `estimated` remain readable — they render with their caveat — while
 * `not_configured`, `permission_limited` and `unavailable` must never
 * produce a number.
 */
export function isReadable(state: AdminReadState): boolean {
  return (
    state === "ok"
    || state === "empty"
    || state === "stale"
    || state === "partial"
    || state === "estimated"
  );
}

/**
 * Whether a count/value from this envelope may render as a NUMBER.
 * The successful-zero rule: a readable read whose data is present may show 0;
 * anything else shows its state word. (`empty` is readable — an empty list
 * counting to 0 is a true statement — but percentage-of-nothing figures must
 * additionally pass through pctOf, which propagates null.)
 */
export function isCountable<T>(result: AdminSourceResult<T> | null | undefined): result is AdminSourceResult<T> & { data: T } {
  return !!result && isReadable(result.state) && result.data !== null && result.data !== undefined;
}

// ---------------------------------------------------------------------------
// Weakest-state inheritance
// ---------------------------------------------------------------------------

/**
 * A derived figure is only as trustworthy as its weakest input. Rank order is
 * part of the public contract: ok/empty (0) < estimated (1) < stale (2) <
 * partial (3) < not_configured/permission_limited (4) < unavailable (5).
 */
const STATE_RANK: Record<AdminReadState, number> = {
  ok: 0,
  empty: 0,
  estimated: 1,
  stale: 2,
  partial: 3,
  not_configured: 4,
  permission_limited: 4,
  unavailable: 5,
};

export function worstState(...states: AdminReadState[]): AdminReadState {
  let worst: AdminReadState = "ok";
  for (const state of states) {
    if (STATE_RANK[state] > STATE_RANK[worst]) worst = state;
  }
  return worst;
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

/**
 * Page-level snapshot from the individual source results. `missing` carries the
 * human source names that could not be read so the snapshot chip can name them;
 * `reporting` counts the readable rest.
 */
export function snapshotOf(
  results: ReadonlyArray<AdminSourceResult<unknown>>,
  readAt: string,
): AdminSnapshotView {
  const missing = results.filter((r) => !isReadable(r.state)).map((r) => r.source);
  const reporting = results.length - missing.length;
  let state: AdminSnapshotState = "live";
  if (results.length > 0 && missing.length === results.length) state = "unavailable";
  else if (missing.length > 0 || results.some((r) => r.state === "partial")) state = "partial";
  else if (results.some((r) => r.state === "stale")) state = "stale";
  return { state, reporting, total: results.length, missing, readAt };
}

// ---------------------------------------------------------------------------
// Null-propagating math
// ---------------------------------------------------------------------------

/**
 * Percentage that refuses to fabricate. Missing input → null, never 0.
 * A zero denominator makes a positive numerator unknowable (null); a true
 * 0/0-rows-read case is the caller's `empty` state, not a 0% here.
 */
export function pctOf(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (numerator === null || numerator === undefined) return null;
  if (denominator === null || denominator === undefined) return null;
  if (denominator <= 0) return numerator === 0 ? 0 : null;
  return Math.round((numerator / denominator) * 100);
}

// ---------------------------------------------------------------------------
// Timestamp formatting INPUTS (locale-neutral)
// ---------------------------------------------------------------------------

/**
 * UTC clock reading of an ISO timestamp ("09:12:44"). Used where a locale-
 * aware time would be nondeterministic (snapshot chips, test goldens). Returns
 * "—" for unparseable input. Customer-facing relative times use next-intl /
 * Intl.RelativeTimeFormat in the app; this is the neutral fallback.
 */
export function utcTime(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  return new Date(t).toISOString().slice(11, 19);
}

/**
 * Compact age of a SOURCE timestamp relative to the read time: "<1m", "12m",
 * "3h", "2d". Undefined when the source never reported a data timestamp —
 * callers must then show nothing rather than passing read time off as data
 * time. Returns undefined for unparseable input.
 */
export function ageBetween(sourceIso: string | null | undefined, readAtIso: string): string | undefined {
  if (!sourceIso) return undefined;
  const source = Date.parse(sourceIso);
  const readAt = Date.parse(readAtIso);
  if (Number.isNaN(source) || Number.isNaN(readAt)) return undefined;
  const mins = Math.max(0, Math.round((readAt - source) / 60_000));
  if (mins < 1) return "<1m";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/**
 * Structured relative-age inputs for localized rendering. The app hands this
 * to next-intl (`t('freshness.age', {value, unit})`) so English is never
 * hardcoded here; unit is a plural-ready ICU unit.
 */
export interface RelativeAgeParts {
  value: number;
  unit: "minute" | "hour" | "day";
}

export function relativeAgeParts(sourceIso: string | null | undefined, readAtIso: string): RelativeAgeParts | undefined {
  if (!sourceIso) return undefined;
  const source = Date.parse(sourceIso);
  const readAt = Date.parse(readAtIso);
  if (Number.isNaN(source) || Number.isNaN(readAt)) return undefined;
  const mins = Math.max(0, Math.round((readAt - source) / 60_000));
  if (mins < 60) return { value: mins, unit: "minute" };
  const hours = Math.floor(mins / 60);
  if (hours < 48) return { value: hours, unit: "hour" };
  return { value: Math.floor(hours / 24), unit: "day" };
}

// ---------------------------------------------------------------------------
// Envelope constructors — the ONLY approved ways to make a result
// ---------------------------------------------------------------------------

/**
 * Success constructor: state derives from the data, so "successful zero rows"
 * can never be hand-labelled "ok with a fake count". `isEmpty` decides
 * emptiness for aggregates where `data.length` is not the right question.
 */
export function okResult<T>(
  data: T,
  meta: { source: string; readAt: string; sourceAsOf?: string; methodology?: string; scope?: AdminSourceResult<T>["scope"]; isEmpty?: boolean; customerSafeCategory?: string },
): AdminSourceResult<T> {
  const empty = meta.isEmpty ?? (Array.isArray(data) && data.length === 0);
  return {
    state: empty ? "empty" : "ok",
    data,
    source: meta.source,
    readAt: meta.readAt,
    ...(meta.sourceAsOf ? { sourceAsOf: meta.sourceAsOf } : {}),
    ...(meta.methodology ? { methodology: meta.methodology } : {}),
    ...(meta.scope ? { scope: meta.scope } : {}),
    ...(meta.customerSafeCategory ? { customerSafeCategory: meta.customerSafeCategory } : {}),
  };
}

/** Failure constructor: data is null BY TYPE for non-readable states. */
export function failedResult<T>(
  state: Extract<AdminReadState, "not_configured" | "permission_limited" | "unavailable">,
  meta: {
    source: string;
    readAt: string;
    reasonCode?: string;
    retryable?: boolean;
    scope?: AdminSourceResult<T>["scope"];
    requestId?: string;
    supportReference?: string;
    failureDomain?: string;
    retryAfterMs?: number;
    contractVersion?: string;
    customerSafeCategory?: string;
  },
): AdminSourceResult<T> {
  return {
    state,
    data: null,
    source: meta.source,
    readAt: meta.readAt,
    ...(meta.reasonCode ? { reasonCode: meta.reasonCode } : {}),
    retryable: meta.retryable ?? state === "unavailable",
    ...(meta.scope ? { scope: meta.scope } : {}),
    ...(meta.requestId ? { requestId: meta.requestId } : {}),
    ...(meta.supportReference ? { supportReference: meta.supportReference } : {}),
    ...(meta.failureDomain ? { failureDomain: meta.failureDomain } : {}),
    ...(meta.retryAfterMs !== undefined ? { retryAfterMs: meta.retryAfterMs } : {}),
    ...(meta.contractVersion ? { contractVersion: meta.contractVersion } : {}),
    ...(meta.customerSafeCategory ? { customerSafeCategory: meta.customerSafeCategory } : {}),
  };
}

/** Partial constructor: readable aggregate that names what is missing. */
export function partialResult<T>(
  data: T,
  missingSources: string[],
  meta: { source: string; readAt: string; sourceAsOf?: string; methodology?: string; scope?: AdminSourceResult<T>["scope"]; customerSafeCategory?: string },
): AdminSourceResult<T> {
  return {
    state: "partial",
    data,
    missingSources,
    source: meta.source,
    readAt: meta.readAt,
    ...(meta.sourceAsOf ? { sourceAsOf: meta.sourceAsOf } : {}),
    ...(meta.methodology ? { methodology: meta.methodology } : {}),
    ...(meta.scope ? { scope: meta.scope } : {}),
    ...(meta.customerSafeCategory ? { customerSafeCategory: meta.customerSafeCategory } : {}),
  };
}
