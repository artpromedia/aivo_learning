/**
 * Route-intent lifecycle telemetry (handoff §01.6). The app has no network
 * analytics pipeline; these events exist so (a) tests can assert lifecycle
 * decisions instead of inferring them from rendered pixels, and (b) a crash
 * report carries the last routing decisions as breadcrumbs. Events are
 * code-owned identifiers + coarse reasons only — never URLs with tokens,
 * never user ids.
 *
 * Event vocabulary:
 *   nav_source{rung}                 — which precedence rung won a launch (P1–P4)
 *   route_intent_applied{source,screen}
 *   route_intent_deduped
 *   route_intent_dropped{reason}     — e.g. invite_precedence
 *   route_intent_parked{reason}      — e.g. focus_mode
 *   route_intent_stale{ageDays}      — >30 days old, still applied
 *   launch_decision{origin,decision,restoreOutcome}
 *                                    — the S5 normalizer's verdict for a
 *                                      session launch (design/e2e-state-contracts)
 */

export interface NavEvent {
  name:
    | "nav_source"
    | "route_intent_applied"
    | "route_intent_deduped"
    | "route_intent_dropped"
    | "route_intent_parked"
    | "route_intent_stale"
    | "launch_decision";
  data: Record<string, string | number>;
  at: string;
}

const RING_MAX = 50;
const ring: NavEvent[] = [];

export function emitNavEvent(name: NavEvent["name"], data: Record<string, string | number> = {}): void {
  const evt: NavEvent = { name, data, at: new Date().toISOString() };
  ring.push(evt);
  if (ring.length > RING_MAX) ring.shift();
  // Dev visibility only; release builds keep the ring for crash breadcrumbs.
  // (typeof guard: the node test runner imports this module outside RN.)
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    console.log(`[nav] ${name}`, data);
  }
}

/** Last events, newest last — attached to crash reports / read by tests. */
export function recentNavEvents(): readonly NavEvent[] {
  return ring;
}

export function _resetNavEvents(): void {
  ring.length = 0;
}
