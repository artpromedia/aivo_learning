import { Permission, hasPermission } from "@aivo/security/permissions";
import { isPlatformRole } from "@aivo/security/platform";
import type { PlatformSession } from "./claims";

/**
 * Platform RBAC (§11). The frontend may hide controls the actor lacks, but this
 * is advisory only — the backend (admin-svc /api/platform-admin/**) enforces the
 * SAME permissions independently. Grant-aware: when the session carries explicit
 * permission strings (from the identity-svc token), those win over the role
 * default, so a narrowly-scoped internal role (e.g. Platform Finance) only sees
 * what it was granted.
 */

export interface PlatformActor {
  id: string;
  role: string;
  permissions?: readonly string[];
  tenantId?: string | null;
}

export { Permission };

export function actorFromSession(session: PlatformSession): PlatformActor {
  return {
    id: session.userId,
    role: session.role,
    permissions: session.permissions,
    tenantId: session.tenantId ?? null,
  };
}

/** Authorization decision. Session-supplied permissions override role defaults. */
export function can(actor: PlatformActor, permission: Permission | string): boolean {
  // A non-platform role can never be authorized in the control plane, regardless
  // of any permission strings it might carry.
  if (!isPlatformRole(actor.role)) return false;
  if (actor.permissions && actor.permissions.length > 0) {
    return hasPermission(actor.permissions, permission);
  }
  return hasPermission(actor.role, permission);
}

/** Convenience: does the actor hold ANY of the listed permissions? */
export function canAny(actor: PlatformActor, permissions: (Permission | string)[]): boolean {
  return permissions.some((p) => can(actor, p));
}
