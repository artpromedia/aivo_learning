/**
 * family-svc's global rate limit: WHO is counted.
 *
 * Every product call reaches family-svc through the web BFF
 * (apps/web/src/app/api/bff/[svc]/[...path]/route.ts), so the socket address
 * of every request is a web pod. With the plugin's default key (`request.ip`,
 * and no `trustProxy`), every user behind one web pod shared ONE 120/min
 * bucket per family-svc replica. Staging runs a single web pod: the fixture
 * controller's own traffic, the device lanes and every other staging user
 * drew from the same budget, and Mobile E2E #588 and #595 died on
 * "therapist caseload read failed: HTTP 429" (the caseload route has no
 * limiter of its own: this global one is the only thing on that path that
 * can answer 429). In production the same key throttles every user of a web
 * pod together.
 *
 * The key is now the VERIFIED principal:
 *   - a bearer that verifies with the same `verifyJWT` authenticateRequest
 *     uses (signature, issuer, access-token use, expiry) is counted as
 *     `principal:<tenantId>:<sub>`, so users (and the same user id in two
 *     tenants) never share a bucket;
 *   - everything else (no bearer, a forged, expired or non-access token, a
 *     request that merely CLAIMS an identity through x-aivo-user,
 *     x-fixture-auth or x-forwarded-for) is counted by socket address,
 *     exactly as before: the coarse unauthenticated abuse control stays.
 * `trustProxy` honours only TRUSTED_PROXY_CIDRS (SEC-2; unset → trust none):
 * a forwarded-for header from anywhere else cannot mint new buckets.
 * Route-level limits (`config.rateLimit`) still apply on top.
 *
 * Replicas (SEC-2): with REDIS_URL set the counter lives in Redis and is
 * shared by every replica, namespaced `rl:family-svc:`; on a Redis error it
 * fails closed to a per-replica window (never a 500, never unlimited).
 * Without REDIS_URL it is the plugin's in-memory LocalStore, one per process.
 */
import type { FastifyRequest } from "fastify";
import type { RateLimitPluginOptions } from "@fastify/rate-limit";
import { verifyJWT, type JWTPayload } from "@aivo/security";
import { resilientRedisStore, type RateLimitRedisClient } from "@aivo/rate-limit/fastify";
import { extractToken } from "../auth.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

export const RATE_LIMIT_MAX = 120;
export const RATE_LIMIT_WINDOW = "1 minute";

type Verify = (token: string) => Promise<JWTPayload>;

/**
 * The accounting key for one request. Identity is taken ONLY from a verified
 * access token; no header can choose a bucket.
 */
export async function rateLimitKey(request: FastifyRequest, verify: Verify = (t) => verifyJWT(t, { audience: BEARER_AUDIENCE })): Promise<string> {
  const token = extractToken(request);
  if (token) {
    try {
      const claims = await verify(token);
      const sub = typeof claims.sub === "string" ? claims.sub : "";
      const tenantId = typeof (claims as { tenantId?: unknown }).tenantId === "string" ? (claims as { tenantId: string }).tenantId : "";
      if (sub && tenantId) return `principal:${tenantId}:${sub}`;
    } catch {
      // Unverifiable: counted like any unauthenticated request.
    }
  }
  return `ip:${request.ip}`;
}

/** The options src/index.ts registers @fastify/rate-limit with (tests register the same). */
export function familyRateLimitOptions(
  verify?: Verify,
  redis?: RateLimitRedisClient,
  onDegraded?: (err: unknown) => void,
): RateLimitPluginOptions {
  return {
    max: RATE_LIMIT_MAX,
    timeWindow: RATE_LIMIT_WINDOW,
    keyGenerator: (request) => rateLimitKey(request, verify),
    ...(redis
      ? { store: resilientRedisStore(redis, "rl:family-svc:", onDegraded) as unknown as RateLimitPluginOptions["store"] }
      : {}),
  };
}
