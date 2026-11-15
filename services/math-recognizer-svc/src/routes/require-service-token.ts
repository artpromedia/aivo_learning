/**
 * Peer-service auth guard for math-recognizer-svc.
 *
 * math-recognizer is a service-to-service surface (tutor-svc, learning-svc
 * call it). The shared INTERNAL_SERVICE_TOKEN must be presented via
 * x-service-token header; in development a known dev token is accepted to
 * keep the test/local harness working without env wiring.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyReply, FastifyRequest } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";


/** The configured token; the public dev token only in local development (never production or staging: X9). */
function expectedToken(): string {
  return internalSenderSecret("INTERNAL_SERVICE_TOKEN");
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
