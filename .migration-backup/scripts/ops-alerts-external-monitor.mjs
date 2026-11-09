#!/usr/bin/env node
/**
 * Out-of-band liveness monitor for alerts-proxy-svc (#173).
 *
 * Runs from the `platform-ops` namespace CronJob (infra/k8s/ops-alerts-external-monitor.yaml)
 * every 60s. It probes the proxy's health endpoint and, if the proxy is down or
 * not production-ready, pages PagerDuty and Opsgenie DIRECTLY — never through
 * the alerts-proxy it is watching. A stable dedup key collapses repeated pages
 * while the proxy stays down.
 *
 * This file is the source of truth. It is embedded verbatim into the CronJob's
 * ConfigMap (`ops-alerts-monitor-script`); scripts/ci/check-ops-monitor-sync.mjs
 * fails CI if the two drift.
 *
 * Env:
 *   ALERTS_PROXY_HEALTH_URL      health endpoint to probe (required)
 *   PROBE_TIMEOUT_MS             probe timeout, default 5000
 *   ALERT_PROXY_DEDUP_KEY        PD/Opsgenie dedup key, default "alerts-proxy-down"
 *   PAGERDUTY_DIRECT_ROUTING_KEY Events API v2 routing key (Opsgenie fallback if unset)
 *   OPSGENIE_DIRECT_API_KEY      Opsgenie API key
 *
 * Exit code: 0 when the proxy is healthy, 1 when a page was raised (or paging
 * itself could not be delivered) so the CronJob surfaces the failure.
 */

const HEALTH_URL = process.env.ALERTS_PROXY_HEALTH_URL;
const TIMEOUT_MS = Number(process.env.PROBE_TIMEOUT_MS || "5000");
const DEDUP_KEY = process.env.ALERT_PROXY_DEDUP_KEY || "alerts-proxy-down";
const PD_ROUTING_KEY = process.env.PAGERDUTY_DIRECT_ROUTING_KEY;
const OPSGENIE_KEY = process.env.OPSGENIE_DIRECT_API_KEY;

const PLACEHOLDER = /^(|REPLACE_ME)$/;

function log(level, msg, extra) {
  process.stdout.write(
    JSON.stringify({ level, ts: new Date().toISOString(), monitor: "alerts-proxy-liveness", msg, ...extra }) +
      "\n",
  );
}

async function fetchWithTimeout(url, opts = {}, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Probe the proxy. Returns { healthy, reason }. */
async function probe() {
  try {
    const res = await fetchWithTimeout(HEALTH_URL);
    if (!res.ok) return { healthy: false, reason: `health returned HTTP ${res.status}` };
    let body;
    try {
      body = await res.json();
    } catch {
      return { healthy: false, reason: "health body was not JSON" };
    }
    if (body?.status !== "ok") return { healthy: false, reason: `status="${body?.status}"` };
    if (body?.productionReady === false) {
      return {
        healthy: false,
        reason: `productionReady=false, missing channels: ${(body.missingRequired || []).join(", ") || "unknown"}`,
      };
    }
    return { healthy: true };
  } catch (err) {
    const aborted = err?.name === "AbortError";
    return { healthy: false, reason: aborted ? `probe timed out after ${TIMEOUT_MS}ms` : `probe error: ${err?.message || err}` };
  }
}

async function pagePagerDuty(summary) {
  if (!PD_ROUTING_KEY || PLACEHOLDER.test(PD_ROUTING_KEY)) return { attempted: false };
  const res = await fetchWithTimeout("https://events.pagerduty.com/v2/enqueue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      routing_key: PD_ROUTING_KEY,
      event_action: "trigger",
      dedup_key: DEDUP_KEY,
      payload: { summary, source: "alerts-proxy-external-monitor", severity: "critical" },
    }),
  });
  return { attempted: true, ok: res.ok, status: res.status };
}

async function pageOpsgenie(summary) {
  if (!OPSGENIE_KEY || PLACEHOLDER.test(OPSGENIE_KEY)) return { attempted: false };
  const res = await fetchWithTimeout("https://api.opsgenie.com/v2/alerts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `GenieKey ${OPSGENIE_KEY}` },
    body: JSON.stringify({
      message: summary,
      alias: DEDUP_KEY,
      priority: "P1",
      source: "alerts-proxy-external-monitor",
    }),
  });
  return { attempted: true, ok: res.ok, status: res.status };
}

async function main() {
  if (!HEALTH_URL) {
    log("error", "ALERTS_PROXY_HEALTH_URL is not set — cannot probe");
    process.exit(1);
  }

  const result = await probe();
  if (result.healthy) {
    log("info", "alerts-proxy healthy");
    process.exit(0);
  }

  const summary = `alerts-proxy-svc unreachable/unhealthy: ${result.reason}`;
  log("error", summary);

  // Fire both providers concurrently; either one paging is enough.
  const [pd, og] = await Promise.allSettled([pagePagerDuty(summary), pageOpsgenie(summary)]);
  const pdOut = pd.status === "fulfilled" ? pd.value : { attempted: true, ok: false, error: String(pd.reason) };
  const ogOut = og.status === "fulfilled" ? og.value : { attempted: true, ok: false, error: String(og.reason) };
  log("error", "paging attempted", { pagerduty: pdOut, opsgenie: ogOut });

  const anyDelivered = pdOut.ok === true || ogOut.ok === true;
  if (!pdOut.attempted && !ogOut.attempted) {
    // Neither paging channel is provisioned — the monitor is blind. Make this
    // loud (non-zero exit + explicit log) instead of a silent no-op.
    log("error", "no paging channel configured (PAGERDUTY_DIRECT_ROUTING_KEY / OPSGENIE_DIRECT_API_KEY are unset or placeholders) — page NOT delivered");
  } else if (!anyDelivered) {
    log("error", "all configured paging channels FAILED to deliver");
  }
  process.exit(1);
}

main().catch((err) => {
  log("error", `monitor crashed: ${err?.message || err}`);
  process.exit(1);
});
