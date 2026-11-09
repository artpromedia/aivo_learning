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
  replayDeadLetter,
  _resetDurableRegistry,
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
  _resetDurableRegistry();
});
afterEach(() => {
  _resetSubscribers();
  _resetDurableRegistry();
});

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

    // Must resolve, not reject — and the outcome REPORTS what happened: the
    // consumer's work was parked in the DLQ (retained), so nothing is
    // retryable on the wire and nothing was swallowed.
    const outcome = await dispatchLocal(db, makeEvent("evt-safe"));
    expect(outcome.handlers).toBe(1);
    expect(outcome.failures).toEqual([]);
    expect(await countPendingDeadLetters(db, T)).toBe(1);
  });
});

describe("dead-letter replay", () => {
  it("replayDeadLetter resolves the row and commits the offset on success — through the intended consumer only", async () => {
    // Seed a dead-letter by failing a consumer; on replay it succeeds.
    let fail = true;
    const seen: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "replayable", async (_db, event) => {
      seen.push(event.subjectId);
      if (fail) throw new Error("down");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    // A SECOND consumer on the same event type that never failed must NOT be
    // re-run by the replay (replay targets one consumer, not the fan-out).
    let bystander = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "bystander", async () => { bystander++; }, { baseDelayMs: 0 });
    await dispatchLocal(db, makeEvent("evt-replay"));
    expect(bystander).toBe(1);

    const [row] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    expect(row).toBeTruthy();
    expect(row.subjectId).toBe("learner-1"); // complete envelope persisted

    fail = false;
    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: row.id, consumerId: "replayable" });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.outcome).toBe("processed");
    expect(result.subjectId).toBe("learner-1");
    expect(seen).toEqual(["learner-1", "learner-1"]); // original + replay, exact subject both times
    expect(bystander).toBe(1); // untouched
    expect(await countPendingDeadLetters(db, T)).toBe(0);
    const [resolved] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolution).toBe("replayed");
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(and(eq(s.eventConsumerOffsets.consumerId, "replayable"), eq(s.eventConsumerOffsets.eventId, "evt-replay")));
    expect(offsets).toHaveLength(1);
  });

  it("replayDeadLetter keeps the row pending, bumps attempts and records NO offset when the handler fails again", async () => {
    subscribeDurable(EVENTS.PROBE_RECORDED, "still-down", async () => {
      throw new Error("down");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    await dispatchLocal(db, makeEvent("evt-stuck"));

    const [row] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: row.id, consumerId: "still-down" });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.reason).toBe("handler_failed");
    expect(result.error).toMatch(/down/);
    const [after] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(after.status).toBe("pending");
    expect(after.attempts).toBe(row.attempts + 1);
    expect(after.error).toMatch(/down/);
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(eq(s.eventConsumerOffsets.consumerId, "still-down"));
    expect(offsets).toHaveLength(0);
  });

  it("never authorizes a replay by an unscoped id: wrong tenant → not_found, wrong consumer → consumer_mismatch", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "scoped", async () => {
      runs++;
      if (runs === 1) throw new Error("first delivery fails");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    await dispatchLocal(db, makeEvent("evt-scoped"));
    const [row] = await listDeadLetters(db, { tenantId: T, status: "pending" });

    const otherTenant = await replayDeadLetter(db, { tenantId: "tenant-other", deadLetterId: row.id, consumerId: "scoped" });
    expect(otherTenant).toMatchObject({ ok: false, reason: "not_found" });
    const otherConsumer = await replayDeadLetter(db, { tenantId: T, deadLetterId: row.id, consumerId: "someone-else" });
    expect(otherConsumer).toMatchObject({ ok: false, reason: "consumer_mismatch" });
    expect(runs).toBe(1); // neither attempt ran the handler
    const [still] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(still.status).toBe("pending");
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
