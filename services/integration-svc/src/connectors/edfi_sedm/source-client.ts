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
 * Auth: iep-svc's read routes authenticate with `authenticate` (a verified
 * `@aivo/security` JWT — see `services/iep-svc/src/lib/auth.ts`), not the
 * `x-service-token` bypass (that header is wired only for the internal
 * evidence-ingestion POST and the brain_engine recommendation-origin POST —
 * both unrelated to these GETs). A district-scoped export therefore mints a
 * signed system JWT (`role: "DISTRICT_ADMIN"`, the caller's `tenantId`) and
 * presents the same `x-support-reason` header iep-svc's own admin-drilldown
 * convention requires (`services/iep-svc/src/lib/authz.ts`
 * `admin_requires_reason` / `granted_support_access`) — every read this
 * adapter performs is therefore audited on iep-svc's side as an
 * `IEP_DRILLDOWN_READ`, the same as any other admin drilldown.
 */
import { serviceAudience, signJWT } from "@aivo/security";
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
  /** Mints the bearer token presented on every request, scoped to tenantId. */
  getAuthToken: (tenantId: string) => Promise<string>;
  /** Audited drilldown reason presented as `x-support-reason` on every read. */
  supportReason?: string;
}

const DEFAULT_SUPPORT_REASON = "edfi_sedm_61_export";

async function getJson<T>(
  cfg: EdFiSedmSourceClientConfig,
  tenantId: string,
  path: string,
): Promise<SourceFetchResult<T>> {
  const fetchImpl = cfg.fetchImpl ?? fetch;
  const token = await cfg.getAuthToken(tenantId);
  const res = await fetchImpl(`${cfg.baseUrl.replace(/\/$/, "")}${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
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

/**
 * Mint a signed system JWT for a district-scoped export read. `DISTRICT_ADMIN`
 * is the least-privileged role iep-svc's authz recognizes for a cross-learner
 * export (see `resolveIepLearnerAccess`/`requireStaffOnLearner`); every read
 * still requires the `x-support-reason` header above (the same
 * `admin_requires_reason` gate any other admin drilldown goes through).
 * The token is only for iep-svc, so its audience is `aivo:iep-svc` (SEC-2).
 */
export async function mintEdFiSedmServiceToken(tenantId: string): Promise<string> {
  return signJWT(
    {
      sub: "system:integration-svc:edfi-sedm-61",
      tenantId,
      role: "DISTRICT_ADMIN",
      aud: serviceAudience("iep-svc"),
    },
    "5m",
  );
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
