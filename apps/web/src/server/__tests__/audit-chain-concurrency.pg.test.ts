/**
 * The per-tenant audit hash chain on a REAL PostgreSQL server under
 * concurrent appends (X20). Gated on DATABASE_URL; skips on PGlite-only runs,
 * FAILS without a database under AIVO_REQUIRE_DB_CERTIFICATION=1.
 *
 * PGlite runs every statement on one connection, so it cannot show the race:
 * before `appendAudit` took a per-tenant advisory transaction lock, appends on
 * separate connections all read the same chain head, and 12 concurrent
 * appends for one tenant gave every row seq 1 (a forked chain that
 * `verifyAuditChain` reports as broken). This suite appends concurrently from
 * two independent pools and asserts the chain stays linear, that another
 * tenant's appends are not serialized behind it, and that an append inside a
 * caller's transaction holds the chain until that transaction ends.
 *
 *   DATABASE_URL=postgres://…/aivo_web_cert \
 *     pnpm exec vitest run src/server/__tests__/audit-chain-concurrency.pg.test.ts
 *
 * The database must be the web app's OWN (migrated here with the web journal).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { asc, eq, sql } from "drizzle-orm";
import * as schema from "../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import { appendAudit, findAuditChainForks, verifyAuditChain } from "../core/audit";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const T = `tenant-audit-race-${RUN}`;
const T2 = `tenant-audit-race-other-${RUN}`;
const T3 = `tenant-audit-race-tx-${RUN}`;

describe.skipIf(!URL_)("web audit chain under concurrent appends on real Postgres", () => {
  let connA: Db;
  let connB: Db;
  const closers: Array<() => Promise<void>> = [];

  const seqs = async (tenantId: string) =>
    (await connA
      .select({ seq: schema.auditEvents.seq })
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.tenantId, tenantId))
      .orderBy(asc(schema.auditEvents.seq))).map((row) => row.seq);

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 6, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema }) as unknown as Db;
    };
    connA = await open();
    await migrate(connA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    connB = await open();
    // Open every pooled connection now, so the racing appends below really overlap.
    for (const conn of [connA, connB]) {
      await Promise.all(Array.from({ length: 6 }, () => conn.execute(sql`SELECT pg_sleep(0.05)`)));
    }
  }, 180_000);

  afterAll(async () => {
    // audit_events is append-only (WORM), so this run's events stay.
    for (const c of closers) await c();
  });

  it("12 concurrent appends for one tenant get seqs 1..12, each linked to the one before", async () => {
    const appends = Array.from({ length: 12 }, (_, i) =>
      appendAudit(i % 2 === 0 ? connA : connB, { tenantId: T, actorId: `actor-${i}`, action: "race.append", resource: "audit", details: { i } }),
    );
    const rows = await Promise.all(appends);

    expect(rows.map((row) => row.seq).sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(await seqs(T)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(await findAuditChainForks(connA, T)).toEqual([]);
    expect(await verifyAuditChain(connA, T)).toEqual({ ok: true });
  }, 60_000);

  it("another tenant's appends do not wait behind a tenant whose chain is held", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let holderInside!: () => void;
    const inside = new Promise<void>((resolve) => { holderInside = resolve; });

    // Hold T's chain open inside a transaction on connA.
    const holder = connA.transaction(async (tx) => {
      await appendAudit(tx as unknown as Db, { tenantId: T, action: "race.hold", resource: "audit" });
      holderInside();
      await held;
    });
    await inside;

    // T2 appends on the other pool complete while T is held.
    const other = await Promise.race([
      Promise.all(Array.from({ length: 3 }, (_, i) => appendAudit(connB, { tenantId: T2, action: "race.other", resource: "audit", details: { i } }))),
      new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 10_000)),
    ]);
    expect(other).not.toBe("timeout");
    release();
    await holder;
    expect(await seqs(T2)).toEqual([1, 2, 3]);
    expect(await verifyAuditChain(connA, T2)).toEqual({ ok: true });
  }, 60_000);

  it("an append inside a caller's transaction holds the tenant's chain until that transaction ends", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let holderInside!: () => void;
    const inside = new Promise<void>((resolve) => { holderInside = resolve; });

    const holder = connA.transaction(async (tx) => {
      await appendAudit(tx as unknown as Db, { tenantId: T3, action: "tx.first", resource: "audit" });
      holderInside();
      await held;
    });
    await inside;

    let waiterDone = false;
    const waiter = appendAudit(connB, { tenantId: T3, action: "tx.second", resource: "audit" }).then((row) => {
      waiterDone = true;
      return row;
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    // The second append is still waiting on the uncommitted head, not forking it.
    expect(waiterDone).toBe(false);

    release();
    await holder;
    const second = await waiter;
    expect(second.seq).toBe(2);
    expect(await seqs(T3)).toEqual([1, 2]);
    expect(await verifyAuditChain(connA, T3)).toEqual({ ok: true });
  }, 60_000);
});
