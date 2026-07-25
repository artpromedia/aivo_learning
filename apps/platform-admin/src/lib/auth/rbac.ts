import { Permission, hasEffectivePermission } from "@aivo/security/permissions";
import { isPlatformRole } from "@aivo/security/platform";
import type { PlatformSession } from "./claims";

/**
 * Platform RBAC (§11). The frontend may hide controls the actor lacks, but this
 * is advisory only — the backend (admin-svc /api/platform-admin/**) enforces the
 * SAME permissions independently. Grant-aware through the CANONICAL policy
 * (`effectivePermissions` in @aivo/security): an explicit permission set is
 * authoritative — including an explicitly EMPTY one, which means no
 * permissions, not "fall back to the role default".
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

/**
 * Authorization decision. An explicit session permission set is authoritative —
 * `[]` authorizes nothing (a revoked-to-empty grant used to silently regain
 * the role baseline here); absent falls back to the role default.
 */
export function can(actor: PlatformActor, permission: Permission | string): boolean {
  // A non-platform role can never be authorized in the control plane, regardless
  // of any permission strings it might carry.
  if (!isPlatformRole(actor.role)) return false;
  return hasEffectivePermission(actor.role, actor.permissions ?? null, permission);
}

/** Convenience: does the actor hold ANY of the listed permissions? */
export function canAny(actor: PlatformActor, permissions: (Permission | string)[]): boolean {
  return permissions.some((p) => can(actor, p));
}
