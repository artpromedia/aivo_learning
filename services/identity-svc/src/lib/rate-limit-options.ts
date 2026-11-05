/**
 * identity-svc's global @fastify/rate-limit options, shared by buildApp and
 * the tests that pin them (tests/ix04-internal-rate-limit.test.ts,
 * tests/sec2-rate-limit-key.test.ts), so the tests exercise the exact
 * limiter production registers.
 */
import { verifyJWT } from "@aivo/security";
import { BEARER_AUDIENCE } from "./bearer-audience.js";
import {
  resilientRedisStore,
  principalOrIpRateLimitKey,
  type RateLimitRedisClient,
  type VerifyBearer,
} from "@aivo/rate-limit/fastify";
import { isRateLimitExemptServiceCall } from "../routes/internal-roster.js";

const verifyAccessToken: VerifyBearer = async (token) =>
  (await verifyJWT(token, { audience: BEARER_AUDIENCE })) as unknown as Awaited<ReturnType<VerifyBearer>>;

export function identityRateLimitOptions(
  redis?: unknown,
  verify: VerifyBearer = verifyAccessToken,
  onDegraded?: (err: unknown) => void,
): Record<string, unknown> {
  return {
    // Parent dashboard fans out many independent /api/users/learners
    // fetches across nested layouts; 100/min was too tight even for a
    // single user. 300/min still trips on real abuse but lets the
    // dashboard render without throttling.
    max: 300,
    timeWindow: "1 minute",
    // SEC-2: shared by every replica through Redis when REDIS_URL is set
    // (fail-closed to a per-replica window on a Redis error, never a 500).
    ...(redis ? { store: resilientRedisStore(redis as RateLimitRedisClient, "rl:identity-svc:", onDegraded) } : {}),
    // SEC-2: a verified bearer is counted by its principal; everything else
    // by request.ip, which is derived only through
    // IDENTITY_TRUSTED_PROXY_CIDRS / TRUSTED_PROXY_CIDRS. A raw
    // CF-Connecting-IP or X-Forwarded-For header is never an identity for
    // this bucket. Login / password-reset / MFA / PIN attempts keep their own
    // Postgres-backed per-IP and per-account buckets (lib/auth-abuse.ts,
    // services/mfa-lockout.ts, services/learner-pin.ts).
    keyGenerator: (req: any) => principalOrIpRateLimitKey(req, verify),
    // IX04: integration-svc's in-cluster calls to /internal/lms/* (every
    // LTI launch) and /internal/roster/* (one call per SIS record) all
    // share one integration-svc pod IP. A request there that presents the
    // VALID service bearer is exempt; unauthenticated or wrong-token calls
    // and every other route stay in the per-IP bucket.
    allowList: (req: any) => isRateLimitExemptServiceCall(req),
  };
}
