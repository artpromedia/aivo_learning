/**
 * C10 verifier probes (round 1) — two refutation attempts against the replay helper and the outbox
 * drain that the implementer's suites do not cover:
 *
 *  1. A dead letter whose consumer effect has ALREADY committed (the claim is `processed` and the
 *     offset exists — a redelivery or a recovery sweep got there first while the pending DLQ row
 *     was left behind). A replay must not re-run the handler, must report the honest outcome
 *     `already_processed`, and must resolve the row with that resolution.
 *  2. The outbox drain is ordered oldest-first with a batch limit and has no per-row backoff or
 *     attempt cap: a row the broker permanently rejects is re-attempted on every cycle and, once
 *     such rows fill the batch, every newer committed event stays `pending` forever (head-of-line
 *     starvation). Demonstrated with `limit: 1`, which is the same mechanism as 200 poison rows
 *     under the default limit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import { publish, dispatchLocal, drainEventOutbox, bridgeFromTransport, setTransport, _resetSubscribers } from "../events/bus";
import { subscribeDurable, replayDeadLetter, listDeadLetters, _resetDurableRegistry } from "../events/durable";
import {
  createInMemoryTransport,
  markTransportBound,
  subjectFor,
  _resetTransportStatusForTests,
  _setTransportStatusForTests,
} from "../events/transport";

const T = "tenant-c10-probe-2";

function makeEvent(id: string, overrides: Partial<AivoEvent> = {}): AivoEvent {
  return {
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-p2",
    source: "test",
    payload: { learnerId: "learner-p2" },
    occurredAt: new Date("2026-09-11T10:00:00.000Z"),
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
  process.env.NATS_URL = "nats://fake:4222";
  process.env.NATS_JETSTREAM = "on";
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  delete process.env.NATS_URL;
  delete process.env.NATS_JETSTREAM;
  _resetSubscribers();
  _resetDurableRegistry();
  setTransport(null);
  _resetTransportStatusForTests();
  vi.restoreAllMocks();
});

describe("C10 probe — replay of a dead letter whose effect already committed elsewhere", () => {
  it("does not re-run the handler, reports already_processed and resolves the row with that resolution", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-probe-stale", async () => {
      runs++;
      throw new Error("first delivery fails");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    const ev = makeEvent("evt-stale-dlq");
    await dispatchLocal(db, ev);
    expect(runs).toBe(1);
    const [dl] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    expect(dl.eventId).toBe(ev.id);

    // Meanwhile the effect committed through another path (a recovery sweep / replay on another
    // instance): claim `processed` + offset row exist, the pending dead letter is stale.
    await db.update(s.eventConsumerClaims).set({ status: "processed" }).where(eq(s.eventConsumerClaims.eventId, ev.id));
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "c10-probe-stale", eventId: ev.id, eventType: ev.type });

    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: dl.id, consumerId: "c10-probe-stale" });
    expect(result).toMatchObject({ ok: true, outcome: "already_processed", subjectId: "learner-p2", eventId: ev.id });
    expect(runs).toBe(1); // never re-run
    const [row] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, dl.id));
    expect(row.status).toBe("resolved");
    expect(row.resolution).toBe("already_processed");
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, ev.id))).toHaveLength(1);
  });
});

describe("C10 probe — outbox drain head-of-line starvation on a permanently rejected row", () => {
  it("a newer committed event is never published while an older poison row fills the batch", async () => {
    const poisonSubject = subjectFor(EVENTS.XP_EARNED);
    const t = createInMemoryTransport({
      contract: "jetstream",
      // The broker permanently rejects one subject (e.g. payload over max_payload, subject not in
      // the stream after a config change); everything else is accepted.
      failPublish: () => null,
    });
    const realPublish = t.publish.bind(t);
    t.publish = async (subject, data) => {
      if (subject === poisonSubject) throw new Error("maximum payload exceeded");
      return realPublish(subject, data);
    };
    setTransport(t);
    _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_binding", connected: true });
    const bind = await bridgeFromTransport(db, t);
    expect(markTransportBound(bind.bound, bind.expected).state).toBe("durable_active");

    // Oldest: the poison row. Newer: an ordinary event that the broker would accept.
    const poison = await publish(db, { type: EVENTS.XP_EARNED, tenantId: T, subjectId: "l", payload: { big: true } });
    const fine = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "l", payload: {} });
    // Make the ordinary event look like it was written later, and make the broker miss it at publish time too.
    await db.update(s.eventLog).set({ transportStatus: "pending", occurredAt: new Date("2026-09-11T10:00:01.000Z") }).where(eq(s.eventLog.id, fine.id));
    await db.update(s.eventLog).set({ occurredAt: new Date("2026-09-11T10:00:00.000Z") }).where(eq(s.eventLog.id, poison.id));
    const framesBefore = t.published.length;

    // Three recovery cycles, batch of one (== 200 poison rows under the default limit). Whatever
    // the drain does with the poison row (skip after N attempts, back off, order by attempts), it
    // must not stop the newer row from being published.
    for (let i = 0; i < 3; i++) await drainEventOutbox(db, { limit: 1 });
    const [fineRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, fine.id));
    const [poisonRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, poison.id));
    expect(poisonRow.transportStatus).toBe("pending"); // never falsely marked published
    expect(poisonRow.publishAttempts).toBeGreaterThanOrEqual(2); // the initial publish + at least one drain retry
    expect(poisonRow.lastPublishError).toMatch(/maximum payload exceeded/);
    // The drain must make progress past a row that keeps failing: the newer row gets published.
    expect(fineRow.transportStatus).toBe("published");
    expect(t.published.length).toBe(framesBefore + 1);
  });
});
