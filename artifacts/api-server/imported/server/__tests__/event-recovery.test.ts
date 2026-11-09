/**
 * C10 — durable publication recovery (committed outbox) + atomic recoverable consumer claims.
 *
 * Runs on in-memory PGlite with the real migration chain (0063 included). The broker is the
 * in-memory fake with a switchable outage; "restart" is modelled by resetting the process-wide
 * bus/registry/transport status and rebuilding them as bootstrap would. Every acceptance item of
 * the C10 prompt that can be proven without a live server is proven here; the multi-worker race
 * on a REAL Postgres is in event-consumer-claims.pg.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import {
  publish,
  dispatchLocal,
  drainEventOutbox,
  outboxMaxPublishAttempts,
  bridgeFromTransport,
  setTransport,
  _resetSubscribers,
} from "../events/bus";
import {
  subscribeDurable,
  processDurableEvent,
  recoverRetryableClaims,
  reconcileUnclaimedEvents,
  replayDeadLetter,
  listDeadLetters,
  getRegisteredConsumer,
  _resetDurableRegistry,
} from "../events/durable";
import {
  createInMemoryTransport,
  markTransportBound,
  _resetTransportStatusForTests,
  _setTransportStatusForTests,
  transportMeetsContract,
  subjectFor,
  encodeEvent,
  decodeEvent,
} from "../events/transport";

const T = "tenant-c10";
const HERE = path.dirname(fileURLToPath(import.meta.url));

function makeEvent(id: string, overrides: Partial<AivoEvent> = {}): AivoEvent {
  return {
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-42",
    source: "test",
    payload: { learnerId: "learner-42", score: 7 },
    occurredAt: new Date("2026-09-01T10:00:00.000Z"),
    ...overrides,
  };
}

/** Restart the in-process state exactly as a fresh process would see it. */
function resetProcessState(): void {
  _resetSubscribers();
  _resetDurableRegistry();
  setTransport(null);
  _resetTransportStatusForTests();
}

/** What bootstrap does after a successful required-contract connect: bind, then declare. */
async function bindAsBootstrap(db: Db, t: ReturnType<typeof createInMemoryTransport>) {
  setTransport(t);
  _setTransportStatusForTests({ required: "jetstream", active: t.contract, state: "durable_binding", connected: true });
  const bind = await bridgeFromTransport(db, t);
  return markTransportBound(bind.bound, bind.expected);
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  resetProcessState();
  process.env.NATS_URL = "nats://fake:4222";
  process.env.NATS_JETSTREAM = "on";
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => {
  delete process.env.NATS_URL;
  delete process.env.NATS_JETSTREAM;
  resetProcessState();
  vi.restoreAllMocks();
});

describe("committed outbox — publication survives broker outage and process restart", () => {
  it("broker outage at publish time: the write commits, the row stays pending with the error, and a later drain publishes it exactly once", async () => {
    let outage = true;
    const t = createInMemoryTransport({ contract: "jetstream", failPublish: () => (outage ? new Error("ECONNREFUSED broker") : null) });
    await bindAsBootstrap(db, t);
    expect(transportMeetsContract()).toBe(true);

    const seen: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-outbox", async (_db, e) => { seen.push(e.id); }, { baseDelayMs: 0 });

    const ev = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-42", payload: { a: 1 } });
    const [row] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, ev.id));
    expect(row.transportStatus).toBe("pending");
    expect(row.publishAttempts).toBe(1);
    expect(row.lastPublishError).toMatch(/ECONNREFUSED/);
    expect(t.published).toHaveLength(0);
    expect(seen).toEqual([ev.id]); // local dispatch still ran once

    // Still down: drain records another failed attempt, row stays pending.
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 1, published: 0, failed: 1 });
    outage = false;
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 1, published: 1, failed: 0 });
    const [after] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, ev.id));
    expect(after.transportStatus).toBe("published");
    expect(after.publishedAt).toBeInstanceOf(Date);
    expect(after.lastPublishError).toBe("");
    expect(t.published).toHaveLength(1);
    // The re-published frame came back through the bridge → durable consumer de-duped it.
    expect(seen).toEqual([ev.id]);
    // Nothing left to drain.
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 0, published: 0 });
  });

  it("restart after the DB event commit but BEFORE the broker publish (and before local dispatch) delivers once logically", async () => {
    // Process A committed the event_log row and died: no publish, no dispatch.
    const [committed] = await db
      .insert(s.eventLog)
      .values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "process-a", subjectId: "learner-42", payload: { k: "v" }, transportStatus: "pending" })
      .returning();

    // Process B boots: subscribers, registry and transport are all fresh.
    resetProcessState();
    const effects: AivoEvent[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-restart", async (_db, e) => { effects.push(e); }, { baseDelayMs: 0 });
    const t = createInMemoryTransport({ contract: "jetstream" });
    const status = await bindAsBootstrap(db, t);
    expect(status.state).toBe("durable_active");

    const drained = await drainEventOutbox(db); // what bootstrap runs after activation
    expect(drained).toMatchObject({ scanned: 1, published: 1, failed: 0 });
    expect(effects).toHaveLength(1);
    expect(effects[0].id).toBe(committed.id);
    expect(effects[0].subjectId).toBe("learner-42");
    expect(effects[0].source).toBe("process-a");

    // A second drain (next recovery cycle) finds nothing; a duplicate wire delivery is de-duped.
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 0 });
    await t.publish(subjectFor(EVENTS.PROBE_RECORDED), encodeEvent(effects[0]));
    expect(effects).toHaveLength(1);
    const offsets = await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, committed.id));
    expect(offsets).toHaveLength(1);
  });

  it("a Core-NATS fallback under a JetStream requirement mirrors best-effort but never marks the row published; drain waits for the required contract", async () => {
    const core = createInMemoryTransport({ contract: "core_nats" });
    setTransport(core);
    _setTransportStatusForTests({ required: "jetstream", active: "core_nats", state: "durable_degraded", connected: true });
    expect(transportMeetsContract()).toBe(false);

    const ev = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-42", payload: {} });
    expect(core.published).toHaveLength(1); // fan-out happened …
    const [row] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, ev.id));
    expect(row.transportStatus).toBe("pending"); // … but is not durable by the declared standard
    const drained = await drainEventOutbox(db);
    expect(drained).toMatchObject({ scanned: 0, published: 0, skipped: 1 });
    expect(drained.reason).toMatch(/required transport contract not active/);
  });

  it("with no durable requirement (in-process default) rows are `local` and the drain is a no-op", async () => {
    delete process.env.NATS_URL;
    delete process.env.NATS_JETSTREAM;
    _resetTransportStatusForTests();
    const ev = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, payload: {} });
    const [row] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, ev.id));
    expect(row.transportStatus).toBe("local");
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 0, reason: "in_process_default" });
  });
});

describe("atomic recoverable claim + one transaction per consumer", () => {
  it("two workers delivering the same event concurrently make ONE logical effect (claim decides; the loser skips)", async () => {
    let effects = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-race", async (tx) => {
      // The effect is a real DB write on the handler's transaction.
      await tx.insert(s.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "effect:c10-race", payload: {} });
      await new Promise((r) => setTimeout(r, 30));
      effects++;
    }, { baseDelayMs: 0 });
    const reg = getRegisteredConsumer("c10-race", EVENTS.PROBE_RECORDED)!;
    const ev = makeEvent("evt-race");

    const [a, b] = await Promise.all([processDurableEvent(db, reg, ev), processDurableEvent(db, reg, ev)]);
    const statuses = [a.status, b.status].sort();
    expect(statuses.filter((x) => x === "processed")).toHaveLength(1);
    expect(statuses.filter((x) => x === "skipped_claimed" || x === "skipped_processed")).toHaveLength(1);
    expect(effects).toBe(1);
    const rows = await db.select().from(s.eventLog).where(eq(s.eventLog.source, "effect:c10-race"));
    expect(rows).toHaveLength(1);
    const claims = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, "evt-race"));
    expect(claims).toHaveLength(1);
    expect(claims[0].status).toBe("processed");
    const offsets = await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, "evt-race"));
    expect(offsets).toHaveLength(1);
  });

  it("a handler failure rolls back the handler's own writes (effect + offset + claim commit together or not at all)", async () => {
    let attempt = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-atomic", async (tx) => {
      attempt++;
      await tx.insert(s.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: `effect:c10-atomic:${attempt}`, payload: {} });
      if (attempt === 1) throw new Error("after partial write");
    }, { maxAttempts: 2, baseDelayMs: 0 });
    await dispatchLocal(db, makeEvent("evt-atomic"));
    const effects = await db.select().from(s.eventLog).where(sql`${s.eventLog.source} like 'effect:c10-atomic:%'`);
    expect(effects.map((e) => e.source)).toEqual(["effect:c10-atomic:2"]); // attempt 1's write rolled back
    const [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, "evt-atomic"));
    expect(claim.status).toBe("processed");
    expect(claim.attempts).toBe(2);
  });

  it("DB error in the handler AND a DLQ that cannot persist: the work stays retryable (claim `failed`, ConsumerRetryableFailure reported, no offset), and recovers once the DB is back — exactly once", async () => {
    let dbBroken = true;
    const effects: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-dbdown", async (tx, e) => {
      if (dbBroken) {
        // A REAL database error from the handler (relation missing), not a thrown string.
        await tx.execute(sql`INSERT INTO relation_that_does_not_exist (id) VALUES ('x')`);
      }
      effects.push(e.subjectId);
    }, { maxAttempts: 1, baseDelayMs: 0 });

    // The DLQ is unreachable for the duration of the outage (the same DB is "down").
    await db.execute(sql`ALTER TABLE event_dead_letters RENAME TO event_dead_letters_outage`);
    const outcome = await dispatchLocal(db, makeEvent("evt-dbdown"));
    expect(outcome.failures).toHaveLength(1);
    expect(outcome.failures[0]).toMatchObject({ consumerId: "c10-dbdown", retryable: true });
    expect(outcome.failures[0].error).toMatch(/dlq_persist_failed/);

    const [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, "evt-dbdown"));
    expect(claim.status).toBe("failed"); // retained, retryable
    expect(claim.lastError).toMatch(/relation_that_does_not_exist/);
    expect((claim.envelope as { subjectId: string }).subjectId).toBe("learner-42"); // complete envelope on the claim
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, "evt-dbdown"))).toHaveLength(0);

    // A wire delivery through the bridge is REJECTED (→ broker nak / redelivery), not acked.
    const t = createInMemoryTransport({ contract: "jetstream" });
    await bridgeFromTransport(db, t);
    await expect(t.publish(subjectFor(EVENTS.PROBE_RECORDED), encodeEvent(makeEvent("evt-dbdown")))).rejects.toThrow(/retryable work in c10-dbdown/);

    // DB recovers; the recovery sweep re-runs the claim from its stored envelope.
    await db.execute(sql`ALTER TABLE event_dead_letters_outage RENAME TO event_dead_letters`);
    dbBroken = false;
    const recovered = await recoverRetryableClaims(db);
    expect(recovered).toMatchObject({ scanned: 1, processed: 1, retryable: 0, deadLettered: 0 });
    expect(effects).toEqual(["learner-42"]);
    const [done] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, "evt-dbdown"));
    expect(done.status).toBe("processed");
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, "evt-dbdown"))).toHaveLength(1);
    expect(await listDeadLetters(db, { tenantId: T })).toHaveLength(0);
    // A redelivery now is a no-op.
    await dispatchLocal(db, makeEvent("evt-dbdown"));
    expect(effects).toEqual(["learner-42"]);
    expect(await recoverRetryableClaims(db)).toMatchObject({ scanned: 0 });
  });

  it("a lease lost mid-handler (worker crash) is recovered after expiry from the stored envelope", async () => {
    const effects: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-lease", async (_db, e) => { effects.push(e.subjectId); }, { baseDelayMs: 0 });
    const ev = makeEvent("evt-lease");
    // A crashed worker left a live-looking claim whose lease has since expired.
    await db.insert(s.eventConsumerClaims).values({
      tenantId: T, consumerId: "c10-lease", eventId: ev.id, eventType: ev.type, status: "claimed", attempts: 1,
      claimToken: "dead-worker", claimedAt: new Date(Date.now() - 120_000), leaseExpiresAt: new Date(Date.now() - 60_000),
      envelope: { id: ev.id, type: ev.type, tenantId: T, subjectId: ev.subjectId, source: ev.source, payload: ev.payload, occurredAt: ev.occurredAt.toISOString() },
    });
    // While the lease was LIVE another worker would skip; after expiry recovery re-runs it.
    const reg = getRegisteredConsumer("c10-lease", EVENTS.PROBE_RECORDED)!;
    const recovered = await recoverRetryableClaims(db);
    expect(recovered).toMatchObject({ scanned: 1, processed: 1 });
    expect(effects).toEqual(["learner-42"]);
    expect(await processDurableEvent(db, reg, ev)).toEqual({ status: "skipped_processed" });
  });

  it("forced handler failure: attempts exhaust → claim `dead` + DLQ pending with the COMPLETE envelope, no offset; a redelivery does not re-run it", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-forced", async () => { runs++; throw new Error("forced"); }, { maxAttempts: 2, baseDelayMs: 0 });
    const ev = makeEvent("evt-forced", { source: "trust", occurredAt: new Date("2026-09-02T00:00:00.000Z") });
    const outcome = await dispatchLocal(db, ev);
    expect(outcome.failures).toEqual([]); // retained in the DLQ → not retryable on the wire
    expect(runs).toBe(2);
    const [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, "evt-forced"));
    expect(claim.status).toBe("dead");
    const [dl] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    expect(dl).toMatchObject({ consumerId: "c10-forced", eventId: "evt-forced", subjectId: "learner-42", source: "trust", attempts: 2 });
    expect(dl.occurredAt?.toISOString()).toBe("2026-09-02T00:00:00.000Z");
    expect(dl.envelope).toMatchObject({ id: "evt-forced", tenantId: T, subjectId: "learner-42", source: "trust", occurredAt: "2026-09-02T00:00:00.000Z" });
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, "evt-forced"))).toHaveLength(0);

    await dispatchLocal(db, ev); // redelivery
    expect(runs).toBe(2); // dead → only an explicit replay re-opens it
    expect(await listDeadLetters(db, { tenantId: T, status: "pending" })).toHaveLength(1); // still one row (partial unique)
    // Recovery never touches dead claims.
    expect(await recoverRetryableClaims(db)).toMatchObject({ scanned: 0 });
  });
});

describe("replay carries the exact original identity", () => {
  it("a safety-event replay reaches the consumer with the exact learner id, source and occurredAt (never an empty subject)", async () => {
    let fail = true;
    const seen: Array<Pick<AivoEvent, "subjectId" | "source" | "tenantId"> & { occurredAt: string }> = [];
    subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "c10-safety", async (_db, e) => {
      seen.push({ subjectId: e.subjectId, source: e.source, tenantId: e.tenantId, occurredAt: e.occurredAt.toISOString() });
      if (fail) throw new Error("notifier down");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    const ev = makeEvent("crisis-77", { type: EVENTS.SAFETY_CRISIS_DETECTED, subjectId: "learner-77", source: "guardrails", occurredAt: new Date("2026-09-03T08:00:00.000Z"), payload: { reviewId: "rev-1" } });
    await dispatchLocal(db, ev);
    const [dl] = await listDeadLetters(db, { tenantId: T, status: "pending" });
    expect(dl.subjectId).toBe("learner-77");

    fail = false;
    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: dl.id, consumerId: "c10-safety" });
    expect(result).toMatchObject({ ok: true, outcome: "processed", subjectId: "learner-77", eventId: "crisis-77" });
    expect(seen).toEqual([
      { subjectId: "learner-77", source: "guardrails", tenantId: T, occurredAt: "2026-09-03T08:00:00.000Z" },
      { subjectId: "learner-77", source: "guardrails", tenantId: T, occurredAt: "2026-09-03T08:00:00.000Z" },
    ]);
  });

  it("a legacy dead letter (no envelope) is rebuilt from the tenant's event_log row — and refused when that is missing too", async () => {
    const seen: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-legacy", async (_db, e) => { seen.push(e.subjectId); }, { baseDelayMs: 0 });
    const [logged] = await db
      .insert(s.eventLog)
      .values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "trust", subjectId: "learner-legacy", payload: { p: 1 } })
      .returning();
    const [legacy] = await db
      .insert(s.eventDeadLetters)
      .values({ tenantId: T, consumerId: "c10-legacy", eventId: logged.id, eventType: EVENTS.PROBE_RECORDED, payload: { p: 1 }, error: "old", attempts: 3, status: "pending" })
      .returning();
    expect(legacy.envelope).toEqual({});
    const ok = await replayDeadLetter(db, { tenantId: T, deadLetterId: legacy.id, consumerId: "c10-legacy" });
    expect(ok).toMatchObject({ ok: true, subjectId: "learner-legacy" });
    expect(seen).toEqual(["learner-legacy"]);

    const [orphan] = await db
      .insert(s.eventDeadLetters)
      .values({ tenantId: T, consumerId: "c10-legacy", eventId: "evt-gone", eventType: EVENTS.PROBE_RECORDED, payload: {}, error: "old", attempts: 3, status: "pending" })
      .returning();
    const refused = await replayDeadLetter(db, { tenantId: T, deadLetterId: orphan.id, consumerId: "c10-legacy" });
    expect(refused).toMatchObject({ ok: false, reason: "envelope_missing" });
    expect(seen).toEqual(["learner-legacy"]); // nothing ran with a fabricated subject
  });

  it("a replay whose consumer is not registered in this process is refused explicitly and changes nothing", async () => {
    const [row] = await db
      .insert(s.eventDeadLetters)
      .values({ tenantId: T, consumerId: "not-here", eventId: "e1", eventType: EVENTS.PROBE_RECORDED, payload: {}, status: "pending",
        subjectId: "learner-1", source: "s", occurredAt: new Date(), envelope: { id: "e1", type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-1", source: "s", payload: {}, occurredAt: new Date().toISOString() } })
      .returning();
    expect(await replayDeadLetter(db, { tenantId: T, deadLetterId: row.id, consumerId: "not-here" })).toMatchObject({ ok: false, reason: "consumer_not_registered", subjectId: "learner-1" });
    const [same] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, row.id));
    expect(same.status).toBe("pending");
    expect(same.attempts).toBe(row.attempts);
  });
});

describe("migration 0063 backfill", () => {
  it("fills subject_id/source/occurred_at/envelope on legacy dead letters from event_log and collapses duplicate pending rows", async () => {
    const up = fs.readFileSync(path.join(HERE, "../db/migrations/0063_c10_event_recovery.sql"), "utf8");
    const statements = up.split("--> statement-breakpoint").map((x) => x.trim()).filter(Boolean);
    const backfill = statements.find((x) => x.includes('SET "subject_id" = e."subject_id"'));
    const collapse = statements.find((x) => x.includes("'superseded_duplicate'"));
    expect(backfill).toBeTruthy();
    expect(collapse).toBeTruthy();

    // Recreate the pre-0063 world: the partial unique index absent, two pending duplicates, no envelope.
    await db.execute(sql.raw(`DROP INDEX "event_dead_letter_pending_uq"`));
    const [logged] = await db
      .insert(s.eventLog)
      .values({ tenantId: T, type: EVENTS.SAFETY_CRISIS_DETECTED, source: "guardrails", subjectId: "learner-bf", payload: { reviewId: "r" }, occurredAt: new Date("2026-08-01T12:34:56.789Z") })
      .returning();
    await db.execute(sql.raw(`
      INSERT INTO event_dead_letters (id, tenant_id, consumer_id, event_id, event_type, payload, error, attempts, status, created_at)
      VALUES ('dl-old', '${T}', 'safety-notifier', '${logged.id}', '${EVENTS.SAFETY_CRISIS_DETECTED}', '{}', 'e', 3, 'pending', '2026-08-01T13:00:00Z'),
             ('dl-new', '${T}', 'safety-notifier', '${logged.id}', '${EVENTS.SAFETY_CRISIS_DETECTED}', '{}', 'e', 3, 'pending', '2026-08-01T14:00:00Z')
    `));
    await db.execute(sql.raw(backfill!));
    await db.execute(sql.raw(collapse!));
    await db.execute(sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS "event_dead_letter_pending_uq" ON "event_dead_letters" USING btree ("consumer_id","event_id") WHERE "status" = 'pending'`));

    const rows = await db.select().from(s.eventDeadLetters).where(and(eq(s.eventDeadLetters.eventId, logged.id)));
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId["dl-new"].status).toBe("pending");
    expect(byId["dl-new"].subjectId).toBe("learner-bf");
    expect(byId["dl-new"].source).toBe("guardrails");
    expect(byId["dl-new"].occurredAt?.toISOString()).toBe("2026-08-01T12:34:56.789Z");
    expect(byId["dl-new"].envelope).toMatchObject({ id: logged.id, subjectId: "learner-bf", occurredAt: "2026-08-01T12:34:56.789Z", tenantId: T });
    expect(byId["dl-old"]).toMatchObject({ status: "resolved", resolution: "superseded_duplicate", subjectId: "learner-bf" });

    // The backfilled envelope replays with the exact learner id.
    const seen: string[] = [];
    subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "safety-notifier", async (_db, e) => { seen.push(e.subjectId); }, { baseDelayMs: 0 });
    expect(await replayDeadLetter(db, { tenantId: T, deadLetterId: "dl-new", consumerId: "safety-notifier" })).toMatchObject({ ok: true, subjectId: "learner-bf" });
    expect(seen).toEqual(["learner-bf"]);
  });
});

describe("chained events keep the committed-outbox invariant (fix round 1)", () => {
  const framesFor = (t: ReturnType<typeof createInMemoryTransport>, type: (typeof EVENTS)[keyof typeof EVENTS]) =>
    t.published.filter((p) => p.subject === subjectFor(type)).map((p) => decodeEvent(p.data));

  it("a nested chain (parent → child consumer → grandchild) mirrors nothing before the OUTERMOST commit, and then exactly the committed rows", async () => {
    const t = createInMemoryTransport({ contract: "jetstream" });
    await bindAsBootstrap(db, t);

    let parentAttempt = 0;
    let xpFramesWhenParentThrew = -1;
    // Grandchild: the XP consumer chains MASTERY_UPDATED on ITS transaction (a savepoint of the parent's).
    subscribeDurable(EVENTS.XP_EARNED, "c10-chain-child", async (tx, e) => {
      await publish(tx, { type: EVENTS.MASTERY_UPDATED, tenantId: T, subjectId: e.subjectId, source: "c10-chain-child", payload: { from: e.id } });
    }, { baseDelayMs: 0 });
    // Parent: publishes XP_EARNED on its transaction, then fails once before commit.
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-chain-parent", async (tx, e) => {
      parentAttempt++;
      await publish(tx, { type: EVENTS.XP_EARNED, tenantId: T, subjectId: e.subjectId, source: "c10-chain-parent", payload: { attempt: parentAttempt } });
      if (parentAttempt === 1) {
        xpFramesWhenParentThrew = framesFor(t, EVENTS.XP_EARNED).length + framesFor(t, EVENTS.MASTERY_UPDATED).length;
        throw new Error("parent fails after the chained publishes");
      }
    }, { maxAttempts: 2, baseDelayMs: 0 });

    const outcome = await dispatchLocal(db, makeEvent("evt-nested-parent"));
    expect(outcome.failures).toEqual([]);
    expect(parentAttempt).toBe(2);
    expect(xpFramesWhenParentThrew).toBe(0); // nothing on the wire while the outer transaction was open

    const xpRows = await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.XP_EARNED));
    const masteryRows = await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.MASTERY_UPDATED));
    expect(xpRows).toHaveLength(1); // attempt 1's rows (and its savepoint chain) rolled back
    expect(masteryRows).toHaveLength(1);
    expect(framesFor(t, EVENTS.XP_EARNED).map((f) => f.id)).toEqual(xpRows.map((r) => r.id));
    expect(framesFor(t, EVENTS.MASTERY_UPDATED).map((f) => f.id)).toEqual(masteryRows.map((r) => r.id));
    // Mirrored AFTER commit on the required contract → the outbox rows are acknowledged.
    expect([...xpRows, ...masteryRows].map((r) => r.transportStatus)).toEqual(["published", "published"]);
    // Both consumers committed exactly once.
    const claims = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.tenantId, T));
    expect(claims.map((c) => [c.consumerId, c.status]).sort()).toEqual([["c10-chain-child", "processed"], ["c10-chain-parent", "processed"]]);
  });

  it("a chained consumer whose savepoint rolls back never gets ITS chained event on the wire, while the parent's committed event does", async () => {
    const t = createInMemoryTransport({ contract: "jetstream" });
    await bindAsBootstrap(db, t);
    subscribeDurable(EVENTS.XP_EARNED, "c10-chain-dead", async (tx, e) => {
      await publish(tx, { type: EVENTS.MASTERY_UPDATED, tenantId: T, subjectId: e.subjectId, source: "c10-chain-dead", payload: {} });
      throw new Error("child fails after its chained publish");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-chain-parent2", async (tx, e) => {
      await publish(tx, { type: EVENTS.XP_EARNED, tenantId: T, subjectId: e.subjectId, source: "c10-chain-parent2", payload: {} });
    }, { baseDelayMs: 0 });

    const outcome = await dispatchLocal(db, makeEvent("evt-nested-dead"));
    expect(outcome.failures).toEqual([]); // the child dead-lettered (work retained), the parent committed
    expect(await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.XP_EARNED))).toHaveLength(1);
    expect(await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.MASTERY_UPDATED))).toHaveLength(0);
    expect(framesFor(t, EVENTS.XP_EARNED)).toHaveLength(1);
    expect(framesFor(t, EVENTS.MASTERY_UPDATED)).toHaveLength(0); // no phantom for the rolled-back savepoint
    expect(await listDeadLetters(db, { tenantId: T, consumerId: "c10-chain-dead" })).toHaveLength(1);
  });

  it("a publish inside a plain db.transaction (no durable scope) is never mirrored while open; the row stays pending and the drain publishes it once after commit", async () => {
    const t = createInMemoryTransport({ contract: "jetstream" });
    await bindAsBootstrap(db, t);
    let framesInsideTx = -1;
    const ev = await db.transaction(async (tx) => {
      const e = await publish(tx as unknown as Db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-42", payload: { inTx: true } });
      framesInsideTx = t.published.length;
      return e;
    });
    expect(framesInsideTx).toBe(0);
    expect(t.published).toHaveLength(0);
    const [row] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, ev.id));
    expect(row.transportStatus).toBe("pending");
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 1, published: 1, failed: 0 });
    expect(t.published).toHaveLength(1);
    expect(decodeEvent(t.published[0].data).id).toBe(ev.id);
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 0 });
  });
});

describe("reconcile registered consumers against the spine (claim_persist_failed leaves a durable trace — fix round 1)", () => {
  it("an event whose claim could not be recorded (DB down at delivery) is found in event_log and re-driven once; offsets, dead letters, the window and the grace period are respected", async () => {
    const effects: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-unclaimed", async (_tx, e) => { effects.push(e.id); }, { baseDelayMs: 0 });

    // Claims are unreachable exactly when the event arrives (in-process mode: no broker redelivery).
    await db.execute(sql`ALTER TABLE event_consumer_claims RENAME TO event_consumer_claims_outage`);
    const lost = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-42", payload: { lost: true } });
    expect(effects).toEqual([]);
    await db.execute(sql`ALTER TABLE event_consumer_claims_outage RENAME TO event_consumer_claims`);
    expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, lost.id))).toHaveLength(0);
    // The claim sweep cannot see it (there is no claim row) …
    expect(await recoverRetryableClaims(db)).toMatchObject({ scanned: 0 });

    // Rows that must NOT be re-driven:
    const [legacyDone] = await db.insert(s.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "legacy", subjectId: "l1", payload: {}, occurredAt: new Date(Date.now() - 60_000) }).returning();
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "c10-unclaimed", eventId: legacyDone.id, eventType: EVENTS.PROBE_RECORDED });
    const [deadOne] = await db.insert(s.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "legacy", subjectId: "l2", payload: {}, occurredAt: new Date(Date.now() - 60_000) }).returning();
    await db.insert(s.eventDeadLetters).values({ tenantId: T, consumerId: "c10-unclaimed", eventId: deadOne.id, eventType: EVENTS.PROBE_RECORDED, payload: {}, status: "pending", subjectId: "l2", source: "legacy", occurredAt: new Date(), envelope: {} });
    const [tooOld] = await db.insert(s.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "old", subjectId: "l3", payload: {}, occurredAt: new Date(Date.now() - 2 * 3_600_000) }).returning();
    // "Now" for the sweep is fixed AFTER the lost event was written; the fresh row occurs exactly at
    // that instant, i.e. inside the grace period, while the lost event is older than it.
    const sweepNow = new Date(Date.now() + 1_000);
    const sweep = () => reconcileUnclaimedEvents(db, { windowMs: 3_600_000, graceMs: 500, now: sweepNow });
    const [tooYoung] = await db.insert(s.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "fresh", subjectId: "l4", payload: {}, occurredAt: sweepNow }).returning();
    const [otherType] = await db.insert(s.eventLog).values({ tenantId: T, type: EVENTS.XP_EARNED, source: "x", subjectId: "l5", payload: {}, occurredAt: new Date(Date.now() - 60_000) }).returning();

    // Kill-switch honoured.
    process.env.EVENTS_DURABLE_CONSUMERS = "off";
    expect(await reconcileUnclaimedEvents(db, { graceMs: 0 })).toMatchObject({ scanned: 0, reason: "durable_consumers_off" });
    delete process.env.EVENTS_DURABLE_CONSUMERS;

    // … the spine reconcile does: exactly the lost event, exactly once.
    const swept = await sweep();
    expect(swept).toMatchObject({ scanned: 1, processed: 1, retryable: 0, deadLettered: 0, skipped: 0 });
    expect(effects).toEqual([lost.id]);
    const [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, lost.id));
    expect(claim).toMatchObject({ consumerId: "c10-unclaimed", status: "processed" });
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, lost.id))).toHaveLength(1);
    for (const id of [legacyDone.id, deadOne.id, tooOld.id, otherType.id]) {
      expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, id))).toHaveLength(0);
    }
    // Younger than the grace period: left to its own dispatch for now (a later sweep would pick it up).
    expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, tooYoung.id))).toHaveLength(0);
    expect(await sweep()).toMatchObject({ scanned: 0 });

    // A live redelivery of the recovered event is a no-op, and a concurrent live dispatch during
    // the sweep would have been decided by the same claim.
    await dispatchLocal(db, { ...lost, payload: lost.payload });
    expect(effects).toEqual([lost.id]);

    // The bootstrap recovery cycle runs the sweep (outbox → claims → unclaimed).
    const { runEventRecoveryCycle } = await import("../bootstrap");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(sweepNow);
    try {
      const cycle = await runEventRecoveryCycle(db);
      expect(cycle.unclaimed).toMatchObject({ scanned: 0, processed: 0 });
      expect(effects).toEqual([lost.id]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("outbox poison rows never starve newer rows (fix round 2)", () => {
  /** A broker that permanently rejects one subject (payload over max_payload, subject no longer in the stream). */
  function poisonBroker() {
    const t = createInMemoryTransport({ contract: "jetstream" });
    const real = t.publish.bind(t);
    const rejected = subjectFor(EVENTS.XP_EARNED);
    const knobs = { reject: true };
    t.publish = async (subject, data) => {
      if (knobs.reject && subject === rejected) throw new Error("maximum payload exceeded");
      return real(subject, data);
    };
    return { t, knobs };
  }

  it("the scan is ordered by attempts first: with a batch of one, the fresher row is published on the very next cycle", async () => {
    const { t } = poisonBroker();
    await bindAsBootstrap(db, t);
    const poison = await publish(db, { type: EVENTS.XP_EARNED, tenantId: T, subjectId: "learner-42", payload: {} });
    const fine = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-42", payload: {} });
    // The fresher row was committed but its publish was lost (crash between commit and publish).
    await db.update(s.eventLog).set({ transportStatus: "pending", publishAttempts: 0, occurredAt: new Date("2026-09-02T10:00:01.000Z") }).where(eq(s.eventLog.id, fine.id));
    await db.update(s.eventLog).set({ occurredAt: new Date("2026-09-02T10:00:00.000Z") }).where(eq(s.eventLog.id, poison.id));
    const frames = t.published.length;

    expect(await drainEventOutbox(db, { limit: 1 })).toMatchObject({ scanned: 1, published: 1, failed: 0, stuck: 0 }); // attempts 0 goes first
    expect(await drainEventOutbox(db, { limit: 1 })).toMatchObject({ scanned: 1, published: 0, failed: 1, stuck: 0 }); // then the poison row
    const [fineRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, fine.id));
    const [poisonRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, poison.id));
    expect(fineRow.transportStatus).toBe("published");
    expect(poisonRow).toMatchObject({ transportStatus: "pending", publishAttempts: 2 });
    expect(poisonRow.lastPublishError).toMatch(/maximum payload exceeded/);
    expect(t.published).toHaveLength(frames + 1);
  });

  it("rows past the attempt cap are left out of the scan, counted as `stuck` and logged; `retryStuck` re-attempts them and publishes once the broker accepts again", async () => {
    const { t, knobs } = poisonBroker();
    await bindAsBootstrap(db, t);
    const poison = await publish(db, { type: EVENTS.XP_EARNED, tenantId: T, subjectId: "learner-42", payload: {} });
    await db.update(s.eventLog).set({ publishAttempts: 50 }).where(eq(s.eventLog.id, poison.id)); // at the default cap
    const fine = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-42", payload: {} });
    await db.update(s.eventLog).set({ transportStatus: "pending" }).where(eq(s.eventLog.id, fine.id));

    const pass = await drainEventOutbox(db, { limit: 1 });
    expect(pass).toMatchObject({ scanned: 1, published: 1, failed: 0, stuck: 1 });
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/1 pending row\(s\) STUCK past 50 publish attempts.*maximum payload exceeded/));
    let [poisonRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, poison.id));
    expect(poisonRow).toMatchObject({ transportStatus: "pending", publishAttempts: 50 }); // untouched by the normal pass
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 0, stuck: 1 }); // nothing else to do; still reported

    // The stuck retry (every Nth recovery cycle): the broker still rejects → one more failed attempt, still pending.
    expect(await drainEventOutbox(db, { retryStuck: true })).toMatchObject({ scanned: 1, published: 0, failed: 1, stuck: 0 });
    [poisonRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, poison.id));
    expect(poisonRow).toMatchObject({ transportStatus: "pending", publishAttempts: 51 });

    // Operator fixes the stream config: the next stuck retry publishes it exactly once.
    knobs.reject = false;
    expect(await drainEventOutbox(db, { retryStuck: true })).toMatchObject({ scanned: 1, published: 1, failed: 0 });
    [poisonRow] = await db.select().from(s.eventLog).where(eq(s.eventLog.id, poison.id));
    expect(poisonRow).toMatchObject({ transportStatus: "published", publishAttempts: 52, lastPublishError: "" });
    expect(await drainEventOutbox(db)).toMatchObject({ scanned: 0, stuck: 0 });

    // The bootstrap recovery cycle passes the stuck retry through.
    const { runEventRecoveryCycle } = await import("../bootstrap");
    expect((await runEventRecoveryCycle(db, { retryStuck: true })).outbox).toMatchObject({ scanned: 0, stuck: 0 });
  });

  it("EVENTS_OUTBOX_MAX_ATTEMPTS is honoured with a floor of 2 and a sane default", () => {
    expect(outboxMaxPublishAttempts({})).toBe(50);
    expect(outboxMaxPublishAttempts({ EVENTS_OUTBOX_MAX_ATTEMPTS: "7" })).toBe(7);
    expect(outboxMaxPublishAttempts({ EVENTS_OUTBOX_MAX_ATTEMPTS: "1" })).toBe(2);
    expect(outboxMaxPublishAttempts({ EVENTS_OUTBOX_MAX_ATTEMPTS: "nope" })).toBe(50);
  });
});
