/**
 * C10 verifier probes (round 2) — refutation attempts against the claim protocol's treatment of the
 * PRE-C10 idempotency ledger, the operator kill switch, and the JetStream nak path.
 *
 *  1. Before C10, subscribeDurable skipped any event whose (consumer, event) was already in
 *     `event_consumer_offsets` (`alreadyProcessed`). C10 decides only from `event_consumer_claims`
 *     and migration 0063 writes no claim for legacy offsets — so a redelivery of an event processed
 *     BEFORE the migration (JetStream deliver_policy=all on a first real bind, a stream replay, or a
 *     legacy dead letter whose event was in fact processed later) re-runs the domain effect. The
 *     offsets table is still written by the new path, so it is the one ledger that spans both eras.
 *  2. With EVENTS_DURABLE_CONSUMERS=off the handler runs plain (no claim, no offset). Switching the
 *     consumers back on lets reconcileUnclaimedEvents re-drive that already-done work for the whole
 *     reconcile window — a double effect introduced by C10's new sweep.
 *  3. A JetStream delivery whose consumer left retryable work is nak'd with NO delay: during a DB
 *     outage the broker redelivers the same message immediately and forever (hot loop). The nak must
 *     carry a redelivery delay (nats.js `JsMsg.nak(millis)`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import { publish, dispatchLocal, setTransport, _resetSubscribers } from "../events/bus";
import {
  subscribeDurable,
  processDurableEvent,
  replayDeadLetter,
  reconcileUnclaimedEvents,
  getRegisteredConsumer,
  _resetDurableRegistry,
} from "../events/durable";
import { createNatsJetStreamTransport, _resetTransportStatusForTests } from "../events/transport";

const T = "tenant-c10-probe-legacy";

function makeEvent(id: string, overrides: Partial<AivoEvent> = {}): AivoEvent {
  return {
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-legacy",
    source: "test",
    payload: { learnerId: "learner-legacy" },
    occurredAt: new Date("2026-09-12T10:00:00.000Z"),
    ...overrides,
  };
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetDurableRegistry();
  setTransport(null);
  _resetTransportStatusForTests();
  delete process.env.EVENTS_DURABLE_CONSUMERS;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  delete process.env.EVENTS_DURABLE_CONSUMERS;
  _resetSubscribers();
  _resetDurableRegistry();
  setTransport(null);
  _resetTransportStatusForTests();
  vi.restoreAllMocks();
});

describe("C10 probe — the pre-C10 offsets ledger still counts as processed", () => {
  it("a legacy offset row (no claim row) makes a redelivery a no-op: the effect is not re-run", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "legacy-consumer", async () => { runs++; }, { baseDelayMs: 0 });
    const ev = makeEvent("evt-legacy-1");
    // The ledger as the old check-then-handle path left it: offset committed, no claim.
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "legacy-consumer", eventId: ev.id, eventType: ev.type });

    const outcome = await dispatchLocal(db, ev); // e.g. JetStream deliver_policy=all on a first real bind
    expect(outcome.failures).toEqual([]);
    expect(runs).toBe(0);

    const reg = getRegisteredConsumer("legacy-consumer", EVENTS.PROBE_RECORDED)!;
    expect(await processDurableEvent(db, reg, ev)).toEqual({ status: "skipped_processed" });
    expect(runs).toBe(0);
  });

  it("a legacy pending dead letter whose event WAS processed later (offset exists) replays as already_processed, never as a second effect", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "safety-notifier", async () => { runs++; }, { baseDelayMs: 0 });
    const [logged] = await db
      .insert(s.eventLog)
      .values({ tenantId: T, type: EVENTS.SAFETY_CRISIS_DETECTED, source: "guardrails", subjectId: "learner-x", payload: { reviewId: "r1" } })
      .returning();
    // Pre-C10 history: the consumer dead-lettered on first delivery, then a redelivery succeeded
    // (old code wrote the offset) but the pending dead letter was never resolved.
    const [dl] = await db
      .insert(s.eventDeadLetters)
      .values({ tenantId: T, consumerId: "safety-notifier", eventId: logged.id, eventType: EVENTS.SAFETY_CRISIS_DETECTED, payload: { reviewId: "r1" }, error: "old", attempts: 3, status: "pending" })
      .returning();
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "safety-notifier", eventId: logged.id, eventType: EVENTS.SAFETY_CRISIS_DETECTED });

    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: dl.id, consumerId: "safety-notifier" });
    expect(result).toMatchObject({ ok: true, outcome: "already_processed", subjectId: "learner-x" });
    expect(runs).toBe(0);
    const [row] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, dl.id));
    expect(row.status).toBe("resolved");
    expect(row.resolution).toBe("already_processed");
  });
});

describe("C10 probe — re-enabling the durable-consumer kill switch", () => {
  it("does not let the spine reconcile re-drive work that already ran in plain mode", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "switchable", async () => { runs++; }, { baseDelayMs: 0 });

    process.env.EVENTS_DURABLE_CONSUMERS = "off"; // incident escape hatch: plain single-shot handler
    const ev = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-p3", payload: {} });
    expect(runs).toBe(1);
    expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, ev.id))).toHaveLength(0);

    delete process.env.EVENTS_DURABLE_CONSUMERS; // switched back on; the next recovery cycle runs the sweep
    const swept = await reconcileUnclaimedEvents(db, { windowMs: 3_600_000, graceMs: 0, now: new Date(Date.now() + 1_000) });
    expect(swept.processed).toBe(0);
    expect(runs).toBe(1); // the plain-mode effect must not be repeated
  });
});

/* ------------------------------------------------------------------------------------------ *
 * Minimal fake `nats` module for the JetStream nak path (records the nak arguments).
 * ------------------------------------------------------------------------------------------ */
function minimalFakeNats() {
  type Msg = { data: Uint8Array; ack(): void; nak(...args: unknown[]): void };
  const jsSubs = new Map<string, Array<(m: Msg) => void>>();
  const naks: unknown[][] = [];
  const acks: number[] = [];
  function asyncIterOf<Item>(register: (cb: (m: Item) => void) => void): AsyncIterable<Item> {
    const queue: Item[] = [];
    let wake: (() => void) | null = null;
    register((m) => {
      queue.push(m);
      wake?.();
    });
    return {
      [Symbol.asyncIterator]() {
        return {
          async next(): Promise<IteratorResult<Item>> {
            while (queue.length === 0) await new Promise<void>((r) => (wake = r));
            return { value: queue.shift() as Item, done: false };
          },
        };
      },
    };
  }
  const nc = {
    async drain() {},
    async jetstreamManager() {
      return {
        streams: { async add(spec: unknown) { return spec; }, async update(_n: string, spec: unknown) { return spec; } },
        consumers: { async add(_s: string, cfg: unknown) { return cfg; } },
      };
    },
    jetstream() {
      return {
        async publish(subject: string, data: Uint8Array) {
          for (const h of jsSubs.get(subject) ?? []) {
            h({ data, ack: () => acks.push(1), nak: (...args: unknown[]) => naks.push(args) });
          }
          return { seq: 1 };
        },
        async subscribe(subject: string) {
          return asyncIterOf<Msg>((cb) => {
            const list = jsSubs.get(subject) ?? [];
            list.push(cb);
            jsSubs.set(subject, list);
          });
        },
      };
    },
  };
  return {
    module: {
      connect: async () => nc,
      consumerOpts: () => ({ durable() {}, ackExplicit() {}, manualAck() {}, deliverTo() {}, bind() {} }),
      createInbox: () => "_INBOX.fake",
    },
    naks,
    acks,
  };
}

describe("C10 probe — JetStream redelivery of retryable work is not a hot loop", () => {
  it("a delivery whose handler rejects is nak'd WITH a redelivery delay", async () => {
    const fake = minimalFakeNats();
    const t = await createNatsJetStreamTransport("nats://fake", undefined, async () => fake.module);
    await t.subscribe("aivo.events.probe.recorded", async () => {
      throw new Error("claim_persist_failed: database unreachable");
    });
    await t.publish("aivo.events.probe.recorded", new TextEncoder().encode("{}"));
    await vi.waitFor(() => expect(fake.naks).toHaveLength(1));
    expect(fake.acks).toHaveLength(0);
    const [delayMs] = fake.naks[0];
    expect(typeof delayMs).toBe("number");
    expect(delayMs as number).toBeGreaterThan(0);
  });
});
