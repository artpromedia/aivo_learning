import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { pKnown, getLearnerBkt } from "../services/progress/bkt";
import { emitAnalytics } from "../services/integrations/egress-emit";
import { generateItems } from "../services/content/generate";
import { publish } from "../events/bus";
import { EVENTS } from "../events/types";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const otherTenant: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: "tenant-other" };

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

describe("S8 — Bayesian Knowledge Tracing", () => {
  it("pKnown rises with correct observations and starts at the prior", () => {
    expect(pKnown([])).toBe(30); // pInit
    expect(pKnown([true, true, true, true])).toBeGreaterThan(70);
    expect(pKnown([false, false, false])).toBeLessThan(30);
    expect(pKnown([true, true, true, true])).toBeGreaterThan(pKnown([true, true]));
  });

  it("computes calibrated mastery from the real seeded CBM series (tenant-scoped)", async () => {
    const res = await getLearnerBkt(db, admin, "liam");
    expect(res!.length).toBeGreaterThan(0);
    const ser = res![0];
    expect(ser.observations).toBeGreaterThan(0);
    expect(ser.pKnown).toBeGreaterThanOrEqual(0);
    expect(ser.pKnown).toBeLessThanOrEqual(100);
    expect(await getLearnerBkt(db, otherTenant, "liam")).toBeNull();
  });
});

describe("S9 — analytics egress", () => {
  it("emits a Caliper/xAPI batch from the event spine + audits", async () => {
    await publish(db, { type: EVENTS.LESSON_SESSION_COMPLETED, tenantId: T, subjectId: "liam", source: "test", payload: {} });
    await publish(db, { type: EVENTS.MASTERY_UPDATED, tenantId: T, subjectId: "liam", source: "test", payload: {} });
    const res = await emitAnalytics(db, admin, "caliper");
    expect(res.format).toBe("caliper");
    expect(res.count).toBeGreaterThanOrEqual(2);
    expect(res.url).toMatch(/^egress:\/\/caliper\//);
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "emit_analytics")))).length).toBe(1);
  });
});

describe("S10 — auto item generation", () => {
  it("creates draft QTI items for a lesson (SME review; never auto-published) + audits", async () => {
    const before = (await db.select().from(s.qtiItems).where(eq(s.qtiItems.lessonId, "l1"))).length;
    const res = await generateItems(db, admin, "l1");
    expect(res!.created).toBe(3);
    const after = await db.select().from(s.qtiItems).where(eq(s.qtiItems.lessonId, "l1"));
    expect(after.length).toBe(before + 3);
    // generated items are tagged draft in their QTI metadata (not auto-published)
    const gen = after.find((q) => q.identifier.startsWith("gen-"))!;
    expect((gen.qti as { meta?: { status?: string; bloom?: string } }).meta?.status).toBe("draft");
    expect((gen.qti as { meta?: { bloom?: string } }).meta?.bloom).toBeTruthy();
    expect((await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "generate_items")))).length).toBe(1);
    expect(await generateItems(db, otherTenant, "l1")).toBeNull();
  });
});
