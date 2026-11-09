/**
 * Pure, shared row adapters for the canonical admin-svc DTOs (F2). Used by
 * both the server source reads (server.ts) and the client cursor grids, so a
 * single projection decides business meaning:
 *
 *  - billing accounts (`{ accounts: [...] }`): admin-svc emits plan/status/
 *    provider fields but NO recurring-revenue or seat measurement. `mrr` and
 *    `seats` stay null ("not measured") unless a valid numeric field is
 *    actually present — a subscription's plan/status is never an MRR reading.
 *  - jobs (`{ jobs: [...] }`): rows are keyed by `jobName` (the run-now id),
 *    carry `periodMs`, `lastRunAt/lastFinishedAt`, `lastStatus` and a
 *    `freshness` report object. Status derives from lastStatus + freshness;
 *    an unknown/never-run job is never reported as healthy.
 */
import type { BillingRow, JobRow } from "./types";

const finiteOrNull = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const isoOrEmpty = (v: unknown): string =>
  typeof v === "string" ? v : v instanceof Date ? v.toISOString() : v ? String(v) : "";

export function adaptBillingAccount(wire: unknown): BillingRow & { id: string } {
  const r = (wire ?? {}) as Record<string, unknown>;
  const tenant = r.tenantName ?? r.tenantId;
  const status = String(r.status ?? "").toLowerCase();
  return {
    id: String(r.id ?? r.accountId ?? r.tenantId ?? ""),
    tenant: tenant == null ? "—" : String(tenant),
    plan: r.plan == null ? "—" : String(r.plan),
    mrr: finiteOrNull(r.mrr) ?? (r.mrrCents != null ? finiteOrNull(Number(r.mrrCents) / 100) : null),
    seats: finiteOrNull(r.seats ?? r.seatLimit),
    status: status.includes("past") ? "past_due" : status.includes("cancel") ? "canceled" : "current",
  };
}

function periodLabel(ms: unknown): string {
  const n = finiteOrNull(ms);
  if (n == null || n <= 0) return "—";
  const min = n / 60000;
  if (min < 60) return `every ${Math.round(min)}m`;
  const h = min / 60;
  if (h < 48) return `every ${Math.round(h * 10) / 10}h`;
  return `every ${Math.round((h / 24) * 10) / 10}d`;
}

export function adaptJobDto(wire: unknown): JobRow {
  const r = (wire ?? {}) as Record<string, unknown>;
  const fresh = (r.freshness && typeof r.freshness === "object" ? r.freshness : {}) as Record<string, unknown>;
  const name = String(r.jobName ?? r.name ?? r.id ?? "");
  const lastStatus = String(r.lastStatus ?? r.status ?? "").toLowerCase();
  const freshStatus = String(typeof r.freshness === "string" ? r.freshness : fresh.status ?? "").toLowerCase();
  let status: JobRow["status"];
  if (lastStatus.includes("fail") || lastStatus.includes("error") || fresh.failed === true) status = "failed";
  else if (lastStatus.includes("request")) status = "requested";
  else if (lastStatus.includes("run") && !lastStatus.includes("ran")) status = "running";
  else if (freshStatus === "never_run") status = "never_run";
  else if (freshStatus === "stale" || freshStatus === "warning") status = "stale";
  else if (freshStatus === "fresh" || lastStatus === "ok" || lastStatus === "succeeded" || lastStatus === "success") status = "ok";
  else status = "unknown";
  const last = r.lastFinishedAt ?? r.lastRunAt ?? r.lastRun ?? r.lastSeenAt;
  return {
    id: String(r.jobName ?? r.id ?? r.name ?? ""),
    name,
    schedule: r.schedule != null ? String(r.schedule) : periodLabel(r.periodMs),
    lastRun: isoOrEmpty(last) || "—",
    status,
  };
}
