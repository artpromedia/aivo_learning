/**
 * HTTP client for the Ed-Fi SEDM 6.1 adapter's canonical source: iep-svc's
 * OWN read routes. This is the ONLY way this adapter reads IEP data —
 * `scripts/check-iep-canonical-plane.mjs` (rule A) blocks any `sped_*`
 * table/schema reference outside `services/iep-svc/` and `packages/db/`, and
 * this file contains none: every read is a plain HTTP GET.
 *
 * Routes actually called (read from services/iep-svc/src/routes/*.ts +
 * schemas.ts on this branch — no canonical JSON export route exists yet,
 * so this uses the per-entity GET routes):
 *   - `GET /api/iep/plans/:planId`                          → IepPlan
 *   - `GET /api/iep/versions/:versionId`                     → IepVersion +
 *     assembled content (present levels, goals, service prescriptions,
 *     placements, …)
 *   - `GET /api/iep/versions/:versionId/goals`               → IepGoal[]
 *   - `GET /api/iep/learners/:learnerId/idea-events`         → IdeaEvent[]
 *     (`listIepLearnerIdeaEvents`, added alongside the timeline read model —
 *     see `services/iep-svc/src/routes/idea-events.ts`)
 *   - `GET /api/iep/learners/:learnerId/service-deliveries`  →
 *     IepServiceDelivery[] (`listIepLearnerServiceDeliveries` — see
 *     `services/iep-svc/src/routes/service-deliveries.ts`)
 *
 * `getIdeaEvents` / `getServiceDeliveries` used to return
 * `{ ok: false, reason: "no_source_route" }` WITHOUT making a request,
 * because neither learner-scoped read route existed on iep-svc yet. Both now
 * do (verified by reading the routes above on this branch), so both methods
 * make a real GET exactly like `getPlan`/`getVersion`/`getVersionGoals`. The
 * `no_source_route` branch of `SourceFetchResult` stays in the type as a
 * defensive shape for a future surface that genuinely has no route yet —
 * this adapter still never guesses at an endpoint that isn't there.
 *
 * Auth (SEC-2): every read carries integration-svc's signed service token
 * (`x-aivo-service-token`: caller integration-svc, audience iep-svc, the
 * export's tenant as a signed claim; `@aivo/security` internalServiceHeaders)
 * — no longer a user-style JWT minted with the identity signing key, which
 * integration-svc no longer holds (verify-only key mode). iep-svc's
 * `authenticate` (`services/iep-svc/src/lib/auth.ts`) maps a verified
 * integration-svc token to the district export principal
 * (`role: "DISTRICT_ADMIN"` in the token's tenant, GET only). While
 * AIVO_SERVICE_AUTH_MODE=accept the legacy shared secret rides along too,
 * so the export keeps working until iep-svc publishes integration-svc's
 * public key. Every read still presents the `x-support-reason` header
 * iep-svc's admin-drilldown convention requires
 * (`services/iep-svc/src/lib/authz.ts` `admin_requires_reason` /
 * `granted_support_access`), so it is audited on iep-svc's side as an
 * `IEP_DRILLDOWN_READ`, the same as any other admin drilldown.
 */
import { internalServiceHeaders } from "@aivo/security";
import type { IdeaEvent, IepGoal, IepPlan, IepServiceDelivery, IepServicePrescription, IepVersion } from "./types.js";

export type SourceFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string }
  | { ok: false; status: 0; error: "no_source_route"; reason: string };

export interface AssembledVersionContent {
  goals: IepGoal[];
  servicePrescriptions: IepServicePrescription[];
  [key: string]: unknown;
}

export type IepVersionWithContent = IepVersion & { content: AssembledVersionContent };

export interface EdFiSedmSourceClientConfig {
  /** iep-svc base URL (IEP_SVC_URL). */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  /**
   * The credential headers presented on every request, scoped to tenantId
   * (production: `edfiSedmServiceHeaders`). Takes precedence over
   * `getAuthToken`.
   */
  getAuthHeaders?: (tenantId: string) => Promise<Record<string, string>>;
  /** A bearer token presented on every request, scoped to tenantId. */
  getAuthToken?: (tenantId: string) => Promise<string>;
  /** Audited drilldown reason presented as `x-support-reason` on every read. */
  supportReason?: string;
}

const DEFAULT_SUPPORT_REASON = "edfi_sedm_61_export";

async function credentialHeaders(cfg: EdFiSedmSourceClientConfig, tenantId: string): Promise<Record<string, string>> {
  if (cfg.getAuthHeaders) return cfg.getAuthHeaders(tenantId);
  if (cfg.getAuthToken) return { authorization: `Bearer ${await cfg.getAuthToken(tenantId)}` };
  throw new Error("edfi-sedm source client: configure getAuthHeaders or getAuthToken");
}

async function getJson<T>(
  cfg: EdFiSedmSourceClientConfig,
  tenantId: string,
  path: string,
): Promise<SourceFetchResult<T>> {
  const fetchImpl = cfg.fetchImpl ?? fetch;
  const credentials = await credentialHeaders(cfg, tenantId);
  const res = await fetchImpl(`${cfg.baseUrl.replace(/\/$/, "")}${path}`, {
    headers: {
      ...credentials,
      accept: "application/json",
      "x-support-reason": cfg.supportReason ?? DEFAULT_SUPPORT_REASON,
    },
  });
  if (!res.ok) {
    return { ok: false, status: res.status, error: `iep-svc GET ${path} failed: ${res.status}` };
  }
  const data = (await res.json()) as T;
  return { ok: true, data };
}

/** This service, as the signed service token's caller. */
export const EDFI_SEDM_CALLER = "integration-svc";
/** iep-svc, as the signed service token's audience. */
export const EDFI_SEDM_AUDIENCE = "iep-svc";

/**
 * The service credential for a district-scoped export read: a fresh signed
 * service token per request (60 s, caller integration-svc, audience iep-svc,
 * `tenantId` as a signed claim) plus, in accept mode, the legacy secret.
 * iep-svc maps it to its district export principal (`DISTRICT_ADMIN` in that
 * tenant, the least-privileged role its authz recognizes for a cross-learner
 * export); every read still requires the `x-support-reason` header above.
 */
export async function edfiSedmServiceHeaders(tenantId: string): Promise<Record<string, string>> {
  const headers = internalServiceHeaders({
    serviceName: EDFI_SEDM_CALLER,
    audience: EDFI_SEDM_AUDIENCE,
    tenantId,
  });
  delete headers["content-type"]; // GET requests carry no body
  return headers;
}

export interface EdFiSedmSourceClient {
  getPlan(tenantId: string, planId: string): Promise<SourceFetchResult<IepPlan>>;
  getVersion(tenantId: string, versionId: string): Promise<SourceFetchResult<IepVersionWithContent>>;
  getVersionGoals(tenantId: string, versionId: string): Promise<SourceFetchResult<IepGoal[]>>;
  /** `GET /api/iep/learners/:learnerId/idea-events` — a real HTTP read, same as every other method here. */
  getIdeaEvents(tenantId: string, learnerId: string): Promise<SourceFetchResult<IdeaEvent[]>>;
  /** `GET /api/iep/learners/:learnerId/service-deliveries` — a real HTTP read, same as every other method here. */
  getServiceDeliveries(
    tenantId: string,
    learnerId: string,
  ): Promise<SourceFetchResult<IepServiceDelivery[]>>;
}

export function createHttpEdFiSedmSourceClient(
  config: EdFiSedmSourceClientConfig,
): EdFiSedmSourceClient {
  return {
    getPlan: (tenantId, planId) => getJson<IepPlan>(config, tenantId, `/api/iep/plans/${planId}`),
    getVersion: (tenantId, versionId) =>
      getJson<IepVersionWithContent>(config, tenantId, `/api/iep/versions/${versionId}`),
    getVersionGoals: (tenantId, versionId) =>
      getJson<IepGoal[]>(config, tenantId, `/api/iep/versions/${versionId}/goals`),
    getIdeaEvents: (tenantId, learnerId) =>
      getJson<IdeaEvent[]>(config, tenantId, `/api/iep/learners/${learnerId}/idea-events`),
    getServiceDeliveries: (tenantId, learnerId) =>
      getJson<IepServiceDelivery[]>(config, tenantId, `/api/iep/learners/${learnerId}/service-deliveries`),
  };
}
