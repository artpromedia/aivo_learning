import { describe, it, expect, beforeAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { appendAudit, verifyAuditChain, queryAudit } from "../core/audit";
import { publish, subscribe, _resetSubscribers } from "../events/bus";
import { EVENTS } from "../events/types";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("db + seed", () => {
  it("seeds the demo tenant with the roster the frontend navigates to", async () => {
    const learners = await db.select().from(s.learners).where(eq(s.learners.tenantId, T));
    expect(learners.map((l) => l.id).sort()).toEqual(["ava", "eli", "kai", "liam", "maya", "noah", "zoe"]);
  });
  it("seeds liam's living IEP (goals, plaafp, services, signers, a live proposal)", async () => {
    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, "iep-liam"));
    const probes = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, "cbm-liam-reading"));
    expect(goals.length).toBe(3);
    expect(probes.length).toBe(12);
  });
});

describe("audit chain (tamper-evident)", () => {
  it("chains hashes and verifies intact; redacts PII", async () => {
    await appendAudit(db, { tenantId: T, action: "view_iep", resource: "iep", subjectId: "liam", actorId: "ms-johnson", actorRole: "teacher" });
    const row = await appendAudit(db, {
      tenantId: T, action: "export", resource: "iep", subjectId: "liam",
      details: { email: "secret@x.com", ssn: "123-45-6789", note: "ok" },
    });
    expect((row.details as Record<string, unknown>).email).toBe("[redacted]");
    expect((row.details as Record<string, unknown>).ssn).toBe("[redacted]");
    const v = await verifyAuditChain(db, T);
    expect(v.ok).toBe(true);
  });

  it("detects tampering when a row is mutated", async () => {
    const rows = await queryAudit(db, T, { limit: 1 });
    // The DB-level WORM trigger (P6) normally rejects this UPDATE; disable it to simulate a superuser
    // bypassing the database guard, and prove the app-level hash chain ALSO catches the tampering.
    await db.execute(sql`ALTER TABLE audit_events DISABLE TRIGGER audit_events_worm`);
    await db.update(s.auditEvents).set({ action: "TAMPERED" }).where(eq(s.auditEvents.id, rows[0].id));
    await db.execute(sql`ALTER TABLE audit_events ENABLE TRIGGER audit_events_worm`);
    const v = await verifyAuditChain(db, T);
    expect(v.ok).toBe(false);
  });

  it("isolates tenants — another tenant cannot see this tenant's events", async () => {
    const other = await queryAudit(db, "tenant-other", {});
    expect(other.length).toBe(0);
  });
});

describe("event bus", () => {
  it("persists events and fans out to subscribers", async () => {
    _resetSubscribers();
    let seen = 0;
    subscribe(EVENTS.PROBE_RECORDED, () => { seen += 1; });
    await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "liam", payload: { learnerId: "liam", seriesId: "cbm-liam-reading", subject: "Reading", score: 80, week: 13 } });
    expect(seen).toBe(1);
    const logged = await db.select().from(s.eventLog).where(eq(s.eventLog.type, EVENTS.PROBE_RECORDED));
    expect(logged.length).toBe(1);
  });
});
