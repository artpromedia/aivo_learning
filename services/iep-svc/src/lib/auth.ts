/**
 * Shared JWT preHandler — the boundary where `request.auth` (verified
 * claims: sub/tenantId/role) is established for every route in this
 * service. Mirrors assessment-svc's `routes/iep.ts` `authenticate` idiom.
 * Tenant/role for every downstream authz decision comes from THIS claims
 * object — never from a request param or body field.
 */
import { verifyJWT } from "@aivo/security";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthClaims } from "./authz.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthClaims;
  }
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    await reply.status(401).send({ error: "Unauthorized" });
    return;
  }
  try {
    req.auth = await verifyJWT<AuthClaims>(header.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    await reply.status(401).send({ error: "Invalid token" });
  }
}

/** The support-reason drilldown header for admin child-level reads. */
export function supportReasonFrom(req: FastifyRequest): string | undefined {
  const header = req.headers["x-support-reason"];
  const value = Array.isArray(header) ? header[0] : header;
  return value && value.trim().length > 0 ? value.trim() : undefined;
}
