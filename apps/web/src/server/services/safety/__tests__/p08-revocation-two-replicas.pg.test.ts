/**
 * P08 on REAL Postgres (gated on DATABASE_URL; skips cleanly on PGlite-only
 * runs): two web replicas — two independent module instances of the safety
 * authority, notice loader and acknowledge, each on its OWN connection pool —
 * against one database and one family-svc (the stateful fake at the fetch
 * boundary, helpers/fake-family-svc.ts).
 *
 * PGlite serializes every statement on one connection, so only a real server
 * with two pools shows the cross-replica write behaviour:
 *   - right after a canonical revocation, both replicas acknowledging AT THE
 *     SAME TIME mutate nothing (status, acknowledged_at, version unchanged);
 *   - once reinstated, both replicas acknowledging at the same time advance
 *     the row exactly once (one version bump, one acknowledged_at, both
 *     callers answered with it) — the monotonic acknowledge holds across
 *     replicas;
 *   - during a family-svc outage both replicas answer `unavailable` and
 *     disclose nothing.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/<web db> \
 *     pnpm exec vitest run src/server/services/safety/__tests__/p08-revocation-two-replicas.pg.test.ts
 *
 * The database must be the web app's OWN (migrated here with the web journal).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { randomUUID } from "node:crypto";
import * as jose from "jose";
import { and, eq } from "drizzle-orm";
import * as schema from "../../../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../../../db/client";
import { FakeFamilySvc } from "./helpers/fake-family-svc";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
/** Shared by every C09/P08 real-Postgres safety suite: a drainer claims ANY due row, so the suites serialize. */
const C09_PG_SUITE_LOCK = 7_090_901;
const T = randomUUID();
const LEARNER = randomUUID();
const OWNER = randomUUID();
const GUARDIAN = randomUUID();
const GRANT = randomUUID();
/** A second co-parent whose row is still UNACKNOWLEDGED when the grant is revoked. */
const COPARENT = randomUUID();
const COPARENT_GRANT = randomUUID();
const FAMILY_BASE = "https://family.internal.test";

interface Replica {
  db: Db;
  load: typeof import("../../../../app/safety/notice/[reviewId]/load");
  delivery: typeof import("../delivery");
  authority: typeof import("../authority");
}

describe.skipIf(!URL_)("P08 — two web replicas on two connection pools (real Postgres)", () => {
  const closers: Array<() => Promise<void>> = [];
  let A: Replica;
  let B: Replica;
  let family: FakeFamilySvc;
  let reviewId: string;

  const boot = async (db: Db): Promise<Replica> => {
    vi.resetModules();
    return {
      db,
      load: await import("../../../../app/safety/notice/[reviewId]/load"),
      delivery: await import("../delivery"),
      authority: await import("../authority"),
    };
  };
  const rowOf = async (recipientId: string) => {
    const [row] = await A.db
      .select({ status: schema.safetyNotifications.status, acknowledgedAt: schema.safetyNotifications.acknowledgedAt, version: schema.safetyNotifications.version })
      .from(schema.safetyNotifications)
      .where(and(eq(schema.safetyNotifications.tenantId, T), eq(schema.safetyNotifications.reviewId, reviewId), eq(schema.safetyNotifications.recipientId, recipientId)));
    return row;
  };
  const guardianRow = () => rowOf(GUARDIAN);
  const transition = async (kind: "revoke" | "suspend" | "restore", ownerToken: string, grantId = GRANT) => {
    const res = await family.fetch(`${FAMILY_BASE}/api/access/grants/${grantId}/${kind}`, { method: "POST", headers: { authorization: `Bearer ${ownerToken}` } });
    expect(res.status).toBe(200);
  };

  let ownerToken: string;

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
    const dbA = await open();
    await migrate(dbA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    const dbB = await open();
    A = await boot(dbA);
    B = await boot(dbB);

    const keys = await jose.generateKeyPair("RS256");
    ownerToken = await new jose.SignJWT({ sub: OWNER, tenantId: T, role: "PARENT", token_use: "access" })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .setIssuer("aivo:identity-svc")
      .sign(keys.privateKey);
    family = new FakeFamilySvc(FAMILY_BASE, "p08-pg-key", keys.publicKey);
    family.addLearner({ tenantId: T, learnerId: LEARNER, ownerId: OWNER });
    family.addGrant({ id: GRANT, tenantId: T, learnerId: LEARNER, userId: GUARDIAN, relationship: "guardian", grantedBy: OWNER });
    family.addGrant({ id: COPARENT_GRANT, tenantId: T, learnerId: LEARNER, userId: COPARENT, relationship: "guardian", grantedBy: OWNER });
    vi.stubEnv("FAMILY_SVC_URL", FAMILY_BASE);
    vi.stubEnv("INTERNAL_SERVICE_KEY", "p08-pg-key");
    vi.stubGlobal("fetch", family.fetch);

    await dbA.insert(schema.tenants).values({ id: T, name: "P08 PG", type: "district" }).onConflictDoNothing();
    await dbA.insert(schema.learners).values({ id: LEARNER, tenantId: T, firstName: "Pia", lastName: "Grey", guardianIds: [OWNER, GUARDIAN, COPARENT] });
    await dbA.insert(schema.people).values([
      { id: OWNER, tenantId: T, name: "Owen", role: "parent", email: `owner-${T}@pg.local` },
      { id: GUARDIAN, tenantId: T, name: "Gwen", role: "parent", email: `guardian-${T}@pg.local` },
      { id: COPARENT, tenantId: T, name: "Cleo", role: "parent", email: `coparent-${T}@pg.local` },
    ]);
    const [review] = await dbA.insert(schema.guardrailReviews).values({ tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: "p08 pg" }).returning();
    reviewId = review.id;
    // The real enqueue and send path: one intent per current guardian (owner + grant), each accepted.
    const { notifyCrisis } = await import("../notify");
    await notifyCrisis(dbA, { tenantId: T, learnerId: LEARNER, reason: "p08 pg", reviewId, eventKey: `p08-${T}` });
    await A.delivery.deliverDueSafetyNotifications(dbA, {
      channel: async (m) => ({ outcome: "accepted", providerMessageId: `pm-${m.toContact}` }),
      concurrency: 1,
    });
    const mine = await dbA
      .select({ recipientId: schema.safetyNotifications.recipientId, status: schema.safetyNotifications.status })
      .from(schema.safetyNotifications)
      .where(eq(schema.safetyNotifications.tenantId, T));
    expect(mine.map((r) => `${r.recipientId}:${r.status}`).sort()).toEqual([`${GUARDIAN}:accepted`, `${OWNER}:accepted`, `${COPARENT}:accepted`].sort());
  }, 180_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (A) {
      await A.db.delete(schema.safetyNotifications).where(eq(schema.safetyNotifications.tenantId, T));
      // audit_events is append-only (WORM) on real Postgres: the tenant-scoped audit rows stay.
      await A.db.delete(schema.guardrailReviews).where(eq(schema.guardrailReviews.tenantId, T));
      await A.db.delete(schema.people).where(eq(schema.people.tenantId, T));
      await A.db.delete(schema.learners).where(eq(schema.learners.tenantId, T));
      await A.db.delete(schema.tenants).where(eq(schema.tenants.id, T));
    }
    for (const c of closers) await c();
  });

  const view = (r: Replica) => r.load.loadSafetyNoticeView(r.db, { tenantId: T, recipientId: GUARDIAN, reviewId });
  const ack = (r: Replica) => r.delivery.acknowledgeSafetyNoticeForRecipient(r.db, { tenantId: T, reviewId, recipientId: GUARDIAN });

  it("the replicas are independent module instances on independent pools", () => {
    expect(A.authority).not.toBe(B.authority);
    expect(A.db).not.toBe(B.db);
  });

  it("suspended in family-svc: both replicas, at the same time, refuse the notice and the acknowledge and mutate nothing", async () => {
    const [primeA, primeB] = await Promise.all([view(A), view(B)]);
    expect(primeA.state).toBe("notice");
    expect(primeB.state).toBe("notice");
    const before = await guardianRow();
    expect(before.status).toBe("accepted");

    await transition("suspend", ownerToken);
    const [vA, vB, aA, aB] = await Promise.all([view(A), view(B), ack(A), ack(B)]);
    expect(vA).toEqual({ state: "none" });
    expect(vB).toEqual({ state: "none" });
    for (const a of [aA, aB]) expect(a).toEqual({ rows: [], changed: 0, acknowledgedAt: null, unavailable: false });
    expect(await guardianRow()).toEqual(before);
  });

  it("family-svc down: both replicas answer `unavailable`, disclose nothing and mutate nothing", async () => {
    const before = await guardianRow();
    family.outage = "network";
    try {
      const [vA, vB, aA, aB] = await Promise.all([view(A), view(B), ack(A), ack(B)]);
      expect(vA).toEqual({ state: "unavailable" });
      expect(vB).toEqual({ state: "unavailable" });
      for (const a of [aA, aB]) expect(a).toEqual({ rows: [], changed: 0, acknowledgedAt: null, unavailable: true });
    } finally {
      family.outage = false;
    }
    expect(await guardianRow()).toEqual(before);
  });

  it("restored in family-svc: both replicas acknowledging at the same time advance the row exactly once", async () => {
    const before = await guardianRow();
    await transition("restore", ownerToken);
    const [aA, aB] = await Promise.all([ack(A), ack(B)]);
    expect(aA.changed + aB.changed).toBe(1);
    expect(aA.acknowledgedAt).not.toBeNull();
    expect(aA.acknowledgedAt?.toISOString()).toBe(aB.acknowledgedAt?.toISOString());
    const after = await guardianRow();
    expect(after.status).toBe("acknowledged");
    expect(after.version).toBe(before.version + 1);
    expect(after.acknowledgedAt?.toISOString()).toBe(aA.acknowledgedAt?.toISOString());

    // Revoked for good afterwards: the acknowledged row is left exactly as it is, on both replicas.
    await transition("revoke", ownerToken);
    const [rA, rB] = await Promise.all([ack(A), ack(B)]);
    for (const r of [rA, rB]) expect(r).toEqual({ rows: [], changed: 0, acknowledgedAt: null, unavailable: false });
    expect(await guardianRow()).toEqual(after);
  });

  it("revoked through the canonical family route while the row is still UNACKNOWLEDGED: both replicas refuse the notice and the acknowledge and mutate nothing", async () => {
    // The previous case revokes an already-acknowledged row, which the
    // monotonic acknowledge could not change anyway. This one revokes a
    // co-parent whose row is still `accepted`, after BOTH replicas were
    // primed with a positive decision, so a write before (or without) the
    // authority check would change status / acknowledged_at / version here.
    const viewOf = (r: Replica) => r.load.loadSafetyNoticeView(r.db, { tenantId: T, recipientId: COPARENT, reviewId });
    const ackOf = (r: Replica) => r.delivery.acknowledgeSafetyNoticeForRecipient(r.db, { tenantId: T, reviewId, recipientId: COPARENT });
    const [primeA, primeB] = await Promise.all([viewOf(A), viewOf(B)]);
    expect(primeA.state).toBe("notice");
    expect(primeB.state).toBe("notice");
    const before = await rowOf(COPARENT);
    expect(before.status).toBe("accepted");
    expect(before.acknowledgedAt).toBeNull();

    await transition("revoke", ownerToken, COPARENT_GRANT);
    const [vA, vB, aA, aB] = await Promise.all([viewOf(A), viewOf(B), ackOf(A), ackOf(B)]);
    expect(vA).toEqual({ state: "none" });
    expect(vB).toEqual({ state: "none" });
    for (const a of [aA, aB]) expect(a).toEqual({ rows: [], changed: 0, acknowledgedAt: null, unavailable: false });
    expect(await rowOf(COPARENT)).toEqual(before);
  });
});
