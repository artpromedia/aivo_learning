/**
 * Shared x-service-token check for internal endpoints
 * (POST /api/alerts/page, POST /api/alerts/observations).
 *
 * Lives in its own module (rather than index.ts) so route registrars can use
 * it without a circular import.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyRequest } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { createLogger } from "@aivo/observability";

const logger = createLogger("alerts-proxy-svc");
const IS_PROD = process.env.NODE_ENV === "production";

const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "";
if (IS_PROD && !INTERNAL_SERVICE_TOKEN) {
  throw new Error(
    "alerts-proxy-svc: INTERNAL_SERVICE_TOKEN must be set in production " +
      "(shared secret for inter-service calls to POST /api/alerts/page).",
  );
}
export const EXPECTED_SERVICE_TOKEN =
  INTERNAL_SERVICE_TOKEN || internalSenderSecret("INTERNAL_SERVICE_TOKEN");

export function requireServiceToken(req: FastifyRequest): boolean {
  const presented = req.headers["x-service-token"];
  if (matchesLegacyInternalSecret(presented, EXPECTED_SERVICE_TOKEN)) {
    return true;
  }
  logger.warn("ops_alert.proxy.auth_rejected", {
    hasToken: typeof presented === "string" && presented.length > 0,
  });
  // Do NOT send from here: the caller returns reply.code(401).send() itself so
  // there is exactly ONE send in the handler chain. The previous send-here +
  // `return;` (undefined payload) pattern made fastify run its onSend pipeline
  // twice — the second safeWriteHead threw ERR_HTTP_HEADERS_SENT as an
  // uncaught exception and the fatal pager killed the process on EVERY 401.
  return false;
}
