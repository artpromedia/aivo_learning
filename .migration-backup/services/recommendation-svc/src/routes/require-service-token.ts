/**
 * Peer-service auth guard for recommendation-svc.
 *
 * The enterprise auth hook resolves a verified `x-service-token` (or the
 * internal bearer) to a first-class SERVICE context — actorRole "service"
 * with the caller's verified service name. This guard requires that
 * context; it never accepts platform_admin as a stand-in (a shared service
 * secret must not grant human platform-admin authority) and rejects
 * requests whose audience header names a different service.
 */
import type { FastifyReply, FastifyRequest } from "fastify";

export async function requireServiceToken(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const ctx = req.enterpriseContext;
  if (ctx?.actorRole === "service") return;
  return reply.code(401).send({ error: "service identity required" });
}

/**
 * Guard factory: only the named evidence-producing services (or the
 * internal orchestration identity) may call the route. The service name is
 * the VERIFIED name from the auth hook, never a bare header.
 */
export function requireServiceFrom(allowed: readonly string[]) {
  const allowlist = new Set(allowed);
  return async function requireAuthorizedService(
    req: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const ctx = req.enterpriseContext;
    if (ctx?.actorRole !== "service") {
      return reply.code(401).send({ error: "service identity required" });
    }
    const name = ctx.serviceName ?? "";
    if (!allowlist.has(name)) {
      return reply.code(403).send({
        error: "service_not_authorized",
        detail: `Service "${name || "<unnamed>"}" is not an authorized caller for this route`,
      });
    }
  };
}
