# [B16] Durable delivery for "jetstream:" outbox audiences

## Gaps closed
- G-032 Outbox rows for `jetstream:` audiences are published to core NATS (at-most-once, single replica) and marked delivered (P1)

## Prerequisites
None. Human input D-02 (whether a JetStream-capable NATS can be deployed before Tuesday). Default path below does not need it.

## Context
The applied NATS manifest `infra/k8s/base/nats/nats.yaml:11-14,30` is core NATS only, no JetStream, no persistence, one replica. learning-svc's transactional outbox drains rows with audience `jetstream:<subject>` via `bus.publish()` and returns `{ ok: true }` (`services/learning-svc/src/services/mastery-signal-emitter.ts:219-241`), so the outbox marks them delivered even if no subscriber received them. These include mandatory `lesson.source_served` provenance events (ADR 0014 Decision 6). HTTP-audience outbox legs are durable (idempotency keys, retry, dead letter; consumers idempotent, e.g. `services/mastery-svc/src/mastery_svc/services/mastery_store.py:55-59`). Terraform's NATS module declares a JetStream storage block, but that is not the applied manifest. Separately, `services/recommendation-svc/src/services/monitor-agent.ts:372` builds an idempotency key with `Date.now()`, defeating dedupe.

## Files to read first
1. `services/learning-svc/src/services/mastery-signal-emitter.ts`
2. `services/learning-svc/src/services/` outbox drain (grep `audience`)
3. `packages/events/src/envelope.ts:103-108` (`subjectFor`)
4. `infra/k8s/base/nats/nats.yaml`, `infra/terraform/modules/nats*`
5. Consumers of `lesson.source_served` and other `jetstream:` subjects (`grep -rn "source_served\|jetstream:" services packages`)
6. `docs/adr/0014*`
7. `services/recommendation-svc/src/services/monitor-agent.ts`

## Required changes
1. Inventory every `jetstream:` audience and its consumers; list them in the report.
2. Default path (no JetStream): for each mandatory subject, add or reuse an HTTP audience on the consuming service (an internal `POST /api/<svc>/internal/events` endpoint with service token and `(consumer, event_id)` idempotent claim, following iep-svc's `src/workers/consumers.ts` pattern). Change the outbox rows to the HTTP audience. Keep a best-effort core-NATS publish for realtime fan-out only, never as the durable leg.
3. If D-02 approves JetStream before launch instead: provision a stream per subject family, publish with `Nats-Msg-Id = idempotencyKey`, mark delivered only on publish ack, and add a durable consumer per subscriber. Do not do both.
4. The outbox must never mark a `jetstream:` row delivered from a core-NATS publish. Add a guard that fails the drain (row stays pending, error logged) if the transport is core NATS and the audience is durable.
5. recommendation-svc: derive the idempotency key from `(learnerId, monitor run id or window start)`, not `Date.now()`.

## Constraints
- Do not change event envelope shapes.
- Consumers stay idempotent on `event_id`.
- Migrations (if a consumer claims table is needed) additive and reversible.
- No new dependencies.

## Tests to write
- `services/learning-svc/tests/outbox-durable-audience.test.ts`: consumer endpoint down → row stays pending and retries; delivered exactly once after recovery; core-NATS-only transport refuses to mark durable rows delivered.
- Consumer-side idempotency test for each new internal endpoint (replay same `event_id` → one effect).
- `services/recommendation-svc` test that a retried run produces the same idempotency key.
- Extend `e2e/tests/realinfra/event-chain.spec.ts` with a subscriber-restart case if feasible.

## Verification commands
```
pnpm --filter @aivo/learning-svc test
pnpm --filter @aivo/recommendation-svc test
pnpm --filter <each consumer service> test
cd e2e && npx playwright test -c playwright.infra.config.ts
pnpm e2e:golden-journey
```

## Definition of done
- All verification commands pass; restarting a consumer during a lesson does not lose `lesson.source_served`.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B16`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Include the subject/consumer inventory.
