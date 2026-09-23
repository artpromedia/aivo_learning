/**
 * C09 — two REAL drainers on a REAL Postgres (gated on DATABASE_URL; skips
 * cleanly on PGlite-only runs). PGlite serializes every statement on one
 * connection, so only a real server with two independent connections proves
 * that two workers draining the SAME due rows at the SAME time — both inside
 * the provider call at once, held by a channel barrier — call the provider
 * exactly once per row, and that the conditional finalizes hold across
 * connections.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_c09_web \
 *     pnpm exec vitest run src/server/services/safety/__tests__/delivery-concurrency.pg.test.ts
 *
 * The database must be the web app's OWN (it is migrated here with the web
 * journal; the platform services' packages/db schema collides on shared
 * tables — see db/client.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as schema from "../../../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../../../db/client";
import { notifyCrisis } from "../notify";
import {
  acknowledgeSafetyNotificationsForRecipient,
  deliverDueSafetyNotifications,
  type ChannelOutcome,
  type SafetyChannelMessage,
} from "../delivery";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
/** Shared by every C09 real-Postgres safety suite (see beforeAll). */
const C09_PG_SUITE_LOCK = 7_090_901;
const T = `tenant-c09-pg-${Date.now()}`;
const LEARNER = `lrn-c09-${Date.now()}`;
const GUARDIAN = `g-c09-${Date.now()}`;
const COUNSELOR = `c-c09-${Date.now()}`;

describe.skipIf(!URL_)("safety_notifications lease/claim on real Postgres — concurrent drainers", () => {
  let workerA: Db;
  let workerB: Db;
  const closers: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    // Every real-Postgres safety suite shares this ONE database, and a
    // drainer claims ANY due row regardless of tenant — so two suites running
    // at once (vitest runs files in parallel workers) would drain each
    // other's rows through the wrong channel. A session-level advisory lock
    // serializes the suites; it is released in afterAll (or by the server
    // when the session ends).
    const lockClient = postgres(URL_!, { max: 1, onnotice: () => undefined });
    await lockClient`select pg_advisory_lock(${C09_PG_SUITE_LOCK})`;
    closers.push(async () => {
      await lockClient`select pg_advisory_unlock(${C09_PG_SUITE_LOCK})`;
      await lockClient.end({ timeout: 5 });
    });
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 4, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema }) as unknown as Db;
    };
    workerA = await open();
    await migrate(workerA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    workerB = await open();
    await workerA.insert(schema.tenants).values({ id: T, name: "C09 PG", type: "district" }).onConflictDoNothing();
    await workerA.insert(schema.learners).values({ id: LEARNER, tenantId: T, firstName: "Pia", lastName: "Grey", guardianIds: [GUARDIAN] });
    await workerA.insert(schema.people).values([
      { id: GUARDIAN, tenantId: T, name: "Gwen", role: "guardian", email: "gwen@pg.local" },
      { id: COUNSELOR, tenantId: T, name: "Cal", role: "therapist", email: "cal@pg.local" },
    ]);
    const [profile] = await workerA
      .insert(schema.iepProfiles)
      .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
      .returning();
    await workerA.insert(schema.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Cal" });
  }, 180_000);

  afterAll(async () => {
    if (workerA) {
      await workerA.delete(schema.safetyNotifications).where(eq(schema.safetyNotifications.tenantId, T));
      // audit_events is append-only (WORM) on real Postgres: the tenant-scoped audit rows stay.
      await workerA.delete(schema.iepServices).where(eq(schema.iepServices.tenantId, T));
      await workerA.delete(schema.iepProfiles).where(eq(schema.iepProfiles.tenantId, T));
      await workerA.delete(schema.people).where(eq(schema.people.tenantId, T));
      await workerA.delete(schema.learners).where(eq(schema.learners.tenantId, T));
      await workerA.delete(schema.tenants).where(eq(schema.tenants.id, T));
    }
    for (const c of closers) await c();
  });

  const rowsFor = (db: Db, reviewId: string) =>
    db.select().from(schema.safetyNotifications).where(and(eq(schema.safetyNotifications.tenantId, T), eq(schema.safetyNotifications.reviewId, reviewId)));

  /** A barrier channel: every call parks until `release()`; records calls and dedupes by key like a real provider. */
  function barrierChannel() {
    const calls: SafetyChannelMessage[] = [];
    const byKey = new Map<string, string>();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let inFlight = 0;
    let maxInFlight = 0;
    const send = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => {
      calls.push(msg);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await gate;
      inFlight -= 1;
      const id = byKey.get(msg.idempotencyKey) ?? `pm-${byKey.size + 1}`;
      byKey.set(msg.idempotencyKey, id);
      return { outcome: "accepted", providerMessageId: id };
    };
    return { send, calls, byKey, release: () => release(), stats: () => ({ maxInFlight }) };
  }

  it("two drainers on two connections, one due row, both racing the claim: the provider is called once", async () => {
    const reviewId = `rev-race-${Date.now()}`;
    await workerA.update(schema.learners).set({ guardianIds: [] }).where(eq(schema.learners.id, LEARNER)); // one recipient: the counselor
    await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: reviewId });
    await workerA.update(schema.learners).set({ guardianIds: [GUARDIAN] }).where(eq(schema.learners.id, LEARNER));
    expect(await rowsFor(workerA, reviewId)).toHaveLength(1);

    const ch = barrierChannel();
    const passA = deliverDueSafetyNotifications(workerA, { channel: ch.send, workerId: "pg-a", limit: 1, concurrency: 1 });
    const passB = deliverDueSafetyNotifications(workerB, { channel: ch.send, workerId: "pg-b", limit: 1, concurrency: 1 });
    await new Promise((r) => setTimeout(r, 400)); // both have tried to claim; one is parked in the provider
    expect(ch.calls).toHaveLength(1);
    const [claimed] = await rowsFor(workerA, reviewId);
    expect(claimed.status).toBe("claimed");
    expect(["pg-a", "pg-b"]).toContain(claimed.leaseOwner);
    ch.release();
    const [a, b] = await Promise.all([passA, passB]);
    expect(a.processed + b.processed).toBe(1);
    expect(a.accepted + b.accepted).toBe(1);
    expect(ch.calls).toHaveLength(1);
    const [after] = await rowsFor(workerA, reviewId);
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe("pm-1");
    expect(after.leaseOwner).toBe("");
  });

  it("a storm: 12 due rows, two drainers with 4-wide pools, every row sent exactly once and by exactly one worker", async () => {
    const reviews = Array.from({ length: 6 }, (_, i) => `rev-storm-${Date.now()}-${i}`);
    for (const r of reviews) await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: r, eventKey: r });
    const ch = barrierChannel();
    const passA = deliverDueSafetyNotifications(workerA, { channel: ch.send, workerId: "pg-a", limit: 12, concurrency: 4 });
    const passB = deliverDueSafetyNotifications(workerB, { channel: ch.send, workerId: "pg-b", limit: 12, concurrency: 4 });
    await new Promise((r) => setTimeout(r, 700));
    expect(ch.stats().maxInFlight).toBeGreaterThan(1); // genuinely parallel, across both workers
    ch.release();
    const [a, b] = await Promise.all([passA, passB]);
    expect(a.processed + b.processed).toBe(12);
    expect(a.accepted + b.accepted).toBe(12);
    expect(ch.calls).toHaveLength(12);
    expect(new Set(ch.calls.map((c) => c.idempotencyKey)).size).toBe(12);
    for (const r of reviews) {
      const rows = await rowsFor(workerA, r);
      expect(rows).toHaveLength(2);
      for (const row of rows) {
        expect(row.status).toBe("accepted");
        expect(row.leaseOwner).toBe("");
        expect(ch.calls.filter((c) => c.idempotencyKey === row.providerIdempotencyKey)).toHaveLength(1);
      }
    }
  });

  it("acknowledgement on connection B while A is inside the provider call: the row stays acknowledged with A's provider facts", async () => {
    const reviewId = `rev-ack-${Date.now()}`;
    await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: reviewId });
    const ch = barrierChannel();
    const passA = deliverDueSafetyNotifications(workerA, { channel: ch.send, workerId: "pg-a", limit: 2, concurrency: 2 });
    await new Promise((r) => setTimeout(r, 400));
    expect(ch.calls).toHaveLength(2);
    const own = await acknowledgeSafetyNotificationsForRecipient(workerB, { tenantId: T, reviewId, recipientId: GUARDIAN });
    expect(own).toHaveLength(1);
    expect(own[0].status).toBe("acknowledged");
    ch.release();
    const a = await passA;
    expect(a.accepted).toBe(2);
    expect(a.stale).toBe(0);
    const rows = await rowsFor(workerA, reviewId);
    const g = rows.find((r) => r.recipientId === GUARDIAN)!;
    expect(g.status).toBe("acknowledged");
    expect(g.providerMessageId).not.toBe("");
    expect(g.leaseOwner).toBe("");
    expect(rows.find((r) => r.recipientId === COUNSELOR)!.status).toBe("accepted");
  });

  it("a stale worker on connection A cannot regress an acceptance recorded by the takeover on connection B", async () => {
    const reviewId = `rev-stale-${Date.now()}`;
    await workerA.update(schema.learners).set({ guardianIds: [] }).where(eq(schema.learners.id, LEARNER));
    await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: reviewId });
    await workerA.update(schema.learners).set({ guardianIds: [GUARDIAN] }).where(eq(schema.learners.id, LEARNER));
    const t0 = new Date();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const lateFailure = async (): Promise<ChannelOutcome> => {
      await gate;
      return { outcome: "permanent", error: "late 4xx" };
    };
    const passA = deliverDueSafetyNotifications(workerA, { channel: lateFailure, workerId: "pg-a", now: t0, requestTimeoutMs: 5_000, leaseMs: 6_000, limit: 1, concurrency: 1 });
    await new Promise((r) => setTimeout(r, 300));
    const [claimed] = await rowsFor(workerB, reviewId);
    expect(claimed.leaseOwner).toBe("pg-a");
    const ch = barrierChannel();
    ch.release();
    const b = await deliverDueSafetyNotifications(workerB, { channel: ch.send, workerId: "pg-b", now: new Date(t0.getTime() + 7_000), limit: 1 });
    expect(b.recovered).toBe(1);
    expect(b.accepted).toBe(1);
    expect(ch.calls[0].idempotencyKey).toBe(claimed.providerIdempotencyKey);
    release();
    const a = await passA;
    expect(a.failed).toBe(0);
    expect(a.stale).toBe(1);
    const [after] = await rowsFor(workerA, reviewId);
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe("pm-1");
  });

  it("a claimed row with a NULL lease deadline (0064 rollback → roll-forward shape): two recoverers race, exactly one takeover, one send, and the alert leaves", async () => {
    const reviewId = `rev-null-lease-${Date.now()}`;
    await workerA.update(schema.learners).set({ guardianIds: [] }).where(eq(schema.learners.id, LEARNER)); // one recipient: the counselor
    await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: reviewId });
    await workerA.update(schema.learners).set({ guardianIds: [GUARDIAN] }).where(eq(schema.learners.id, LEARNER));
    const [queued] = await rowsFor(workerA, reviewId);
    // What down → up leaves for a row that was in flight: status kept, lease
    // bookkeeping gone (owner '', deadline NULL, key '' and epoch 1 by default).
    await workerA
      .update(schema.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "", leaseExpiresAt: null, providerIdempotencyKey: "", sendEpoch: 1, version: 0 })
      .where(eq(schema.safetyNotifications.id, queued.id));

    const lookups: string[] = [];
    const ch = barrierChannel();
    const adapter = { send: ch.send, lookup: async (key: string) => (lookups.push(key), { found: false as const }) };
    const passA = deliverDueSafetyNotifications(workerA, { channel: adapter, workerId: "pg-a", limit: 1, concurrency: 1 });
    const passB = deliverDueSafetyNotifications(workerB, { channel: adapter, workerId: "pg-b", limit: 1, concurrency: 1 });
    await new Promise((r) => setTimeout(r, 400)); // both have tried the takeover; one is parked in the provider
    expect(ch.calls).toHaveLength(1);
    const [claimed] = await rowsFor(workerA, reviewId);
    expect(claimed.status).toBe("claimed");
    expect(["pg-a", "pg-b"]).toContain(claimed.leaseOwner);
    expect(claimed.leaseExpiresAt).not.toBeNull();
    ch.release();
    const [a, b] = await Promise.all([passA, passB]);
    expect(a.recovered + b.recovered).toBe(1);
    expect(a.processed + b.processed).toBe(1);
    expect(a.accepted + b.accepted).toBe(1);
    expect(lookups).toEqual([`sn:${queued.id}:1`]); // lookup first, under the row's own key
    expect(ch.calls).toHaveLength(1);
    expect(ch.calls[0].idempotencyKey).toBe(`sn:${queued.id}:1`);
    const [after] = await rowsFor(workerA, reviewId);
    expect(after.status).toBe("accepted");
    expect(after.providerMessageId).toBe("pm-1");
    expect(after.leaseOwner).toBe("");
    expect(after.attempts).toBe(1); // a takeover is an attempt
  });
});
