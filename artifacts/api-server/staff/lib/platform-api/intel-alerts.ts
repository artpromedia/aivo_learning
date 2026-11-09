/**
 * Pure intel helpers (no server-only imports) so client bundles and the
 * server module share one implementation. Re-exported from ./intel.
 */
import type { OverviewSourceResult } from "./types";
import type { IntelAlert, IntelLicenseRow, IntelStaleRow } from "./intel";
import type { IntelSyncRun } from "./intel-shared";

/** The honest "this backend does not exist yet" result (adaptive policy). */
export function notServed<T>(source: string, reasonCode: string): OverviewSourceResult<T> {
  return {
    state: "unavailable",
    data: null,
    source,
    readAt: new Date().toISOString(),
    reasonCode,
    retryable: false,
  };
}

/**
 * Alerts are DERIVED from live reads, never stored fabrications: a failing
 * connector, an SLA-stale source, an expiring/expired licence, a dead-letter
 * run. Each alert clears only when its underlying condition clears — there
 * is no ack store yet (no alerts-svc), and the console says so instead of
 * pretending acknowledgements persist.
 */
export function deriveIntelAlerts(inputs: {
  stale: OverviewSourceResult<{ stale: IntelStaleRow[]; healthy: IntelStaleRow[] }>;
  licenses: OverviewSourceResult<{ needsAttention: IntelLicenseRow[]; current: IntelLicenseRow[] }>;
  runs: OverviewSourceResult<IntelSyncRun[]>;
}): IntelAlert[] {
  const alerts: IntelAlert[] = [];
  for (const row of inputs.stale.data?.stale ?? []) {
    if (row.failing) {
      alerts.push({
        id: `failing:${row.connectorId}`,
        severity: "critical",
        title: `Source sync failing — ${row.code}`,
        detail: `${row.consecutiveFailures} consecutive failed runs. Draft production is stalled for this source.`,
        conditionCode: "SYNC_SRC_FAILING",
        copy: { titleKey: "failingTitle", detailKey: "failingDetail", values: { code: row.code, failures: row.consecutiveFailures } },
        href: "/platform/intel/sources",
        since: row.lastCheckedAt,
      });
    } else if (row.staleBySla) {
      alerts.push({
        id: `stale:${row.connectorId}`,
        severity: "warning",
        title: `Source stale — ${row.code}`,
        detail: `No successful check inside 1.5× its ${row.refreshCadence} cadence window.`,
        conditionCode: "SYNC_SRC_STALE",
        copy: { titleKey: "staleTitle", detailKey: "staleDetail", values: { code: row.code, cadence: String(row.refreshCadence) } },
        href: "/platform/intel/sources",
        since: row.lastCheckedAt,
      });
    }
  }
  for (const lic of inputs.licenses.data?.needsAttention ?? []) {
    alerts.push({
      id: `license:${lic.connectorId}`,
      severity: lic.state === "expired" ? "critical" : "warning",
      title: `Licence ${lic.state === "expired" ? "expired" : lic.state.replace(/_/g, " ")} — ${lic.code}`,
      detail: `${lic.licenseIdentifier} · rights holder ${lic.rightsHolder}${lic.effectiveUntil ? ` · until ${lic.effectiveUntil}` : ""}`,
      conditionCode: lic.state === "expired" ? "LICENSE_EXPIRED" : "LICENSE_EXPIRY_30D",
      copy: {
        titleKey: "licenseTitle",
        detailKey: lic.effectiveUntil ? "licenseDetailUntil" : "licenseDetail",
        values: {
          state: lic.state.replace(/_/g, " "),
          code: lic.code,
          licence: lic.licenseIdentifier,
          holder: lic.rightsHolder,
          until: lic.effectiveUntil ?? "",
        },
      },
      href: "/platform/intel/licenses",
      since: lic.effectiveUntil,
    });
  }
  for (const run of inputs.runs.data ?? []) {
    if (run.status === "dead_letter") {
      alerts.push({
        id: `dlq:${run.id}`,
        severity: "critical",
        title: "Sync run dead-lettered",
        detail: `Run ${run.id.slice(0, 8)} exhausted ${run.maxAttempts} attempts${run.errorCode ? ` (${run.errorCode})` : ""}. Requeue after fixing the cause.`,
        conditionCode: "SYNC_RUN_DEAD_LETTER",
        copy: {
          titleKey: "deadLetterTitle",
          detailKey: run.errorCode ? "deadLetterDetailCode" : "deadLetterDetail",
          values: { id: run.id.slice(0, 8), max: run.maxAttempts, error: run.errorCode ?? "" },
        },
        href: "/platform/intel/sync",
        since: run.finishedAt ?? run.createdAt,
      });
    }
  }
  const sev = { critical: 0, warning: 1, info: 2 } as const;
  return alerts.sort((a, b) => sev[a.severity] - sev[b.severity]);
}
