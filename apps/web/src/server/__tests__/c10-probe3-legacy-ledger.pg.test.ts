/**
 * C10 verifier probe (round 3) — the fix-round-3 offsets-ledger repair on a REAL Postgres.
 *
 * The fix-3 suite proves migration 0065 (backfill + down) and the offset-first claim protocol on
 * PGlite only, and the real-Postgres claim suite migrated its database with ZERO legacy offsets, so
 * the backfill's `gen_random_uuid()`, `jsonb_build_object`, `to_char(... AT TIME ZONE 'UTC' ...)`
 * and the heal upsert's `ON CONFLICT ... DO UPDATE ... WHERE` were never executed against data on
 * Postgres 16. Gated on DATABASE_URL (skips cleanly on PGlite-only runs):
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_c10_web \
 *     pnpm exec vitest run src/server/__tests__/c10-probe3-legacy-ledger.pg.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import * as schema from "../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import { EVENTS, type AivoEvent } from "../events/types";
import {
  subscribeDurable,
  processDurableEvent,
  replayDeadLetter,
  recoverRetryableClaims,
  getRegisteredConsumer,
  _resetDurableRegistry,
} from "../events/durable";
import { _resetSubscribers } from "../events/bus";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const T = `tenant-c10-probe3-${Date.now()}`;
const MIGRATIONS = path.join(process.cwd(), "src", "server", "db", "migrations");

const statementsOf = (file: string): string[] =>
  fs
    .readFileSync(path.join(MIGRATIONS, file), "utf8")
    .split("--> statement-breakpoint")
    .map((x) => x.trim())
    .filter((x) => x.replace(/^--.*$/gm, "").trim().length > 0);

describe.skipIf(!URL_)("C10 probe 3 — legacy offsets ledger on real Postgres", () => {
  let db: Db;
  const closers: Array<() => Promise<void>> = [];
  const consumerIds = ["p3-legacy-a", "p3-legacy-b", "p3-modern", "p3-heal", "p3-heal-failed", "p3-dead"];

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(URL_!, { max: 2, onnotice: () => undefined });
    closers.push(() => client.end({ timeout: 5 }));
    db = drizzle(client, { schema }) as unknown as Db;
    await migrate(db as never, { migrationsFolder: MIGRATIONS });
    _resetSubscribers();
    _resetDurableRegistry();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  }, 180_000);

  afterAll(async () => {
    if (db) {
      await db.delete(schema.eventConsumerClaims).where(eq(schema.eventConsumerClaims.tenantId, T));
      await db.delete(schema.eventConsumerOffsets).where(eq(schema.eventConsumerOffsets.tenantId, T));
      await db.delete(schema.eventDeadLetters).where(eq(schema.eventDeadLetters.tenantId, T));
      await db.delete(schema.eventLog).where(eq(schema.eventLog.tenantId, T));
    }
    for (const c of closers) await c();
    _resetSubscribers();
    _resetDurableRegistry();
    vi.restoreAllMocks();
  });

  const event = (id: string, overrides: Partial<AivoEvent> = {}): AivoEvent => ({
    id,
    type: EVENTS.PROBE_RECORDED,
    tenantId: T,
    subjectId: "learner-p3",
    source: "test",
    payload: { learnerId: "learner-p3" },
    occurredAt: new Date("2026-09-12T10:00:00.000Z"),
    ...overrides,
  });

  it("migration 0065 backfills a processed claim per legacy offset on Postgres 16 (envelope from event_log, exact occurredAt, uuid id), is idempotent, and its down removes exactly the synthesised rows", async () => {
    const [up] = statementsOf("0065_c10_legacy_offset_claims.sql");
    const [down] = statementsOf("down/0065_c10_legacy_offset_claims.down.sql");
    const [logged] = await db
      .insert(schema.eventLog)
      .values({
        tenantId: T,
        type: EVENTS.PROBE_RECORDED,
        source: "legacy-src",
        subjectId: "learner-legacy-a",
        payload: { k: 1 },
        occurredAt: new Date("2026-08-02T01:02:03.456Z"),
      })
      .returning();
    await db.insert(schema.eventConsumerOffsets).values([
      { tenantId: T, consumerId: "p3-legacy-a", eventId: logged.id, eventType: EVENTS.PROBE_RECORDED, processedAt: new Date("2026-08-02T01:02:04.000Z") },
      { tenantId: T, consumerId: "p3-legacy-b", eventId: `evt-pruned-${T}`, eventType: EVENTS.PROBE_RECORDED },
      { tenantId: T, consumerId: "p3-modern", eventId: `evt-modern-${T}`, eventType: EVENTS.PROBE_RECORDED },
    ]);
    await db.insert(schema.eventConsumerClaims).values({
      tenantId: T,
      consumerId: "p3-modern",
      eventId: `evt-modern-${T}`,
      eventType: EVENTS.PROBE_RECORDED,
      status: "processed",
      attempts: 2,
      claimToken: "tok-modern",
      envelope: { id: `evt-modern-${T}` },
    });

    await db.execute(sql.raw(up));
    const claims = await db
      .select()
      .from(schema.eventConsumerClaims)
      .where(and(eq(schema.eventConsumerClaims.tenantId, T), inArray(schema.eventConsumerClaims.consumerId, consumerIds)));
    const byKey = Object.fromEntries(claims.map((c) => [c.consumerId, c]));
    expect(Object.keys(byKey).sort()).toEqual(["p3-legacy-a", "p3-legacy-b", "p3-modern"]);
    expect(byKey["p3-legacy-a"]).toMatchObject({
      status: "processed",
      attempts: 0,
      claimToken: "",
      lastError: "",
      eventId: logged.id,
      envelope: {
        id: logged.id,
        type: EVENTS.PROBE_RECORDED,
        tenantId: T,
        subjectId: "learner-legacy-a",
        source: "legacy-src",
        occurredAt: "2026-08-02T01:02:03.456Z",
        payload: { k: 1 },
      },
    });
    expect(byKey["p3-legacy-a"].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(byKey["p3-legacy-a"].claimedAt.toISOString()).toBe("2026-08-02T01:02:04.000Z");
    expect(byKey["p3-legacy-b"]).toMatchObject({ status: "processed", attempts: 0, claimToken: "", envelope: {} });
    expect(byKey["p3-modern"]).toMatchObject({ status: "processed", attempts: 2, claimToken: "tok-modern" });

    await db.execute(sql.raw(up)); // idempotent
    expect(
      await db
        .select()
        .from(schema.eventConsumerClaims)
        .where(and(eq(schema.eventConsumerClaims.tenantId, T), inArray(schema.eventConsumerClaims.consumerId, consumerIds))),
    ).toHaveLength(3);

    // Redelivery of the backfilled legacy event through the claim protocol is a no-op.
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "p3-legacy-a", async () => { runs++; }, { baseDelayMs: 0 });
    const reg = getRegisteredConsumer("p3-legacy-a", EVENTS.PROBE_RECORDED)!;
    expect(await processDurableEvent(db, reg, event(logged.id, { subjectId: "learner-legacy-a", source: "legacy-src" }))).toEqual({ status: "skipped_processed" });
    expect(runs).toBe(0);

    await db.execute(sql.raw(down));
    const after = await db
      .select()
      .from(schema.eventConsumerClaims)
      .where(and(eq(schema.eventConsumerClaims.tenantId, T), inArray(schema.eventConsumerClaims.consumerId, consumerIds)));
    expect(after.map((c) => c.consumerId)).toEqual(["p3-modern"]);
    expect(
      await db
        .select()
        .from(schema.eventConsumerOffsets)
        .where(and(eq(schema.eventConsumerOffsets.tenantId, T), inArray(schema.eventConsumerOffsets.consumerId, consumerIds))),
    ).toHaveLength(3);
  });

  it("offset-first claim protocol on Postgres: offset-only → heal (backfill shape); failed claim + offset → converged and the sweep skips it; dead claim + offset → left alone and the replay resolves already_processed", async () => {
    let runs = 0;
    subscribeDurable(EVENTS.PROBE_RECORDED, "p3-heal", async () => { runs++; }, { baseDelayMs: 0 });
    subscribeDurable(EVENTS.PROBE_RECORDED, "p3-heal-failed", async () => { runs++; }, { baseDelayMs: 0 });
    subscribeDurable(EVENTS.SAFETY_CRISIS_DETECTED, "p3-dead", async () => { runs++; }, { baseDelayMs: 0 });

    // (a) offset only
    const evA = event(`evt-p3-heal-${T}`);
    await db.insert(schema.eventConsumerOffsets).values({ tenantId: T, consumerId: "p3-heal", eventId: evA.id, eventType: evA.type });
    expect(await processDurableEvent(db, getRegisteredConsumer("p3-heal", EVENTS.PROBE_RECORDED)!, evA)).toEqual({ status: "skipped_processed" });
    const [healed] = await db
      .select()
      .from(schema.eventConsumerClaims)
      .where(and(eq(schema.eventConsumerClaims.consumerId, "p3-heal"), eq(schema.eventConsumerClaims.eventId, evA.id)));
    expect(healed).toMatchObject({ status: "processed", attempts: 0, claimToken: "", tenantId: T, envelope: { id: evA.id, subjectId: "learner-p3" } });

    // (b) failed claim + offset → converged (DO UPDATE ... WHERE on real PG)
    const evB = event(`evt-p3-heal-failed-${T}`);
    await db.insert(schema.eventConsumerOffsets).values({ tenantId: T, consumerId: "p3-heal-failed", eventId: evB.id, eventType: evB.type });
    await db.insert(schema.eventConsumerClaims).values({
      tenantId: T,
      consumerId: "p3-heal-failed",
      eventId: evB.id,
      eventType: evB.type,
      status: "failed",
      attempts: 1,
      claimToken: "old",
      lastError: "boom",
      leaseExpiresAt: new Date(Date.now() - 60_000),
      envelope: { id: evB.id, type: evB.type, tenantId: T, subjectId: evB.subjectId, source: evB.source, payload: {}, occurredAt: evB.occurredAt.toISOString() },
    });
    const swept = await recoverRetryableClaims(db);
    expect(swept.processed).toBe(0);
    expect(swept.retryable).toBe(0);
    const [converged] = await db
      .select()
      .from(schema.eventConsumerClaims)
      .where(and(eq(schema.eventConsumerClaims.consumerId, "p3-heal-failed"), eq(schema.eventConsumerClaims.eventId, evB.id)));
    expect(converged).toMatchObject({ status: "processed", lastError: "" });

    // (c) dead claim + pending dead letter + offset → replay is already_processed, claim untouched
    const evC = event(`evt-p3-dead-${T}`, { type: EVENTS.SAFETY_CRISIS_DETECTED, subjectId: "learner-dead-p3" });
    await db.insert(schema.eventConsumerOffsets).values({ tenantId: T, consumerId: "p3-dead", eventId: evC.id, eventType: evC.type });
    await db.insert(schema.eventConsumerClaims).values({
      tenantId: T, consumerId: "p3-dead", eventId: evC.id, eventType: evC.type, status: "dead", attempts: 3, claimToken: "old",
      envelope: { id: evC.id, type: evC.type, tenantId: T, subjectId: evC.subjectId, source: evC.source, payload: {}, occurredAt: evC.occurredAt.toISOString() },
    });
    const [dl] = await db
      .insert(schema.eventDeadLetters)
      .values({
        tenantId: T, consumerId: "p3-dead", eventId: evC.id, eventType: evC.type, payload: {}, error: "old", attempts: 3, status: "pending",
        subjectId: evC.subjectId, source: evC.source, occurredAt: evC.occurredAt,
        envelope: { id: evC.id, type: evC.type, tenantId: T, subjectId: evC.subjectId, source: evC.source, payload: {}, occurredAt: evC.occurredAt.toISOString() },
      })
      .returning();
    const result = await replayDeadLetter(db, { tenantId: T, deadLetterId: dl.id, consumerId: "p3-dead" });
    expect(result).toMatchObject({ ok: true, outcome: "already_processed", subjectId: "learner-dead-p3" });
    const [row] = await db.select().from(schema.eventDeadLetters).where(eq(schema.eventDeadLetters.id, dl.id));
    expect(row).toMatchObject({ status: "resolved", resolution: "already_processed" });
    const [deadClaim] = await db
      .select()
      .from(schema.eventConsumerClaims)
      .where(and(eq(schema.eventConsumerClaims.consumerId, "p3-dead"), eq(schema.eventConsumerClaims.eventId, evC.id)));
    expect(deadClaim.status).toBe("dead");

    expect(runs).toBe(0);
  });
});
