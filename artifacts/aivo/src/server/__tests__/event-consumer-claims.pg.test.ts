/**
 * C10 — multi-worker claim race on a REAL Postgres (gated on DATABASE_URL; skips cleanly on PGlite-only
 * runs). PGlite serializes every statement on one connection, so only a real server with two
 * independent connections can prove that two workers processing the SAME event concurrently —
 * both inside the handler at the same time — make exactly one logical effect.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_c10_web \
 *     pnpm exec vitest run src/server/__tests__/event-consumer-claims.pg.test.ts
 *
 * The database must be the web app's OWN (it is migrated here with the web journal; the platform
 * services' packages/db schema collides on shared tables — see db/client.ts).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import * as schema from "../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import { EVENTS, type AivoEvent } from "../events/types";
import { subscribeDurable, processDurableEvent, getRegisteredConsumer, _resetDurableRegistry } from "../events/durable";
import { _resetSubscribers } from "../events/bus";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const T = `tenant-c10-pg-${Date.now()}`;

describe.skipIf(!URL_)("event_consumer_claims on real Postgres — concurrent workers", () => {
  let workerA: Db;
  let workerB: Db;
  const closers: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 2, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema }) as unknown as Db;
    };
    workerA = await open();
    await migrate(workerA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    workerB = await open();
    _resetSubscribers();
    _resetDurableRegistry();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  }, 180_000);

  afterAll(async () => {
    if (workerA) {
      await workerA.delete(schema.eventConsumerClaims).where(eq(schema.eventConsumerClaims.tenantId, T));
      await workerA.delete(schema.eventConsumerOffsets).where(eq(schema.eventConsumerOffsets.tenantId, T));
      await workerA.delete(schema.eventDeadLetters).where(eq(schema.eventDeadLetters.tenantId, T));
      await workerA.delete(schema.eventLog).where(eq(schema.eventLog.tenantId, T));
    }
    for (const c of closers) await c();
    _resetSubscribers();
    _resetDurableRegistry();
    vi.restoreAllMocks();
  });

  const event = (id: string): AivoEvent => ({
    id, type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "learner-pg", source: "test", payload: {}, occurredAt: new Date(),
  });

  it("two workers, same event, overlapping in the handler: one effect row, one offset, one processed claim; the loser skips", async () => {
    let inHandler = 0;
    let maxConcurrent = 0;
    let effects = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "pg-race", async (tx) => {
      inHandler++;
      maxConcurrent = Math.max(maxConcurrent, inHandler);
      await tx.insert(schema.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "effect:pg-race", payload: {} });
      await new Promise((r) => setTimeout(r, 250));
      effects++;
      inHandler--;
    }, { baseDelayMs: 0 });
    const reg = getRegisteredConsumer("pg-race", EVENTS.PROBE_RECORDED)!;
    const ev = event(`evt-pg-race-${Date.now()}`);

    const [a, b] = await Promise.all([processDurableEvent(workerA, reg, ev), processDurableEvent(workerB, reg, ev)]);
    const statuses = [a.status, b.status];
    expect(statuses.filter((x) => x === "processed")).toHaveLength(1);
    expect(statuses.filter((x) => x === "skipped_claimed")).toHaveLength(1); // the loser saw a LIVE lease, not a finished offset
    expect(effects).toBe(1);
    expect(maxConcurrent).toBe(1); // the claim, not luck, kept the second worker out of the handler
    const rows = await workerA.select().from(schema.eventLog).where(and(eq(schema.eventLog.tenantId, T), eq(schema.eventLog.source, "effect:pg-race")));
    expect(rows).toHaveLength(1);
    const claims = await workerA.select().from(schema.eventConsumerClaims).where(eq(schema.eventConsumerClaims.eventId, ev.id));
    expect(claims).toHaveLength(1);
    expect(claims[0].status).toBe("processed");
    expect(await workerA.select().from(schema.eventConsumerOffsets).where(eq(schema.eventConsumerOffsets.eventId, ev.id))).toHaveLength(1);
  });

  it("twenty concurrent deliveries across two connections of the same event make one effect", async () => {
    let effects = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "pg-storm", async (tx) => {
      await tx.insert(schema.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "effect:pg-storm", payload: {} });
      await new Promise((r) => setTimeout(r, 40));
      effects++;
    }, { baseDelayMs: 0 });
    const reg = getRegisteredConsumer("pg-storm", EVENTS.PROBE_RECORDED)!;
    const ev = event(`evt-pg-storm-${Date.now()}`);
    const outcomes = await Promise.all(
      Array.from({ length: 20 }, (_, i) => processDurableEvent(i % 2 ? workerA : workerB, reg, ev)),
    );
    expect(outcomes.filter((o) => o.status === "processed")).toHaveLength(1);
    expect(outcomes.filter((o) => o.status === "retryable")).toHaveLength(0);
    expect(effects).toBe(1);
    const [{ n }] = await workerA
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.eventLog)
      .where(and(eq(schema.eventLog.tenantId, T), eq(schema.eventLog.source, "effect:pg-storm")));
    expect(n).toBe(1);
  });

  it("a worker whose lease expired mid-handler cannot commit over a takeover: its transaction rolls back (ClaimLost) and the effect stays single", async () => {
    let effects = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    subscribeDurable(EVENTS.PROBE_RECORDED, "pg-lease", async (tx, e) => {
      await tx.insert(schema.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "effect:pg-lease", subjectId: e.subjectId, payload: {} });
      if (effects === 0 && inFirst) await gate; // the slow first worker waits until the takeover happened
      effects++;
    }, { baseDelayMs: 0, leaseMs: 50, maxAttempts: 1 });
    const reg = getRegisteredConsumer("pg-lease", EVENTS.PROBE_RECORDED)!;
    const ev = event(`evt-pg-lease-${Date.now()}`);
    let inFirst = true;
    const first = processDurableEvent(workerA, reg, ev);
    await new Promise((r) => setTimeout(r, 120)); // lease (50ms) is now expired while A is still inside its transaction
    inFirst = false;
    const second = await processDurableEvent(workerB, reg, ev); // takes over the expired lease and commits
    expect(second.status).toBe("processed");
    release();
    const firstOutcome = await first;
    expect(firstOutcome.status).toBe("skipped_claimed"); // A's commit was refused; its write rolled back
    const rows = await workerA.select().from(schema.eventLog).where(and(eq(schema.eventLog.tenantId, T), eq(schema.eventLog.source, "effect:pg-lease")));
    expect(rows).toHaveLength(1);
    expect(effects).toBe(2); // both handlers ran, but only ONE effect committed
  });

  it("rolling deploy (fix round 3): a LEGACY check-then-handle worker commits the offset while the new worker is inside its handler — the new worker's effect rolls back, one effect total", async () => {
    let effects = 0;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    subscribeDurable(EVENTS.PROBE_RECORDED, "pg-legacy-race", async (tx, e) => {
      await tx.insert(schema.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "effect:pg-legacy-race", subjectId: e.subjectId, payload: {} });
      effects++;
      await gate; // the legacy worker on the other connection commits meanwhile
    }, { baseDelayMs: 0, leaseMs: 60_000, maxAttempts: 1 });
    const reg = getRegisteredConsumer("pg-legacy-race", EVENTS.PROBE_RECORDED)!;
    const ev = event(`evt-pg-legacy-${Date.now()}`);
    const modern = processDurableEvent(workerA, reg, ev);
    await new Promise((r) => setTimeout(r, 150)); // A is inside its transaction, claim held, offset not yet written
    // The legacy path (an older build): its own effect + the offset, no claim row.
    await workerB.insert(schema.eventLog).values({ tenantId: T, type: EVENTS.PROBE_RECORDED, source: "effect:pg-legacy-race", subjectId: ev.subjectId, payload: {} });
    await workerB.insert(schema.eventConsumerOffsets).values({ tenantId: T, consumerId: "pg-legacy-race", eventId: ev.id, eventType: ev.type });
    release();
    const outcome = await modern;
    expect(outcome.status).toBe("skipped_processed"); // A observed the legacy offset at insert time and rolled back
    expect(effects).toBe(1);
    const rows = await workerA.select().from(schema.eventLog).where(and(eq(schema.eventLog.tenantId, T), eq(schema.eventLog.source, "effect:pg-legacy-race")));
    expect(rows).toHaveLength(1); // the legacy effect only — A's write is gone
    const [claim] = await workerA.select().from(schema.eventConsumerClaims).where(and(eq(schema.eventConsumerClaims.consumerId, "pg-legacy-race"), eq(schema.eventConsumerClaims.eventId, ev.id)));
    expect(claim.status).toBe("processed");
    expect(await workerA.select().from(schema.eventConsumerOffsets).where(and(eq(schema.eventConsumerOffsets.consumerId, "pg-legacy-race"), eq(schema.eventConsumerOffsets.eventId, ev.id)))).toHaveLength(1);
    // A redelivery on either connection is a no-op.
    expect(await processDurableEvent(workerB, reg, ev)).toEqual({ status: "skipped_processed" });
    expect(effects).toBe(1);
  });
});
