/**
 * Caller scope resolution (Sprint 10 RBAC).
 *
 * Maps the authenticated request context (role + tenant) to:
 *   - a `ReportScope` (the highest scope the caller may run), and
 *   - the set of tenant ids the caller may reference in report params.
 *
 * Platform admins span all tenants; district admins span the tenants in their
 * district; school admins span only their own tenant. Non-admins get no
 * reporting scope.
 */
import type { FastifyRequest } from "fastify";
import type { ReportScope } from "./registry/types.js";
import { SEED_TENANTS } from "./registry/seed-data.js";
import { seedDataAllowed } from "./registry/data-source.js";

export interface CallerScope {
  scope: ReportScope | null;
  allowedTenantIds: string[];
  role: string | undefined;
  actorId: string | undefined;
  tenantId: string | undefined;
}

export function resolveCallerScope(request: FastifyRequest): CallerScope {
  const ctx = request.enterpriseContext;
  const role = ctx?.actorRole;
  const tenantId = ctx?.tenant?.tenantId;
  const actorId = ctx?.actorId;

  // The tenant universe / district hierarchy used to expand a platform or
  // district admin's reach lives in tenant-svc. Until that lookup is wired
  // (see registry/data-source.ts), only read the seed mapping in envs where
  // fixture data is allowed; in production fall back to the caller's own
  // verified tenant so RBAC never derives an allow-list from fake tenants.
  const useSeed = seedDataAllowed();

  if (role === "platform_admin") {
    return {
      scope: "platform",
      allowedTenantIds: useSeed ? SEED_TENANTS.map((t) => t.tenantId) : tenantId ? [tenantId] : [],
      role,
      actorId,
      tenantId,
    };
  }
  if (role === "district_admin") {
    if (useSeed) {
      const home = SEED_TENANTS.find((t) => t.tenantId === tenantId);
      const districtId = home?.districtId;
      const allowed = SEED_TENANTS.filter((t) => t.districtId === districtId).map(
        (t) => t.tenantId,
      );
      return {
        scope: "district",
        allowedTenantIds: allowed.length ? allowed : tenantId ? [tenantId] : [],
        role,
        actorId,
        tenantId,
      };
    }
    return {
      scope: "district",
      allowedTenantIds: tenantId ? [tenantId] : [],
      role,
      actorId,
      tenantId,
    };
  }
  if (role === "school_admin") {
    return {
      scope: "school",
      allowedTenantIds: tenantId ? [tenantId] : [],
      role,
      actorId,
      tenantId,
    };
  }
  return { scope: null, allowedTenantIds: [], role, actorId, tenantId };
}
