import { describe, it, expect, beforeEach } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getTrustSafety, resolveReview, verifyAudit } from "../services/trust/service";

const admin: Actor = { id: "ppl-okafor", role: "platform_admin", tenantId: T };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

describe("HITL review queue", () => {
  it("surfaces the open reviews with severity + the KPI count matches", async () => {
    const d = await getTrustSafety(db, admin);
    expect(d.reviewQueue.length).toBe(7); // 1 crisis + 6 escalation seeded
    expect(d.reviewQueue.some((r) => r.severity === "crisis")).toBe(true);
    const kpi = d.ai.kpis.find((k) => k.label === "Human review queue");
    expect(kpi!.value).toBe("7");
  });

  it("clear closes the item (drops out of the queue) + audits", async () => {
    const before = await getTrustSafety(db, admin);
    const id = before.reviewQueue[0].id;
    expect(await resolveReview(db, admin, id, "clear")).toEqual({ resolved: true });
    const after = await getTrustSafety(db, admin);
    expect(after.reviewQueue.find((r) => r.id === id)).toBeUndefined();
    expect(after.reviewQueue.length).toBe(6);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "resolve_review")))).length).toBe(1);
  });

  it("escalate notifies the counselor + raises a crisis signal (stays open) + audits", async () => {
    const before = await getTrustSafety(db, admin);
    const item = before.reviewQueue.find((r) => !r.notifiedCounselor)!;
    await resolveReview(db, admin, item.id, "escalate");
    const [row] = await db.select().from(s.guardrailReviews).where(eq(s.guardrailReviews.id, item.id));
    expect(row.notifiedCounselor).toBe(true);
    expect(row.status).toBe("open"); // escalation keeps it open
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "escalate_review")))).length).toBe(1);
    // a crisis event was published to the spine
    expect((await db.select().from(s.eventLog).where(eq(s.eventLog.type, "safety.crisis.detected"))).length).toBeGreaterThan(0);
  });

  it("returns null for an unknown review id", async () => {
    expect(await resolveReview(db, admin, "nope", "clear")).toBeNull();
  });
});

describe("audit WORM verify", () => {
  it("verifies an intact chain, and detects a tampered entry", async () => {
    const okRes = await verifyAudit(db, admin);
    expect(okRes.ok).toBe(true);
    // tamper: mutate a row's action so its stored hash no longer matches
    const [first] = await db.select().from(s.auditEvents).where(eq(s.auditEvents.tenantId, T)).orderBy(s.auditEvents.seq).limit(1);
    await db.update(s.auditEvents).set({ action: "TAMPERED" }).where(eq(s.auditEvents.id, first.id));
    const broken = await verifyAudit(db, admin);
    expect(broken.ok).toBe(false);
    expect(broken.brokenAtSeq).toBe(first.seq);
  });
});
