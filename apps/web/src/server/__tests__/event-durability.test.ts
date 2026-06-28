/**
 * Durable, idempotent event consumers + dead-letter queue (events/durable.ts).
 *
 * Proves the production-readiness guarantees the raw bus lacks: a redelivered event runs a consumer's
 * side-effect exactly once, a transient failure retries then dead-letters (never silently lost), and a
 * dead-lettered event is replayable. Runs on in-memory PGlite with real migrations — no external infra.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import { dispatchLocal, _resetSubscribers } from "../events/bus";
import {
  subscribeDurable,
  listDeadLetters,
  countPendingDeadLetters,
  retryDeadLetter,
} from "../events/durable";

const T = "tenant-durable-test";

function makeEvent(id: string, overrides: Partial<AivoEvent> = {}): AivoEvent {
  return {
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-1",
    source: "test",
    payload: { learnerId: "learner-1", note: "hello" },
    occurredAt: new Date(),
    ...overrides,
  };
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
});
afterEach(() => _resetSubscribers());

describe("subscribeDurable — idempotency", () => {
  it("runs the side-effect exactly once even when the same event is redelivered", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "probe-counter", async () => {
      runs++;
    }, { baseDelayMs: 0 });

    const event = makeEvent("evt-1");
    await dispatchLocal(db, event); // first delivery
    await dispatchLocal(db, event); // redelivery (same id)
    await dispatchLocal(db, event); // and again

    expect(runs).toBe(1);
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(and(eq(s.eventConsumerOffsets.consumerId, "probe-counter"), eq(s.eventConsumerOffsets.eventId, "evt-1")));
    expect(offsets).toHaveLength(1);
  });

  it("processes distinct events independently", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "probe-counter", async () => {
      runs++;
    }, { baseDelayMs: 0 });

    await dispatchLocal(db, makeEvent("evt-a"));
    await dispatchLocal(db, makeEvent("evt-b"));

    expect(runs).toBe(2);
  });

  it("two consumers each process the same event once (independent offsets)", async () => {
    let a = 0;
    let b = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "consumer-a", async () => { a++; }, { baseDelayMs: 0 });
    subscribeDurable(EVENTS.PROBE_RECORDED, "consumer-b", async () => { b++; }, { baseDelayMs: 0 });

    const event = makeEvent("evt-shared");
    await dispatchLocal(db, event);
    await dispatchLocal(db, event);

    expect(a).toBe(1);
    expect(b).toBe(1);
  });
});

describe("subscribeDurable — retry + dead-letter", () => {
  it("retries a transient failure then commits the offset (no dead-letter)", async () => {
    let attempts = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "flaky", async () => {
      attempts++;
      if (attempts < 3) throw new Error("transient blip");
    }, { maxAttempts: 3, baseDelayMs: 0 });

    await dispatchLocal(db, makeEvent("evt-flaky"));

    expect(attempts).toBe(3);
    expect(await countPendingDeadLetters(db, T)).toBe(0);
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(eq(s.eventConsumerOffsets.consumerId, "flaky"));
    expect(offsets).toHaveLength(1);
  });

  it("dead-letters after exhausting retries, leaving no committed offset", async () => {
    let attempts = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "always-fails", async () => {
      attempts++;
      throw new Error("permanent failure");
    }, { maxAttempts: 3, baseDelayMs: 0 });

    await dispatchLocal(db, makeEvent("evt-dead"));

    expect(attempts).toBe(3);
    const dl = await listDeadLetters(db, { tenantId: T, status: "pending" });
    expect(dl).toHaveLength(1);
    expect(dl[0].consumerId).toBe("always-fails");
    expect(dl[0].eventId).toBe("evt-dead");
    expect(dl[0].attempts).toBe(3);
    expect(dl[0].error).toMatch(/permanent failure/);

    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(eq(s.eventConsumerOffsets.consumerId, "always-fails"));
    expect(offsets).toHaveLength(0); // not committed → safe to replay
  });

  it("a thrown consumer never breaks the dispatch path", async () => {
    subscribeDurable(EVENTS.PROBE_RECORDED, "boom", async () => {
      throw new Error("kaboom");
    }, { maxAttempts: 1, baseDelayMs: 0 });

    // Must resolve, not reject.
    await expect(dispatchLocal(db, makeEvent("evt-safe"))).resolves.toBeUndefined();
  });
});

describe("dead-letter replay", () => {
  it("retryDeadLetter resolves the row and commits the offset on success", async () => {
    // Seed a dead-letter by failing a consumer.
    subscribeDurable(EVENTS.PROBE_RECORDED, "replayable", async () => {
      throw new Error("down");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    await dispatchLocal(db, makeEvent("evt-replay"));

    const [row] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    expect(row).toBeTruthy();

    let replayed = false;
    const ok = await retryDeadLetter(db, row.id, async () => {
      replayed = true; // succeeds this time
    });

    expect(ok).toBe(true);
    expect(replayed).toBe(true);
    expect(await countPendingDeadLetters(db, T)).toBe(0);
    const [resolved] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(resolved.status).toBe("resolved");
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(and(eq(s.eventConsumerOffsets.consumerId, "replayable"), eq(s.eventConsumerOffsets.eventId, "evt-replay")));
    expect(offsets).toHaveLength(1);
  });

  it("retryDeadLetter keeps the row pending and bumps attempts when replay fails", async () => {
    subscribeDurable(EVENTS.PROBE_RECORDED, "still-down", async () => {
      throw new Error("down");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    await dispatchLocal(db, makeEvent("evt-stuck"));

    const [row] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    const ok = await retryDeadLetter(db, row.id, async () => {
      throw new Error("still down");
    });

    expect(ok).toBe(false);
    const [after] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(after.status).toBe("pending");
    expect(after.attempts).toBe(row.attempts + 1);
    expect(after.error).toMatch(/still down/);
  });
});

describe("crisis-safety notifier is a durable consumer", () => {
  it("registers SAFETY_CRISIS_DETECTED through the durable path (idempotent crisis alerts)", async () => {
    const { registerSafetyNotifier } = await import("../services/safety/notify");
    // Seed a learner + guardian so notifyCrisis has a recipient.
    const [learner] = await db
      .insert(s.learners)
      .values({ tenantId: T, firstName: "Sam", lastName: "Lee", guardianIds: ["guardian-1"] })
      .returning();
    registerSafetyNotifier();

    const event: AivoEvent = {
      id: "crisis-1",
      type: EVENTS.SAFETY_CRISIS_DETECTED,
      tenantId: T,
      subjectId: learner.id,
      source: "trust",
      payload: { reason: "crisis language detected" },
      occurredAt: new Date(),
    };
    await dispatchLocal(db, event);
    await dispatchLocal(db, event); // redelivery must NOT double-notify

    const notes = await db
      .select()
      .from(s.safetyNotifications)
      .where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.learnerId, learner.id)));
    expect(notes).toHaveLength(1); // one guardian, notified once despite redelivery
  });
});
