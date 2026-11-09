# Platform scale & integrity (P4–P6)

Three backend layers ported from the legacy platform that make AIVO scale horizontally and harden the
audit trail — each with a **zero-infra default** so the green-gate CI (`pnpm install --frozen-lockfile`
· typecheck · lint · test · build) keeps passing with no new dependencies and no lockfile change.

| Prompt | Layer | Default | Upgrade |
|---|---|---|---|
| **P4** | Distributed event bus | in-process bus → `event_log` | `NATS_URL` → cross-instance fan-out |
| **P5** | Cache + rate limiter | in-process TTL/LRU + fixed window | `REDIS_URL` → shared backend |
| **P6** | Audit WORM | app hash-chain | DB trigger rejects UPDATE/DELETE |

## P4 — distributed event transport (`events/`)
The in-process bus stays the source of truth: every event is persisted to `event_log`, then dispatched
to local subscribers. With `NATS_URL` set, `publish()` also mirrors each event to NATS
(`aivo.events.<type>`) and `bridgeFromTransport()` lets an instance react to events from *other*
instances — de-duped by id, no loop, no re-persist. Transport failures are best-effort (logged, never
break the write). See `apps/web/src/server/events/PORT-NOTES.md`.

## P5 — cache + rate limiter (`core/`)
- **Cache** (`core/cache.ts`): `cached(key, ttlMs, loader)` with hit/miss stats on `/api/health`.
  Wired into `getMasterBrain` (per-tenant; audit still runs every call) and invalidated by
  `decideImprovement`. In-process LRU default; `REDIS_URL` shares it across instances.
- **Rate limiter** (`core/ratelimit.ts`): the route guard now calls async `checkRateLimit()`;
  in-process fixed window by default, Redis `INCR`+`PEXPIRE` when `REDIS_URL` is set.

Both fall back to in-process if the Redis client can't initialise — a cache/Redis blip never takes the
app down. See `apps/web/src/server/core/PORT-NOTES.md`.

## P6 — audit WORM (`db/migrations/0008_audit_worm.sql`)
Defense in depth beneath the application hash-chain. A `BEFORE UPDATE OR DELETE` trigger on
`audit_events` raises an exception, so the **database itself** refuses to rewrite history — only
append (INSERT) is allowed. Verified in PGlite (dev/CI) and Postgres (prod).

Two independent layers, each tested:
1. **DB WORM** — `audit-worm.test.ts` proves UPDATE/DELETE are rejected, INSERT works.
2. **Hash chain** — if a superuser bypasses the trigger (`DISABLE TRIGGER`), `verifyAuditChain`
   still detects the tampering (the tamper tests disable the trigger to model exactly that).

## Why no new dependencies
The optional clients (`nats`, `ioredis`) are loaded via a non-literal dynamic import that is invisible
to the TypeScript checker and the Next/webpack bundler, and only runs when the corresponding env var is
set. To turn a layer on in a deploy, install its client and set the env var:

```
pnpm --filter @aivo/web add nats     && NATS_URL=nats://nats.aivo-system.svc.cluster.local:4222
pnpm --filter @aivo/web add ioredis  && REDIS_URL=redis://redis.aivo-system.svc.cluster.local:6379
```

The audit WORM (P6) needs nothing installed — it ships in the migration and is active everywhere.
