/**
 * P6 — DB-level WORM enforcement on audit_events. The application already hash-chains the audit log
 * (core/audit.ts); this proves the database ITSELF refuses any UPDATE or DELETE, so even a buggy or
 * compromised app credential cannot rewrite history. Only INSERT (append) is allowed. A superuser
 * can DISABLE TRIGGER to bypass it — and the hash chain still detects that tampering.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { appendAudit, verifyAuditChain } from "../core/audit";

let db: Db;
beforeEach(async () => {
  db = await createTestDb(); // runs migrations incl. 0008_audit_worm
  await appendAudit(db, { tenantId: T, action: "a1", resource: "r" });
  await appendAudit(db, { tenantId: T, action: "a2", resource: "r" });
});

async function rowCount(): Promise<number> {
  const r = await db.execute(sql`SELECT count(*)::int AS n FROM audit_events`);
  return Number((r.rows[0] as { n: number }).n);
}

describe("audit_events WORM trigger", () => {
  it("allows INSERT (append) and keeps the chain intact", async () => {
    expect(await rowCount()).toBe(2);
    expect((await verifyAuditChain(db, T)).ok).toBe(true);
  });

  it("rejects UPDATE at the database layer", async () => {
    await expect(
      db.execute(sql`UPDATE audit_events SET action = 'hacked'`),
    ).rejects.toThrow(/append-only|WORM|not permitted/i);
    // nothing changed
    expect((await verifyAuditChain(db, T)).ok).toBe(true);
  });

  it("rejects DELETE at the database layer", async () => {
    await expect(
      db.execute(sql`DELETE FROM audit_events`),
    ).rejects.toThrow(/append-only|WORM|not permitted/i);
    expect(await rowCount()).toBe(2);
  });

  it("a superuser bypass (DISABLE TRIGGER) is still caught by the hash chain", async () => {
    expect((await verifyAuditChain(db, T)).ok).toBe(true);
    await db.execute(sql`ALTER TABLE audit_events DISABLE TRIGGER audit_events_worm`);
    await db.execute(sql`UPDATE audit_events SET action = 'TAMPERED' WHERE seq = 1`);
    await db.execute(sql`ALTER TABLE audit_events ENABLE TRIGGER audit_events_worm`);
    const v = await verifyAuditChain(db, T);
    expect(v.ok).toBe(false);
    expect(v.brokenAtSeq).toBe(1);
  });
});
