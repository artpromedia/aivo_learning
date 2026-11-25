import type { ReportTenant } from "./data-source.js";

/** Internal subscription and engagement queries are keyed by tenant, while the join is per campus. */
export function distinctTenantFacts(rows: readonly ReportTenant[]): ReportTenant[] {
  const byTenant = new Map<string, ReportTenant>();
  const fields = ["tenantName", "tenantCreatedAt", "plan", "mrrUsd", "seatsLicensed",
    "seatsActive", "dau", "wau", "mau"] as const;
  for (const row of rows) {
    const previous = byTenant.get(row.tenantId);
    if (previous && fields.some(key => previous[key] !== row[key])) {
      throw new Error("Conflicting tenant facts in report source");
    }
    if (!previous) byTenant.set(row.tenantId, row);
  }
  return [...byTenant.values()];
}
