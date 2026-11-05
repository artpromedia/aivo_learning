/**
 * Public summary JSON consumed by the unauthenticated public status page
 * (Sprint 8). No auth; the BFF caches this for 30s. Optionally scoped to a
 * tenant via ?tenantId= to power district/school views.
 *   GET /api/statuspage/public/summary
 *
 * C6 (WS3): platform staff preview of that page —
 *   GET /api/statuspage/preview?tenantId=
 * returns exactly the body the public route would serve at this instant
 * (built by the same function, so the two cannot drift), wrapped with
 * readAt / sourceAsOf and the public cache window. Read-only, no-store,
 * verified bearer session only (the x-actor-role dev header used by the
 * management routes is NOT accepted here), canonical `platform.read`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { decidePlatformCapability, verifyJWT } from "@aivo/security";
import {
  componentsById,
  effectiveComponentStatus,
  getStatusRepo,
  overallStatus,
  type StatusPageRepository,
} from "../statuspage/repository.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

/** The public route's cache window (cache-control max-age). */
export const PUBLIC_SUMMARY_MAX_AGE_SECONDS = 30;

export interface PublicSummaryBuild {
  body: Record<string, unknown>;
  /** Newest change among the rows that fed the page; null when none did. */
  sourceAsOf: string | null;
}

/** The public page body for `tenantId` (undefined = the global page). */
export async function buildPublicSummary(
  repo: StatusPageRepository,
  tenantId: string | undefined,
): Promise<PublicSummaryBuild> {
  const isVisible = (affectedTenants: string[]) =>
    !tenantId || affectedTenants.length === 0 || affectedTenants.includes(tenantId);
  let newest: string | null = null;
  const touch = (iso: string | null | undefined) => {
    if (iso && (newest === null || iso > newest)) newest = iso;
  };

  const allComponents = await repo.listComponents();
  const byId = componentsById(allComponents);
  const visibleComponents = allComponents.filter((c) => isVisible(c.affectedTenants));
  visibleComponents.forEach((c) => touch(c.updatedAt));
  const components = visibleComponents
    .sort((a, b) => a.order - b.order)
    .map((c) => ({
      id: c.id,
      name: c.name,
      group: c.group,
      status: effectiveComponentStatus(byId, c.id),
    }));

  const allIncidents = await repo.listIncidents();
  const active = allIncidents.filter((i) => i.lifecycle !== "resolved" && isVisible(i.affectedTenants));
  active.forEach((i) => touch(i.updatedAt));
  const activeIncidents = active
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((i) => ({
      id: i.id,
      title: i.title,
      lifecycle: i.lifecycle,
      impact: i.impact,
      affectedComponentIds: i.affectedComponentIds,
      updatedAt: i.updatedAt,
    }));

  const resolved = allIncidents
    .filter((i) => i.lifecycle === "resolved" && isVisible(i.affectedTenants))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);
  resolved.forEach((i) => touch(i.updatedAt));
  const recentIncidents = resolved.map((i) => ({
    id: i.id,
    title: i.title,
    resolvedAt: i.resolvedAt,
    impact: i.impact,
  }));

  const upcoming = (await repo.listMaintenances())
    .filter((m) => m.state === "scheduled" || m.state === "in_progress")
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  upcoming.forEach((m) => touch(m.createdAt));
  const upcomingMaintenances = upcoming.map((m) => ({
    id: m.id,
    title: m.title,
    state: m.state,
    scheduledStart: m.scheduledStart,
    scheduledEnd: m.scheduledEnd,
  }));

  return {
    body: {
      overall: tenantId ? overallForComponents(components) : overallStatus(allComponents),
      components,
      activeIncidents,
      recentIncidents,
      upcomingMaintenances,
      generatedAt: new Date().toISOString(),
    },
    sourceAsOf: newest,
  };
}

const TENANT_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

async function requirePlatformStaff(req: FastifyRequest, reply: FastifyReply): Promise<boolean> {
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token", code: "missing_bearer_token" });
    return false;
  }
  let claims: Record<string, unknown>;
  try {
    claims = (await verifyJWT(auth.slice(7).trim(), { audience: BEARER_AUDIENCE })) as Record<string, unknown>;
  } catch {
    reply.code(401).send({ error: "invalid_token", code: "invalid_token" });
    return false;
  }
  const decision = decidePlatformCapability(claims as never, "platform.read");
  if (!decision.allowed) {
    reply.code(403).send({
      error: "forbidden",
      code: "platform.forbidden",
      required_capability: "platform.read",
      reason: decision.reason,
    });
    return false;
  }
  return true;
}

export function registerPublicSummaryRoutes(app: FastifyInstance): void {
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/statuspage/public/summary",
    async (request, reply) => {
      const { body } = await buildPublicSummary(getStatusRepo(), request.query.tenantId);
      reply.header("cache-control", `public, max-age=${PUBLIC_SUMMARY_MAX_AGE_SECONDS}`);
      return body;
    },
  );

  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/statuspage/preview",
    async (request, reply) => {
      if (!(await requirePlatformStaff(request, reply))) return;
      const tenantId = request.query.tenantId;
      if (tenantId !== undefined && !TENANT_ID_RE.test(tenantId)) {
        return reply.code(422).send({ error: "invalid_tenant_id", code: "invalid_tenant_id" });
      }
      reply.header("cache-control", "no-store");
      let built: PublicSummaryBuild;
      try {
        built = await buildPublicSummary(getStatusRepo(), tenantId);
      } catch {
        request.log?.error?.({ event: "statuspage_preview_unavailable" }, "status page preview read failed");
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          retryable: true,
        });
      }
      return {
        contract: "statuspage-preview/v1",
        scope: { tenantId: tenantId ?? null },
        page: built.body,
        // Visitors may see a copy up to this old: the public route is cached.
        publicCache: { maxAgeSeconds: PUBLIC_SUMMARY_MAX_AGE_SECONDS },
        readAt: new Date().toISOString(),
        sourceAsOf: built.sourceAsOf,
      };
    },
  );
}

const RANK: Record<string, number> = {
  operational: 0,
  under_maintenance: 1,
  degraded_performance: 2,
  partial_outage: 3,
  major_outage: 4,
};
function overallForComponents(components: Array<{ status: string }>): string {
  let worst = "operational";
  for (const c of components) {
    if ((RANK[c.status] ?? 0) > (RANK[worst] ?? 0)) worst = c.status;
  }
  return worst;
}
