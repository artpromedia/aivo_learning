/**
 * tutor-svc's global @fastify/rate-limit options (SEC-2), shared by
 * src/index.ts and the test that pins them.
 *
 * Every AI route (chat, agent sessions, homework help, surface scoring) sits
 * behind this limiter. With REDIS_URL set the counter is shared by every
 * replica (fail-closed to a per-replica window on a Redis error); a verified
 * bearer is counted by its principal, anything else by client IP, where
 * request.ip honours only TRUSTED_PROXY_CIDRS (see src/index.ts).
 * Individual routes still apply tighter per-subject buckets.
 */
import { verifyJWT } from "@aivo/security";
import { BEARER_AUDIENCE } from "./bearer-audience.js";
import { sharedRateLimitOptions, type RateLimitRedisClient, type VerifyBearer } from "@aivo/rate-limit/fastify";

export const TUTOR_RATE_LIMIT_MAX = 120;
export const TUTOR_RATE_LIMIT_WINDOW = "1 minute";

const verifyAccessToken: VerifyBearer = async (token) =>
  (await verifyJWT(token, { audience: BEARER_AUDIENCE })) as unknown as Awaited<ReturnType<VerifyBearer>>;

export function tutorRateLimitOptions(
  redis?: RateLimitRedisClient,
  verify: VerifyBearer = verifyAccessToken,
  onDegraded?: (err: unknown) => void,
): Record<string, unknown> {
  return sharedRateLimitOptions({
    max: TUTOR_RATE_LIMIT_MAX,
    timeWindow: TUTOR_RATE_LIMIT_WINDOW,
    verify,
    redis,
    nameSpace: "rl:tutor-svc:",
    onDegraded,
  });
}
