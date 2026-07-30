/**
 * family-svc Prometheus metrics (ADR 0014 Decision 4 — Phase 12
 * observability for the relationship-event mirroring drain).
 *
 * Registered against the process-wide @aivo/observability registry, so the
 * series export through the existing GET /metrics endpoint that
 * `registerObservabilityPlugin(app, "family-svc")` installs in src/index.ts.
 *
 * relationship_event_outbox_total{kind,status} — one increment per outbox
 * decision on the durable relationship→assessment-svc mirror:
 *   status="enqueued"  — a lifecycle transition committed a fresh outbox row;
 *   status="deduped"   — an idempotency-key duplicate was a no-op (honest,
 *                        bounded, and distinct from a real enqueue);
 *   status="delivered" — the drain deliverer got a 2xx from assessment-svc;
 *   status="failed"    — one failed delivery attempt (retryable or not; the
 *                        outbox backoff/dead-letter owns what happens next).
 *
 * `kind` is the closed relationship lifecycle union (invited/accepted/
 * declined/expired/suspended/reactivated/revoked); anything else — which
 * would be a producer bug — buckets as "unknown" instead of fragmenting
 * the series.
 */
import { createCounter } from "@aivo/observability";

export const relationshipEventOutboxTotal = createCounter("relationship_event_outbox_total", [
  "kind",
  "status",
]);

const KNOWN_KINDS: ReadonlySet<string> = new Set([
  "invited",
  "accepted",
  "declined",
  "expired",
  "suspended",
  "reactivated",
  "revoked",
]);

export type RelationshipOutboxStatus = "enqueued" | "deduped" | "delivered" | "failed";

/** Count one outbox decision with a bounded kind label. */
export function recordRelationshipOutboxEvent(
  kind: string | undefined | null,
  status: RelationshipOutboxStatus,
): void {
  relationshipEventOutboxTotal.increment(1, {
    kind: kind && KNOWN_KINDS.has(kind) ? kind : "unknown",
    status,
  });
}
