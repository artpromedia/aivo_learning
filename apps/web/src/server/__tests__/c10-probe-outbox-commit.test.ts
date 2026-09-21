/**
 * C10 verifier probes — the committed-outbox invariant ("only committed events reach the broker")
 * and replay tenant scoping. Written to refute the C10 implementation the way the auditor would;
 * they are the acceptance tests for the fix round.
 *
 *  1. A durable handler now receives the effect TRANSACTION as its Db. Every real consumer that
 *     chains events (homework mastery write-back → MASTERY_UPDATED / XP_EARNED, brain-cloned →
 *     DECISION_TRACED, IEP orchestrator / readiness / recommendations) calls `publish(db, …)` on
 *     that transaction. `publish()` mirrors the row to the broker INSIDE the open transaction, so a
 *     rolled-back attempt (handler throws after the chained publish, or ClaimLost) leaves a frame
 *     on the wire for an event whose event_log row never committed — and the retried attempt
 *     publishes it again under a NEW id. Downstream consumers on other instances cannot de-dupe two
 *     ids: "once logically" is broken for chained events on the durable transport.
 *  2. A replay must never run a handler under a tenant other than the dead letter's own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import { publish, dispatchLocal, bridgeFromTransport, setTransport, _resetSubscribers } from "../events/bus";
import { subscribeDurable, replayDeadLetter, _resetDurableRegistry } from "../events/durable";
import {
  createInMemoryTransport,
  decodeEvent,
  markTransportBound,
  subjectFor,
  _resetTransportStatusForTests,
  _setTransportStatusForTests,
} from "../events/transport";

const T = "tenant-c10-probe";

function makeEvent(id: string, overrides: Partial<AivoEvent> = {}): AivoEvent {
  return {
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-probe",
    source: "test",
    payload: { learnerId: "learner-probe" },
    occurredAt: new Date("2026-09-10T10:00:00.000Z"),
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

describe("C10 probe — chained events published inside a durable handler's transaction", () => {
  it("a chained event never reaches the broker unless its event_log row committed (no phantom frame; retry does not double-publish under a second id)", async () => {
    const t = createInMemoryTransport({ contract: "jetstream" });
    setTransport(t);
    _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_binding", connected: true });
    const bind = await bridgeFromTransport(db, t);
    expect(markTransportBound(bind.bound, bind.expected).state).toBe("durable_active");

    // Same shape as homeworkEvents.ts: the durable handler publishes a follow-on event on the Db
    // it was handed, then fails once (audit write, constraint, transient error) before the
    // transaction commits. Attempt 2 succeeds.
    let attempt = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-probe-chain", async (tx, e) => {
      attempt++;
      await publish(tx, {
        type: EVENTS.XP_EARNED,
        tenantId: T,
        subjectId: e.subjectId,
        source: "c10-probe-chain",
        payload: { learnerId: e.subjectId, amount: 10, sourceEventId: e.id, attempt },
      });
      if (attempt === 1) throw new Error("fails after the chained publish, before commit");
    }, { maxAttempts: 2, baseDelayMs: 0 });

    const outcome = await dispatchLocal(db, makeEvent("evt-chain-parent"));
    expect(outcome.failures).toEqual([]);
    expect(attempt).toBe(2);

    const xpSubject = subjectFor(EVENTS.XP_EARNED);
    const wireFrames = t.published.filter((p) => p.subject === xpSubject).map((p) => decodeEvent(p.data));
    const committedRows = await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.XP_EARNED));

    // Exactly one XP_EARNED committed (attempt 1 rolled back) …
    expect(committedRows).toHaveLength(1);
    // … so exactly one frame may be on the wire, and it must be the committed one.
    const committedIds = new Set(committedRows.map((r) => r.id));
    const phantoms = wireFrames.filter((f) => !committedIds.has(f.id));
    expect(phantoms).toEqual([]); // a frame for an uncommitted (rolled-back) event = phantom
    expect(wireFrames).toHaveLength(committedRows.length);
  });
});

describe("C10 probe — replay tenant scoping", () => {
  it("a dead letter whose stored envelope names another tenant is refused, never processed under that tenant", async () => {
    const runs: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-probe-tenant", async (_db, e) => { runs.push(e.tenantId); }, { baseDelayMs: 0 });
    const [row] = await db
      .insert(s.eventDeadLetters)
      .values({
        tenantId: T,
        consumerId: "c10-probe-tenant",
        eventId: "evt-cross-tenant",
        eventType: EVENTS.PROBE_RECORDED,
        payload: {},
        status: "pending",
        subjectId: "learner-x",
        source: "s",
        occurredAt: new Date(),
        envelope: { id: "evt-cross-tenant", type: EVENTS.PROBE_RECORDED, tenantId: "tenant-other", subjectId: "learner-x", source: "s", payload: {}, occurredAt: new Date().toISOString() },
      })
      .returning();

    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: row.id, consumerId: "c10-probe-tenant" });

    expect(result.ok).toBe(false);
    expect(runs).toEqual([]); // the handler must not have run under "tenant-other"
    const foreignOffsets = await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.tenantId, "tenant-other"));
    expect(foreignOffsets).toHaveLength(0);
    const [same] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(same.status).toBe("pending");
  });
});
