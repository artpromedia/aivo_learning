/**
 * X20: a chain that forked before appends were serialized per tenant is
 * reported, never rewritten. The fork is forged here the way the race left
 * it on real Postgres (two rows with the same seq, both linked to the same
 * head); the concurrency itself is proven in audit-chain-concurrency.pg.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { appendAudit, computeAuditHash, findAuditChainForks, verifyAuditChain } from "../core/audit";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe("forked audit chains are detected and reported", () => {
  it("an intact chain has no forks", async () => {
    for (const action of ["a1", "a2", "a3"]) await appendAudit(db, { tenantId: T, action, resource: "r" });
    expect(await findAuditChainForks(db, T)).toEqual([]);
    expect(await verifyAuditChain(db, T)).toEqual({ ok: true });
  });

  it("two rows that took the same head are listed by seq, and the chain verifies as broken there", async () => {
    const first = await appendAudit(db, { tenantId: T, action: "a1", resource: "r" });
    // What an unserialized concurrent append wrote: seq 2 again, linked to the same head.
    await appendAudit(db, { tenantId: T, action: "a2", resource: "r" });
    const payload = { tenantId: T, seq: 2, actorId: "", actorRole: "", action: "a2-raced", resource: "r", subjectId: "", outcome: "OK", details: {} };
    await db.insert(s.auditEvents).values({ ...payload, ip: "", prevHash: first.hash, hash: computeAuditHash(first.hash, payload) });

    expect(await findAuditChainForks(db, T)).toEqual([{ seq: 2, rows: 2 }]);
    expect(await verifyAuditChain(db, T)).toEqual({ ok: false, brokenAtSeq: 2 });
    // Reported only: both rows stay.
    expect((await db.select().from(s.auditEvents)).filter((r) => r.tenantId === T)).toHaveLength(3);
  });
});
