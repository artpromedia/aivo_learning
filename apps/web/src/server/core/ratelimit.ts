/**
 * Fixed-window rate limiter (Phase 3, PROMPT 2; distributed option P5). Defense-in-depth keyed by
 * actor (or IP) + bucket. The in-process window guards a single node; set REDIS_URL to share the
 * window across instances (the correct behaviour behind a load balancer). Edge/L7 limiting still
 * belongs at the gateway — this guards authenticated abuse + brute-force at the app layer.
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

/**
 * Read the current window for `key` WITHOUT recording a hit (in-process). Used
 * to gate an action before doing expensive work (e.g. check a learner PIN
 * lockout before running scrypt) so the attempt itself doesn't consume budget.
 */
export function peekRateLimit(key: string, limit: number): RateLimitResult {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now >= w.resetAt) return { ok: true, remaining: limit, resetAt: now };
  return { ok: w.count <= limit, remaining: Math.max(0, limit - w.count), resetAt: w.resetAt };
}

/** Clear a single key's window (e.g. on a successful auth, so fails don't accrue). */
export function clearRateLimit(key: string): void { windows.delete(key); }

/** Test/maintenance helper — clear all windows. */
export function _resetRateLimits(): void { windows.clear(); }

/** Default per-actor budget (generous for normal use; a flood still trips it). */
export const DEFAULT_LIMIT = Number(process.env.RATE_LIMIT_MAX ?? 300);
export const DEFAULT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);

// ---- Pluggable store (in-process default · optional Redis for multi-instance) -------------------

export interface RateLimitStore {
  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

const memoryStore: RateLimitStore = {
  async hit(key, limit, windowMs) { return hitRateLimit(key, limit, windowMs); },
};

/** Redis fixed-window via INCR + PEXPIRE on first hit. Best-effort: falls back to in-process. */
class RedisRateLimitStore implements RateLimitStore {
  constructor(private client: { incr(k: string): Promise<number>; pexpire(k: string, ms: number): Promise<unknown>; pttl(k: string): Promise<number> }) {}
  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      const rkey = `rl:${key}`;
      const count = await this.client.incr(rkey);
      if (count === 1) await this.client.pexpire(rkey, windowMs);
      const ttl = await this.client.pttl(rkey);
      const resetAt = Date.now() + (ttl > 0 ? ttl : windowMs);
      return { ok: count <= limit, remaining: Math.max(0, limit - count), resetAt };
    } catch (err) {
      console.error("[ratelimit] redis hit failed; falling back to in-process:", err);
      return hitRateLimit(key, limit, windowMs);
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
  if (!url) return memoryStore;
  try {
    const mod = (await optionalImport("ioredis")) as { default?: new (u: string) => never } & (new (u: string) => never);
    const Ctor = (mod.default ?? mod) as new (u: string) => RedisRateLimitStore["client" & never];
    return new RedisRateLimitStore(new Ctor(url) as never);
  } catch (err) {
    console.error("[ratelimit] REDIS_URL set but client init failed; using in-process:", err);
    return memoryStore;
  }
}

async function getStore(): Promise<RateLimitStore> {
  if (override) return override;
  if (!storePromise) storePromise = resolveStore();
  return storePromise;
}

/** Async limiter used by the route guard — distributed when REDIS_URL is set, in-process otherwise. */
export async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  return (await getStore()).hit(key, limit, windowMs);
}

/** Test hook — inject a store (or null to restore env-based resolution). */
export function _setRateLimitStore(store: RateLimitStore | null): void {
  override = store;
  storePromise = null;
}
