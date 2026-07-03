# Tutor usage metering

Server-authoritative weekly metering of tutor/instruction time, enforcing the Free plan's pooled **60 minutes per week**. No client-supplied duration is ever trusted; the frontend cannot bypass the meter because every entry point gates and meters server-side.

## Where it lives

- **Pure math**: `packages/billing-entitlements/src/usage.ts` — week keys, allowance, remaining/reservable arithmetic, 15/5-minute warning thresholds, timezone validation.
- **Runtime (ledger + authorization)**: `packages/entitlement-runtime` — the ONE implementation used by learning-svc, tutor-svc, and billing-svc.
- **Tables** (`packages/db`, migration 0133): `learner_weekly_usage` (the pool: committed + reserved seconds, unique per learner × week × pooling key), `learning_usage_sessions` (one row per metered session, linked to its lesson/tutor session via `lesson_session_id`), `learning_usage_events` (append-only reserve/heartbeat/commit/expire, idempotency-keyed), `usage_reservations` (TTL holds).

## Lifecycle

1. **Authorize + reserve** — at session start (`authorizeSession` / `authorizeTutorSession`), the learner's effective plan and current week snapshot feed `resolveLearnerTutorAccess`. If allowed and usage-limited, a reservation opens **transactionally under `SELECT … FOR UPDATE`** on the pool row: concurrent devices cannot collectively exceed the pool. Default reservation: 15 minutes, capped by what remains.
2. **Heartbeat** — activity moves reserved → committed. Sources: stage **beat captures** (learning-svc computes the elapsed time server-side between beats), tutor **message/agent turns** (tutor-svc), or the explicit `POST /api/learning/usage/heartbeat`. Each beat is clamped to **300 seconds** (anti-abuse), deduplicated by idempotency key, and **rejected if the session belongs to a different learner** than the caller was authorized for.
3. **Mid-session cutoff** — when a beat crosses the weekly limit, the usage session is **closed server-side** and the beat response carries `exhausted: true`; overrun is bounded by one heartbeat interval. Warning levels (`fifteen_minutes`, `five_minutes`) ride on every beat response for gentle learner-facing countdowns.
4. **Complete** — session completion commits any un-heartbeated tail, **capped by the session's own reservation** (a client claiming 2 hours cannot inflate the ledger), and releases the unused hold.
5. **Sweep** — a 60-second sweeper in learning-svc (`sweepExpiredUsage`) expires reservations past their 2-hour TTL and abandons stale sessions, releasing their holds. A closed laptop cannot pin pool time for the rest of the week.

## What is metered

Lesson sessions (learning-svc), tutor chat sessions, agent lesson sessions, and homework tutor sessions (tutor-svc) all reserve/heartbeat/complete for usage-limited learners. Unlimited plans (Pro/Premium/Enterprise) skip the ledger entirely — they are gated for entitlement but not metered, so paid plans can never accidentally inherit Free limits.

## Weeks, timezones, reset

The pool is keyed by `usage_week` — the ISO date of the week's **Monday**, computed in the metering timezone. Policy: **UTC** unless a valid IANA timezone is supplied; invalid values degrade to UTC (never a 500, never a divergent key). Reset needs no job: a new week key is a fresh pool. `resetsAt` (next Monday 00:00 UTC) is returned on every metered decision.

## Parent notification

billing-svc's `billing.quota-reached-scan` safe-cron (15-minute period) scans the current week for Free pools at/over the limit and enqueues `parent.quota_reached` — idempotent per learner + week (the outbox unique key and comms' email dedupe both collapse repeats; the week key rolls the latch each Monday).

## Reading the meter

`GET /api/billing/learners/:learnerId/usage` (billing-svc) returns `usedSeconds`, `remainingSeconds`, `weeklyLimitSeconds`, `resetsAt` from the same ledger — the parent dashboard, learner chip, and upgrade page all read this, never a client-side count.

## Tests

`services/learning-svc/tests/usage-ledger.test.ts` (reservation caps, clamp, ownership, exhaustion + cutoff, tail capping, weekly reset, sweeper), `services/tutor-svc/tests/free-plan-gate.test.ts` (gate + metering at tutor session start), and the live-HTTP QA in `docs/parent-subscription-qa-checklist.md`.
