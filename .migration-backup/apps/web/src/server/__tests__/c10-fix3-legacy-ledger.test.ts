/**
 * C10 fix round 3 — regression tests for the verifier's round-2 findings (the verifier's own
 * probes live in c10-probe-legacy-ledger.test.ts and stay untouched):
 *
 *  H. The pre-C10 offsets ledger counts as processed: migration 0065 backfills a `processed`
 *     claim for every legacy offset (and its down file removes exactly those), the claim protocol
 *     reads the offset FIRST (with or without a claim row) and converges a stale retryable claim.
 *  I. Plain mode (EVENTS_DURABLE_CONSUMERS=off) records the offset best-effort, so a later
 *     re-enable / redelivery / reconcile does not repeat the effect; an offsets-table failure in
 *     plain mode never fails the handler.
 *  J. A nak'd JetStream delivery carries a bounded, growing redelivery delay.
 *  K. /api/ready exposes a stable `errorCode`, never the broker's free text.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import { publish, dispatchLocal, setTransport, _resetSubscribers } from "../events/bus";
import {
  subscribeDurable,
  processDurableEvent,
  recoverRetryableClaims,
  reconcileUnclaimedEvents,
  replayDeadLetter,
  getRegisteredConsumer,
  _resetDurableRegistry,
} from "../events/durable";
import {
  createInMemoryTransport,
  createNatsJetStreamTransport,
  decodeEvent,
  jetStreamNakDelayMs,
  markTransportBound,
  markTransportConnection,
  markTransportFailure,
  transportReadiness,
  _resetTransportStatusForTests,
  _setTransportStatusForTests,
  getTransportStatus,
} from "../events/transport";

const T = "tenant-c10-fix3";
const HERE = path.dirname(fileURLToPath(import.meta.url));

function makeEvent(id: string, overrides: Partial<AivoEvent> = {}): AivoEvent {
  return {
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-fix3",
    source: "test",
    payload: { learnerId: "learner-fix3" },
    occurredAt: new Date("2026-09-12T10:00:00.000Z"),
    ...overrides,
  };
}

const migrationStatements = (file: string): string[] =>
  fs
    .readFileSync(path.join(HERE, "../db/migrations", file), "utf8")
    .split("--> statement-breakpoint")
    .map((x) => x.trim())
    .filter((x) => x.replace(/^--.*$/gm, "").trim().length > 0);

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

describe("H — migration 0065 backfills a processed claim for every legacy offset", () => {
  it("up: legacy offsets gain a processed claim (envelope from event_log when present, '{}' otherwise); existing claims untouched; down removes exactly the synthesised rows", async () => {
    const up = migrationStatements("0065_c10_legacy_offset_claims.sql");
    const down = migrationStatements("down/0065_c10_legacy_offset_claims.down.sql");
    expect(up).toHaveLength(1);
    expect(down).toHaveLength(1);

    // Pre-0065 world: two legacy offsets (one whose event_log row still exists, one whose event
    // was pruned), and one genuine post-C10 processed claim with its own offset.
    const [logged] = await db
      .insert(s.eventLog)
      .values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "legacy-src", subjectId: "learner-legacy-a", payload: { k: 1 }, occurredAt: new Date("2026-08-02T01:02:03.456Z") })
      .returning();
    await db.insert(s.eventConsumerOffsets).values([
      { tenantId: T, consumerId: "legacy-a", eventId: logged.id, eventType: EVENTS.PROBE_RECORDED, processedAt: new Date("2026-08-02T01:02:04.000Z") },
      { tenantId: T, consumerId: "legacy-b", eventId: "evt-pruned", eventType: EVENTS.PROBE_RECORDED },
      { tenantId: T, consumerId: "modern", eventId: "evt-modern", eventType: EVENTS.PROBE_RECORDED },
    ]);
    await db.insert(s.eventConsumerClaims).values({
      tenantId: T, consumerId: "modern", eventId: "evt-modern", eventType: EVENTS.PROBE_RECORDED,
      status: "processed", attempts: 2, claimToken: "tok-modern", envelope: { id: "evt-modern" },
    });

    await db.execute(sql.raw(up[0]));
    const claims = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.tenantId, T));
    const byKey = Object.fromEntries(claims.map((c) => [`${c.consumerId}:${c.eventId}`, c]));
    expect(Object.keys(byKey).sort()).toEqual([`legacy-a:${logged.id}`, "legacy-b:evt-pruned", "modern:evt-modern"]);
    expect(byKey[`legacy-a:${logged.id}`]).toMatchObject({
      status: "processed", attempts: 0, claimToken: "", lastError: "", eventType: EVENTS.PROBE_RECORDED,
      envelope: { id: logged.id, tenantId: T, subjectId: "learner-legacy-a", source: "legacy-src", occurredAt: "2026-08-02T01:02:03.456Z", payload: { k: 1 } },
    });
    expect(byKey[`legacy-a:${logged.id}`].claimedAt.toISOString()).toBe("2026-08-02T01:02:04.000Z");
    expect(byKey["legacy-b:evt-pruned"]).toMatchObject({ status: "processed", attempts: 0, claimToken: "", envelope: {} });
    expect(byKey["modern:evt-modern"]).toMatchObject({ status: "processed", attempts: 2, claimToken: "tok-modern", envelope: { id: "evt-modern" } });

    // Idempotent re-run.
    await db.execute(sql.raw(up[0]));
    expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.tenantId, T))).toHaveLength(3);

    // A redelivery of the legacy event is a no-op through every path.
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "legacy-a", async () => { runs++; }, { baseDelayMs: 0 });
    const ev = makeEvent(logged.id, { subjectId: "learner-legacy-a", source: "legacy-src" });
    expect((await dispatchLocal(db, ev)).failures).toEqual([]);
    expect(await processDurableEvent(db, getRegisteredConsumer("legacy-a", EVENTS.PROBE_RECORDED)!, ev)).toEqual({ status: "skipped_processed" });
    expect(runs).toBe(0);

    // Down: only the synthesised rows go; the real claim and every offset stay.
    await db.execute(sql.raw(down[0]));
    const after = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.tenantId, T));
    expect(after.map((c) => `${c.consumerId}:${c.eventId}`)).toEqual(["modern:evt-modern"]);
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.tenantId, T))).toHaveLength(3);
  });
});

describe("H — the claim protocol consults the offsets ledger first", () => {
  it("a legacy offset with NO claim row: skipped_processed, the handler never runs, and a processed claim is synthesised (backfill shape)", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "heal-a", async () => { runs++; }, { baseDelayMs: 0 });
    const ev = makeEvent("evt-heal-a");
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "heal-a", eventId: ev.id, eventType: ev.type });

    const reg = getRegisteredConsumer("heal-a", EVENTS.PROBE_RECORDED)!;
    expect(await processDurableEvent(db, reg, ev)).toEqual({ status: "skipped_processed" });
    expect(runs).toBe(0);
    const [claim] = await db.select().from(s.eventConsumerClaims).where(and(eq(s.eventConsumerClaims.consumerId, "heal-a"), eq(s.eventConsumerClaims.eventId, ev.id)));
    expect(claim).toMatchObject({ status: "processed", attempts: 0, claimToken: "", tenantId: T, envelope: { id: ev.id, subjectId: "learner-fix3" } });
    // Still a no-op afterwards (claim + offset now agree).
    expect(await processDurableEvent(db, reg, ev)).toEqual({ status: "skipped_processed" });
    expect(runs).toBe(0);
  });

  it("a stale retryable claim (failed / expired lease) whose offset exists is converged to processed and the recovery sweep no longer re-runs it", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "heal-b", async () => { runs++; }, { baseDelayMs: 0 });
    const ev = makeEvent("evt-heal-b");
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "heal-b", eventId: ev.id, eventType: ev.type });
    await db.insert(s.eventConsumerClaims).values({
      tenantId: T, consumerId: "heal-b", eventId: ev.id, eventType: ev.type, status: "failed", attempts: 1, claimToken: "old", lastError: "boom",
      leaseExpiresAt: new Date(Date.now() - 60_000), envelope: { id: ev.id, type: ev.type, tenantId: T, subjectId: ev.subjectId, source: ev.source, payload: {}, occurredAt: ev.occurredAt.toISOString() },
    });

    const swept = await recoverRetryableClaims(db);
    expect(swept).toMatchObject({ scanned: 1, processed: 0, retryable: 0, deadLettered: 0, skipped: 1 });
    expect(runs).toBe(0);
    const [claim] = await db.select().from(s.eventConsumerClaims).where(and(eq(s.eventConsumerClaims.consumerId, "heal-b"), eq(s.eventConsumerClaims.eventId, ev.id)));
    expect(claim).toMatchObject({ status: "processed", lastError: "" });
    expect(await recoverRetryableClaims(db)).toMatchObject({ scanned: 0 });
  });

  it("a live lease or a dead claim is NOT converged by the offset heal (the replay path resolves a dead letter as already_processed instead)", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "safety-notifier", async () => { runs++; }, { baseDelayMs: 0 });
    const ev = makeEvent("evt-heal-dead", { type: EVENTS.SAFETY_CRISIS_DETECTED, subjectId: "learner-dead" });
    await db.insert(s.eventConsumerOffsets).values({ tenantId: T, consumerId: "safety-notifier", eventId: ev.id, eventType: ev.type });
    await db.insert(s.eventConsumerClaims).values({
      tenantId: T, consumerId: "safety-notifier", eventId: ev.id, eventType: ev.type, status: "dead", attempts: 3, claimToken: "old",
      envelope: { id: ev.id, type: ev.type, tenantId: T, subjectId: ev.subjectId, source: ev.source, payload: {}, occurredAt: ev.occurredAt.toISOString() },
    });
    const [dl] = await db
      .insert(s.eventDeadLetters)
      .values({ tenantId: T, consumerId: "safety-notifier", eventId: ev.id, eventType: ev.type, payload: {}, error: "old", attempts: 3, status: "pending", subjectId: ev.subjectId, source: ev.source, occurredAt: ev.occurredAt, envelope: { id: ev.id, type: ev.type, tenantId: T, subjectId: ev.subjectId, source: ev.source, payload: {}, occurredAt: ev.occurredAt.toISOString() } })
      .returning();

    const reg = getRegisteredConsumer("safety-notifier", EVENTS.SAFETY_CRISIS_DETECTED)!;
    expect(await processDurableEvent(db, reg, ev)).toEqual({ status: "skipped_processed" });
    let [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, ev.id));
    expect(claim.status).toBe("dead"); // left alone

    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: dl.id, consumerId: "safety-notifier" });
    expect(result).toMatchObject({ ok: true, outcome: "already_processed", subjectId: "learner-dead" });
    expect(runs).toBe(0);
    const [row] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, dl.id));
    expect(row).toMatchObject({ status: "resolved", resolution: "already_processed" });
    [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, ev.id));
    expect(claim.status).toBe("dead");
  });

  it("post-C10 events are unaffected: a fresh event is processed once, then redelivery/reconcile/recover are all no-ops", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "fresh", async () => { runs++; }, { baseDelayMs: 0 });
    const ev = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-fresh", payload: {} });
    expect(runs).toBe(1);
    expect((await dispatchLocal(db, ev)).failures).toEqual([]);
    expect(await processDurableEvent(db, getRegisteredConsumer("fresh", EVENTS.PROBE_RECORDED)!, ev)).toEqual({ status: "skipped_processed" });
    expect(await reconcileUnclaimedEvents(db, { windowMs: 3_600_000, graceMs: 0, now: new Date(Date.now() + 1_000) })).toMatchObject({ scanned: 0 });
    expect(await recoverRetryableClaims(db)).toMatchObject({ scanned: 0 });
    expect(runs).toBe(1);
    const [claim] = await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, ev.id));
    expect(claim).toMatchObject({ status: "processed", attempts: 1 });
    expect(claim.claimToken).not.toBe("");
  });
});

describe("I — plain mode (kill switch off) still records the offset", () => {
  it("writes the offset after the plain handler; re-enabling makes redelivery, reconcile and recovery no-ops", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "switchable", async () => { runs++; }, { baseDelayMs: 0 });
    process.env.EVENTS_DURABLE_CONSUMERS = "off";
    const ev = await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-plain", payload: {} });
    expect(runs).toBe(1);
    expect(await db.select().from(s.eventConsumerClaims).where(eq(s.eventConsumerClaims.eventId, ev.id))).toHaveLength(0);
    const offsets = await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, ev.id));
    expect(offsets).toHaveLength(1);
    expect(offsets[0]).toMatchObject({ consumerId: "switchable", tenantId: T, eventType: EVENTS.PROBE_RECORDED });

    delete process.env.EVENTS_DURABLE_CONSUMERS;
    expect(await reconcileUnclaimedEvents(db, { windowMs: 3_600_000, graceMs: 0, now: new Date(Date.now() + 1_000) })).toMatchObject({ scanned: 0, processed: 0 });
    expect((await dispatchLocal(db, ev)).failures).toEqual([]);
    expect(await recoverRetryableClaims(db)).toMatchObject({ scanned: 0 });
    expect(runs).toBe(1);
  });

  it("an offsets-ledger failure in plain mode never fails the plain handler (best-effort, logged)", async () => {
    const transport = createInMemoryTransport({ contract: "jetstream" });
    setTransport(transport);
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "switchable", async (transaction, event) => {
      runs++;
      await publish(transaction, {
        type: EVENTS.XP_EARNED,
        tenantId: event.tenantId,
        subjectId: event.subjectId,
        payload: { sourceEventId: event.id },
      });
      expect(transport.published).toEqual([]);
    }, { baseDelayMs: 0 });
    process.env.EVENTS_DURABLE_CONSUMERS = "off";
    await db.execute(sql.raw(`ALTER TABLE event_consumer_offsets RENAME TO event_consumer_offsets_gone`));
    try {
      const outcome = await dispatchLocal(db, makeEvent("evt-plain-broken"));
      expect(outcome.failures).toEqual([]);
      expect(runs).toBe(1);
      const committed = await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.XP_EARNED));
      expect(committed).toHaveLength(1);
      expect(committed[0].payload).toEqual({ sourceEventId: "evt-plain-broken" });
      expect(transport.published.map((frame) => decodeEvent(frame.data).id)).toEqual([committed[0].id]);
      expect(vi.mocked(console.error).mock.calls.some((c) => String(c[0]).includes("(plain mode) could not record the offset"))).toBe(true);
    } finally {
      await db.execute(sql.raw(`ALTER TABLE event_consumer_offsets_gone RENAME TO event_consumer_offsets`));
    }
  });

  it("a plain handler failure rolls back its chained event and offset without publishing", async () => {
    const transport = createInMemoryTransport({ contract: "jetstream" });
    setTransport(transport);
    subscribeDurable(EVENTS.PROBE_RECORDED, "switchable", async (transaction, event) => {
      await publish(transaction, {
        type: EVENTS.XP_EARNED,
        tenantId: event.tenantId,
        subjectId: event.subjectId,
        payload: { sourceEventId: event.id },
      });
      throw new Error("plain handler failed before commit");
    }, { baseDelayMs: 0 });
    process.env.EVENTS_DURABLE_CONSUMERS = "off";

    const outcome = await dispatchLocal(db, makeEvent("evt-plain-handler-failed"));
    expect(outcome.failures).toHaveLength(1);
    expect(outcome.failures[0]).toMatchObject({
      eventId: "evt-plain-handler-failed",
      error: "Error: plain handler failed before commit",
      retryable: false,
    });
    expect(await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.XP_EARNED))).toEqual([]);
    expect(await db.select().from(s.eventConsumerOffsets).where(eq(s.eventConsumerOffsets.eventId, "evt-plain-handler-failed"))).toEqual([]);
    expect(transport.published).toEqual([]);
  });
});

/* ------------------------------------------------------------------------------------------ *
 * J — nak delay. Minimal fake `nats` whose JsMsg carries info.redeliveryCount.
 * ------------------------------------------------------------------------------------------ */
function fakeNatsWithRedelivery(redeliveryCount: number) {
  type Msg = { data: Uint8Array; info: { redeliveryCount: number }; ack(): void; nak(...args: unknown[]): void };
  const jsSubs = new Map<string, Array<(m: Msg) => void>>();
  const naks: unknown[][] = [];
  const acks: number[] = [];
  function asyncIterOf<Item>(register: (cb: (m: Item) => void) => void): AsyncIterable<Item> {
    const queue: Item[] = [];
    let wake: (() => void) | null = null;
    register((m) => { queue.push(m); wake?.(); });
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
            h({ data, info: { redeliveryCount }, ack: () => acks.push(1), nak: (...args: unknown[]) => naks.push(args) });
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

describe("J — a nak'd JetStream delivery carries a bounded, growing redelivery delay", () => {
  it("jetStreamNakDelayMs: 5 s on the first delivery, doubling per redelivery, capped at 30 s; env-tunable; nonsense input falls back", () => {
    expect(jetStreamNakDelayMs(undefined)).toBe(5_000);
    expect(jetStreamNakDelayMs(1)).toBe(5_000);
    expect(jetStreamNakDelayMs(2)).toBe(10_000);
    expect(jetStreamNakDelayMs(3)).toBe(20_000);
    expect(jetStreamNakDelayMs(4)).toBe(30_000);
    expect(jetStreamNakDelayMs(50)).toBe(30_000);
    expect(jetStreamNakDelayMs(Number.NaN)).toBe(5_000);
    expect(jetStreamNakDelayMs(1, { EVENTS_JS_NAK_BASE_MS: "1000", EVENTS_JS_NAK_MAX_MS: "3000" })).toBe(1_000);
    expect(jetStreamNakDelayMs(3, { EVENTS_JS_NAK_BASE_MS: "1000", EVENTS_JS_NAK_MAX_MS: "3000" })).toBe(3_000);
    expect(jetStreamNakDelayMs(1, { EVENTS_JS_NAK_BASE_MS: "nope" })).toBe(5_000);
    expect(jetStreamNakDelayMs(1, { EVENTS_JS_NAK_BASE_MS: "10000", EVENTS_JS_NAK_MAX_MS: "1" })).toBe(10_000); // max never below base
  });

  it("the transport naks with the delay derived from the server's redelivery count (third delivery → 20 s) and never acks", async () => {
    const fake = fakeNatsWithRedelivery(3);
    const t = await createNatsJetStreamTransport("nats://fake", undefined, async () => fake.module);
    await t.subscribe("aivo.events.probe.recorded", async () => {
      throw new Error("claim_persist_failed: database unreachable");
    });
    await t.publish("aivo.events.probe.recorded", new TextEncoder().encode("{}"));
    await vi.waitFor(() => expect(fake.naks).toHaveLength(1));
    expect(fake.acks).toHaveLength(0);
    expect(fake.naks[0]).toEqual([20_000]);
  });
});

describe("K — readiness exposes a stable reason code, never the broker's free text", () => {
  const FREE_TEXT = "nats: stream AIVO_EVENTS consumer aivo_web_x could not be ensured: account has JetStream disabled (10039)";

  it("transportReadiness(): the problem string carries reason=<code>, not the free-text error; the status keeps the text for the server log", () => {
    _setTransportStatusForTests({ required: "jetstream", active: "core_nats", state: "durable_degraded", connected: true, lastError: FREE_TEXT, errorCode: "jetstream_unavailable" });
    const v = transportReadiness({ NATS_URL: "nats://broker:4222", NATS_JETSTREAM: "on" });
    expect(v.problems).toHaveLength(1);
    expect(v.problems[0]).toMatch(/^event_transport_required_mode_not_active: NATS_JETSTREAM=on .*reason=jetstream_unavailable\)$/);
    expect(v.problems[0]).not.toContain("AIVO_EVENTS");
    expect(v.problems[0]).not.toContain("10039");
    expect(v.status.lastError).toBe(FREE_TEXT);
    expect(v.status.errorCode).toBe("jetstream_unavailable");
  });

  it("every status transition pairs its text with a code, and a cleared error clears the code", () => {
    _setTransportStatusForTests({ required: "jetstream", active: "jetstream", state: "durable_binding", connected: true });
    expect(markTransportBound(3, 10)).toMatchObject({ state: "durable_degraded", errorCode: "bind_failed" });
    expect(markTransportBound(10, 10)).toMatchObject({ state: "durable_active", lastError: null, errorCode: null });
    expect(markTransportConnection({ type: "disconnect", detail: "read ECONNRESET 10.0.0.9:4222" })).toMatchObject({ state: "durable_disconnected", errorCode: "disconnected" });
    expect(markTransportConnection({ type: "reconnect" })).toMatchObject({ state: "durable_active", errorCode: null, lastError: null });
    expect(markTransportConnection({ type: "error", detail: "auth violation" })).toMatchObject({ errorCode: "connection_error" });
    expect(markTransportConnection({ type: "ldm" })).toMatchObject({ errorCode: "lame_duck" });
    expect(markTransportConnection({ type: "closed", detail: "drained" })).toMatchObject({ state: "durable_degraded", errorCode: "disconnected" });
    expect(markTransportFailure(new Error("bind exploded"))).toMatchObject({ state: "durable_degraded", errorCode: "bind_failed", lastError: "bind exploded" });
    _setTransportStatusForTests({ required: "jetstream", active: null, state: "durable_degraded", connected: false });
    expect(markTransportBound(0, 5)).toMatchObject({ errorCode: "bind_failed" });
    expect(getTransportStatus().errorCode).toBe("bind_failed");
  });

  it("GET /api/ready: the JSON body carries errorCode and no lastError key; the free text is nowhere in the response", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("COOKIE_SECRET", "readiness-test-cookie-secret-32chars!!");
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("AUTH_PROVIDER", "legacy");
    vi.stubEnv("NATS_URL", "nats://user:secret@broker:4222");
    vi.stubEnv("NATS_JETSTREAM", "on");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      _setTransportStatusForTests({ required: "jetstream", active: "core_nats", state: "durable_degraded", connected: true, lastError: FREE_TEXT, errorCode: "jetstream_unavailable" });
      const { GET } = await import("../../app/api/ready/route");
      const res = await GET();
      const text = await res.text();
      const body = JSON.parse(text) as { ok: boolean; problems: string[]; eventTransportStatus: Record<string, unknown> };
      expect(res.status).toBe(503);
      expect(body.eventTransportStatus.errorCode).toBe("jetstream_unavailable");
      expect("lastError" in body.eventTransportStatus).toBe(false);
      expect(text).not.toContain("AIVO_EVENTS");
      expect(text).not.toContain("10039");
      expect(text).not.toContain("secret");
      expect(body.problems[0]).toMatch(/reason=jetstream_unavailable/);
      // …but the operator still gets the text in the server log.
      expect(vi.mocked(console.error).mock.calls.some((c) => String(c[0]).includes(FREE_TEXT))).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
