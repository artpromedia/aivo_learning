/**
 * Multi-workspace membership — pure decision helpers (DISTRICT-ADMIN multi-tenant
 * switching).
 *
 * The `/api/auth/memberships` and `/api/auth/switch-workspace` routes do the DB
 * I/O; the authorization decision and the workspace-list assembly live here as
 * PURE functions so they're unit-testable without a database. The security rule
 * is enforced here and re-used by the route: a user may switch ONLY into their
 * home tenant or a tenant where they hold an `active` membership row.
 */

export interface Membership {
  tenantId: string;
  role: string;
  status: string;
}

export interface TenantInfo {
  id: string;
  name: string;
  type: string;
  status: string | null;
}

export interface WorkspaceEntry {
  tenantId: string;
  tenantName: string;
  type: string;
  role: string;
  current: boolean;
}

export type SwitchDecision =
  | { ok: true; role: string }
  | { ok: false; reason: "no_active_membership" };

/**
 * Authorize a workspace switch and resolve the role the token should carry in
 * the target tenant. The target is allowed iff it is the user's home tenant
 * (role = home role) or the user holds an `active` membership there (role =
 * membership role). Anything else — including a `suspended`/`revoked` membership
 * — is denied. The token's own tenant claim is NEVER used as authority; callers
 * pass the home tenant resolved from the `users` row.
 */
export function resolveSwitchRole(args: {
  homeTenantId: string | null;
  homeRole: string;
  targetTenantId: string;
  membership: Membership | null;
}): SwitchDecision {
  if (args.targetTenantId && args.targetTenantId === args.homeTenantId) {
    return { ok: true, role: args.homeRole };
  }
  if (args.membership && args.membership.status === "active") {
    return { ok: true, role: args.membership.role };
  }
  return { ok: false, reason: "no_active_membership" };
}

/**
 * Assemble the caller's workspace list: the home tenant plus any active extra
 * memberships, joined to tenant display info. Duplicates (a membership row that
 * repeats the home tenant) collapse to one entry that keeps the home role.
 * Inactive tenants (suspended/archived) are dropped — they can't be operated.
 * The entry matching `currentTenantId` is flagged `current`. Sorted by name.
 */
export function buildWorkspaces(args: {
  homeTenantId: string | null;
  homeRole: string;
  memberships: Array<{ tenantId: string; role: string }>;
  tenants: TenantInfo[];
  currentTenantId: string | null;
}): WorkspaceEntry[] {
  const roleByTenant = new Map<string, string>();
  if (args.homeTenantId) roleByTenant.set(args.homeTenantId, args.homeRole);
  for (const m of args.memberships) {
    if (m.tenantId && !roleByTenant.has(m.tenantId)) roleByTenant.set(m.tenantId, m.role);
  }
  const tById = new Map(args.tenants.map((t) => [t.id, t]));
  return [...roleByTenant.keys()]
    .map((id): WorkspaceEntry | null => {
      const t = tById.get(id);
      if (!t || (t.status && t.status !== "active")) return null;
      return {
        tenantId: id,
        tenantName: t.name,
        type: t.type,
        role: roleByTenant.get(id)!,
        current: id === args.currentTenantId,
      };
    })
    .filter((w): w is WorkspaceEntry => w !== null)
    .sort((a, b) => a.tenantName.localeCompare(b.tenantName));
}
