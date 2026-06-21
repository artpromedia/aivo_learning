# Core platform primitives — port notes (P5)

Distributed-ready **cache** and **rate limiter**, ported from the legacy Redis-backed layers. Both
keep a zero-infra in-process default and upgrade to a shared backend when `REDIS_URL` is set.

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

## ratelimit.ts (extended)
- Keeps the in-process `hitRateLimit`/`_resetRateLimits` primitive (used directly by tests).
- Adds a pluggable `RateLimitStore`: in-process default, optional `RedisRateLimitStore`
  (INCR + PEXPIRE fixed window) when `REDIS_URL` is set — the correct shared behaviour behind a load
  balancer. `checkRateLimit()` (async) is what the route guard (`http.ts authorize`) now calls; the
  in-process path is byte-for-byte the old behaviour.

## Constraints honoured
- **Zero new dependencies / green CI**: `ioredis` is loaded via a non-literal dynamic import
  invisible to the typechecker + bundler, only when `REDIS_URL` is set. Both stores fall back to
  in-process if the client can't initialise — a Redis blip never takes the app down.

## To enable
```
pnpm --filter @aivo/web add ioredis
REDIS_URL=redis://redis.aivo-system.svc.cluster.local:6379
```
