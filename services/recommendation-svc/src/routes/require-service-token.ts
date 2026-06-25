/**
 * Peer-service auth guard for recommendation-svc.
 *
 * Some recommendation routes are intended for tutor-agent / internal-svc
 * callers only. The shared INTERNAL_SERVICE_TOKEN must be presented via
 * x-service-token header OR as a Bearer token (the enterprise auth hook
 * already resolves that path to actorRole='platform_admin'). The header
 * fallback exists for callers that haven't migrated to the unified token
 * yet; in development a known dev token is accepted.
 */
import type { FastifyReply, FastifyRequest } from "fastify";

const IS_PROD = process.env.NODE_ENV === "production";
const DEV_TOKEN = "aivo-internal-dev-token";

function expectedToken(): string {
  const configured = process.env.INTERNAL_SERVICE_TOKEN ?? "";
  if (configured) return configured;
  return IS_PROD ? "" : DEV_TOKEN;
}

export async function requireServiceToken(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  // The enterprise auth hook resolves the INTERNAL_SERVICE_TOKEN bearer to
  // actorRole='platform_admin' on the request context — accept that path.
  if (req.enterpriseContext?.actorRole === "platform_admin") return;
  const expected = expectedToken();
  if (!expected) {
    return reply.code(503).send({ error: "INTERNAL_SERVICE_TOKEN not configured" });
  }
  const presented = req.headers["x-service-token"];
  if (typeof presented !== "string" || presented !== expected) {
    return reply.code(401).send({ error: "service token required" });
  }
}
