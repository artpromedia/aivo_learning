/**
 * Per-source read-state contract (enterprise-admin redesign, SPEC §3/§18-2).
 *
 * Both admin surfaces render figures under the same honesty rules:
 *   1. A failed read NEVER renders as 0 — it renders its state word.
 *   2. No observations ≠ 0%: an `empty` read is a truthful zero-rows outcome
 *      and may render "0" or "No observations yet" depending on the metric;
 *      an `unavailable` read renders no number at all.
 *   3. Severity/freshness is word + glyph, never colour alone.
 *
 * The producing service (admin-svc overview routes) resolves every source
 * independently and reports the outcome here — additively, alongside the
 * legacy payload fields, so consumers migrate without a breaking cutover.
 * `apps/platform-admin` carries a structurally identical local copy
 * (`OverviewReadState` in its platform-api types); this module is the shared
 * home for the customer-console surfaces.
 */

/** Outcome of one independent source read. */
export type AdminReadState =
  | "ok" // read succeeded, rows/values present
  | "empty" // read succeeded and is genuinely empty — the truthful zero
  | "stale" // a prior value is being served, with its age
  | "partial" // aggregate readable but named sub-sources failed
  | "estimated" // modelled estimate, not a measurement
  | "not_configured" // the backing capability is not set up for this tenant
  | "permission_limited" // refused for this caller's role; data MUST stay absent
  | "unavailable"; // timeout / failure — never rendered as zero

export const ADMIN_READ_STATES: readonly AdminReadState[] = [
  "ok",
  "empty",
  "stale",
  "partial",
  "estimated",
  "not_configured",
  "permission_limited",
  "unavailable",
] as const;

/** Envelope entry for one named source. Data stays in the payload fields. */
export interface AdminSourceRead {
  state: AdminReadState;
  /** When the serving service performed this read (ISO 8601 UTC). */
  readAt: string;
  /** Backend-reported data timestamp, only when the source emits one. */
  sourceAsOf?: string;
  /** Machine hint for diagnostics: "query_failed", "role_excluded", … */
  reasonCode?: string;
  /** Whether re-requesting can plausibly change the outcome. */
  retryable?: boolean;
  /** Named failed sub-sources, for `partial`. */
  missingSources?: string[];
}

/** The additive envelope an overview payload carries. */
export interface AdminReadStateEnvelope<K extends string = string> {
  contractVersion: 1;
  sources: Record<K, AdminSourceRead>;
}

/**
 * Weakest-state inheritance rank for derived figures: a value computed from
 * several sources is only as trustworthy as its weakest input.
 */
export const READ_STATE_RANK: Record<AdminReadState, number> = {
  ok: 0,
  empty: 0,
  estimated: 1,
  stale: 2,
  partial: 3,
  not_configured: 4,
  permission_limited: 4,
  unavailable: 5,
};

/** True when the state carries usable data (a number may render). */
export function isReadable(state: AdminReadState): boolean {
  return (
    state === "ok"
    || state === "empty"
    || state === "stale"
    || state === "partial"
    || state === "estimated"
  );
}

/** The weakest of the given states (ok when none given). */
export function worstState(...states: AdminReadState[]): AdminReadState {
  let worst: AdminReadState = "ok";
  for (const state of states) {
    if (READ_STATE_RANK[state] > READ_STATE_RANK[worst]) worst = state;
  }
  return worst;
}

/** Freshness vocabulary the badge components render (glyph + word). */
export type AdminFreshness = "live" | "stale" | "partial" | "estimated" | "unavailable";

/** Map a read state to the freshness badge it renders under. */
export function freshnessOf(state: AdminReadState): AdminFreshness {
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
      return "unavailable";
  }
}

export function isAdminReadState(value: unknown): value is AdminReadState {
  return (
    typeof value === "string" && (ADMIN_READ_STATES as readonly string[]).includes(value)
  );
}
