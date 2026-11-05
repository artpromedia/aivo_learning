import type { FastifyReply, FastifyRequest } from "fastify";
import { Permission, hasEffectivePermission, verifyJWT } from "@aivo/security";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

export interface AdminJwtPayload {
  sub: string;
  role: string;
  email?: string;
  /**
   * Explicit effective-permission bag from the VERIFIED token (never a
   * header). Canonical policy (Phase 1): when present it is authoritative —
   * `[]` authorizes nothing; absent falls back to the static role baseline.
   */
  permissions?: readonly string[];
}

export async function requirePermission(
  req: FastifyRequest,
  reply: FastifyReply,
  permission: Permission | string,
): Promise<AdminJwtPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }

  try {
    const payload = (await verifyJWT(auth.slice("Bearer ".length).trim(), { audience: BEARER_AUDIENCE })) as AdminJwtPayload;
    // The bag rides the SIGNED token; a narrowed operator's token that says
    // `permissions: []` is 403'd here even though the role baseline wouldn't
    // be. Previously this check consulted the role alone, so narrowing was
    // client-side theatre for every admin-svc route.
    const explicit = Array.isArray(payload.permissions) ? payload.permissions : null;
    if (!hasEffectivePermission(payload.role, explicit, permission)) {
      // `code` is the typed denial the redesign contracts name (additive).
      reply.code(403).send({ error: "forbidden", code: "permission_required", required_permission: permission });
      return null;
    }
    (req as FastifyRequest & { user?: AdminJwtPayload }).user = payload;
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}
