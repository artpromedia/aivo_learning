/**
 * C6 (WS3): platform-operator integration drill-down — the per-tenant
 * detail the fleet aggregate (admin-svc GET /api/admin-svc/integrations)
 * deliberately does not carry.
 *
 *   GET /api/platform/integrations/providers/:providerId/tenants
 *       ?cursor=&limit=   — one row per tenant holding a connection to the
 *                           provider (counts, roll-up health, freshness)
 *   GET /api/platform/integrations/tenants/:tenantId
 *       ?cursor=&limit=   — that tenant's connections, one row each
 *
 * Contract rules:
 *   - Auth: verified bearer session only; canonical `tenants.read`
 *     capability (impersonation tokens and customer roles refused, typed).
 *   - Every read is a cross-tenant operator read: one audit_events row is
 *     appended BEFORE the body leaves; an audit failure refuses the read.
 *   - Freshness is always present. `readAt` on every body; `sourceAsOf`
 *     is the newest sync/update instant behind the body, null only when no
 *     row fed it. Per connection, `lastSuccessfulSyncAt` / `lastSyncAt`
 *     are null only when genuinely unknown, and `freshness` says which:
 *     fresh | stale | never_synced | not_tracked (SIS rows carry no
 *     sync-log linkage, so their sync times are unknown, not zero).
 *   - Status mapping and the 26 h staleness bound match the fleet read.
 *   - Content-free: no credentials, config, course, learner or roster
 *     strings — provider/status/timing metadata only.
 *   - Any unreadable source is 503 temporarily_unavailable, never an empty
 *     or partial success.
 *   - Round 2 D1: a SIS row's tenant is resolved, not assumed. Its
 *     district_id is a tenant id only when it matches tenants.id; a tenant-svc
 *     district id maps through tenant_service_districts.tenant_id; anything
 *     else is `tenantResolution: "unresolved"` (counted in the provider view
 *     as `unresolvedConnections`, never shown under a tenant).
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  enterpriseSisConnections,
  enterpriseSisImportJobs,
  integrationConnections,
  integrationSyncLogs,
} from "@aivo/db";
import { decidePlatformCapability, verifyJWT } from "@aivo/security";
import { isFeatureEnabled } from "../lib/feature-gate.js";
import { providerPolicyRejection, resolvePublishedProviderPolicy } from "../lib/provider-policy.js";
import { integrationRouteLog } from "../lib/route-log.js";
import type { SyncJobType, SyncQueue } from "../queue/retry.js";
import { runSyncInBackground } from "./connectors.js";

export const STALE_AFTER_HOURS = 26;
const MAX_LIMIT = 200;
/** Bound on rows read per request; exceeding it is reported, never hidden. */
const ROW_CAP = 5000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROVIDER_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

type Health = "connected" | "disconnected" | "error" | "unknown";
type Freshness = "fresh" | "stale" | "never_synced" | "not_tracked" | "not_applicable";
type RemediationOwner = "district_admin" | null;

const VENDOR_KIND: Record<string, "rostering" | "lms" | "sis" | "sso"> = {
  clever: "rostering",
  classlink: "rostering",
  google: "lms",
  google_classroom: "lms",
  canvas: "lms",
  canvas_lms: "lms",
  schoology: "lms",
  powerschool: "sis",
  infinite_campus: "sis",
  skyward: "sis",
  aeries: "sis",
};
const LMS_STATUS: Record<string, Health> = {
  active: "connected",
  syncing: "connected",
  authorized: "disconnected",
  pending: "disconnected",
  disconnected: "disconnected",
  error: "error",
};
const SIS_STATUS: Record<string, Health> = {
  active: "connected",
  inactive: "disconnected",
  error: "error",
};

const UNAVAILABLE = { error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true } as const;
const rows = (r: any): any[] => (Array.isArray(r) ? r : (r?.rows ?? []));
const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null);

/**
 * Round 2 D1: how a row's tenant was established.
 *   tenant      — the row's own tenant key (LMS tenant_id, or a SIS
 *                 district_id that IS a tenants.id);
 *   district    — a SIS district_id that is a tenant-svc district
 *                 (tenant_service_districts.id), mapped to its owning tenant;
 *   unresolved  — a SIS district_id that matches neither; never attributed.
 */
type TenantResolution = "tenant" | "district" | "unresolved";

interface ConnectionRow {
  connectionId: string;
  source: "lms" | "sis";
  /** Null only for an unresolved SIS row. */
  tenantId: string | null;
  tenantResolution: TenantResolution;
  /** SIS rows: the stored district_id (null for LMS rows). */
  districtId: string | null;
  providerId: string;
  kind: "rostering" | "lms" | "sis" | "sso";
  status: string;
  health: Health;
  syncMode: string | null;
  connectedAt: string | null;
  lastSuccessfulSyncAt: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  freshness: Freshness;
  reauthRequired: boolean;
  remediationOwner: RemediationOwner;
  updatedAt: string | null;
}

function isReauthRequired(status: string, lastErrorsText: unknown): boolean {
  const normalized = status.toLowerCase();
  if (normalized === "disconnected") return true;
  const text = typeof lastErrorsText === "string" ? lastErrorsText : "";
  return /(invalid_grant|token_expired|token expired|revoked|reauth|unauthorized|\b401\b|\b403\b)/i.test(text);
}

function redactErrorText(raw: unknown): { code: string | null; summary: string } {
  let code: string | null = null;
  let text = "";
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.code === "string" && obj.code.trim()) {
      code = obj.code.trim().slice(0, 80);
    }
    if (typeof obj.message === "string") {
      text = obj.message;
    } else {
      text = JSON.stringify(obj);
    }
  } else {
    text = String(raw ?? "");
  }
  const sanitized = text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [redacted]")
    .replace(/(token|secret|password|authorization|code|apikey|api_key)=([^&\s"']+)/gi, "$1=[redacted]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/\?[^\s"']+/g, "?[redacted]")
    .trim()
    .slice(0, 160);
  return { code, summary: sanitized || "error" };
}

function freshnessOf(health: Health, source: "lms" | "sis", lastSuccess: string | null, now: number): Freshness {
  if (source === "sis") return "not_tracked";
  if (health !== "connected") return "not_applicable";
  if (!lastSuccess) return "never_synced";
  return now - Date.parse(lastSuccess) <= STALE_AFTER_HOURS * 3_600_000 ? "fresh" : "stale";
}

async function loadConnections(
  db: any,
  filter: { tenantId?: string; providerId?: string },
): Promise<{ items: ConnectionRow[]; truncated: boolean }> {
  const now = Date.now();
  const lmsWhere = filter.tenantId
    ? sql`c.tenant_id = ${filter.tenantId}::uuid`
    : sql`lower(c.connector_id) = ${filter.providerId}`;
  const lms = rows(
    await db.execute(sql`SELECT c.id, c.tenant_id, c.connector_id, c.status::text AS status, c.config->>'syncMode' AS sync_mode,
        c.connected_at, c.last_sync_at, c.updated_at,
        s.last_success, s.last_attempt, s.last_status, s.last_errors_text
      FROM integration_connections c
      LEFT JOIN LATERAL (
        SELECT max(completed_at) FILTER (WHERE status = 'completed') AS last_success,
               max(started_at) AS last_attempt,
               (array_agg(status::text ORDER BY started_at DESC))[1] AS last_status,
               (array_agg(errors::text ORDER BY started_at DESC))[1] AS last_errors_text
        FROM integration_sync_logs l WHERE l.connection_id = c.id
      ) s ON true
      WHERE ${lmsWhere}
      ORDER BY c.id
      LIMIT ${ROW_CAP + 1}`),
  );
  // Round 2 D1: enterprise_sis_connections.district_id has no foreign key
  // and is not guaranteed to be a tenant id. It is resolved through the real
  // mapping: a tenants.id directly, else a tenant-svc district
  // (tenant_service_districts.id) to its owning tenant_id. A row matching
  // neither is reported as unresolved and never attributed to a tenant.
  const sisWhere = filter.tenantId
    ? sql`(c.district_id = ${filter.tenantId}::uuid
        OR c.district_id IN (SELECT id FROM tenant_service_districts WHERE tenant_id = ${filter.tenantId}::uuid))`
    : sql`lower(c.vendor) = ${filter.providerId}`;
  const sis = rows(
    await db.execute(sql`SELECT c.id, c.district_id, c.vendor, c.status, c.created_at, c.updated_at,
        coalesce(t.id, d.tenant_id) AS resolved_tenant_id,
        CASE WHEN t.id IS NOT NULL THEN 'tenant'
             WHEN d.tenant_id IS NOT NULL THEN 'district'
             ELSE 'unresolved' END AS tenant_resolution
      FROM enterprise_sis_connections c
      LEFT JOIN tenants t ON t.id = c.district_id
      LEFT JOIN tenant_service_districts d ON d.id = c.district_id AND t.id IS NULL
      WHERE ${sisWhere} ORDER BY c.id LIMIT ${ROW_CAP + 1}`),
  );
  const items: ConnectionRow[] = [];
  for (const r of lms.slice(0, ROW_CAP)) {
    const providerId = String(r.connector_id).toLowerCase();
    const statusStr = String(r.status);
    const health = LMS_STATUS[statusStr] ?? "unknown";
    const lastSuccess = iso(r.last_success);
    const reauth = isReauthRequired(statusStr, r.last_errors_text);
    items.push({
      connectionId: r.id,
      source: "lms",
      tenantId: r.tenant_id,
      tenantResolution: "tenant",
      districtId: null,
      providerId,
      kind: VENDOR_KIND[providerId] ?? "lms",
      status: statusStr,
      health,
      syncMode: typeof r.sync_mode === "string" ? r.sync_mode : null,
      connectedAt: iso(r.connected_at),
      lastSuccessfulSyncAt: lastSuccess,
      // The newest attempt the sync log knows of, else the connection's own
      // last_sync_at stamp; null only when neither exists.
      lastSyncAt: iso(r.last_attempt) ?? iso(r.last_sync_at),
      lastSyncStatus: typeof r.last_status === "string" ? r.last_status : null,
      freshness: freshnessOf(health, "lms", lastSuccess, now),
      reauthRequired: reauth,
      remediationOwner: reauth ? "district_admin" : null,
      updatedAt: iso(r.updated_at),
    });
  }
  for (const r of sis.slice(0, ROW_CAP)) {
    const providerId = String(r.vendor).toLowerCase();
    const statusStr = String(r.status);
    const health = SIS_STATUS[statusStr.toLowerCase()] ?? "unknown";
    const reauth = statusStr.toLowerCase() === "error";
    items.push({
      connectionId: r.id,
      source: "sis",
      tenantId: r.resolved_tenant_id ?? null,
      tenantResolution: (r.tenant_resolution as TenantResolution) ?? "unresolved",
      districtId: r.district_id,
      providerId,
      kind: VENDOR_KIND[providerId] ?? "sis",
      status: statusStr,
      health,
      syncMode: null,
      connectedAt: iso(r.created_at),
      lastSuccessfulSyncAt: null,
      lastSyncAt: null,
      lastSyncStatus: null,
      freshness: "not_tracked",
      reauthRequired: reauth,
      remediationOwner: reauth ? "district_admin" : null,
      updatedAt: iso(r.updated_at),
    });
  }
  return { items, truncated: lms.length > ROW_CAP || sis.length > ROW_CAP };
}

/** Newest instant behind a set of connections (sync or row update). */
function newestOf(items: ConnectionRow[]): string | null {
  let newest: string | null = null;
  for (const it of items) {
    for (const v of [it.lastSyncAt, it.lastSuccessfulSyncAt, it.updatedAt]) {
      if (v && (newest === null || v > newest)) newest = v;
    }
  }
  return newest;
}

function rollupHealth(items: ConnectionRow[]): "connected" | "degraded" | "stale" | "disconnected" | "error" | "unknown" {
  const count = (h: Health) => items.filter((i) => i.health === h).length;
  if (count("error") > 0) return "error";
  if (count("unknown") > 0) return "unknown";
  if (count("disconnected") > 0) return count("connected") === 0 ? "disconnected" : "degraded";
  if (items.some((i) => i.freshness === "stale" || i.freshness === "never_synced")) return "stale";
  return "connected";
}

function encodeCursor(key: string): string {
  return Buffer.from(JSON.stringify({ k: key }), "utf8").toString("base64url");
}
function decodeCursor(raw: string): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 400) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return typeof v?.k === "string" && v.k.length > 0 && v.k.length <= 200 ? v.k : null;
  } catch {
    return null;
  }
}

function parsePaging(req: FastifyRequest, reply: FastifyReply): { limit: number; after: string | null } | null {
  const q = (req.query ?? {}) as { cursor?: string; limit?: string };
  let limit = 50;
  if (q.limit !== undefined) {
    const n = Number(q.limit);
    if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
      reply.code(422).send({ error: "invalid_limit", code: "invalid_limit" });
      return null;
    }
    limit = n;
  }
  let after: string | null = null;
  if (q.cursor !== undefined) {
    after = decodeCursor(q.cursor);
    if (!after) {
      reply.code(422).send({ error: "invalid_cursor", code: "invalid_cursor" });
      return null;
    }
  }
  return { limit, after };
}

async function authenticatePlatform(req: FastifyRequest, reply: FastifyReply): Promise<Record<string, any> | null> {
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token", code: "missing_bearer_token" });
    return null;
  }
  try {
    return (await verifyJWT(auth.slice(7).trim())) as Record<string, any>;
  } catch {
    reply.code(401).send({ error: "invalid_token", code: "invalid_token" });
    return null;
  }
}

async function requireAnyCapability(
  req: FastifyRequest,
  reply: FastifyReply,
  capabilities: readonly string[],
): Promise<Record<string, any> | null> {
  const claims = await authenticatePlatform(req, reply);
  if (!claims) return null;
  for (const cap of capabilities) {
    if (decidePlatformCapability(claims as never, cap).allowed) {
      return claims;
    }
  }
  const primary = decidePlatformCapability(claims as never, capabilities[0]!);
  reply.code(403).send({
    error: "forbidden",
    code: "platform.forbidden",
    required_capability: capabilities[0],
    reason: primary.allowed ? "forbidden" : primary.reason,
  });
  return null;
}

async function requireTenantsRead(req: FastifyRequest, reply: FastifyReply): Promise<Record<string, any> | null> {
  return requireAnyCapability(req, reply, ["tenants.read"]);
}

export function registerPlatformIntegrationRoutes(
  app: FastifyInstance,
  db: any,
  queue: SyncQueue | null = null,
): void {
  async function audited(
    claims: Record<string, any>,
    tenantId: string | null,
    eventType: string,
    resourceId: string,
    details: Record<string, unknown>,
    auditDb = db,
  ) {
    await appendAudit(auditDb, "audit_events", auditEvents, {
      tenantId,
      userId: typeof claims.sub === "string" && UUID_RE.test(claims.sub) ? claims.sub : null,
      eventType,
      resourceType: "integration_connection",
      resourceId,
      details: { callerRole: claims.role ?? null, ...details },
    });
  }

  app.get<{ Params: { tenantId: string } }>(
    "/api/platform/integrations/tenants/:tenantId",
    async (req, reply) => {
      const claims = await requireTenantsRead(req, reply);
      if (!claims) return;
      const { tenantId } = req.params;
      if (!UUID_RE.test(tenantId)) {
        return reply.code(404).send({ error: "tenant_not_found", code: "tenant_not_found" });
      }
      const paging = parsePaging(req, reply);
      if (!paging) return;
      if (!db) return reply.code(503).send(UNAVAILABLE);
      let body: Record<string, unknown>;
      try {
        const [tenant] = rows(
          await db.execute(sql`SELECT id, name, type FROM tenants WHERE id = ${tenantId}::uuid`),
        );
        if (!tenant) return reply.code(404).send({ error: "tenant_not_found", code: "tenant_not_found" });
        const { items, truncated } = await loadConnections(db, { tenantId });
        const key = (i: ConnectionRow) => `${i.providerId}|${i.source}|${i.connectionId}`;
        const ordered = items.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
        const rest = paging.after ? ordered.filter((i) => key(i) > paging.after!) : ordered;
        const page = rest.slice(0, paging.limit);
        const last = page[page.length - 1];
        const byHealth: Record<string, number> = {};
        const byFreshness: Record<string, number> = {};
        for (const i of ordered) {
          byHealth[i.health] = (byHealth[i.health] ?? 0) + 1;
          byFreshness[i.freshness] = (byFreshness[i.freshness] ?? 0) + 1;
        }
        body = {
          contract: "integration-tenant-detail/v1",
          tenant: { id: tenant.id, name: tenant.name, type: tenant.type },
          summary: {
            connections: ordered.length,
            health: rollupHealth(ordered),
            byHealth,
            byFreshness,
          },
          items: page,
          nextCursor: rest.length > paging.limit && last ? encodeCursor(key(last)) : null,
          total: ordered.length,
          truncated,
          staleAfterHours: STALE_AFTER_HOURS,
          readAt: new Date().toISOString(),
          sourceAsOf: newestOf(ordered),
        };
      } catch (err) {
        integrationRouteLog.logger.error({ err }, "integration tenant detail unavailable");
        return reply.code(503).send(UNAVAILABLE);
      }
      try {
        await audited(claims, tenantId, "integration.tenant_detail.read", tenantId, {
          returned: (body.items as unknown[]).length,
        });
      } catch {
        return reply.code(503).send({ ...UNAVAILABLE, reason: "audit_unavailable" });
      }
      return body;
    },
  );

  app.get<{ Params: { providerId: string } }>(
    "/api/platform/integrations/providers/:providerId/tenants",
    async (req, reply) => {
      const claims = await requireTenantsRead(req, reply);
      if (!claims) return;
      const providerId = String(req.params.providerId).toLowerCase();
      if (!PROVIDER_RE.test(providerId)) {
        return reply.code(422).send({ error: "invalid_provider_id", code: "invalid_provider_id" });
      }
      const paging = parsePaging(req, reply);
      if (!paging) return;
      if (paging.after && !UUID_RE.test(paging.after)) {
        return reply.code(422).send({ error: "invalid_cursor", code: "invalid_cursor" });
      }
      if (!db) return reply.code(503).send(UNAVAILABLE);
      let body: Record<string, unknown>;
      try {
        const { items, truncated } = await loadConnections(db, { providerId });
        const byTenant = new Map<string, ConnectionRow[]>();
        // D1: SIS rows whose district_id resolves to no tenant are counted,
        // never attributed to (or invented as) a tenant.
        let unresolvedConnections = 0;
        for (const i of items) {
          if (i.tenantId === null) {
            unresolvedConnections += 1;
            continue;
          }
          const list = byTenant.get(i.tenantId) ?? [];
          list.push(i);
          byTenant.set(i.tenantId, list);
        }
        const tenantIds = [...byTenant.keys()].sort();
        const rest = paging.after ? tenantIds.filter((t) => t > paging.after!) : tenantIds;
        const pageIds = rest.slice(0, paging.limit);
        const names = new Map<string, { name: string; type: string }>();
        if (pageIds.length) {
          for (const t of rows(
            await db.execute(
              sql`SELECT id, name, type FROM tenants WHERE id IN (${sql.join(
                pageIds.map((id) => sql`${id}::uuid`),
                sql`,`,
              )})`,
            ),
          )) {
            names.set(t.id, { name: t.name, type: t.type });
          }
        }
        const latest = (list: ConnectionRow[], f: "lastSuccessfulSyncAt" | "lastSyncAt") =>
          list.reduce<string | null>((m, i) => (i[f] && (!m || i[f]! > m) ? i[f] : m), null);
        const page = pageIds.map((tenantId) => {
          const list = byTenant.get(tenantId)!;
          const statusCounts: Record<string, number> = {};
          for (const i of list) statusCounts[i.health] = (statusCounts[i.health] ?? 0) + 1;
          const n = (f: Freshness) => list.filter((i) => i.freshness === f).length;
          return {
            tenantId,
            tenantName: names.get(tenantId)?.name ?? null,
            tenantType: names.get(tenantId)?.type ?? null,
            connections: list.length,
            statusCounts,
            health: rollupHealth(list),
            freshCount: n("fresh"),
            staleCount: n("stale"),
            neverSyncedCount: n("never_synced"),
            notTrackedCount: n("not_tracked"),
            lastSuccessfulSyncAt: latest(list, "lastSuccessfulSyncAt"),
            lastSyncAt: latest(list, "lastSyncAt"),
            sourceAsOf: newestOf(list),
          };
        });
        const last = pageIds[pageIds.length - 1];
        body = {
          contract: "integration-provider-tenants/v1",
          providerId,
          kind: VENDOR_KIND[providerId] ?? null,
          items: page,
          nextCursor: rest.length > paging.limit && last ? encodeCursor(last) : null,
          total: tenantIds.length,
          unresolvedConnections,
          truncated,
          staleAfterHours: STALE_AFTER_HOURS,
          readAt: new Date().toISOString(),
          sourceAsOf: newestOf(items),
        };
      } catch (err) {
        integrationRouteLog.logger.error({ err }, "integration provider tenants unavailable");
        return reply.code(503).send(UNAVAILABLE);
      }
      try {
        await audited(claims, null, "integration.provider_tenants.read", providerId, {
          returned: (body.items as unknown[]).length,
        });
      } catch {
        return reply.code(503).send({ ...UNAVAILABLE, reason: "audit_unavailable" });
      }
      return body;
    },
  );

  app.get<{ Params: { connectionId: string } }>(
    "/api/platform/integrations/connections/:connectionId/logs",
    async (req, reply) => {
      const claims = await requireTenantsRead(req, reply);
      if (!claims) return;
      const { connectionId } = req.params;
      if (!UUID_RE.test(connectionId)) {
        return reply.code(404).send({ error: "connection_not_found", code: "connection_not_found" });
      }
      const paging = parsePaging(req, reply);
      if (!paging) return;
      if (!db) return reply.code(503).send(UNAVAILABLE);

      const qLimit = Math.min(paging.limit, 100);
      let body: Record<string, unknown>;
      let tenantId: string | null = null;
      try {
        const [lmsConn] = await db
          .select({
            id: integrationConnections.id,
            tenantId: integrationConnections.tenantId,
            connectorId: integrationConnections.connectorId,
            status: integrationConnections.status,
          })
          .from(integrationConnections)
          .where(eq(integrationConnections.id, connectionId))
          .limit(1);

        if (lmsConn) {
          tenantId = String(lmsConn.tenantId);
          let cursorFilter = undefined;
          if (paging.after) {
            const [tsRaw, afterId] = paging.after.split("|");
            const ts = tsRaw ? new Date(tsRaw) : null;
            if (!ts || Number.isNaN(ts.getTime()) || !afterId || !UUID_RE.test(afterId)) {
              return reply.code(422).send({ error: "invalid_cursor", code: "invalid_cursor" });
            }
            cursorFilter = or(
              lt(integrationSyncLogs.startedAt, ts),
              and(eq(integrationSyncLogs.startedAt, ts), lt(integrationSyncLogs.id, afterId)),
            );
          }

          const logRows: any[] = await db
            .select({
              id: integrationSyncLogs.id,
              syncType: integrationSyncLogs.syncType,
              status: integrationSyncLogs.status,
              recordsSynced: integrationSyncLogs.recordsSynced,
              recordsFailed: integrationSyncLogs.recordsFailed,
              recordsSkipped: integrationSyncLogs.recordsSkipped,
              errors: integrationSyncLogs.errors,
              startedAt: integrationSyncLogs.startedAt,
              completedAt: integrationSyncLogs.completedAt,
              durationMs: integrationSyncLogs.durationMs,
            })
            .from(integrationSyncLogs)
            .where(
              cursorFilter
                ? and(eq(integrationSyncLogs.connectionId, connectionId), cursorFilter)
                : eq(integrationSyncLogs.connectionId, connectionId),
            )
            .orderBy(desc(integrationSyncLogs.startedAt), desc(integrationSyncLogs.id))
            .limit(qLimit + 1);

          const hasMore = logRows.length > qLimit;
          const page = logRows.slice(0, qLimit).map((r) => {
            const rawErrors = Array.isArray(r.errors) ? r.errors : [];
            const errorSummaries = rawErrors.slice(0, 5).map(redactErrorText);
            return {
              id: r.id,
              syncType: r.syncType,
              status: r.status,
              recordsSynced: Number(r.recordsSynced ?? 0),
              recordsFailed: Number(r.recordsFailed ?? 0),
              recordsSkipped: Number(r.recordsSkipped ?? 0),
              errorCount: rawErrors.length,
              errorSummaries,
              startedAt: iso(r.startedAt),
              completedAt: iso(r.completedAt),
              durationMs: r.durationMs ?? null,
            };
          });
          const last = logRows[qLimit - 1];
          const reauth = isReauthRequired(
            String(lmsConn.status),
            JSON.stringify(page[0]?.errorSummaries ?? []),
          );
          body = {
            contract: "integration-connection-logs/v1",
            connectionId,
            source: "lms",
            tenantId,
            providerId: String(lmsConn.connectorId).toLowerCase(),
            reauthRequired: reauth,
            remediationOwner: reauth ? "district_admin" : null,
            items: page,
            nextCursor:
              hasMore && last
                ? encodeCursor(`${new Date(last.startedAt).toISOString()}|${last.id}`)
                : null,
            readAt: new Date().toISOString(),
          };
        } else {
          const [sisConn] = await db
            .select({
              id: enterpriseSisConnections.id,
              districtId: enterpriseSisConnections.districtId,
              vendor: enterpriseSisConnections.vendor,
              status: enterpriseSisConnections.status,
            })
            .from(enterpriseSisConnections)
            .where(eq(enterpriseSisConnections.id, connectionId))
            .limit(1);
          if (!sisConn) {
            return reply.code(404).send({ error: "connection_not_found", code: "connection_not_found" });
          }

          const resolved = rows(
            await db.execute(sql`SELECT coalesce(t.id, d.tenant_id) AS tenant_id
              FROM enterprise_sis_connections c
              LEFT JOIN tenants t ON t.id = c.district_id
              LEFT JOIN tenant_service_districts d ON d.id = c.district_id AND t.id IS NULL
              WHERE c.id = ${connectionId}::uuid
              LIMIT 1`),
          )[0];
          tenantId = resolved?.tenant_id ? String(resolved.tenant_id) : null;

          const jobs: any[] = await db
            .select({
              id: enterpriseSisImportJobs.id,
              status: enterpriseSisImportJobs.status,
              schoolsCount: enterpriseSisImportJobs.schoolsCount,
              classesCount: enterpriseSisImportJobs.classesCount,
              studentsCount: enterpriseSisImportJobs.studentsCount,
              enrollmentsCount: enterpriseSisImportJobs.enrollmentsCount,
              warningsJson: enterpriseSisImportJobs.warningsJson,
              errorMessage: enterpriseSisImportJobs.errorMessage,
              startedAt: enterpriseSisImportJobs.startedAt,
              completedAt: enterpriseSisImportJobs.completedAt,
            })
            .from(enterpriseSisImportJobs)
            .where(eq(enterpriseSisImportJobs.districtId, tenantId ?? sisConn.districtId))
            .orderBy(desc(enterpriseSisImportJobs.startedAt))
            .limit(qLimit);

          body = {
            contract: "integration-connection-logs/v1",
            connectionId,
            source: "sis",
            tenantId,
            providerId: String(sisConn.vendor).toLowerCase(),
            reauthRequired: String(sisConn.status).toLowerCase() === "error",
            remediationOwner: String(sisConn.status).toLowerCase() === "error" ? "district_admin" : null,
            items: jobs.map((j) => {
              const rawWarnings = Array.isArray(j.warningsJson) ? j.warningsJson : [];
              const errorSummaries = [
                ...(j.errorMessage ? [redactErrorText(j.errorMessage)] : []),
                ...rawWarnings.slice(0, 5).map(redactErrorText),
              ];
              return {
                id: j.id,
                syncType: "sis_import",
                status: j.status,
                recordsSynced:
                  Number(j.schoolsCount ?? 0) +
                  Number(j.classesCount ?? 0) +
                  Number(j.studentsCount ?? 0) +
                  Number(j.enrollmentsCount ?? 0),
                recordsFailed: rawWarnings.length,
                recordsSkipped: 0,
                errorCount: rawWarnings.length + (j.errorMessage ? 1 : 0),
                errorSummaries,
                startedAt: iso(j.startedAt),
                completedAt: iso(j.completedAt),
                durationMs:
                  j.startedAt && j.completedAt
                    ? new Date(j.completedAt).getTime() - new Date(j.startedAt).getTime()
                    : null,
              };
            }),
            nextCursor: null,
            readAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        integrationRouteLog.logger.error({ err }, "integration connection logs unavailable");
        return reply.code(503).send(UNAVAILABLE);
      }

      try {
        await audited(claims, tenantId, "integration.connection_logs.read", connectionId, {
          returned: (body.items as unknown[]).length,
        });
      } catch {
        return reply.code(503).send({ ...UNAVAILABLE, reason: "audit_unavailable" });
      }
      return body;
    },
  );

  app.post<{ Params: { connectionId: string }; Body: { syncType?: string; reason?: string } }>(
    "/api/platform/integrations/connections/:connectionId/retry",
    async (req, reply) => {
      const claims = await requireAnyCapability(req, reply, ["jobs.manage"]);
      if (!claims) return;
      const { connectionId } = req.params;
      if (!UUID_RE.test(connectionId)) {
        return reply.code(404).send({ error: "connection_not_found", code: "connection_not_found" });
      }
      if (!db) return reply.code(503).send(UNAVAILABLE);

      const syncTypeRaw = String((req.body as any)?.syncType ?? "delta");
      const syncType = syncTypeRaw === "full" ? "full" : "delta";
      const reason = typeof (req.body as any)?.reason === "string" ? (req.body as any).reason.trim().slice(0, 240) : null;

      let connection: any;
      try {
        [connection] = await db
          .select()
          .from(integrationConnections)
          .where(eq(integrationConnections.id, connectionId))
          .limit(1);
        if (!connection) {
          const [sisConn] = await db
            .select({ id: enterpriseSisConnections.id })
            .from(enterpriseSisConnections)
            .where(eq(enterpriseSisConnections.id, connectionId))
            .limit(1);
          if (sisConn) {
            return reply.code(409).send({
              error: "retry_unsupported_for_sis",
              code: "retry_unsupported_for_sis",
              remediationOwner: "district_admin",
            });
          }
          return reply.code(404).send({ error: "connection_not_found", code: "connection_not_found" });
        }
      } catch (err) {
        integrationRouteLog.logger.error({ err }, "integration retry connection lookup failed");
        return reply.code(503).send(UNAVAILABLE);
      }

      if (String(connection.status) === "disconnected") {
        return reply.code(409).send({
          error: "reauthorization_required",
          code: "reauthorization_required",
          remediationOwner: "district_admin",
        });
      }

      const policy = await resolvePublishedProviderPolicy(
        db,
        String(connection.connectorId),
        String(connection.tenantId),
      );
      if (policy && !policy.allowed) {
        const rej = providerPolicyRejection(policy);
        return reply.code(rej.status).send(rej.body);
      }

      const actorId = typeof claims.sub === "string" && UUID_RE.test(claims.sub) ? claims.sub : null;
      const receiptId = randomUUID();
      let syncLog: any;
      let failureReason = "unavailable";
      try {
        syncLog = await db.transaction(async (tx: any) => {
          const [log] = await tx
            .insert(integrationSyncLogs)
            .values({
              connectionId: connection.id,
              syncType,
              status: "pending",
              triggeredBy: actorId,
              details: { receiptId, source: "platform_operator_retry", reason },
            })
            .returning();

          await tx
            .update(integrationConnections)
            .set({ status: "syncing", updatedAt: new Date() })
            .where(eq(integrationConnections.id, connection.id));

          failureReason = "audit_unavailable";
          await audited(claims, String(connection.tenantId), "integration.connection_retry.enqueued", connection.id, {
            syncId: log.id,
            receiptId,
            syncType,
            reason,
          }, tx);
          return log;
        });
      } catch (err) {
        integrationRouteLog.logger.error({ err }, "integration retry transaction failed");
        return reply.code(503).send({ ...UNAVAILABLE, reason: failureReason });
      }

      const durable = queue !== null && (queue as any).constructor?.name !== "InMemorySyncQueue";
      const jobType: SyncJobType = syncType === "full" ? "sync.full" : "sync.delta";

      if (queue) {
        try {
          await queue.enqueue({
            type: jobType,
            tenantId: String(connection.tenantId),
            connectorId: String(connection.connectorId),
            connectionId: String(connection.id),
            grantGeneration: connection.connectedAt ? new Date(connection.connectedAt).toISOString() : null,
            syncLogId: syncLog.id,
            attempt: 1,
          });
        } catch (err) {
          await db
            .update(integrationSyncLogs)
            .set({ status: "failed", errors: ["enqueue_failed"], completedAt: new Date() })
            .where(eq(integrationSyncLogs.id, syncLog.id));
          await db
            .update(integrationConnections)
            .set({ status: "error", updatedAt: new Date() })
            .where(eq(integrationConnections.id, connection.id));
          integrationRouteLog.logger.error({ err, connectionId }, "integration retry enqueue failed");
          return reply.code(503).send(UNAVAILABLE);
        }
        return {
          status: durable ? "sync_queued" : "sync_queued_in_memory",
          connectionId: connection.id,
          tenantId: connection.tenantId,
          syncId: syncLog.id,
          receiptId,
          startedAt: iso(syncLog.startedAt),
        };
      }

      if (process.env.NODE_ENV === "production") {
        await db
          .update(integrationSyncLogs)
          .set({ status: "failed", errors: ["sync_queue_unavailable"], completedAt: new Date() })
          .where(eq(integrationSyncLogs.id, syncLog.id));
        return reply.code(503).send(UNAVAILABLE);
      }

      runSyncInBackground(db, connection, syncLog.id, {
        actor: { id: actorId ?? String(claims.sub ?? "platform"), role: String(claims.role ?? "DEVOPS") },
      }).catch((err: any) => {
        integrationRouteLog.logger.error({ err, connectionId }, "operator retry sync failed");
      });

      return {
        status: "sync_started",
        connectionId: connection.id,
        tenantId: connection.tenantId,
        syncId: syncLog.id,
        receiptId,
        startedAt: iso(syncLog.startedAt),
      };
    },
  );

  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/platform/integrations/posture",
    async (req, reply) => {
      const claims = await requireAnyCapability(req, reply, [
        "platform.read",
        "tenants.read",
        "security.read",
        "compliance.read",
      ]);
      if (!claims) return;

      const requestedTenant = req.query?.tenantId?.trim() || "";
      let tenantFilter: string | null = null;
      if (requestedTenant) {
        if (!UUID_RE.test(requestedTenant)) {
          return reply.code(422).send({ error: "invalid_tenant_id", code: "invalid_tenant_id" });
        }
        const canReadTenant =
          decidePlatformCapability(claims as never, "tenants.read").allowed ||
          decidePlatformCapability(claims as never, "compliance.read").allowed;
        if (!canReadTenant) {
          return reply.code(403).send({
            error: "forbidden",
            code: "platform.forbidden",
            required_capability: "tenants.read",
            reason: "missing_permission",
          });
        }
        tenantFilter = requestedTenant;
      }

      if (!db) return reply.code(503).send(UNAVAILABLE);

      let body: Record<string, unknown>;
      try {
        const ltiCond = tenantFilter ? sql`p.tenant_id = ${tenantFilter}::uuid` : sql`true`;
        const [
          ltiPlatformRaw,
          ltiDeploymentRaw,
          ltiPassbackRaw,
          ssoRaw,
          scimTokenRaw,
          scimUnmappedRaw,
          edfiRaw,
          sisJobsRaw,
        ] = await Promise.all([
          db.execute(sql`
            SELECT count(*)::int AS total, count(distinct p.tenant_id)::int AS tenants
            FROM lti_platforms p WHERE ${ltiCond}
          `),
          db.execute(sql`
            SELECT
              count(d.id)::int AS total,
              count(d.id) FILTER (WHERE d.registered IS TRUE)::int AS registered,
              max(m.last_launch_at) AS last_launch_at
            FROM lti_deployments d
            INNER JOIN lti_platforms p ON p.id = d.platform_id
            LEFT JOIN lti_contexts c ON c.deployment_id = d.id
            LEFT JOIN lti_context_memberships m ON m.context_id = c.id
            WHERE ${ltiCond}
          `),
          db.execute(sql`
            SELECT
              count(pa.id)::int AS total,
              count(pa.id) FILTER (WHERE pa.status = 'pending')::int AS pending,
              count(pa.id) FILTER (WHERE pa.status = 'posted')::int AS posted,
              count(pa.id) FILTER (WHERE pa.status IN ('failed', 'dead'))::int AS failed
            FROM lms_passback_attempts pa
            ${tenantFilter ? sql`WHERE pa.tenant_id = ${tenantFilter}::uuid` : sql``}
          `),
          db.execute(sql`
            SELECT
              count(*) FILTER (WHERE (sso_config->>'enabled')::boolean = true)::int AS saml_enabled,
              count(*) FILTER (WHERE (sso_config->'oidc'->>'enabled')::boolean = true)::int AS oidc_enabled,
              count(*) FILTER (WHERE (sso_config->'org'->'enforcement'->>'status') = 'enforced')::int AS enforced
            FROM district_settings
            ${tenantFilter ? sql`WHERE tenant_id = ${tenantFilter}::uuid` : sql``}
          `),
          db.execute(sql`
            SELECT
              count(*) FILTER (WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()))::int AS active_tokens,
              max(last_used_at) AS last_used_at
            FROM scim_tokens
            ${tenantFilter ? sql`WHERE tenant_id = ${tenantFilter}::uuid` : sql``}
          `),
          db.execute(sql`
            SELECT count(*) FILTER (WHERE resolved_at IS NULL)::int AS unresolved_groups
            FROM scim_unmapped_groups
            ${tenantFilter ? sql`WHERE tenant_id = ${tenantFilter}::uuid` : sql``}
          `),
          db.execute(sql`
            SELECT
              count(l.id)::int AS export_runs,
              count(l.id) FILTER (WHERE l.status = 'completed')::int AS completed_runs,
              count(l.id) FILTER (WHERE l.status = 'failed')::int AS failed_runs,
              max(l.started_at) AS last_export_at
            FROM integration_connections c
            LEFT JOIN integration_sync_logs l ON l.connection_id = c.id AND l.sync_type = 'edfi_sedm_export'
            WHERE c.connector_id = 'edfi_sedm_61'
            ${tenantFilter ? sql`AND c.tenant_id = ${tenantFilter}::uuid` : sql``}
          `),
          db.execute(sql`
            SELECT
              count(*)::int AS total,
              count(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
              count(*) FILTER (WHERE status IN ('partial', 'failed'))::int AS with_errors,
              max(started_at) AS last_run_at
            FROM enterprise_sis_import_jobs
            ${tenantFilter ? sql`WHERE district_id = ${tenantFilter}::uuid` : sql``}
          `),
        ]);

        const first = (res: any) => rows(res)[0] ?? {};
        const ltiP = first(ltiPlatformRaw);
        const ltiD = first(ltiDeploymentRaw);
        const ltiG = first(ltiPassbackRaw);
        const sso = first(ssoRaw);
        const scimT = first(scimTokenRaw);
        const scimU = first(scimUnmappedRaw);
        const edfi = first(edfiRaw);
        const sisJ = first(sisJobsRaw);

        body = {
          contract: "integration-posture/v1",
          scope: tenantFilter ? "tenant" : "fleet",
          tenantId: tenantFilter,
          lti: {
            platforms: Number(ltiP.total ?? 0),
            tenantsWithPlatform: Number(ltiP.tenants ?? 0),
            deployments: Number(ltiD.total ?? 0),
            registeredDeployments: Number(ltiD.registered ?? 0),
            lastLaunchAt: iso(ltiD.last_launch_at),
            passbackAttempts: {
              total: Number(ltiG.total ?? 0),
              pending: Number(ltiG.pending ?? 0),
              posted: Number(ltiG.posted ?? 0),
              failed: Number(ltiG.failed ?? 0),
            },
          },
          sso: {
            samlEnabledTenants: Number(sso.saml_enabled ?? 0),
            oidcEnabledTenants: Number(sso.oidc_enabled ?? 0),
            enforcedTenants: Number(sso.enforced ?? 0),
          },
          scim: {
            activeTokens: Number(scimT.active_tokens ?? 0),
            lastUsedAt: iso(scimT.last_used_at),
            unresolvedGroups: Number(scimU.unresolved_groups ?? 0),
          },
          sisImport: {
            totalJobs: Number(sisJ.total ?? 0),
            succeeded: Number(sisJ.succeeded ?? 0),
            withErrors: Number(sisJ.with_errors ?? 0),
            lastRunAt: iso(sisJ.last_run_at),
          },
          edfiSedm: {
            featureEnabled: isFeatureEnabled("edfiSedm61"),
            availability: isFeatureEnabled("edfiSedm61") ? "early_access_export" : "disabled",
            exportRuns: Number(edfi.export_runs ?? 0),
            completedRuns: Number(edfi.completed_runs ?? 0),
            failedRuns: Number(edfi.failed_runs ?? 0),
            lastExportAt: iso(edfi.last_export_at),
          },
          readAt: new Date().toISOString(),
        };
      } catch (err) {
        integrationRouteLog.logger.error({ err }, "integration posture unavailable");
        return reply.code(503).send(UNAVAILABLE);
      }

      try {
        await audited(claims, tenantFilter, "integration.posture.read", tenantFilter ?? "fleet", {
          scope: tenantFilter ? "tenant" : "fleet",
        });
      } catch {
        return reply.code(503).send({ ...UNAVAILABLE, reason: "audit_unavailable" });
      }
      return body;
    },
  );
}
