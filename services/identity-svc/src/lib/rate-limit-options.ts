/**
 * identity-svc's global @fastify/rate-limit options, shared by buildApp and
 * the test that pins them (tests/ix04-internal-rate-limit.test.ts), so the
 * test exercises the exact limiter production registers.
 */
import { isRateLimitExemptServiceCall } from "../routes/internal-roster.js";

export function identityRateLimitOptions(redis?: unknown): Record<string, unknown> {
  return {
    // Parent dashboard fans out many independent /api/users/learners
    // fetches across nested layouts; 100/min was too tight even for a
    // single user. 300/min still trips on real abuse but lets the
    // dashboard render without throttling.
    //
    // request.ip is derived only through IDENTITY_TRUSTED_PROXY_CIDRS.
    // A raw CF-Connecting-IP header is never an identity for this bucket.
    max: 300,
    timeWindow: "1 minute",
    ...(redis ? { redis } : {}),
    keyGenerator: (req: any) => req.ip,
    // IX04: integration-svc's in-cluster calls to /internal/lms/* (every
    // LTI launch) and /internal/roster/* (one call per SIS record) all
    // share one integration-svc pod IP. A request there that presents the
    // VALID service bearer is exempt; unauthenticated or wrong-token calls
    // and every other route stay in the per-IP bucket.
    allowList: (req: any) => isRateLimitExemptServiceCall(req),
  };
}
