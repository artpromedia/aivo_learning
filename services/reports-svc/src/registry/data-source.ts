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
 *                             services' /api/internal/reports/* endpoints
 *                             (tenant-svc, billing-svc, engagement-svc,
 *                             identity-svc, integration-svc,
 *                             data-governance-svc, recommendation-svc,
 *                             status-page-svc), joins per tenant/school, and
 *                             returns real rows. Any source failure throws so
 *                             the run fails loudly (see runners/engine.ts
 *                             executeRun) — reports never substitute zeros or
 *                             fixture rows for missing data.
 *
 * Staging can opt back into the fixture with REPORTS_ALLOW_SEED_DATA=1 to demo
 * the report UI without a full service mesh — but production never serves
 * fabricated content silently.
 */
import { SEED_TENANTS, SEED_INCIDENTS, type SeedTenant } from "./seed-data.js";
import {
  InternalClient,
  type FetchLike,
  asArray,
  asRecord,
  mapWithConcurrency,
  optString,
  reqNumber,
  reqString,
  serviceToken,
} from "./internal-client.js";

export type ReportTenant = SeedTenant & { tenantName: string; tenantCreatedAt: string };
export type ReportIncident = (typeof SEED_INCIDENTS)[number];

/** Thrown when a production report source cannot answer its query (endpoint
 *  down / misconfigured / invalid payload). The run engine turns this into a
 *  failed run with this message, so operators see exactly which query broke
 *  rather than fake rows. */
export class ReportSourceUnavailableError extends Error {
  constructor(service: string, query: string, detail?: string) {
    super(
      `reports-svc: data source "${query}" (owning service: ${service}) is unavailable in production. ` +
        `Reports must not fabricate data — fix the source (or set REPORTS_ALLOW_SEED_DATA=1 in a ` +
        `non-production environment to use the fixture).${detail ? ` Cause: ${detail}` : ""}`,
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
    return SEED_TENANTS.map(t => ({ ...t, tenantName: t.name, tenantCreatedAt: t.createdAt }));
  }
  async incidents(): Promise<ReportIncident[]> {
    return SEED_INCIDENTS;
  }
}

// ---------------------------------------------------------------------------
// Production source — real fan-out to the owning services.
// ---------------------------------------------------------------------------

interface SourceDef {
  /** Owning service name used in lineage + error messages. */
  service: string;
  /** Env var carrying the service base URL (required in production). */
  env: string;
  /** Dev/compose default port for local runs. */
  devPort: number;
  /** Lineage query id (matches the report definitions' `sources` tags). */
  query: string;
}

const SOURCES = {
  tenants: { service: "tenant-svc", env: "TENANT_SVC_URL", devPort: 3067, query: "tenants" },
  subscriptions: { service: "billing-svc", env: "BILLING_SVC_URL", devPort: 3009, query: "subscriptions" },
  engagement: { service: "engagement-svc", env: "ENGAGEMENT_SVC_URL", devPort: 3008, query: "engagement" },
  enrollment: { service: "identity-svc", env: "IDENTITY_SVC_URL", devPort: 3001, query: "enrollment" },
  sisHealth: { service: "integration-svc", env: "INTEGRATION_SVC_URL", devPort: 3068, query: "sis_health" },
  dsar: { service: "data-governance-svc", env: "DATA_GOVERNANCE_SVC_URL", devPort: 3070, query: "dsar" },
  interventions: { service: "recommendation-svc", env: "RECOMMENDATION_SVC_URL", devPort: 3066, query: "intervention_summary" },
  incidents: { service: "status-page-svc", env: "STATUS_PAGE_SVC_URL", devPort: 3014, query: "incident_frequency" },
} as const satisfies Record<string, SourceDef>;

type SourceKey = keyof typeof SOURCES;

export interface ServiceDataSourceOptions {
  /** Injectable fetch for tests. */
  fetchImpl?: FetchLike;
  /** Service token override (defaults to INTERNAL_SERVICE_TOKEN). */
  token?: string;
  /** Base-URL overrides keyed by source (defaults to env / dev localhost). */
  baseUrls?: Partial<Record<SourceKey, string>>;
  /** Per-call deadline (ms). */
  deadlineMs?: number;
  /** Bounded retries per call. */
  retries?: number;
  /** Max tenants resolved concurrently during the fan-out. */
  tenantConcurrency?: number;
}

/**
 * Production source. tenants() fetches the tenant/school universe from
 * tenant-svc, then fans out per tenant (bounded concurrency) to the owning
 * services' tenant-scoped reporting endpoints and joins by tenantId/schoolId.
 * incidents() fetches the platform incident-frequency series from
 * status-page-svc. Every source failure throws ReportSourceUnavailableError:
 * a run either reports real data or fails loudly — zero is always a real
 * zero, never a stand-in for "source down".
 */
export class ServiceDataSource implements ReportDataSource {
  private readonly client: InternalClient;
  private readonly baseUrls: Partial<Record<SourceKey, string>>;
  private readonly tenantConcurrency: number;

  constructor(opts: ServiceDataSourceOptions = {}) {
    this.client = new InternalClient({
      fetchImpl: opts.fetchImpl,
      token: opts.token ?? serviceToken(),
      deadlineMs: opts.deadlineMs,
      retries: opts.retries,
    });
    this.baseUrls = opts.baseUrls ?? {};
    this.tenantConcurrency = opts.tenantConcurrency ?? 4;
  }

  private baseUrl(key: SourceKey): string {
    const override = this.baseUrls[key];
    if (override) return override.replace(/\/$/, "");
    const def = SOURCES[key];
    const fromEnv = process.env[def.env];
    if (fromEnv) return fromEnv.replace(/\/$/, "");
    if (process.env.NODE_ENV === "production") {
      // Fail closed: a production report must never silently target localhost.
      throw new ReportSourceUnavailableError(def.service, def.query, `${def.env} is not configured`);
    }
    return `http://localhost:${def.devPort}`;
  }

  private async fetchSource<T>(key: SourceKey, path: string, validate: (u: unknown) => T): Promise<T> {
    const def = SOURCES[key];
    const url = `${this.baseUrl(key)}${path}`;
    try {
      return await this.client.getJson(url, validate);
    } catch (e) {
      if (e instanceof ReportSourceUnavailableError) throw e;
      throw new ReportSourceUnavailableError(def.service, def.query, (e as Error).message);
    }
  }

  async tenants(): Promise<ReportTenant[]> {
    // 1. Tenant/school universe (one row per school; school-less tenants
    //    appear once with schoolId === tenantId). Source of truth: tenant-svc.
    const universe = await this.fetchSource("tenants", "/api/internal/reports/tenants", (u) => {
      const rows = asArray(asRecord(u, "tenants").rows, "tenants.rows").map((r, i) => {
        const o = asRecord(r, `tenants.rows[${i}]`);
        return {
          tenantId: reqString(o, "tenantId", "tenant"),
          tenantName: reqString(o, "tenantName", "tenant"),
          tenantCreatedAt: reqString(o, "tenantCreatedAt", "tenant"),
          districtId: reqString(o, "districtId", "tenant"),
          schoolId: reqString(o, "schoolId", "tenant"),
          name: reqString(o, "name", "tenant"),
          createdAt: reqString(o, "createdAt", "tenant"),
        };
      });
      return rows;
    });
    if (universe.length === 0) return [];

    // 2. Per-tenant fan-out to the owning services (bounded concurrency).
    const tenantIds = [...new Set(universe.map((r) => r.tenantId))];
    const q = (tenantId: string) => `?tenantId=${encodeURIComponent(tenantId)}`;
    const perTenant = new Map<string, Omit<ReportTenant, "tenantName" | "tenantCreatedAt" | "tenantId" | "districtId" | "schoolId" | "name" | "createdAt">>();

    await mapWithConcurrency(tenantIds, this.tenantConcurrency, async (tenantId) => {
      const [billing, engagement, enrollment, sis, dsar, interventions] = await Promise.all([
        this.fetchSource("subscriptions", `/api/internal/reports/subscriptions${q(tenantId)}`, (u) => {
          const o = asRecord(u, "subscriptions");
          return {
            plan: reqString(o, "plan", "subscriptions"),
            mrrUsd: reqNumber(o, "mrrUsd", "subscriptions"),
            seatsLicensed: reqNumber(o, "seatsLicensed", "subscriptions"),
            seatsActive: reqNumber(o, "seatsActive", "subscriptions"),
          };
        }),
        this.fetchSource("engagement", `/api/internal/reports/engagement${q(tenantId)}`, (u) => {
          const o = asRecord(u, "engagement");
          return {
            dau: reqNumber(o, "dau", "engagement"),
            wau: reqNumber(o, "wau", "engagement"),
            mau: reqNumber(o, "mau", "engagement"),
            learningMinutes: reqNumber(o, "learningMinutes", "engagement"),
            attendanceProxyPct: reqNumber(o, "attendanceProxyPct", "engagement"),
          };
        }),
        this.fetchSource("enrollment", `/api/internal/reports/enrollment${q(tenantId)}`, (u) => {
          const o = asRecord(u, "enrollment");
          return { enrollment: reqNumber(o, "enrollment", "enrollment") };
        }),
        this.fetchSource("sisHealth", `/api/internal/reports/sis-health${q(tenantId)}`, (u) => {
          const o = asRecord(u, "sisHealth");
          const status = reqString(o, "sisStatus", "sisHealth");
          if (!["healthy", "degraded", "failed", "not_connected"].includes(status)) {
            throw new Error(`sisHealth.sisStatus: unexpected value "${status}"`);
          }
          return {
            sisLastSyncAt: optString(o, "sisLastSyncAt", "sisHealth"),
            sisStatus: status as ReportTenant["sisStatus"],
          };
        }),
        this.fetchSource("dsar", `/api/internal/reports/dsar${q(tenantId)}`, (u) => {
          const o = asRecord(u, "dsar");
          return {
            dsarOpen: reqNumber(o, "dsarOpen", "dsar"),
            dsarClosed: reqNumber(o, "dsarClosed", "dsar"),
          };
        }),
        this.fetchSource("interventions", `/api/internal/reports/interventions${q(tenantId)}`, (u) => {
          const o = asRecord(u, "interventions");
          return { interventions: reqNumber(o, "interventions", "interventions") };
        }),
      ]);
      perTenant.set(tenantId, { ...billing, ...engagement, ...enrollment, ...sis, ...dsar, ...interventions });
    });

    // 3. Join: every school row carries its tenant's facts.
    const rows: ReportTenant[] = universe.map((base) => {
      const facts = perTenant.get(base.tenantId);
      if (!facts) {
        // Unreachable unless the fan-out skipped a tenant — treat as a source
        // defect rather than emitting a partial row.
        throw new ReportSourceUnavailableError("reports-svc", "tenants", `no joined facts for tenant ${base.tenantId}`);
      }
      return { ...base, ...facts };
    });
    return rows;
  }

  async incidents(): Promise<ReportIncident[]> {
    const rows = await this.fetchSource("incidents", "/api/internal/reports/incident-frequency", (u) => {
      return asArray(asRecord(u, "incidents").rows, "incidents.rows").map((r, i) => {
        const o = asRecord(r, `incidents.rows[${i}]`);
        return {
          month: reqString(o, "month", "incident"),
          count: reqNumber(o, "count", "incident"),
          sev1: reqNumber(o, "sev1", "incident"),
          sev2: reqNumber(o, "sev2", "incident"),
        };
      });
    });
    return rows;
  }
}

/** Development and tests opt into fixtures through their explicitly named environment.
 * Unknown, unset and production environments must fetch real source facts. */
export function seedDataAllowed(): boolean {
  const env = process.env.NODE_ENV;
  if (process.env.AIVO_DEPLOYMENT_ENV === "production" || env === "production") return false;
  return env === "test" || env === "development" ||
    (env === "staging" && process.env.REPORTS_ALLOW_SEED_DATA === "1");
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
