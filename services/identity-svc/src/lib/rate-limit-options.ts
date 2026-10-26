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
    // Behind Cloudflare + ingress-nginx, request.ip can collapse to a
    // Cloudflare POP IP (shared by many users) even with trustProxy,
    // because ingress-nginx is not configured with the Cloudflare CIDR
    // set. Cloudflare always sends CF-Connecting-IP with the real
    // client IP, so use it as the bucket key and fall back to req.ip
    // for direct-to-cluster calls (smoke tests, in-cluster traffic).
    max: 300,
    timeWindow: "1 minute",
    ...(redis ? { redis } : {}),
    keyGenerator: (req: any) => {
      const cf = req.headers?.["cf-connecting-ip"];
      if (typeof cf === "string" && cf.length > 0) return cf;
      if (Array.isArray(cf) && cf[0]) return cf[0];
      return req.ip;
    },
    // IX04: integration-svc's in-cluster calls to /internal/lms/* (every
    // LTI launch) and /internal/roster/* (one call per SIS record) all
    // share one integration-svc pod IP. A request there that presents the
    // VALID service bearer is exempt; unauthenticated or wrong-token calls
    // and every other route stay in the per-IP bucket.
    allowList: (req: any) => isRateLimitExemptServiceCall(req),
  };
}
