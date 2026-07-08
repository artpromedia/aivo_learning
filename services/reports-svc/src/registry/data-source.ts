/**
 * Report data source.
 *
 * Report resolvers must not fabricate data. This module is the single seam
 * between a resolver and the real numbers it reports:
 *
 *   - dev / test            → SeedDataSource, the reproducible fixture in
 *                             seed-data.ts, so snapshot tests and the
 *                             "all reports run < 30s" DoD check keep working
 *                             without a live backend.
 *   - production            → ServiceDataSource, which fetches from the owning
 *                             services (tenant-svc, billing-svc, identity-svc,
 *                             engagement-svc, …). Those reporting endpoints are
 *                             NOT built yet, so every fetch currently raises
 *                             ReportSourceUnavailableError and the run fails
 *                             loudly (see runners/engine.ts executeRun) instead
 *                             of returning the "Springfield Elementary" fixture.
 *
 * Staging can opt back into the fixture with REPORTS_ALLOW_SEED_DATA=1 to demo
 * the report UI before the service queries land — but production never serves
 * fabricated content silently.
 *
 * Wiring a report to real data is then a localized change: implement the
 * corresponding method on ServiceDataSource. The resolvers, RBAC scope, run
 * engine, lineage, caching, and export layers stay untouched.
 */
import { SEED_TENANTS, SEED_INCIDENTS, type SeedTenant } from "./seed-data.js";

export type ReportTenant = SeedTenant;
export type ReportIncident = (typeof SEED_INCIDENTS)[number];

/** Thrown when a production report source has not been wired to its owning
 *  service yet. The run engine turns this into a failed run with this message,
 *  so operators see exactly which query is missing rather than fake rows. */
export class ReportSourceUnavailableError extends Error {
  constructor(service: string, query: string) {
    super(
      `reports-svc: data source "${query}" (owning service: ${service}) is not provisioned in production. ` +
        `Reports must not fabricate data — wire this query in ServiceDataSource, or set ` +
        `REPORTS_ALLOW_SEED_DATA=1 in a non-production environment to use the fixture.`,
    );
    this.name = "ReportSourceUnavailableError";
  }
}

export interface ReportDataSource {
  /** The tenant universe (one row per school/tenant) with growth, revenue,
   *  seat, engagement, SIS, DSAR and enrollment facts used across reports. */
  tenants(): Promise<ReportTenant[]>;
  /** Platform incident-frequency series. */
  incidents(): Promise<ReportIncident[]>;
}

/** Reproducible fixture source for dev/test (and opt-in staging demos). */
export class SeedDataSource implements ReportDataSource {
  async tenants(): Promise<ReportTenant[]> {
    return SEED_TENANTS;
  }
  async incidents(): Promise<ReportIncident[]> {
    return SEED_INCIDENTS;
  }
}

/**
 * Production source. Each method fetches from the owning service's reporting
 * query. Those endpoints don't exist yet, so today every method fails closed.
 * Implement them here (internal HTTP with INTERNAL_SERVICE_TOKEN) as the
 * owning services expose the queries; nothing else in reports-svc changes.
 */
export class ServiceDataSource implements ReportDataSource {
  async tenants(): Promise<ReportTenant[]> {
    // TODO(reports): assemble from tenant-svc (tenant list + hierarchy),
    // billing-svc (plan + MRR + seats), engagement-svc (DAU/WAU/MAU +
    // learning minutes + attendance proxy), identity-svc (enrollment),
    // integration-svc (SIS sync), data-governance-svc (DSAR counts).
    throw new ReportSourceUnavailableError("tenant-svc", "tenants");
  }
  async incidents(): Promise<ReportIncident[]> {
    // TODO(reports): fetch from status-page-svc incident history.
    throw new ReportSourceUnavailableError("status-page-svc", "incident_frequency");
  }
}

/**
 * True when resolvers/RBAC may read the fixture: any non-production env, or a
 * deployed env that explicitly opted in with REPORTS_ALLOW_SEED_DATA=1.
 */
export function seedDataAllowed(): boolean {
  if (process.env.REPORTS_ALLOW_SEED_DATA === "1") return true;
  return process.env.NODE_ENV !== "production";
}

let cached: ReportDataSource | null = null;

/** The active data source for this process. */
export function getReportDataSource(): ReportDataSource {
  if (!cached) cached = seedDataAllowed() ? new SeedDataSource() : new ServiceDataSource();
  return cached;
}

/** Test hook — reset the cached source (e.g. after toggling env). */
export function _resetReportDataSourceForTest(): void {
  cached = null;
}
