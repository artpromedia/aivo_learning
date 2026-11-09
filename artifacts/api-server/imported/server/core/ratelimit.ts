/**
 * Fixed-window rate limiter (Phase 3, PROMPT 2; distributed P5). Defense-in-depth keyed by
 * actor / tenant / IP + bucket. Backed by Redis (ioredis: INCR + PEXPIRE on first hit, PTTL for
 * the reset horizon) whenever REDIS_URL is set, so the window is SHARED across replicas and
 * survives process restarts — the correct behaviour behind a load balancer.
 *
 * Production (NODE_ENV === "production") REQUIRES the distributed store and FAILS CLOSED:
 *   - REDIS_URL unset (or the client fails to initialise) → the first rate-limit check throws a
 *     configuration error. There is no silent in-process fallback: a per-node window behind N
 *     replicas silently multiplies every budget by N.
 *   - Redis unavailable / erroring at check time → the request is DENIED (ok:false with a
 *     retryAfterSeconds) and the store outage is logged.
 * Outside production the zero-infra in-process window keeps dev/test ergonomic.
 *
 * Edge/L7 limiting still belongs at the gateway — this guards authenticated abuse + brute-force
 * at the app layer. Every 429 produced from these results must carry a Retry-After header
 * (use `retryAfterSeconds`).
 */
interface Window { count: number; resetAt: number; }
const windows = new Map<string, Window>();

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number;
  /** Whole seconds until the window resets: 0 when ok, >= 1 when denied (ceil((resetAt - now) / 1000)). */
  retryAfterSeconds: number;
}

const isProduction = () => process.env.NODE_ENV === "production";

/** Attach `retryAfterSeconds` (0 when ok, ceil to the reset horizon — min 1s — when denied). */
function finalize(ok: boolean, remaining: number, resetAt: number, now = Date.now()): RateLimitResult {
  return {
    ok,
    remaining,
    resetAt,
    retryAfterSeconds: ok ? 0 : Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
}

/**
 * Record a hit against `key` in the IN-PROCESS window. Returns ok=false once `limit` is exceeded
 * within `windowMs`. Synchronous primitive kept for tests and as the non-production store; the
 * distributed entrypoints below are what request paths should use.
 */
export function hitRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now >= w.resetAt) {
    const resetAt = now + windowMs;
    windows.set(key, { count: 1, resetAt });
    return finalize(true, limit - 1, resetAt, now);
  }
  w.count += 1;
  return finalize(w.count <= limit, Math.max(0, limit - w.count), w.resetAt, now);
}

/**
 * Read the current window for `key` WITHOUT recording a hit (in-process). Used
 * to gate an action before doing expensive work (e.g. check a learner PIN
 * lockout before running scrypt) so the attempt itself doesn't consume budget.
 */
export function peekRateLimit(key: string, limit: number): RateLimitResult {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now >= w.resetAt) return finalize(true, limit, now, now);
  return finalize(w.count <= limit, Math.max(0, limit - w.count), w.resetAt, now);
}

/** Clear a single key's window (e.g. on a successful auth, so fails don't accrue). Kept for tests. */
export function clearRateLimit(key: string): void { windows.delete(key); }

/** Test/maintenance helper — clear all in-process windows. */
export function _resetRateLimits(): void { windows.clear(); }

/** Default per-actor budget (generous for normal use; a flood still trips it). */
export const DEFAULT_LIMIT = Number(process.env.RATE_LIMIT_MAX ?? 300);
export const DEFAULT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);
/** Per-tenant budget (all actors of a tenant combined) — deliberately generous so only a tenant-wide flood trips it. */
export const DEFAULT_TENANT_LIMIT = Number(process.env.RATE_LIMIT_TENANT_MAX ?? DEFAULT_LIMIT * 50);

// ---- Pluggable store (Redis in production · in-process outside production) ----------------------

export interface RateLimitStore {
  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  /** Optional: read without consuming budget. Stores lacking it fall back to the in-process window. */
  peek?(key: string, limit: number): Promise<RateLimitResult>;
  /** Optional: drop a key's window (successful auth clears accrued failures). */
  clear?(key: string): Promise<void>;
}

const memoryStore: RateLimitStore = {
  async hit(key, limit, windowMs) { return hitRateLimit(key, limit, windowMs); },
  async peek(key, limit) { return peekRateLimit(key, limit); },
  async clear(key) { clearRateLimit(key); },
};

/** Minimal ioredis surface the limiter uses (also what test fakes implement). */
export interface RedisLikeClient {
  incr(key: string): Promise<number>;
  pexpire(key: string, ms: number): Promise<unknown>;
  pttl(key: string): Promise<number>;
  get(key: string): Promise<string | null>;
  del(key: string): Promise<unknown>;
}

/**
 * Redis fixed window: INCR, PEXPIRE on the first hit, PTTL for the reset horizon. The count lives
 * in Redis, so N replicas share ONE window and a restart does not reset budgets.
 * On a Redis error: production DENIES the request (fail closed — an outage must not disable
 * brute-force/abuse limits) and logs the outage; non-production falls back to the in-process window.
 */
export class RedisRateLimitStore implements RateLimitStore {
  constructor(private client: RedisLikeClient) {}

  async hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const rkey = `rl:${key}`;
    try {
      const count = await this.client.incr(rkey);
      if (count === 1) await this.client.pexpire(rkey, windowMs);
      let ttl = await this.client.pttl(rkey);
      if (ttl < 0) {
        // INCR ran but no expiry is set (first-hit PEXPIRE lost, e.g. a crash between the two
        // commands) — self-heal so the window can never become permanent.
        await this.client.pexpire(rkey, windowMs);
        ttl = windowMs;
      }
      const now = Date.now();
      return finalize(count <= limit, Math.max(0, limit - count), now + ttl, now);
    } catch (err) {
      return this.onOutage("hit", windowMs, err, () => hitRateLimit(key, limit, windowMs));
    }
  }

  async peek(key: string, limit: number): Promise<RateLimitResult> {
    const rkey = `rl:${key}`;
    try {
      const [raw, ttl] = await Promise.all([this.client.get(rkey), this.client.pttl(rkey)]);
      const now = Date.now();
      const count = raw === null ? 0 : Number(raw);
      if (count <= 0 || ttl <= 0) return finalize(true, limit, now, now); // no active window
      return finalize(count <= limit, Math.max(0, limit - count), now + ttl, now);
    } catch (err) {
      return this.onOutage("peek", DEFAULT_WINDOW_MS, err, () => peekRateLimit(key, limit));
    }
  }

  async clear(key: string): Promise<void> {
    try {
      await this.client.del(`rl:${key}`);
    } catch (err) {
      // Failing to clear only means accrued failures persist — already the safe direction.
      console.error("[ratelimit] redis clear failed (budget stays consumed):", err);
      if (!isProduction()) clearRateLimit(key);
    }
  }

  /** Production: deny + log (fail closed). Non-production: log + in-process fallback. */
  private onOutage(
    op: string,
    windowMs: number,
    err: unknown,
    fallback: () => RateLimitResult,
  ): RateLimitResult {
    if (isProduction()) {
      console.error(`[ratelimit] redis ${op} failed in production — failing closed (denying request):`, err);
      const now = Date.now();
      return finalize(false, 0, now + windowMs, now);
    }
    console.error(`[ratelimit] redis ${op} failed; using in-process window (non-production fallback):`, err);
    return fallback();
  }
}

/**
 * ioredis is loaded lazily (only production configures REDIS_URL), but the
 * import specifier MUST stay a literal.
 *
 * This was previously `new Function("specifier", "return import(specifier)")`,
 * which hides the dependency from Next's file tracer. `output: "standalone"`
 * then shipped an image WITHOUT ioredis, so in production `resolveStore()`
 * threw MODULE_NOT_FOUND, and because the rate limiter fails closed there,
 * EVERY authenticated request 500'd (`authorize()` → `checkRateLimitPolicy()`
 * → throw → `guard()` → 500). Signed-out traffic still 401'd and /api/health
 * still reported ok, so the pod looked healthy while the app was unusable.
 * A literal specifier keeps the laziness and lets the tracer bundle it.
 */
async function loadIoredis(): Promise<unknown> {
  return import("ioredis");
}

let override: RateLimitStore | null = null;
let storePromise: Promise<RateLimitStore> | null = null;

async function resolveStore(): Promise<RateLimitStore> {
  const url = process.env.REDIS_URL;
  if (!url) {
    if (isProduction()) {
      throw new Error(
        "[ratelimit] REDIS_URL is not configured. Production rate limiting is distributed and " +
          "fails closed — set REDIS_URL (see docs/devops/environment-credential-matrix.json, CACHE-001). " +
          "The in-process window is available outside production only.",
      );
    }
    return memoryStore;
  }
  try {
    type RedisCtor = new (u: string) => RedisLikeClient;
    const mod = (await loadIoredis()) as { default?: RedisCtor } | RedisCtor;
    const Ctor = ((mod as { default?: RedisCtor }).default ?? mod) as RedisCtor;
    return new RedisRateLimitStore(new Ctor(url));
  } catch (err) {
    if (isProduction()) {
      throw new Error(
        `[ratelimit] REDIS_URL is set but the Redis client failed to initialise — failing closed ` +
          `rather than degrading to a per-node in-process window: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    console.error("[ratelimit] REDIS_URL set but client init failed; using in-process (non-production):", err);
    return memoryStore;
  }
}

/**
 * Resolve the active store once per process. In production a missing/broken REDIS_URL yields a
 * REJECTED cached promise, so EVERY use keeps throwing the config error (fail closed) until the
 * process is restarted with valid configuration.
 */
async function getStore(): Promise<RateLimitStore> {
  if (override) return override;
  if (!storePromise) storePromise = resolveStore();
  return storePromise;
}

/** Defensive normalisation for injected stores that predate `retryAfterSeconds`. */
function normalize(res: RateLimitResult): RateLimitResult {
  if (typeof (res as Partial<RateLimitResult>).retryAfterSeconds === "number") return res;
  return finalize(res.ok, res.remaining, res.resetAt);
}

/**
 * Record a hit — the distributed limiter used by route guards. Shared across replicas when backed
 * by Redis; in production this REQUIRES Redis (see module docs for the fail-closed contract).
 */
export async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  return normalize(await (await getStore()).hit(key, limit, windowMs));
}

/** Distributed peek — read the shared window without consuming budget. */
export async function peekSharedRateLimit(key: string, limit: number): Promise<RateLimitResult> {
  const store = await getStore();
  if (store.peek) return normalize(await store.peek(key, limit));
  return peekRateLimit(key, limit); // injected store without peek → in-process (test ergonomics)
}

/** Distributed clear — drop the shared window (e.g. successful auth clears accrued failures). */
export async function clearSharedRateLimit(key: string): Promise<void> {
  const store = await getStore();
  if (store.clear) return store.clear(key);
  clearRateLimit(key);
}

// ---- Typed policies ------------------------------------------------------------------------------

export type RateLimitScope = "user" | "tenant" | "ip";

/**
 * Namespaced limiter key: `<scope>:<id>:<bucket>`. The id is URI-encoded so an id containing the
 * separator (an IPv6 address, an email) can never collide with another (id, bucket) pair.
 */
export function rateLimitKey(parts: { scope: RateLimitScope; id: string; bucket: string }): string {
  return `${parts.scope}:${encodeURIComponent(parts.id)}:${parts.bucket}`;
}

export interface RateLimitPolicy {
  scope: RateLimitScope;
  id: string;
  bucket: string;
  limit: number;
  windowMs: number;
}

/**
 * Evaluate several policies (e.g. per-user + per-tenant + per-IP) in one call and return the MOST
 * RESTRICTIVE result: if any policy denies, the denial with the longest retryAfterSeconds wins;
 * otherwise the result with the least remaining budget. Every policy records its hit (fixed-window
 * INCR), so a denied request still counts against all windows — deliberate: retries under denial
 * must not be free.
 */
export async function checkRateLimitPolicy(policies: RateLimitPolicy[]): Promise<RateLimitResult> {
  if (policies.length === 0) throw new Error("[ratelimit] checkRateLimitPolicy requires at least one policy");
  const results = await Promise.all(
    policies.map((p) => checkRateLimit(rateLimitKey(p), p.limit, p.windowMs)),
  );
  const denied = results.filter((r) => !r.ok);
  if (denied.length > 0) {
    return denied.reduce((worst, r) => (r.retryAfterSeconds > worst.retryAfterSeconds ? r : worst));
  }
  return results.reduce((tightest, r) => (r.remaining < tightest.remaining ? r : tightest));
}

/** Test hook — inject a store (or null to restore env-based resolution). */
export function _setRateLimitStore(store: RateLimitStore | null): void {
  override = store;
  storePromise = null;
}
