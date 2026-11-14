/**
 * Hand-off receipts and their audit events on a REAL PostgreSQL server (gated
 * on DATABASE_URL; skips on PGlite-only runs, FAILS without a database under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * web-handoffs.test.ts pins the rules on PGlite, which runs every statement on
 * one connection through its own driver. Two things only the deployed driver
 * against a server with independent connections can show:
 *
 *   - with postgres-js, the audit append joins the receipt's transaction (as a
 *     savepoint) instead of committing on a connection of its own, so a failed
 *     append takes the receipt write with it;
 *   - completions racing on separate connections complete the receipt once and
 *     append one audit event, and a completion that waited behind one that
 *     rolled back still completes it, once.
 *
 *   DATABASE_URL=postgres://…/aivo_web_cert \
 *     pnpm exec vitest run src/server/__tests__/web-handoffs-atomicity.pg.test.ts
 *
 * The database must be the web app's OWN (migrated here with the web journal).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { and, asc, eq, sql } from "drizzle-orm";
import * as schema from "../db/schema";
import { pgSuiteDatabaseUrl } from "@/test/pg-gate";
import type { Db } from "../db/client";
import type { Actor } from "../core/rbac";
import { createHandoff, completeHandoff, readHandoff } from "../services/handoffs";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const T = `tenant-handoff-pg-${RUN}`;
/** Injected failures are named for this run and fire for this run's tenant only. */
const REFUSE_FN = `test_handoff_refuse_${RUN}`;
const REFUSE_AUDIT = `test_handoff_audit_refused_${RUN}`;

describe.skipIf(!URL_)("hand-off receipts and their audit events on real Postgres", () => {
  let connA: Db;
  let connB: Db;
  const closers: Array<() => Promise<void>> = [];
  const owner: Actor = { id: "teacher-pg-1", role: "teacher", tenantId: T };

  const stored = async (id: string) => (await connA.select().from(schema.webHandoffs).where(eq(schema.webHandoffs.id, id)))[0];
  const receipts = () => connA.select().from(schema.webHandoffs).where(eq(schema.webHandoffs.tenantId, T));
  const audits = () => connA.select().from(schema.auditEvents).where(eq(schema.auditEvents.tenantId, T)).orderBy(asc(schema.auditEvents.seq));
  const actionsAbout = async (id: string) =>
    (await connA.select({ action: schema.auditEvents.action }).from(schema.auditEvents)
      .where(and(eq(schema.auditEvents.tenantId, T), eq(schema.auditEvents.subjectId, id)))
      .orderBy(asc(schema.auditEvents.seq))).map((row) => row.action);

  /** Every audit append for this run's tenant fails in the database until `acceptAuditWrites`. */
  const refuseAuditWrites = () => connA.execute(sql.raw(
    `CREATE TRIGGER ${REFUSE_AUDIT} BEFORE INSERT ON audit_events FOR EACH ROW WHEN (NEW.tenant_id = '${T}') EXECUTE FUNCTION ${REFUSE_FN}()`,
  ));
  const acceptAuditWrites = () => connA.execute(sql.raw(`DROP TRIGGER IF EXISTS ${REFUSE_AUDIT} ON audit_events`));

  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const open = async (): Promise<Db> => {
      const client = postgres(URL_!, { max: 4, onnotice: () => undefined });
      closers.push(() => client.end({ timeout: 5 }));
      return drizzle(client, { schema }) as unknown as Db;
    };
    connA = await open();
    await migrate(connA as never, { migrationsFolder: path.join(process.cwd(), "src", "server", "db", "migrations") });
    connB = await open();
    // Open every pooled connection now, so the racing cases below really overlap.
    for (const conn of [connA, connB]) {
      await Promise.all(Array.from({ length: 4 }, () => conn.execute(sql`SELECT pg_sleep(0.05)`)));
    }
    await connA.execute(sql.raw(
      `CREATE FUNCTION ${REFUSE_FN}() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'injected failure: % on % refused', TG_OP, TG_TABLE_NAME; END; $$ LANGUAGE plpgsql`,
    ));
  }, 180_000);

  afterEach(async () => { await acceptAuditWrites(); });

  afterAll(async () => {
    if (connA) {
      await acceptAuditWrites();
      await connA.execute(sql.raw(`DROP FUNCTION IF EXISTS ${REFUSE_FN}()`));
      // audit_events is append-only (WORM), so this run's events stay; its receipts go.
      await connA.delete(schema.webHandoffs).where(eq(schema.webHandoffs.tenantId, T));
    }
    for (const c of closers) await c();
  });

  it("a failed audit append takes the receipt write with it, and a retry lands both exactly once", async () => {
    await refuseAuditWrites();
    await expect(createHandoff(owner, "/teacher/access?learner=a", connA)).rejects.toThrow(/injected failure: INSERT on audit_events refused/);
    expect(await receipts()).toEqual([]);
    expect(await audits()).toEqual([]);

    await acceptAuditWrites();
    const handoff = (await createHandoff(owner, "/teacher/access?learner=a", connA))!;
    expect(await receipts()).toHaveLength(1);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);
    const pending = await stored(handoff.id);

    await refuseAuditWrites();
    await expect(completeHandoff(owner, handoff.id, connB)).rejects.toThrow(/injected failure: INSERT on audit_events refused/);
    expect(await stored(handoff.id)).toEqual(pending);
    expect(pending.completedAt).toBeNull();
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);

    await acceptAuditWrites();
    const confirmed = await completeHandoff(owner, handoff.id, connB);
    expect(confirmed).toMatchObject({ id: handoff.id, status: "completed" });
    expect(await completeHandoff(owner, handoff.id, connA)).toEqual(confirmed);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
  });

  it("completions racing on separate connections complete the receipt once and append one audit event", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", connA))!;
    const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => completeHandoff(owner, handoff.id, i % 2 ? connA : connB)));
    for (const answer of answers) expect(answer).toEqual(answers[0]);
    expect(answers[0]).toMatchObject({ id: handoff.id, status: "completed" });
    expect((await stored(handoff.id)).completedAt?.toISOString()).toBe(answers[0]!.completedAt);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
  });

  it("a completion that waited behind one that rolled back completes the receipt, once", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", connA))!;
    // connB completes the receipt inside a transaction it will abandon, holding the row.
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let locked!: () => void;
    const holding = new Promise<void>((resolve) => { locked = resolve; });
    const abandoned = connB.transaction(async (tx) => {
      await tx.update(schema.webHandoffs).set({ completedAt: sql`statement_timestamp()` }).where(eq(schema.webHandoffs.id, handoff.id));
      locked();
      await held;
      throw new Error("abandoned");
    }).catch((err: Error) => err.message);
    await holding;

    const waiting = completeHandoff(owner, handoff.id, connA);
    // Still pending for everyone else while the first writer has not committed.
    await connA.execute(sql`SELECT pg_sleep(0.2)`);
    expect(await readHandoff(owner, handoff.id, connA)).toMatchObject({ status: "pending", completedAt: null });
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);
    release();
    expect(await abandoned).toBe("abandoned");

    expect(await waiting).toMatchObject({ id: handoff.id, status: "completed" });
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
  });
});
