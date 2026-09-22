/**
 * C09 verify round 7 — probe on REAL Postgres (gated on DATABASE_URL; skips
 * cleanly otherwise): two drainers on two connections each suppress a
 * DIFFERENT removed guardian of the SAME learner in the SAME pass, and each
 * recomputes the case's recipients on the roster its own send gate decided
 * on (round 7 pass-through, no read of its own). The current guardian —
 * added in family-svc, never signed in, absent from the web mirror — must be
 * enqueued EXACTLY once (the (tenant, dedupe key) unique index decides the
 * race between the two inserts), sent EXACTLY once, and no `no_recipient`
 * must be written. Both recomputes must report a canonical roster.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_c09_web \
 *     pnpm exec vitest run src/server/services/safety/__tests__/c09-probe-v7-concurrent-recompute.pg.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as schema from "../../../db/schema";
import type { Db } from "../../../db/client";
import { notifyCrisis } from "../notify";
import { resetCanonicalRosterCache } from "../authority";
import { deliverDueSafetyNotifications, type SafetyChannelMessage } from "../delivery";

const URL_ = process.env.DATABASE_URL;
/** Shared by every C09 real-Postgres safety suite (see delivery-concurrency.pg.test.ts). */
const C09_PG_SUITE_LOCK = 7_090_901;
const STAMP = Date.now();
const T = `tenant-c09-v7-${STAMP}`;
const LEARNER = `lrn-c09-v7-${STAMP}`;
const G1 = `g1-c09-v7-${STAMP}`;
const G2 = `g2-c09-v7-${STAMP}`;
const H = `h-c09-v7-${STAMP}`;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe.skipIf(!URL_)("two drainers suppress two removed guardians of one learner at once — the replacement is enqueued once (real Postgres)", () => {
  let workerA: Db;
  let workerB: Db;
  const closers: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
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
    await workerA.insert(schema.tenants).values({ id: T, name: "C09 PG v7", type: "district" }).onConflictDoNothing();
    // The web mirror knows G1 and G2; H was added in family-svc and has never signed in.
    await workerA.insert(schema.learners).values({ id: LEARNER, tenantId: T, firstName: "Pia", lastName: "Grey", guardianIds: [G1, G2] });
    await workerA.insert(schema.people).values([
      { id: G1, tenantId: T, name: "Gwen One", role: "guardian", email: "g1@pg.local" },
      { id: G2, tenantId: T, name: "Gwen Two", role: "guardian", email: "g2@pg.local" },
      { id: H, tenantId: T, name: "Hal Current", role: "guardian", email: "hal@pg.local" },
    ]);
  }, 180_000);

  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetCanonicalRosterCache();
    if (workerA) {
      await workerA.delete(schema.safetyNotifications).where(eq(schema.safetyNotifications.tenantId, T));
      // audit_events is append-only (WORM) on real Postgres: the tenant-scoped audit rows stay.
      await workerA.delete(schema.people).where(eq(schema.people.tenantId, T));
      await workerA.delete(schema.learners).where(eq(schema.learners.tenantId, T));
      await workerA.delete(schema.tenants).where(eq(schema.tenants.id, T));
    }
    for (const c of closers) await c();
  });

  const rowsFor = (db: Db, reviewId: string) =>
    db.select().from(schema.safetyNotifications).where(and(eq(schema.safetyNotifications.tenantId, T), eq(schema.safetyNotifications.reviewId, reviewId)));
  const audits = (db: Db, action: string) =>
    db.select().from(schema.auditEvents).where(and(eq(schema.auditEvents.tenantId, T), eq(schema.auditEvents.action, action)));
  const details = (a: { details: unknown }) => a.details as Record<string, unknown>;

  it("both send gates decide on [H] at the same instant; both suppress; both recompute on their own gate's roster; H holds ONE row, gets ONE send; no no_recipient", async () => {
    const reviewId = `rev-v7-${STAMP}`;
    vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
    resetCanonicalRosterCache();

    // Enqueue while family-svc still lists G1 and G2.
    vi.stubGlobal("fetch", async () => json({ guardianIds: [G1, G2] }));
    await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: reviewId });
    expect((await rowsFor(workerA, reviewId)).map((r) => r.recipientId).sort()).toEqual([G1, G2].sort());
    resetCanonicalRosterCache();

    // Custody changed: G1 and G2 out, H in. The first two roster reads (the two
    // send gates, one per worker) park on a barrier so both workers decide,
    // suppress and recompute together; every later read answers at once.
    let fetches = 0;
    let arrived = 0;
    let release: () => void = () => undefined;
    const barrier = new Promise<void>((r) => (release = r));
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      if (fetches <= 2) {
        arrived += 1;
        if (arrived === 2) release();
        await barrier;
      }
      return json({ guardianIds: [H] });
    });

    const calls: SafetyChannelMessage[] = [];
    const send = async (msg: SafetyChannelMessage) => {
      calls.push(msg);
      return { outcome: "accepted" as const, providerMessageId: `pm-v7-${calls.length}` };
    };
    const [a, b] = await Promise.all([
      deliverDueSafetyNotifications(workerA, { channel: send, workerId: "pg-v7-a", limit: 5, concurrency: 1 }),
      deliverDueSafetyNotifications(workerB, { channel: send, workerId: "pg-v7-b", limit: 5, concurrency: 1 }),
    ]);

    // Each worker claimed one of the two guardian rows (SKIP LOCKED), both
    // suppressed, ONE recompute created H's row and the other found it
    // already there (replayed), and exactly one worker then claimed and sent it.
    expect(a.suppressed + b.suppressed).toBe(2);
    expect(a.replacementsQueued + b.replacementsQueued).toBe(1);
    expect(a.accepted + b.accepted).toBe(1);
    expect(a.processed + b.processed).toBe(3);
    expect(a.stale + b.stale).toBe(0);
    expect(a.looped + b.looped).toBe(0);
    expect(a.authorityDeferred + b.authorityDeferred).toBe(0);
    expect(calls.map((c) => c.toContact)).toEqual(["hal@pg.local"]);

    const rows = await rowsFor(workerA, reviewId);
    expect(rows).toHaveLength(3);
    for (const g of [G1, G2]) {
      expect(rows.find((r) => r.recipientId === g)).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed", leaseOwner: "" });
    }
    const hRows = rows.filter((r) => r.recipientId === H);
    expect(hRows).toHaveLength(1);
    expect(hRows[0]).toMatchObject({ status: "accepted", recipientRole: "guardian", sendEpoch: 1, leaseOwner: "" });
    expect(hRows[0].providerIdempotencyKey).toBe(`sn:${hRows[0].id}:1`);
    expect(calls[0].idempotencyKey).toBe(hRows[0].providerIdempotencyKey);
    // Three reads in total: two send gates (G1's, G2's) and H's own; the two
    // recomputes made none.
    expect(fetches).toBe(3);

    const suppressedIds = rows.filter((r) => r.status === "suppressed").map((r) => r.id);
    const enqueued = (await audits(workerA, "safety_notification_enqueued")).filter((x) => suppressedIds.includes(String(details(x).replacing)));
    const replayed = (await audits(workerA, "safety_notification_replayed")).filter((x) => suppressedIds.includes(String(details(x).replacing)));
    expect(enqueued).toHaveLength(1);
    expect(details(enqueued[0])).toMatchObject({ guardianSource: "canonical", queued: 1, excluded: 1, guardians: 1 });
    expect(replayed).toHaveLength(1);
    expect(details(replayed[0])).toMatchObject({ guardianSource: "canonical", queued: 0, requeued: 0, replayed: 1, excluded: 1 });
    expect(new Set([...enqueued, ...replayed].map((x) => details(x).replacing)).size).toBe(2); // one recompute per suppression
    expect(await audits(workerA, "safety_notification_no_recipient")).toHaveLength(0);
    expect(await audits(workerA, "safety_notification_suppressed")).toHaveLength(2);
  }, 60_000);
});
