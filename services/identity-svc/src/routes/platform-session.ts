/**
 * GET /api/auth/platform/session — bearer liveness probe for platform staff
 * (R7, ported from 56949f94da220ec09f9db57f46b13809958a420f on
 * origin/fix/admin-saas-authority-repairs).
 *
 * Answers whether the presented access token is STILL a valid platform
 * session: verifyJWT runs the installed per-request authority check, so a
 * deleted sessions row, a deactivation, a role change or a tenant move is
 * a 401 here at once, not at the next refresh. The answer carries no claims
 * and no reason (a revoked bearer learns only that it is revoked).
 *
 *   200 { active: true }                   live platform session
 *   401 { error: "session_required" }      no bearer
 *   401 { error: "session_revoked" }       refused by verifyJWT (signature,
 *                                          family, expiry or current authority)
 *   403 { error: "platform_role_required" } valid customer bearer
 *   503 { error: "authority_unavailable" } authority store unreachable
 */
import type { FastifyInstance } from "fastify";
import { isPlatformRole, verifyJWT } from "@aivo/security";
import { AccessTokenAuthorityUnavailable } from "@aivo/db";

export function registerPlatformSessionRoute(app: FastifyInstance): void {
  app.get(
    "/api/auth/platform/session",
    { schema: { tags: ["Auth"], hide: true } },
    async (request, reply) => {
      reply.header("cache-control", "no-store");
      const header = request.headers.authorization;
      if (typeof header !== "string" || !header.startsWith("Bearer ")) {
        return reply.code(401).send({ error: "session_required" });
      }
      let claims: { role?: unknown; imp?: unknown };
      try {
        claims = await verifyJWT(header.slice("Bearer ".length).trim());
      } catch (err) {
        if (err instanceof AccessTokenAuthorityUnavailable) {
          return reply.code(503).send({ error: "authority_unavailable" });
        }
        return reply.code(401).send({ error: "session_revoked" });
      }
      if (claims.imp === true || !isPlatformRole(typeof claims.role === "string" ? claims.role : null)) {
        return reply.code(403).send({ error: "platform_role_required" });
      }
      return reply.send({ active: true });
    },
  );
}
