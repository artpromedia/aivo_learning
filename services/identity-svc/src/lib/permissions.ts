/**
 * Delegated-admin permission resolution (ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2).
 *
 * When the flag is OFF every check falls back to the legacy coarse role
 * gating (the route-level `!delegatedAdminRbacV2Enabled() || ...` guards
 * short-circuit before any of this runs). When ON, the effective permission
 * set for a request is the UNION of:
 *
 *   (a) the static role→permission matrix (`permissionsForRole`) — the
 *       unchanged baseline, or the JWT's `permissions` bag when present; and
 *   (b) ACTIVE rows in `delegated_admin_grants` (not revoked, not expired)
 *       whose scope covers the resource being touched.
 *
 * Scope containment is strict: tenant ⊃ district ⊃ school. A grant scoped to
 * school X never authorizes school Y, and a school-scoped grant never
 * satisfies a district- or tenant-wide check. Grants are loaded at most once
 * per (user, tenant) PER REQUEST — the cache is attached to the request
 * object itself (never process-global), so a revocation is visible on the
 * very next request even for an already-issued session token.
 */
import { and, eq, isNull } from "drizzle-orm";
import { delegatedAdminGrants } from "@aivo/db";
import {
  ADMIN_ENTERPRISE,
  Permission,
  effectivePermissions,
  hasPermission,
  permissionsForRole,
} from "@aivo/security";

export function delegatedAdminRbacV2Enabled(): boolean {
  return ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2;
}

export function permissionsForCurrentRole(role: string): string[] {
  return permissionsForRole(role).map((permission) => String(permission));
}

export type GrantScopeType = "tenant" | "district" | "school";

export interface PermissionScope {
  scopeType: GrantScopeType;
  scopeId: string;
}

/** Shape shared by `delegated_admin_grants` rows and test fixtures. */
export interface GrantLike {
  permission: string;
  scopeType: string;
  scopeId: string;
  expiresAt?: Date | string | null;
  revokedAt?: Date | string | null;
}

type JwtLike = {
  sub?: string;
  role?: string | null;
  tenantId?: string | null;
  permissions?: readonly string[] | null;
} | null | undefined;

/** Strictly ordered wideness: tenant ⊃ district ⊃ school. */
const SCOPE_WIDTH: Record<GrantScopeType, number> = { tenant: 3, district: 2, school: 1 };

export function isGrantScopeType(value: unknown): value is GrantScopeType {
  return value === "tenant" || value === "district" || value === "school";
}

/** Active = not revoked and not expired at `now`. Revocation wins instantly. */
export function grantIsActive(grant: GrantLike, now: Date = new Date()): boolean {
  if (grant.revokedAt) return false;
  if (grant.expiresAt && new Date(grant.expiresAt).getTime() <= now.getTime()) return false;
  return true;
}

/**
 * Does `grant` cover `scope`?  Exact scope match always covers. A WIDER
 * grant covers a narrower scope only within its own boundary:
 *   - tenant/district grants cover district/school checks when the grant's
 *     scopeId is the tenant the request is operating in (`requestTenantId`);
 *     callers guarantee the target school belongs to that tenant (the
 *     school routes 404 foreign schools before/after this check).
 *   - a school grant NEVER covers a district- or tenant-wide check.
 */
export function grantCoversScope(
  grant: GrantLike,
  scope: PermissionScope,
  requestTenantId: string | null | undefined,
): boolean {
  if (!isGrantScopeType(grant.scopeType)) return false;
  if (grant.scopeType === scope.scopeType) return grant.scopeId === scope.scopeId;
  if (SCOPE_WIDTH[grant.scopeType] < SCOPE_WIDTH[scope.scopeType]) return false;
  // Wider grant: only covers scopes inside the tenant it was issued for.
  return !!requestTenantId && grant.scopeId === requestTenantId;
}

function staticPermissions(payload: JwtLike): readonly string[] {
  if (!payload?.role) return [];
  // Canonical effective-permission policy (Phase 1): an explicit bag on the
  // verified token is authoritative — `[]` means NO static permissions (the
  // old `?.length` guard let an explicitly-emptied bag regain the full role
  // baseline). Absent bag → baseline. Wildcard smuggling is stripped by
  // effectivePermissions unless the ROLE's own baseline carries it.
  return effectivePermissions(payload.role, payload.permissions ?? null);
}

/**
 * Baseline (scope-agnostic) permission check: static role matrix / token
 * permission bag, optionally unioned with ACTIVE normalized grants. An
 * unscoped check is a district-wide requirement, so only tenant- or
 * district-scoped grants for the request tenant count — a grant pinned to
 * one school must not satisfy it.
 */
export function requestHasPermission(
  payload: JwtLike,
  permission: Permission | string,
  grants?: readonly GrantLike[],
  requestTenantId?: string | null,
): boolean {
  if (!payload?.role) return false;
  if (hasPermission(staticPermissions(payload), permission)) return true;
  if (!grants?.length) return false;
  const tenantId = requestTenantId ?? payload.tenantId ?? null;
  if (!tenantId) return false;
  return grants.some(
    (grant) =>
      grant.permission === String(permission) &&
      grantIsActive(grant) &&
      grantCoversScope(grant, { scopeType: "district", scopeId: tenantId }, tenantId),
  );
}

/**
 * Scope-aware union check (spec: requestHasPermissionForScope(user,
 * permission, {scopeType, scopeId})). Static matrix keeps its existing
 * breadth (the role gate upstream already pinned tenancy); grants only
 * count when ACTIVE and their scope covers the target scope.
 */
export function requestHasPermissionForScope(
  payload: JwtLike,
  permission: Permission | string,
  scope: PermissionScope,
  grants?: readonly GrantLike[],
  requestTenantId?: string | null,
): boolean {
  if (!payload?.role) return false;
  if (hasPermission(staticPermissions(payload), permission)) return true;
  if (!grants?.length) return false;
  const tenantId = requestTenantId ?? payload.tenantId ?? null;
  return grants.some(
    (grant) =>
      grant.permission === String(permission) &&
      grantIsActive(grant) &&
      grantCoversScope(grant, scope, tenantId),
  );
}

/**
 * Load the ACTIVE grants for (user, tenant). Revocation is filtered in SQL
 * (hits idx_delegated_admin_grants_enforce); expiry is re-checked in JS so
 * a row that lapses between load and check still fails closed.
 */
export async function loadActiveGrants(
  db: any,
  opts: { userId: string; tenantId: string },
): Promise<GrantLike[]> {
  const rows = await db
    .select()
    .from(delegatedAdminGrants)
    .where(
      and(
        eq(delegatedAdminGrants.userId, opts.userId),
        eq(delegatedAdminGrants.tenantId, opts.tenantId),
        isNull(delegatedAdminGrants.revokedAt),
      ),
    );
  const now = new Date();
  return (rows as GrantLike[]).filter((row) => grantIsActive(row, now));
}

const GRANTS_CACHE = Symbol.for("aivo:delegatedGrantsCache");

/**
 * Per-REQUEST grant cache. The map lives on the request object, so it is
 * garbage-collected with the request — nothing survives to the next call
 * (revocations take effect on the next request, even mid-session). The
 * cached value is the load promise, so concurrent checks inside one
 * request share a single query.
 */
export function grantsForRequest(
  req: any,
  db: any,
  opts: { userId: string; tenantId: string },
): Promise<GrantLike[]> {
  let cache: Map<string, Promise<GrantLike[]>> | undefined = req?.[GRANTS_CACHE];
  if (!cache) {
    cache = new Map();
    if (req) req[GRANTS_CACHE] = cache;
  }
  const key = `${opts.userId}:${opts.tenantId}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = loadActiveGrants(db, opts);
    cache.set(key, pending);
  }
  return pending;
}

/**
 * Route-facing scoped check: static matrix first (no query), then the
 * request-cached normalized grants. `req` must carry `user` (JWT payload)
 * and the tenant the request is scoped to (`req.tenantId`, injected by the
 * district/school admin hooks).
 */
export async function requestPermissionForScope(
  req: any,
  db: any,
  permission: Permission | string,
  scope: PermissionScope,
  opts: { tenantId?: string | null } = {},
): Promise<boolean> {
  const payload = req?.user as JwtLike;
  if (!payload?.role) return false;
  if (hasPermission(staticPermissions(payload), permission)) return true;
  const userId = payload.sub;
  const tenantId =
    opts.tenantId ?? (req?.tenantId as string | undefined) ?? payload.tenantId ?? null;
  if (!userId || !tenantId) return false;
  const grants = await grantsForRequest(req, db, { userId, tenantId });
  return requestHasPermissionForScope(payload, permission, scope, grants, tenantId);
}
