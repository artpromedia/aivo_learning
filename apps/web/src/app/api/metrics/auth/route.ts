/**
 * GET /api/metrics/auth — Prometheus scrape endpoint for the web tier's
 * deterministic session-bridge fault counters (G2).
 *
 * Exposes identity_exchange_deterministic_fault_total{reason} in Prometheus
 * text exposition format (version 0.0.4). Scraped in-cluster via the
 * prometheus.io/* pod annotations on web-learner (path /api/metrics/auth,
 * port 3000 — infra/k8s/web/base/web-learner.yaml); alerted on by
 * IdentityBridgeDeterministicFault (infra/prometheus/clerk-auth-alerts.yaml).
 *
 * NO AUTH on purpose: Prometheus scrapes anonymously, and the payload is
 * bounded fault COUNTS only — no values, no identifiers, nothing about any
 * account (the same disclosure level a 5xx status code already admits).
 *
 * The counters are PER-POD and reset on restart; the alert rule uses
 * increase(), which handles counter resets, so that is safe by design.
 */
import { BRIDGE_FAULT_REASONS, bridgeFaultSnapshot } from "@/lib/auth/fault-metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NAME = "identity_exchange_deterministic_fault_total";

export function GET(): Response {
  const snapshot = bridgeFaultSnapshot();
  const lines = [
    `# HELP ${NAME} Deterministic Clerk session-bridge faults in the web tier (POST /api/auth/clerk/session), by reason. Per-pod counter; resets on pod restart — query with increase()/rate().`,
    `# TYPE ${NAME} counter`,
  ];
  // Stable order (the bounded enum), one line per reason with a nonzero count.
  for (const reason of BRIDGE_FAULT_REASONS) {
    const count = snapshot.get(reason) ?? 0;
    if (count > 0) lines.push(`${NAME}{reason="${reason}"} ${count}`);
  }
  return new Response(`${lines.join("\n")}\n`, {
    status: 200,
    headers: {
      "content-type": "text/plain; version=0.0.4; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
