/**
 * Permission-based platform authorization for billing admin routes.
 *
 * The blunt `role === "PLATFORM_ADMIN"` check (routes/daily-jobs.ts
 * requirePlatformAdmin) predates the shared RBAC registry and locked every
 * billing admin surface to the wildcard role, while the control plane's
 * design (doc 03, transcribed in apps/platform-admin lib/rbac/roles.ts)
 * grants e.g. Finance Operations coupon management. This guard authorizes
 * the way the rest of the platform does:
 *
 *   1. Bearer JWT must verify (shared RS256 key, issuer aivo:identity-svc).
 *   2. The token's ROLE must be an internal platform role (isPlatformRole) —
 *      the platform-plane wall. A customer/org token (DISTRICT_ADMIN, …)
 *      never passes, no matter what permission bag it carries.
 *   3. The token's EFFECTIVE permissions must include the required one —
 *      `hasEffectivePermission`: an explicit `permissions` claim wins
 *      VERBATIM (including an explicitly empty bag = no authority); absent
 *      claim falls back to the role's static baseline. PLATFORM_ADMIN's `*`
 *      baseline keeps working; a platform admin can GRANT another operator
 *      coupon rights by issuing them a bag containing billing:manage (or
 *      revoke by narrowing), with no service deploy involved.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  verifyJWT,
  isPlatformRole,
  hasEffectivePermission,
  Permission,
} from "@aivo/security";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

export interface PlatformActorPayload {
  sub: string;
  role: string;
  email?: string;
  tenantId?: string | null;
  /** Explicit permission bag; absent ⇒ role baseline (effectivePermissions). */
  permissions?: string[];
}

export { Permission };

/**
 * Authorize a platform actor holding `permission`. Sends the refusal itself
 * (401 for missing/invalid tokens, 403 for insufficient authority) and
 * returns null, mirroring requirePlatformAdmin's contract so routes migrate
 * one line at a time.
 */
export async function requirePlatformPermission(
  req: FastifyRequest,
  reply: FastifyReply,
  permission: Permission,
): Promise<PlatformActorPayload | null> {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  let payload: PlatformActorPayload;
  try {
    payload = (await verifyJWT(auth.slice("Bearer ".length).trim(), { audience: BEARER_AUDIENCE })) as PlatformActorPayload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
  if (!isPlatformRole(payload.role)) {
    reply.code(403).send({ error: "forbidden", required_permission: permission });
    return null;
  }
  if (!hasEffectivePermission(payload.role, payload.permissions ?? null, permission)) {
    reply.code(403).send({ error: "forbidden", required_permission: permission });
    return null;
  }
  return payload;
}
