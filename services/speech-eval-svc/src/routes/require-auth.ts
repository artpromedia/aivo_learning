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
import {
  SERVICE_TENANT_HEADER_UNVERIFIED_EVENT,
  SERVICE_TOKEN_UNVERIFIABLE_EVENT,
  SIGNED_SERVICE_TOKEN_HEADER,
  isSignedTokenRolloutGap,
  matchesLegacyInternalSecret,
  resolveServiceIdentity,
  serviceAuthMode,
  verifyJWT,
  type JWTPayload,
} from "@aivo/security";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

/** This service's audience in signed service tokens (`aud: "aivo:speech-eval-svc"`). */
const SERVICE_AUDIENCE = "speech-eval-svc";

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
  // SEC-2 signed service token: caller and tenant come only from its
  // verified claims (a disagreeing x-tenant-id is refused); a token that is
  // present but invalid never falls back to the shared secret. The one
  // exception is key distribution in accept mode: a token this receiver
  // cannot verify YET (its caller's key is not in SERVICE_PUBLIC_KEYS_JSON)
  // lets the legacy secret sent alongside decide, exactly as it would alone.
  const signed = req.headers[SIGNED_SERVICE_TOKEN_HEADER];
  if (typeof signed === "string" && signed.length > 0) {
    const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, {
      audience: SERVICE_AUDIENCE,
      legacyFallback: false,
    });
    if (resolved.kind === "service") {
      req.auth = { sub: "service", role: "service", tenantId: resolved.identity.tenantId ?? "" };
      return;
    }
    const reason = resolved.kind === "invalid" ? resolved.reason : "service_token_invalid";
    const legacyPresented = typeof req.headers["x-service-token"] === "string" && req.headers["x-service-token"].length > 0;
    if (!isSignedTokenRolloutGap(reason) || serviceAuthMode() !== "accept" || !legacyPresented) {
      return reply.code(401).send({ error: "invalid service token" });
    }
    req.log?.warn?.(
      { event: SERVICE_TOKEN_UNVERIFIABLE_EVENT, reason, route: req.url },
      "signed service token cannot be verified here yet; falling back to the legacy service secret",
    );
  }

  // Legacy service-to-service path — x-service-token must match the
  // configured shared secret (or the dev fallback outside production),
  // compared in constant time and refused in AIVO_SERVICE_AUTH_MODE=enforce.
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
    if (matchesLegacyInternalSecret(presented, expected)) {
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
      if (tenantId) {
        req.log?.warn?.(
          {
            event: SERVICE_TENANT_HEADER_UNVERIFIED_EVENT,
            service: typeof req.headers["x-internal-service"] === "string" ? req.headers["x-internal-service"] : "unknown",
            tenantId,
            route: req.url,
          },
          "service caller tenant taken from an unverified x-tenant-id header (legacy service secret)",
        );
      }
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
