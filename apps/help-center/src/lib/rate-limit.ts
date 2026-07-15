/**
 * Fixed-window rate limiter, shared across replicas. Backed by Redis (ioredis: INCR + PEXPIRE on
 * the first hit, PTTL for the reset horizon) whenever REDIS_URL is set, so every instance behind
 * the load balancer counts against ONE window and budgets survive restarts.
 *
 * Production (NODE_ENV === "production") REQUIRES the Redis store and FAILS CLOSED:
 *   - REDIS_URL unset (or the client fails to initialise) → the first rate-limit check throws a
 *     configuration error — no silent per-node fallback (which would multiply every budget by the
 *     replica count).
 *   - Redis unavailable / erroring at check time → the request is DENIED (ok:false with a
 *     retryAfterSeconds) and the store outage is logged.
 * Outside production an in-memory window keeps dev/test zero-infra.
 *
 * Keyed by an identifier (e.g. client IP + route). Every 429 built from these results must send a
 * Retry-After header (use `retryAfterSeconds`).
 */
interface Bucket { count: number; resetAt: number }

const BUCKETS = new Map<string, Bucket>();

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number;
  /** Whole seconds until the window resets: 0 when ok, >= 1 when denied (ceil((resetAt - now) / 1000)). */
  retryAfterSeconds: number;
}

const isProduction = () => process.env.NODE_ENV === "production";

function finalize(ok: boolean, remaining: number, resetAt: number, now: number): RateLimitResult {
  return {
    ok,
    remaining,
    resetAt,
    retryAfterSeconds: ok ? 0 : Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
}

/** In-memory window — the non-production store (single instance, no infra). */
function memoryHit(key: string, limit: number, windowMs: number, now: number): RateLimitResult {
  const existing = BUCKETS.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    BUCKETS.set(key, { count: 1, resetAt });
    return finalize(true, limit - 1, resetAt, now);
  }
  if (existing.count >= limit) {
    return finalize(false, 0, existing.resetAt, now);
  }
  existing.count += 1;
  return finalize(true, limit - existing.count, existing.resetAt, now);
}

// ---- Pluggable store (Redis in production · in-memory outside production) -----------------------

export interface RateLimitStore {
  hit(key: string, limit: number, windowMs: number, now: number): Promise<RateLimitResult>;
}

const memoryStore: RateLimitStore = {
  async hit(key, limit, windowMs, now) { return memoryHit(key, limit, windowMs, now); },
};

/** Minimal ioredis surface the limiter uses (also what test fakes implement). */
export interface RedisLikeClient {
  incr(key: string): Promise<number>;
  pexpire(key: string, ms: number): Promise<unknown>;
  pttl(key: string): Promise<number>;
}

/**
 * Redis fixed window: INCR the key, PEXPIRE on the first hit, PTTL for the reset horizon. The
 * count lives in Redis, so N replicas share one window and restarts don't reset budgets.
 * On a Redis error: production DENIES the request (fail closed — an outage must not disable abuse
 * limits) and logs the outage; non-production falls back to the in-memory window.
 */
export class RedisRateLimitStore implements RateLimitStore {
  constructor(private client: RedisLikeClient) {}

  async hit(key: string, limit: number, windowMs: number, now: number): Promise<RateLimitResult> {
    const rkey = `hc:rl:${key}`;
    try {
      const count = await this.client.incr(rkey);
      if (count === 1) await this.client.pexpire(rkey, windowMs);
      let ttl = await this.client.pttl(rkey);
      if (ttl < 0) {
        // INCR ran but no expiry is set (first-hit PEXPIRE lost) — self-heal so the
        // window can never become permanent.
        await this.client.pexpire(rkey, windowMs);
        ttl = windowMs;
      }
      return finalize(count <= limit, Math.max(0, limit - count), now + ttl, now);
    } catch (err) {
      if (isProduction()) {
        console.error("[rate-limit] redis hit failed in production — failing closed (denying request):", err);
        return finalize(false, 0, now + windowMs, now);
      }
      console.error("[rate-limit] redis hit failed; using in-memory window (non-production fallback):", err);
      return memoryHit(key, limit, windowMs, now);
    }
  }
}

const optionalImport = new Function("specifier", "return import(specifier);") as (
  specifier: string,
) => Promise<unknown>;

let override: RateLimitStore | null = null;
let storePromise: Promise<RateLimitStore> | null = null;

async function resolveStore(): Promise<RateLimitStore> {
  const url = process.env.REDIS_URL;
  if (!url) {
    if (isProduction()) {
      throw new Error(
        "[rate-limit] REDIS_URL is not configured. Production rate limiting is distributed and " +
          "fails closed — set REDIS_URL (see docs/devops/environment-credential-matrix.json, CACHE-001). " +
          "The in-memory window is available outside production only.",
      );
    }
    return memoryStore;
  }
  try {
    type RedisCtor = new (u: string) => RedisLikeClient;
    const mod = (await optionalImport("ioredis")) as { default?: RedisCtor } | RedisCtor;
    const Ctor = ((mod as { default?: RedisCtor }).default ?? mod) as RedisCtor;
    return new RedisRateLimitStore(new Ctor(url));
  } catch (err) {
    if (isProduction()) {
      throw new Error(
        `[rate-limit] REDIS_URL is set but the Redis client failed to initialise — failing closed ` +
          `rather than degrading to a per-node in-memory window: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    console.error("[rate-limit] REDIS_URL set but client init failed; using in-memory (non-production):", err);
    return memoryStore;
  }
}

/**
 * Resolve the active store once per process. In production a missing/broken REDIS_URL yields a
 * REJECTED cached promise, so every use keeps throwing the config error (fail closed) until the
 * process restarts with valid configuration.
 */
async function getStore(): Promise<RateLimitStore> {
  if (override) return override;
  if (!storePromise) storePromise = resolveStore();
  return storePromise;
}

/**
 * Record a hit against `key`; ok=false once `limit` is exceeded within `windowMs`. Same call shape
 * as the original in-memory limiter (now async), plus `retryAfterSeconds` for Retry-After headers.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): Promise<RateLimitResult> {
  return (await getStore()).hit(key, limit, windowMs, now);
}

/** Best-effort client IP from standard proxy headers. */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "0.0.0.0";
}

/** Test seam: clear all in-memory buckets. */
export function __resetRateLimits(): void {
  BUCKETS.clear();
}

/** Test seam: inject a store (or null to restore env-based resolution). */
export function __setRateLimitStore(store: RateLimitStore | null): void {
  override = store;
  storePromise = null;
}
