/**
 * In-memory fixed-window rate limiter. Adequate for a single instance and the
 * default; production behind multiple replicas should back this with Redis
 * (same interface). Keyed by an identifier (e.g. client IP + route).
 */
interface Bucket { count: number; resetAt: number }

const BUCKETS = new Map<string, Bucket>();

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number;
}

export function rateLimit(key: string, limit: number, windowMs: number, now: number): RateLimitResult {
  const existing = BUCKETS.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    BUCKETS.set(key, { count: 1, resetAt });
    return { ok: true, remaining: limit - 1, resetAt };
  }
  if (existing.count >= limit) {
    return { ok: false, remaining: 0, resetAt: existing.resetAt };
  }
  existing.count += 1;
  return { ok: true, remaining: limit - existing.count, resetAt: existing.resetAt };
}

/** Best-effort client IP from standard proxy headers. */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "0.0.0.0";
}

/** Test seam: clear all buckets. */
export function __resetRateLimits(): void {
  BUCKETS.clear();
}
