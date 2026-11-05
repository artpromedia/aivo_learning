/**
 * @aivo/rate-limit/fastify — shared options for @fastify/rate-limit (SEC-2).
 *
 * Two problems with a bare `app.register(rateLimit, { max, timeWindow })`:
 *
 *   1. The default store is in-process memory, so the ceiling is multiplied
 *      by the replica count and forgotten on every rollout. With REDIS_URL
 *      set, every replica shares one Redis-backed counter instead.
 *   2. The default key is `request.ip`. Behind the web BFF / ingress every
 *      user shares the proxy's address, so one user can throttle everyone
 *      (or everyone throttles one user). An authenticated request is now
 *      counted by its VERIFIED principal (`principal:<tenantId>:<sub>`);
 *      everything else (no bearer, a forged / expired / non-access token, a
 *      header that merely claims an identity) by client IP (`ip:<ip>`).
 *      `request.ip` honours only the proxy ranges a service trusts
 *      (`trustedProxySetting` in @aivo/security), never a raw
 *      X-Forwarded-For.
 *
 * Postgres-backed buckets (`consumeRateLimit` in ./index.ts) remain the
 * right tool for per-subject limits with their own scope; this module is the
 * coarse global abuse control every route sits behind.
 */
import IORedis from "ioredis";

/** Anything that turns a bearer into verified claims (e.g. @aivo/security verifyJWT). */
export type VerifyBearer = (token: string) => Promise<{ sub?: unknown; tenantId?: unknown } & Record<string, unknown>>;

interface RequestLike {
  ip: string;
  headers: Record<string, string | string[] | undefined>;
}

/** The access token a request presents: `Authorization: Bearer …`, else the `access_token` cookie. */
export function presentedAccessToken(request: RequestLike): string | null {
  const auth = request.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    return token || null;
  }
  const cookie = request.headers.cookie;
  if (typeof cookie === "string") {
    const match = cookie.match(/(?:^|;\s*)access_token=([^;]+)/);
    if (match) {
      try {
        return decodeURIComponent(match[1]!);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * The accounting key for one request. Identity is taken ONLY from a token
 * `verify` accepts; no header can choose a bucket.
 */
export async function principalOrIpRateLimitKey(request: RequestLike, verify: VerifyBearer): Promise<string> {
  const token = presentedAccessToken(request);
  if (token) {
    try {
      const claims = await verify(token);
      const sub = typeof claims.sub === "string" ? claims.sub : "";
      const tenantId = typeof claims.tenantId === "string" ? claims.tenantId : "";
      if (sub && tenantId) return `principal:${tenantId}:${sub}`;
      if (sub) return `principal:-:${sub}`;
    } catch {
      // Unverifiable: counted like any unauthenticated request.
    }
  }
  return `ip:${request.ip}`;
}

/**
 * One shared Redis connection for the limiter when REDIS_URL is set, else
 * undefined (the plugin's in-memory store: dev, tests, single pod).
 * connectTimeout + maxRetriesPerRequest=1 follow the plugin's ioredis
 * guidance so a Redis outage fails fast instead of hanging requests.
 */
export function createRateLimitRedis(env: NodeJS.ProcessEnv = process.env): IORedis | undefined {
  const url = env.REDIS_URL?.trim();
  if (!url) return undefined;
  return new IORedis(url, { connectTimeout: 500, maxRetriesPerRequest: 1, lazyConnect: false });
}

/** The subset of an ioredis client the store uses. */
export interface RateLimitRedisClient {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

// INCR + PEXPIRE on the first hit of a window; returns [count, ttlMs].
const INCR_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return {current, ttl}
`;

type IncrCallback = (err: Error | null, result: { current: number; ttl: number } | null) => void;

/** Observability hook for a Redis error (the request is still limited, per replica). */
export type RateLimitDegradedHook = (err: unknown) => void;

/**
 * A @fastify/rate-limit store backed by the shared Redis counter that FAILS
 * CLOSED to a per-replica window when Redis errors: a Redis outage neither
 * 500s every request (the plugin's RedisStore throws) nor lets traffic
 * through unlimited (skipOnError). Same contract as
 * enforceRateLimitResilient in ./index.ts.
 */
export function resilientRedisStore(
  redis: RateLimitRedisClient,
  nameSpace: string,
  onDegraded?: RateLimitDegradedHook,
): new (params?: unknown) => {
  incr(key: string, cb: IncrCallback, timeWindow: number, max: number): void;
  child(routeOptions: { routeInfo: { method: string; url: string } }): unknown;
} {
  class ResilientRedisStore {
    private readonly prefix: string;
    private readonly local = new Map<string, { count: number; resetAt: number }>();
    private sweptAt = 0;

    constructor(_params?: unknown, prefix: string = nameSpace) {
      this.prefix = prefix;
    }

    private localIncr(key: string, timeWindow: number): { current: number; ttl: number } {
      const now = Date.now();
      if (now - this.sweptAt > timeWindow) {
        for (const [k, e] of this.local) if (e.resetAt <= now) this.local.delete(k);
        this.sweptAt = now;
      }
      let entry = this.local.get(key);
      if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + timeWindow };
        this.local.set(key, entry);
      }
      entry.count += 1;
      return { current: entry.count, ttl: entry.resetAt - now };
    }

    incr(key: string, cb: IncrCallback, timeWindow: number, _max: number): void {
      const fullKey = this.prefix + key;
      redis
        .eval(INCR_LUA, 1, fullKey, timeWindow)
        .then((result) => {
          const [current, ttl] = result as [number, number];
          cb(null, { current: Number(current), ttl: Number(ttl) });
        })
        .catch((err) => {
          onDegraded?.(err);
          cb(null, this.localIncr(fullKey, timeWindow));
        });
    }

    child(routeOptions: { routeInfo: { method: string; url: string } }): ResilientRedisStore {
      return new ResilientRedisStore(undefined, `${this.prefix}${routeOptions.routeInfo.method}${routeOptions.routeInfo.url}-`);
    }
  }
  return ResilientRedisStore;
}

export interface SharedRateLimitOptions {
  max: number;
  timeWindow: string | number;
  /** Bearer verifier used to key authenticated requests by principal. */
  verify: VerifyBearer;
  /** Shared Redis client (createRateLimitRedis); omitted means the in-memory store. */
  redis?: RateLimitRedisClient;
  /** Redis key prefix so services never share counters, e.g. "rl:tutor-svc:". */
  nameSpace: string;
  allowList?: (request: any, key: string) => boolean | Promise<boolean>;
  onDegraded?: RateLimitDegradedHook;
}

/** Options for `app.register(rateLimit, …)`: shared store + verified-principal / IP key. */
export function sharedRateLimitOptions(opts: SharedRateLimitOptions): Record<string, unknown> {
  return {
    max: opts.max,
    timeWindow: opts.timeWindow,
    keyGenerator: (request: RequestLike) => principalOrIpRateLimitKey(request, opts.verify),
    ...(opts.redis ? { store: resilientRedisStore(opts.redis, opts.nameSpace, opts.onDegraded) } : {}),
    ...(opts.allowList ? { allowList: opts.allowList } : {}),
  };
}

/** Close the limiter's Redis connection with the app (quit, else disconnect). */
export function closeRateLimitRedisOnShutdown(
  app: { addHook: (name: "onClose", fn: () => Promise<void>) => unknown },
  redis: IORedis | undefined,
): void {
  if (!redis) return;
  app.addHook("onClose", async () => {
    try {
      await redis.quit();
    } catch {
      redis.disconnect();
    }
  });
}
