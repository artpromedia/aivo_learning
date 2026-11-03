# Event transport (P4) — port notes

Adds an **optional distributed transport** on top of the existing in-process event bus, ported from
the legacy NATS-based event spine. The in-process bus stays authoritative; this is additive.

## What changed
- `transport.ts` (new) — `EventTransport` interface, a **NATS** driver, an **in-memory** driver
  (tests/dev), the subject scheme (`aivo.events.<type>`) and the JSON codec.
- `bus.ts` — `publish()` now mirrors each event to the active transport (best-effort, never breaks
  the write), local dispatch extracted to `dispatchLocal()`, plus `bridgeFromTransport()` for the
  consumer side (dispatch incoming events to local subscribers, de-duped by id, no loop/no
  re-persist) and `setTransport()`/`getActiveTransport()`.
- `bootstrap.ts` — `bootstrapTransport(db)` wires it on boot; `client.ts` calls it after subscribers.

## Design constraints honoured
- **Durable spine unchanged**: every event is still persisted to `event_log` first; transport is a
  live fan-out, not the system of record.
- **Zero new dependencies / green CI**: the `nats` client is loaded via a non-literal dynamic import
  invisible to the typechecker and the Next/webpack bundler, invoked only when `NATS_URL` is set.
- **Safe default**: no `NATS_URL` ⇒ null transport ⇒ behaviour identical to before (verified by the
  existing event-driven suites + `events-transport.test.ts`).

## To enable in a deploy
```
pnpm --filter @aivo/web add nats
NATS_URL=nats://nats.aivo-system.svc.cluster.local:4222
```
Each instance publishes to and bridges from NATS; downstream consumers subscribe to
`aivo.events.>`.

## C10 — durable event + dead-letter recovery (audit repair)

- **Contract vs connection** (`transport.ts`): `requiredTransportContract()` is what the deployment
  declared (`NATS_URL` → `core_nats`; `NATS_JETSTREAM=on` → `jetstream`, an EXPLICIT requirement);
  `getTransportStatus().active` is what connected. `durable_active` is set only by
  `markTransportBound()` after every subscription bound on the required contract. A Core-NATS
  fallback under a JetStream requirement is `durable_degraded` (fan-out still runs best-effort) and
  `/api/ready` answers 503 (`event_transport_required_mode_not_active`). Later disconnect /
  reconnect / close is tracked through `EventTransport.watch` (`durable_disconnected` ↔ active).
  Stream/consumer setup errors reject instead of being swallowed (name-in-use is converged).
- **Committed outbox** (`bus.ts`): `event_log.transport_status` is `local | pending | published`.
  `publish()` inserts `pending` when a durable contract is required, mirrors, and marks
  `published` only when the REQUIRED contract acknowledged. A broker outage or a restart between
  the DB commit and the publish leaves the row pending; `drainEventOutbox()` re-publishes it once
  the contract is active (bootstrap after bind, then the periodic recovery cycle). At-least-once on
  the wire; consumers dedupe by event id.
- **Atomic recoverable claims** (`durable.ts`, table `event_consumer_claims`): one conditional
  upsert per (consumer, event) decides the worker; the handler runs on a TRANSACTION and commits
  with the offset row and the claim's `processed` transition. Lost leases are recovered from the
  stored envelope (`recoverRetryableClaims`). `dispatchLocal()` returns a `DispatchOutcome`; a
  durable consumer whose work is retained nowhere terminal throws `ConsumerRetryableFailure`, the
  bridge rejects the delivery and JetStream naks for redelivery.
- **Complete immutable envelope**: dead letters carry `subject_id`, `source`, `occurred_at` and the
  full `envelope`; `replayDeadLetter({ tenantId, deadLetterId, consumerId })` replays ONE intended
  consumer with an explicit `ReplayResult`, resolves the row in the same transaction as the effect,
  and refuses (`envelope_missing`) rather than fabricating an empty subject. Operator caller:
  `POST /api/admin/events/dead-letters/[id]/replay` (`consumerId` required; tenant-scoped; audited).
- Env: `EVENTS_RECOVERY_INTERVAL_MS` (default 30s), `EVENTS_RECOVERY_CYCLE=off`,
  `EVENTS_TRANSPORT_RECONNECT_MS`; `EVENTS_DURABLE_CONSUMERS=off` remains the incident escape hatch.
- **Fix round 1 — chained events and the committed-outbox invariant** (`bus.ts`, `durable.ts`):
  `publish()` on a drizzle TRANSACTION (`isTransactionDb`) inserts the row but never mirrors it while
  the transaction is open. `processDurableEvent` runs the effect transaction inside
  `runWithDeferredOutbox`; the events a handler chained are mirrored (`mirrorCommittedEvents`) only
  after that transaction committed, a rolled-back attempt discards them (its rows are gone), and a
  nested durable consumer (a savepoint of the outer transaction) folds its events into the parent so
  nothing is sent before the OUTERMOST commit. A transaction publish outside any durable scope stays
  `pending` for the drain. Local dispatch still runs on the same handle (chained effects commit or
  roll back with the publishing effect).
- **Fix round 1 — reconnect settles**: bootstrap's watch listener ignores events from a transport
  that is no longer the active one, so a replaced Core-NATS fallback's late `closed` cannot degrade a
  freshly bound JetStream transport (readiness no longer flaps and the transport is not replaced
  every tick). `replayDeadLetter` refuses `tenant_mismatch` when the stored envelope names a tenant
  other than the dead letter's. `reconcileUnclaimedEvents` (third step of the recovery cycle, env
  `EVENTS_RECONCILE_WINDOW_MS`, default 1h, 5s grace) re-drives committed `event_log` rows that have
  no claim, offset or dead letter for a registered consumer — the durable trace for a
  `claim_persist_failed` delivery in in-process / Core-NATS mode.
- **Fix round 2 — readiness before any attempt, eager boot** (`transport.ts`, `events/eager-boot.ts`,
  `src/instrumentation.ts`, `/api/ready`): `TransportStatus.attempted` is false until
  `createTransportFromEnv` ran in this process; `transportReadiness()` then judges the mode the
  ENVIRONMENT declares (JetStream → problem/503 "not initialised", Core NATS → warning) instead of
  the boot-default status, so a fresh pod is never promoted before its declared transport was
  attempted. The bind is attempted without user traffic: the Next instrumentation hook starts
  `startEagerTransportBoot()` (Node runtime only, never during `next build`; retried on
  `EVENTS_BOOT_RETRY_MS`, default 5 s), and `/api/ready` starts/joins the same idempotent boot with a
  bounded wait (`READY_TRANSPORT_BOOT_WAIT_MS`, default 750 ms) so the first probe after the bind is a
  200. Disabled under NODE_ENV=test like the bootstrap timers (tests inject `loadDb`).
- **Fix round 2 — outbox poison rows** (`bus.ts`): the drain scans `(publish_attempts, occurred_at,
  id)` so a row the broker keeps rejecting sinks behind newer rows; rows at/over
  `EVENTS_OUTBOX_MAX_ATTEMPTS` (default 50) are left out of the normal scan, reported as `stuck` and
  logged with their last error, and re-attempted only with `retryStuck` — the recovery cycle passes it
  every `EVENTS_OUTBOX_STUCK_RETRY_EVERY` cycles (default 20). Nothing is ever marked published
  without the broker's ack.
- **Fix round 2 — one reconnect at a time** (`bootstrap.ts`, `transport.ts`): the reconnect timer
  skips a tick while a connect attempt is in flight (the 10 s floor is shorter than the client's 20 s
  connect timeout), and `createTransportFromEnv` keeps a still-connected previous transport's
  `active`/`connected` facts until the new attempt's result is known (a total failure records the
  error on the live fallback instead of reporting "nothing connected").
- **Fix round 3 — the pre-C10 offsets ledger counts as processed** (`durable.ts`, migration
  `0065_c10_legacy_offset_claims`): `acquireClaim` reads `event_consumer_offsets` FIRST — an offset
  is written only inside a committed effect transaction (this build) or by the legacy
  check-then-handle path, so its presence always means the effect happened, with or without a claim
  row — and synthesises/converges a `processed` claim (attempts 0, empty token) for it. Inside the
  effect transaction the offset is inserted, never tolerated: an existing row (a legacy worker on an
  older build committing during a rolling deploy) rolls the effect back (`skipped_processed`), proven
  on real Postgres with two connections. Migration 0065 backfills a `processed` claim for every
  existing offset (envelope from the tenant's `event_log` row where present); its down file deletes
  exactly that shape. Plain mode (`EVENTS_DURABLE_CONSUMERS=off`) records the offset best-effort so
  flipping the switch back on never lets `reconcileUnclaimedEvents` repeat plain-mode work.
- **Fix round 3 — nak with a delay** (`transport.ts`): a rejecting JetStream delivery is nak'd with
  `jetStreamNakDelayMs(redeliveryCount)` — `EVENTS_JS_NAK_BASE_MS` (5 s) doubling per redelivery up
  to `EVENTS_JS_NAK_MAX_MS` (30 s) — so a DB outage is no longer a network-speed redelivery loop.
  No `max_deliver` is set (work is never dropped; the claim/reconcile sweeps keep it retryable).
- **Fix round 3 — readiness carries a stable code, not broker text** (`transport.ts`, `/api/ready`):
  `TransportStatus.errorCode` (`not_initialised | connect_failed | jetstream_unavailable |
  bind_failed | disconnected | connection_error | lame_duck`) is paired with every `lastError`;
  the readiness problem string says `reason=<code>` and the unauthenticated response exposes
  `eventTransportStatus.errorCode` only. The free-text `lastError` is logged server-side.

## Backend-service frames on the spine — the P8 safety bridge

A backend service that screens learner text itself (learning-svc's P8 whole-learner free-text
route, `services/learning-svc/src/services/whole-learner-safety.ts`) has no HTTP path to the web
safety owner (`services/safety/notify.ts`, `service-safety-route.ts`). It reaches it over the
spine instead, with **no new escalation system**:

- **Subject** — `subjectFor(EVENTS.SAFETY_CRISIS_DETECTED)` = `aivo.events.safety.crisis.detected`,
  from the ONE subject rule in `@aivo/events` (GL-X-2). It is the subject `bridgeFromTransport()`
  already binds a durable JetStream consumer on (`aivo-web_aivo_events_safety_crisis_detected`,
  `filter_subject` exact), captured by the `AIVO_EVENTS` stream (`aivo.events.>`).
- **Frame** — the producer publishes THIS transport's envelope (`decodeEvent` / `durable.ts
  fromEnvelope`): `id`, `type`, `tenantId`, `subjectId` (= learnerId), `source` (= the service),
  `payload`, `occurredAt`, plus its own fields. `id` is the producer's outbox ROW id — stable across
  every redelivery of that row — so the durable claim on (consumer, event id) makes the effect happen
  once, exactly as for a web-published event. The event has no `event_log` row: recovery of a lost
  lease runs from the stored claim envelope; `reconcileUnclaimedEvents` (spine-driven) does not see
  it, and a `claim_persist_failed` delivery relies on the broker's nak/redelivery (JetStream mode).
- **Payload** — the canonical `SafetyCrisisDetectedPayload` (`learnerId`, `reason`, `kind`) plus
  ids, flagged PATHS and the policy version. Never the learner's words, and no `reviewId`.
- **Consumer** — the notifier recognises a frame from a known service source with no review
  (`isServiceSafetyEvent`) and, inside its claim transaction, opens the crisis case through the
  shared helper the chat route uses (`services/safety/crisis-review.ts`: guardrail event + open
  review + GUARDRAIL_TRIGGERED), enqueues one intent per CURRENT responsible adult keyed on that
  review, then writes the honest `crisis_escalation` audit line and the safety counters
  (`recordServiceSafetyEvent` / `recordServiceSafetyEscalation`). The bridged event is neither
  re-persisted nor re-published, so there is exactly one notifier pass and no loop. Only
  allow-listed payload fields are ever copied into a web row.
- **Deployment** — the producer publishes with its own `NATS_URL`; the web's `AIVO_EVENTS` stream
  must exist on that broker (the web ensures it on connect) and the producer's credentials must be
  allowed to publish on `aivo.events.safety.crisis.detected`. A missing stream/ack keeps the
  producer's outbox row retryable (learning-svc requires a PubAck). The learning stream
  (`services/learning-svc/scripts/provision-durable-events.ts`) must NOT capture that subject.
- Tests: `services/safety/__tests__/service-safety-bridge.test.ts` (this side — consumes the
  producer's exact frame through the in-memory transport + bridge + notifier on PGlite) and
  `services/learning-svc/tests/whole-learner-free-text-safety.test.ts` (producer side — the outbox
  row and the drain's frame on the spine subject).
