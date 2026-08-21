/**
 * Web-tier deterministic fault counters for the Clerk session bridge (G2).
 *
 * identity-svc already exports clerk_exchange_fault_total for ITS tier; the
 * web tier's own deterministic faults — the `[clerk-session]` fault() lines
 * logged by app/api/auth/clerk/session/route.ts — previously existed only as
 * pod log text. This module counts them so /api/metrics/auth can expose
 * identity_exchange_deterministic_fault_total{reason} to Prometheus and the
 * IdentityBridgeDeterministicFault rule can page on the FIRST occurrence.
 *
 * Deliberately dependency-free (no prom-client): a bounded three-reason enum
 * and one counter map. Counts only — never the fault detail (operator text)
 * and never anything about an account.
 *
 * The counters are PER-POD and reset to zero on every pod restart. That is
 * fine for alerting: the rule uses increase(), which is counter-reset-aware,
 * so a restart neither fires nor masks the alert by itself.
 */

/**
 * Bounded label set — the session route's DETERMINISTIC faults only.
 * identity_unreachable is deliberately absent: it names transient network
 * state, not an operator fault that persists until fixed.
 */
export type BridgeFaultReason =
  | "session_write_failed"
  | "bridge_failed"
  | "identity_unconfigured";

export const BRIDGE_FAULT_REASONS: readonly BridgeFaultReason[] = [
  "session_write_failed",
  "bridge_failed",
  "identity_unconfigured",
];

export function isBridgeFaultReason(value: string): value is BridgeFaultReason {
  return (BRIDGE_FAULT_REASONS as readonly string[]).includes(value);
}

type CounterMap = Map<BridgeFaultReason, number>;

/**
 * Next.js can instantiate a shared module more than once (dev recompiles,
 * separate per-route server chunks), so the map is stashed on globalThis:
 * one map per pod process, shared between the session route (writer) and
 * the metrics route (reader) regardless of bundling.
 */
const GLOBAL_KEY = Symbol.for("aivo.web.bridge-fault-counters");

function counters(): CounterMap {
  const g = globalThis as unknown as Record<symbol, CounterMap | undefined>;
  let map = g[GLOBAL_KEY];
  if (!map) {
    map = new Map();
    g[GLOBAL_KEY] = map;
  }
  return map;
}

/** Count one deterministic bridge fault (called where fault() logs). */
export function recordBridgeFault(reason: BridgeFaultReason): void {
  const map = counters();
  map.set(reason, (map.get(reason) ?? 0) + 1);
}

/** Point-in-time copy of the counters for the metrics route. */
export function bridgeFaultSnapshot(): ReadonlyMap<BridgeFaultReason, number> {
  return new Map(counters());
}
