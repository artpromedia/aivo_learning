/**
 * In-process fixed-window rate limiter (Phase 3, PROMPT 2). Defense-in-depth for a single-node
 * deploy — keyed by actor (or IP) + bucket. Distributed/edge rate limiting belongs at the gateway;
 * this guards authenticated abuse and brute-force at the app layer. Pure + testable.
 */
interface Window { count: number; resetAt: number; }
const windows = new Map<string, Window>();

export interface RateLimitResult { ok: boolean; remaining: number; resetAt: number; }

/** Record a hit against `key`. Returns ok=false once `limit` is exceeded within `windowMs`. */
export function hitRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now >= w.resetAt) {
    const resetAt = now + windowMs;
    windows.set(key, { count: 1, resetAt });
    return { ok: true, remaining: limit - 1, resetAt };
  }
  w.count += 1;
  return { ok: w.count <= limit, remaining: Math.max(0, limit - w.count), resetAt: w.resetAt };
}

/** Test/maintenance helper — clear all windows. */
export function _resetRateLimits(): void { windows.clear(); }

/** Default per-actor budget (generous for normal use; a flood still trips it). */
export const DEFAULT_LIMIT = Number(process.env.RATE_LIMIT_MAX ?? 300);
export const DEFAULT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);
