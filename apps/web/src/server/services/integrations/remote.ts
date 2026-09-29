/**
 * Web → integration-svc bridge (PR3-P0-02 consolidation).
 *
 * The canonical integrations backend is services/integration-svc: real OAuth
 * connector flows, provider fetches, the durable BullMQ sync queue, the SIS
 * import pipeline (identity/tenant-svc roster apply), and the LTI AGS
 * passback that POSTs to the platform. The web BFF's integrations surface
 * proxies its WRITE operations there — it never fakes a provider outcome:
 *
 *   - unconfigured INTEGRATION_SVC_URL → honest typed failure (no silent
 *     success; production configures the URL);
 *   - non-2xx upstream → the upstream failure is surfaced to the caller.
 *
 * Reads (connection list rendering, analytics) stay on the web read-model;
 * successful writes update that mirror so the UI stays consistent.
 */
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";

export type RemoteResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export interface FetchLike {
  (url: string, init?: RequestInit): Promise<Response>;
}

import { REMOTE_CONNECTOR_IDS, canonicalProviderId } from "./canonical-provider";

/**
 * Web roster_connections.provider → canonical integration-svc connector id.
 * R11: ONE canonicalization path — the alias map lives in
 * canonical-provider.ts; anything not a known remote connector maps to null
 * (roster-import-only providers).
 */
export function providerToConnector(provider: string): string | null {
  const canonical = canonicalProviderId(provider);
  return REMOTE_CONNECTOR_IDS.has(canonical) ? canonical : null;
}

let fetchImpl: FetchLike = (...args) => fetch(...args);
/** Test seam — swap the transport. */
export function _setIntegrationFetchForTest(f: FetchLike | null): void {
  fetchImpl = f ?? ((...args) => fetch(...args));
}

export function integrationSvcConfigured(): boolean {
  return serviceBaseUrl("integrations") !== null;
}

async function callIntegrationSvc<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<RemoteResult<T>> {
  const base = serviceBaseUrl("integrations");
  if (!base) {
    return {
      ok: false,
      status: 503,
      error: "INTEGRATION_SVC_UNCONFIGURED: the canonical integration service is not configured — refusing to fake a provider outcome",
    };
  }
  const session = await getSession();
  const token = session ? (session.accessToken ?? (await mintServiceToken(session))) : null;
  if (!token) {
    return { ok: false, status: 401, error: "NO_SERVICE_IDENTITY: cannot mint a service token for the upstream call" };
  }
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };
  const internal = process.env.INTERNAL_SERVICE_TOKEN;
  if (internal) headers["x-service-token"] = internal;

  let res: Response;
  try {
    res = await fetchImpl(`${base}${path}`, {
      method: init.method ?? "POST",
      headers,
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    return { ok: false, status: 502, error: `INTEGRATION_SVC_UNREACHABLE: ${(e as Error).message}` };
  }
  const payload = (await res.json().catch(() => null)) as any;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: typeof payload?.error === "string" ? payload.error : `upstream HTTP ${res.status}`,
    };
  }
  return { ok: true, data: payload as T };
}

export interface RemoteConnection {
  id: string;
  tenantId: string;
  connectorId: string;
  status: string;
  connectedBy?: string | null;
}

/** Start the canonical OAuth flow. The returned URL contains opaque state. */
export function remoteAuthorize(args: {
  tenantId: string;
  connectorId: string;
  clientConnectionId: string;
}): Promise<RemoteResult<{ authorizationUrl: string; expiresAt: string }>> {
  const query = new URLSearchParams({
    tenantId: args.tenantId,
    clientConnectionId: args.clientConnectionId,
  });
  return callIntegrationSvc(
    `/api/integrations/oauth/${encodeURIComponent(args.connectorId)}/authorize?${query.toString()}`,
    { method: "GET" },
  );
}

/** Fetch a canonical connection for authenticated reconciliation. */
export function remoteGetConnection(
  remoteConnectionId: string,
): Promise<RemoteResult<RemoteConnection>> {
  return callIntegrationSvc(
    `/api/integrations/connection/${encodeURIComponent(remoteConnectionId)}`,
    { method: "GET" },
  );
}

/** List canonical tenant connections to reconcile an idempotent 409. */
export function remoteListConnections(
  tenantId: string,
): Promise<RemoteResult<{ tenantId: string; connections: RemoteConnection[] }>> {
  return callIntegrationSvc(
    `/api/integrations/connections/${encodeURIComponent(tenantId)}`,
    { method: "GET" },
  );
}

/** Create/activate the canonical connection for a connector. */
export function remoteConnect(args: {
  tenantId: string;
  connectorId: string;
  credentials?: Record<string, unknown>;
  config?: Record<string, unknown>;
  clientConnectionId?: string;
}): Promise<
  RemoteResult<{
    connection: { id: string; status: string; connectorId: string };
    /** Present when the connector needs a provider consent round (Canvas OAuth2). */
    authorizationUrl?: string;
    expiresAt?: string;
  }>
> {
  return callIntegrationSvc("/api/integrations/connect", {
    body: {
      tenantId: args.tenantId,
      connectorId: args.connectorId,
      credentials: args.credentials,
      config: args.config,
      clientConnectionId: args.clientConnectionId,
    },
  });
}

/** Trigger a provider sync on the canonical connection (durable queue). */
export function remoteTriggerSync(
  remoteConnectionId: string,
  syncType: "full" | "delta" = "full",
): Promise<RemoteResult<{ status: string; syncId: string; connectionId: string; startedAt?: string }>> {
  return callIntegrationSvc(`/api/integrations/sync/${encodeURIComponent(remoteConnectionId)}`, {
    body: { syncType },
  });
}

/** Durable SIS roster import: normalized export → identity/tenant-svc apply. */
export function remoteSisImport(args: {
  vendor: "clever" | "classlink";
  export: {
    schools: { externalId: string; name: string }[];
    teachers: { externalId: string; givenName: string; familyName: string; email?: string; schoolExternalIds: string[] }[];
    students: { externalId: string; givenName: string; familyName: string; schoolExternalId: string; grade?: string }[];
    classes: { externalId: string; name: string; schoolExternalId: string; teacherExternalIds: string[] }[];
    enrollments: { classExternalId: string; studentExternalId: string }[];
  };
}): Promise<RemoteResult<{ jobId?: string; summary: Record<string, number> }>> {
  return callIntegrationSvc("/api/sis/import-export", { body: args });
}

/**
 * LTI AGS score passback via the canonical service (which mints the
 * client-credentials token from the registered platform and POSTs to the
 * platform's /scores endpoint). Returns ok ONLY on the platform's 2xx.
 */
export function remoteAgsScore(args: {
  lineItemUrl: string;
  score: number;
  maxScore: number;
  userId: string;
  platformIssuer?: string;
  tenantId?: string;
  comment?: string;
}): Promise<RemoteResult<{ ok: true; postedAt?: string; deduplicated?: boolean }>> {
  return callIntegrationSvc("/api/lti/ags/score", {
    body: {
      lineitem_url: args.lineItemUrl,
      score: args.score,
      max_score: args.maxScore,
      user_id: args.userId,
      ...(args.platformIssuer ? { platform_issuer: args.platformIssuer } : {}),
      ...(args.tenantId ? { tenant_id: args.tenantId } : {}),
      ...(args.comment ? { comment: args.comment } : {}),
    },
  });
}
