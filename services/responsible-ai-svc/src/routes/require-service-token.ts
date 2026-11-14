/**
 * Peer-service auth guard for responsible-ai-svc evaluate route.
 *
 * Safety evaluation is invoked from tutor-svc and other LLM-bearing services
 * on every model turn. The shared INTERNAL_SERVICE_TOKEN must be presented
 * via x-service-token header; in development a known dev token is accepted
 * so the test/local harness works without env wiring.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";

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
  const expected = expectedToken();
  if (!expected) {
    return reply.code(503).send({ error: "INTERNAL_SERVICE_TOKEN not configured" });
  }
  const presented = req.headers["x-service-token"];
  if (!matchesLegacyInternalSecret(presented, expected)) {
    return reply.code(401).send({ error: "service token required" });
  }
}
