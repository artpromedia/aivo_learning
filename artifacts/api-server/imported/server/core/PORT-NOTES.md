# Core platform primitives — port notes (P5)

Distributed **cache** and **rate limiter**, ported from the legacy Redis-backed layers. The cache
keeps a zero-infra in-process default and upgrades to a shared backend when `REDIS_URL` is set; the
rate limiter REQUIRES `REDIS_URL` in production (fail closed) and is in-process outside production
only.

## cache.ts (new)
- `MemoryCache` — in-process TTL + LRU store (default); optional `RedisCache` (env `REDIS_URL`).
- `cached(key, ttlMs, loader)` — memoizes a computation, counts hits/misses (`getCacheStats()`,
  surfaced on `/api/health`). Loader runs on miss; corrupt entries recompute.
- `cacheDel(key)` — invalidation hook for mutations.
- Wired into `services/brain/admin.ts`: `getMasterBrain` caches the computed stats per tenant
  (audit still runs every call); `decideImprovement` calls `cacheDel(brainMasterKey(tenant))` since
  it mutates `brain_states`.
- **Test safety**: under vitest `cached()` bypasses the store unless a test injects one
  (`_setCacheStore`), so a tenant-keyed entry can't bleed between tests (each builds a fresh DB on
  the same demo tenant id).

## ratelimit.ts (distributed, fail-closed)
- Keeps the in-process `hitRateLimit`/`peekRateLimit`/`clearRateLimit`/`_resetRateLimits`
  primitives (used directly by tests and as the non-production store).
- Pluggable `RateLimitStore`: `RedisRateLimitStore` (INCR + PEXPIRE fixed window, PTTL for the
  reset horizon) whenever `REDIS_URL` is set — one window shared by every replica, surviving
  restarts. `checkRateLimit()` / `peekSharedRateLimit()` / `clearSharedRateLimit()` are the async
  entrypoints request paths use.
- **Production fails closed**: `NODE_ENV=production` without `REDIS_URL` throws a config error at
  first use (no silent in-process fallback); a Redis outage at check time DENIES the request
  (`ok:false` with `retryAfterSeconds`) and logs the outage. Non-production falls back to the
  in-process window for dev/test ergonomics.
- Typed policies: `rateLimitKey({ scope: "user"|"tenant"|"ip", id, bucket })` builds namespaced
  keys; `checkRateLimitPolicy([...])` evaluates several policies (per-user + per-tenant + per-IP)
  and returns the most restrictive result. Every result carries `retryAfterSeconds`
  (`ceil((resetAt - now)/1000)`), which all 429 responses mirror into a `Retry-After` header.

## Constraints honoured
- `ioredis` (a direct dependency of `@aivo/web`) is loaded via a non-literal dynamic import so the
  bundler only pulls it in when `REDIS_URL` is set. The CACHE still falls back to in-process on
  client-init failure; the RATE LIMITER deliberately does not in production (see above).

## Configuration
```
REDIS_URL=redis://redis.aivo-system.svc.cluster.local:6379   # REQUIRED in production
```
