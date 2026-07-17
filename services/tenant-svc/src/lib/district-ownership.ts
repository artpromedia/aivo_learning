import type { FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { tenantServiceDistricts } from "../persistence.js";

/**
 * Per-row tenant-ownership enforcement for the district hierarchy.
 *
 * `enforceTenantPolicy` only checks the caller's ROLE. It does NOT verify that
 * the district/school/class/roster being touched belongs to the caller's
 * tenant — so without this a district_admin could provision or read another
 * district's hierarchy (cross-tenant IDOR). Every district-scoped read and
 * mutation resolves the owning tenant and compares it to the caller's tenant.
 *
 * platform_admin and the internal `service` role legitimately operate across
 * tenants, so they bypass the per-row scope (their role gate already limits
 * them).
 */

export interface CallerTenant {
  tenantId: string | null;
  role: string | null;
  crossTenant: boolean;
}

export function callerTenant(request: FastifyRequest): CallerTenant {
  const ctx = request.enterpriseContext as
    | { actorRole?: string; tenant?: { tenantId?: string } }
    | undefined;
  const role = ctx?.actorRole ?? null;
  const tenantId = ctx?.tenant?.tenantId ?? null;
  const crossTenant = role === "platform_admin" || role === "service";
  return { tenantId, role, crossTenant };
}

/** UUID guard so a malformed path param doesn't 500 on a uuid column. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: string | undefined | null): boolean {
  return typeof v === "string" && UUID_RE.test(v);
}

/**
 * Resolve a district's owning tenantId. Returns null when the district does
 * not exist. Only used with a real db handle.
 */
export async function districtTenantId(db: any, districtId: string): Promise<string | null> {
  if (!isUuid(districtId)) return null;
  const [row] = await db
    .select({ tenantId: tenantServiceDistricts.tenantId })
    .from(tenantServiceDistricts)
    .where(eq(tenantServiceDistricts.id, districtId))
    .limit(1);
  return row?.tenantId ?? null;
}

/**
 * Ensure the caller's tenant owns `districtId`. On denial the 404 response is
 * sent and this returns false (so the handler can `return`). 404 (not 403)
 * avoids leaking whether another tenant's district exists.
 *
 * With no db handle (dev/test in-memory mode) ownership can't be resolved from
 * the DB; the caller's route keeps its own in-memory scoping. This helper only
 * runs on the db path.
 */
export async function assertDistrictOwned(
  db: any,
  districtId: string,
  request: FastifyRequest,
  reply: FastifyReply,
  notFoundBody: unknown = { error: "not_found" },
): Promise<boolean> {
  const caller = callerTenant(request);
  if (!isUuid(districtId)) {
    reply.code(404).send(notFoundBody);
    return false;
  }
  if (caller.crossTenant) return true;
  if (!caller.tenantId) {
    reply.code(401).send({ error: "tenantId is required (auth context)" });
    return false;
  }
  const ownerTenant = await districtTenantId(db, districtId);
  if (ownerTenant === null || ownerTenant !== caller.tenantId) {
    reply.code(404).send(notFoundBody);
    return false;
  }
  return true;
}
