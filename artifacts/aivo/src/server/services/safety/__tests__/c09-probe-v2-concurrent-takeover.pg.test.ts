/**
 * C09 verifier probe (round 2) — two REAL drainers on two REAL Postgres
 * connections taking over the SAME abandoned lease at the same time.
 *
 * delivery-concurrency.pg.test.ts proves the due-row claim race and a takeover
 * against a still-running stale worker. This probes the other race the
 * abandoned-lease query must win: two recovery passes see the same expired
 * `claimed` row, both try `claimAbandonedSafetyNotification`, both would ask
 * the provider's lookup. FOR UPDATE SKIP LOCKED must let exactly one in, so
 * the provider is asked exactly once and nothing is re-sent.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_c09_web \
 *     pnpm exec vitest run src/server/services/safety/__tests__/c09-probe-v2-concurrent-takeover.pg.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import * as schema from "../../../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../../../db/client";
import { notifyCrisis } from "../notify";
import { deliverDueSafetyNotifications, type ChannelLookupOutcome, type SafetyChannelAdapter, type SafetyChannelMessage } from "../delivery";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
/** Shared by every C09 real-Postgres safety suite (see beforeAll). */
const C09_PG_SUITE_LOCK = 7_090_901;
const T = `tenant-c09-v2-${Date.now()}`;
const LEARNER = `lrn-c09-v2-${Date.now()}`;
const COUNSELOR = `c-c09-v2-${Date.now()}`;

describe.skipIf(!URL_)("abandoned-lease takeover on real Postgres — two concurrent recoverers", () => {
  let workerA: Db;
  let workerB: Db;
  const closers: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    // Serialized against delivery-concurrency.pg.test.ts: both suites share
    // this database and a drainer claims ANY due row, so run one at a time
    // (same session-level advisory lock; released in afterAll).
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
    await workerA.insert(schema.tenants).values({ id: T, name: "C09 PG v2", type: "district" }).onConflictDoNothing();
    await workerA.insert(schema.learners).values({ id: LEARNER, tenantId: T, firstName: "Pia", lastName: "Grey", guardianIds: [] });
    await workerA.insert(schema.people).values([{ id: COUNSELOR, tenantId: T, name: "Cal", role: "therapist", email: "cal@pg.local" }]);
    const [profile] = await workerA
      .insert(schema.iepProfiles)
      .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
      .returning();
    await workerA.insert(schema.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Cal" });
  }, 180_000);

  afterAll(async () => {
    if (workerA) {
      await workerA.delete(schema.safetyNotifications).where(eq(schema.safetyNotifications.tenantId, T));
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

  it("one expired claimed row, two recoverers racing: one takeover, one provider lookup, zero sends", async () => {
    const reviewId = `rev-takeover-${Date.now()}`;
    await notifyCrisis(workerA, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId, eventKey: reviewId });
    const [row] = await rowsFor(workerA, reviewId);
    const key = `sn:${row.id}:1`;
    // A worker died after provider acceptance; its lease has expired.
    await workerA
      .update(schema.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "pg-dead", leaseExpiresAt: new Date(Date.now() - 60_000), providerIdempotencyKey: key })
      .where(eq(schema.safetyNotifications.id, row.id));

    const sends: SafetyChannelMessage[] = [];
    const lookups: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m);
        return { outcome: "accepted", providerMessageId: "pm-resent" };
      },
      lookup: async (k): Promise<ChannelLookupOutcome> => {
        lookups.push(k);
        await gate; // park so both recoverers are provably racing
        return { found: true, providerMessageId: "pm-provider-has-it" };
      },
    };
    const passA = deliverDueSafetyNotifications(workerA, { channel: adapter, workerId: "pg-a", limit: 1, concurrency: 1 });
    const passB = deliverDueSafetyNotifications(workerB, { channel: adapter, workerId: "pg-b", limit: 1, concurrency: 1 });
    await new Promise((r) => setTimeout(r, 500));
    expect(lookups).toEqual([key]);
    const [claimed] = await rowsFor(workerA, reviewId);
    expect(claimed.status).toBe("claimed");
    expect(["pg-a", "pg-b"]).toContain(claimed.leaseOwner);
    expect(claimed.attempts).toBe(1); // exactly one takeover charged the attempt
    release();
    const [a, b] = await Promise.all([passA, passB]);
    expect(a.recovered + b.recovered).toBe(1);
    expect(a.reconciled + b.reconciled).toBe(1);
    expect(a.accepted + b.accepted).toBe(1);
    expect(sends).toEqual([]);
    expect(lookups).toEqual([key]);
    const [after] = await rowsFor(workerA, reviewId);
    expect(after).toMatchObject({ status: "accepted", providerMessageId: "pm-provider-has-it", leaseOwner: "", attempts: 1, version: claimed.version + 1 });
  });
});
