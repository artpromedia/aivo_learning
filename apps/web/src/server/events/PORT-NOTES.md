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
