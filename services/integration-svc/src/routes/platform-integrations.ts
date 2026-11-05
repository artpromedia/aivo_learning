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
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { decidePlatformCapability, verifyJWT } from "@aivo/security";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

export const STALE_AFTER_HOURS = 26;
const MAX_LIMIT = 200;
/** Bound on rows read per request; exceeding it is reported, never hidden. */
const ROW_CAP = 5000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROVIDER_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

type Health = "connected" | "disconnected" | "error" | "unknown";
type Freshness = "fresh" | "stale" | "never_synced" | "not_tracked" | "not_applicable";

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
  updatedAt: string | null;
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
        s.last_success, s.last_attempt, s.last_status
      FROM integration_connections c
      LEFT JOIN LATERAL (
        SELECT max(completed_at) FILTER (WHERE status = 'completed') AS last_success,
               max(started_at) AS last_attempt,
               (array_agg(status::text ORDER BY started_at DESC))[1] AS last_status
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
    const health = LMS_STATUS[String(r.status)] ?? "unknown";
    const lastSuccess = iso(r.last_success);
    items.push({
      connectionId: r.id,
      source: "lms",
      tenantId: r.tenant_id,
      tenantResolution: "tenant",
      districtId: null,
      providerId,
      kind: VENDOR_KIND[providerId] ?? "lms",
      status: String(r.status),
      health,
      syncMode: typeof r.sync_mode === "string" ? r.sync_mode : null,
      connectedAt: iso(r.connected_at),
      lastSuccessfulSyncAt: lastSuccess,
      // The newest attempt the sync log knows of, else the connection's own
      // last_sync_at stamp; null only when neither exists.
      lastSyncAt: iso(r.last_attempt) ?? iso(r.last_sync_at),
      lastSyncStatus: typeof r.last_status === "string" ? r.last_status : null,
      freshness: freshnessOf(health, "lms", lastSuccess, now),
      updatedAt: iso(r.updated_at),
    });
  }
  for (const r of sis.slice(0, ROW_CAP)) {
    const providerId = String(r.vendor).toLowerCase();
    const health = SIS_STATUS[String(r.status).toLowerCase()] ?? "unknown";
    items.push({
      connectionId: r.id,
      source: "sis",
      tenantId: r.resolved_tenant_id ?? null,
      tenantResolution: (r.tenant_resolution as TenantResolution) ?? "unresolved",
      districtId: r.district_id,
      providerId,
      kind: VENDOR_KIND[providerId] ?? "sis",
      status: String(r.status),
      health,
      syncMode: null,
      connectedAt: iso(r.created_at),
      lastSuccessfulSyncAt: null,
      lastSyncAt: null,
      lastSyncStatus: null,
      freshness: "not_tracked",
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

async function requireTenantsRead(req: FastifyRequest, reply: FastifyReply): Promise<Record<string, any> | null> {
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token", code: "missing_bearer_token" });
    return null;
  }
  let claims: Record<string, any>;
  try {
    claims = (await verifyJWT(auth.slice(7).trim(), { audience: BEARER_AUDIENCE })) as Record<string, any>;
  } catch {
    reply.code(401).send({ error: "invalid_token", code: "invalid_token" });
    return null;
  }
  const decision = decidePlatformCapability(claims as never, "tenants.read");
  if (!decision.allowed) {
    reply.code(403).send({
      error: "forbidden",
      code: "platform.forbidden",
      required_capability: "tenants.read",
      reason: decision.reason,
    });
    return null;
  }
  return claims;
}

export function registerPlatformIntegrationRoutes(app: FastifyInstance, db: any): void {
  async function audited(
    claims: Record<string, any>,
    tenantId: string | null,
    eventType: string,
    resourceId: string,
    details: Record<string, unknown>,
  ) {
    await appendAudit(db, "audit_events", auditEvents, {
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
        req.log?.error?.({ err: String(err) }, "integration tenant detail unavailable");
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
        req.log?.error?.({ err: String(err) }, "integration provider tenants unavailable");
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
}
