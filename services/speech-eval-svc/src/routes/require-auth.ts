/**
 * Auth guard for speech-eval-svc.
 *
 * The /evaluate route is reached two ways:
 *   1. Peer services (tutor-svc, learning-svc, BFFs) presenting the shared
 *      INTERNAL_SERVICE_TOKEN via `x-service-token`. Mirrors the peer pattern
 *      used by math-recognizer-svc and science-solver-svc.
 *   2. Authenticated learners/teachers/parents presenting a Bearer JWT in
 *      `Authorization`. Verified by @aivo/security/verifyJWT against the
 *      identity-svc signing key.
 *
 * A request that produces neither principal is rejected with 401. In
 * production INTERNAL_SERVICE_TOKEN must be configured; absence fails closed
 * (503) to avoid silently permitting unauthenticated peers.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { verifyJWT, type JWTPayload } from "@aivo/security";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const IS_PROD = process.env.NODE_ENV === "production";
const DEV_TOKEN = "aivo-internal-dev-token";

/** Principal attached to the request after a successful auth check. Mirrors
 *  the `request.auth` shape used by tutor-svc / learning-svc / assessment-svc
 *  so downstream code (and audit log scrubbers) sees a familiar surface. */
export type SpeechEvalPrincipal =
  | { sub: "service"; role: "service"; tenantId: string }
  | { sub: string; role: string; tenantId: string };

declare module "fastify" {
  interface FastifyRequest {
    auth?: SpeechEvalPrincipal;
  }
}

function expectedServiceToken(): string {
  const configured = process.env.INTERNAL_SERVICE_TOKEN ?? "";
  if (configured) return configured;
  return IS_PROD ? "" : DEV_TOKEN;
}

function extractBearer(req: FastifyRequest): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    return token || null;
  }
  return null;
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  // Service-to-service path — x-service-token must match the configured shared
  // secret (or the dev fallback outside production).
  const presented = req.headers["x-service-token"];
  if (typeof presented === "string" && presented.length > 0) {
    const expected = expectedServiceToken();
    if (!expected) {
      // Production with no INTERNAL_SERVICE_TOKEN — fail closed rather than
      // accept any token. Operators must configure the secret.
      return reply
        .code(503)
        .send({ error: "INTERNAL_SERVICE_TOKEN not configured" });
    }
    if (presented === expected) {
      // CC-07 follow-up: a peer service scopes its call with the canonical
      // `x-tenant-id` header (@aivo/security internalServiceHeaders). It is
      // the tenant ai-svc will charge for the governed ASR call; absent →
      // the provider refuses hosted egress rather than guessing.
      const tenantHeader = req.headers["x-tenant-id"];
      const tenantId =
        typeof tenantHeader === "string"
          ? tenantHeader.trim()
          : Array.isArray(tenantHeader) && typeof tenantHeader[0] === "string"
            ? tenantHeader[0].trim()
            : "";
      req.auth = { sub: "service", role: "service", tenantId };
      return;
    }
    return reply.code(401).send({ error: "invalid service token" });
  }

  // User path — Authorization: Bearer <JWT>, verified by identity-svc key.
  const bearer = extractBearer(req);
  if (bearer) {
    try {
      const payload = (await verifyJWT(bearer, { audience: BEARER_AUDIENCE })) as JWTPayload;
      if (payload?.sub) {
        req.auth = {
          sub: payload.sub,
          role: payload.role ?? "",
          tenantId: payload.tenantId ?? "",
        };
        return;
      }
    } catch {
      // fall through to 401
    }
    return reply.code(401).send({ error: "invalid bearer token" });
  }

  return reply.code(401).send({ error: "authentication required" });
}
