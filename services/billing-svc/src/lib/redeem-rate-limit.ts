/**
 * Durable, multi-replica-safe token bucket.
 *
 * This module is now a thin re-export of the shared `@aivo/rate-limit`
 * package — the single source of truth for the distributed limiter used by
 * every service (Postgres `rate_limits` table, atomic INSERT ... ON CONFLICT).
 * The coupon routes import `@aivo/rate-limit` directly for the Retry-After
 * headers; this alias keeps the historical import path working.
 */
export {
  consumeRateLimit,
  cleanupExpired,
  rateLimitHeaders,
  enforceRateLimit,
  type ConsumeOptions,
  type RateLimitDecision,
  type RateLimitDecision as RateLimitResult,
  type RateLimitDb,
} from "@aivo/rate-limit";
