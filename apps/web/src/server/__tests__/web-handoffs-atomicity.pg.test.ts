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
 *     savepoint) instead of committing on a connection of its own. A failed
 *     append takes the receipt write with it, and — the direction that tells
 *     the two apart — a receipt write refused at commit takes its audit event
 *     with it: an append committed on its own connection would stay behind;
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
import { verifyAuditChain } from "../core/audit";
import { createHandoff, completeHandoff, readHandoff } from "../services/handoffs";

const URL_ = pgSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const T = `tenant-handoff-pg-${RUN}`;
/** Injected failures are named for this run and fire for this run's tenant only. */
const REFUSE_FN = `test_handoff_refuse_${RUN}`;
const REFUSE_AUDIT = `test_handoff_audit_refused_${RUN}`;
const REFUSE_COMMIT = `test_handoff_commit_refused_${RUN}`;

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
  /** Every receipt write for this run's tenant is accepted by its statement and refused when its transaction commits. */
  const refuseReceiptCommits = () => connA.execute(sql.raw(
    `CREATE CONSTRAINT TRIGGER ${REFUSE_COMMIT} AFTER INSERT OR UPDATE ON web_handoffs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.tenant_id = '${T}') EXECUTE FUNCTION ${REFUSE_FN}()`,
  ));
  const acceptReceiptCommits = () => connA.execute(sql.raw(`DROP TRIGGER IF EXISTS ${REFUSE_COMMIT} ON web_handoffs`));
  const acceptWrites = async () => { await acceptAuditWrites(); await acceptReceiptCommits(); };
  /**
   * This run's chain verifies and has no gap or repeat left by a rolled-back
   * append. Every append in this suite is made alone (racing completions append
   * once), so this is about rollbacks, not about concurrent appends.
   */
  const expectIntactChain = async () => {
    expect(await verifyAuditChain(connA, T)).toEqual({ ok: true });
    const seqs = (await audits()).map((row) => row.seq);
    expect(seqs).toEqual(seqs.map((_, index) => index + 1));
  };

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

  afterEach(async () => { await acceptWrites(); });

  afterAll(async () => {
    if (connA) {
      await acceptWrites();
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
    await expectIntactChain();
  });

  it("a receipt write refused at commit takes its audit event with it, and a retry lands both exactly once", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access?learner=a", connA))!;
    const pending = await stored(handoff.id);
    const before = { receipts: (await receipts()).length, audits: (await audits()).length };

    // The statements succeed and the audit event is appended; the commit is what the database refuses.
    await refuseReceiptCommits();
    await expect(createHandoff(owner, "/teacher/access?learner=b", connB)).rejects.toThrow(/injected failure: INSERT on web_handoffs refused/);
    await expect(completeHandoff(owner, handoff.id, connB)).rejects.toThrow(/injected failure: UPDATE on web_handoffs refused/);
    expect({ receipts: (await receipts()).length, audits: (await audits()).length }).toEqual(before);
    expect(await stored(handoff.id)).toEqual(pending);
    expect(pending.completedAt).toBeNull();
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);

    await acceptReceiptCommits();
    const confirmed = await completeHandoff(owner, handoff.id, connB);
    expect(confirmed).toMatchObject({ id: handoff.id, status: "completed" });
    const reissued = (await createHandoff(owner, "/teacher/access?learner=b", connB))!;
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    expect(await actionsAbout(reissued.id)).toEqual(["handoff.issued"]);
    expect({ receipts: (await receipts()).length, audits: (await audits()).length }).toEqual({ receipts: before.receipts + 1, audits: before.audits + 2 });
    await expectIntactChain();
  });

  it("completions racing on separate connections complete the receipt once and append one audit event", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", connA))!;
    const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => completeHandoff(owner, handoff.id, i % 2 ? connA : connB)));
    for (const answer of answers) expect(answer).toEqual(answers[0]);
    expect(answers[0]).toMatchObject({ id: handoff.id, status: "completed" });
    expect((await stored(handoff.id)).completedAt?.toISOString()).toBe(answers[0]!.completedAt);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    await expectIntactChain();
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
    try {
      // Still pending for everyone else while the first writer has not committed.
      await connA.execute(sql`SELECT pg_sleep(0.2)`);
      expect(await readHandoff(owner, handoff.id, connA)).toMatchObject({ status: "pending", completedAt: null });
      expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);
    } finally {
      // Always let the row go: a failed expectation above must not leave it held for the cleanup.
      release();
    }
    expect(await abandoned).toBe("abandoned");

    expect(await waiting).toMatchObject({ id: handoff.id, status: "completed" });
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    await expectIntactChain();
  });
});
