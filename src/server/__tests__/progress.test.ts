import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getLearnerProgress, flagDecision, overrideDecision } from "../services/progress/service";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("getLearnerProgress (real CBM analytics)", () => {
  it("computes the trend, decision rule, projection, standards, and the real decision trace", async () => {
    const p = await getLearnerProgress(db, teacher, "liam");
    expect(p).toBeTruthy();
    expect(p!.subject).toBe("Reading");
    expect(p!.monitoring.scores.length).toBe(12);
    expect(p!.monitoring.trendSlope.startsWith("+")).toBe(true); // improving series
    expect(["Continue", "Raise goal", "Revise"]).toContain(p!.monitoring.decisionRule);
    expect(p!.standards.length).toBe(6);
    expect(p!.standards.some((x) => x.iep)).toBe(true);
    // the decision trace reflects the REAL seeded engine output, with 4 stages
    expect(p!.trace.steps.length).toBe(4);
    expect(p!.trace.steps.map((x) => x.kind)).toEqual(["signal", "profile", "rule", "action"]);
  });

  it("audits the read", async () => {
    await getLearnerProgress(db, teacher, "liam");
    const rows = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "view_progress")));
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("decision-trace governance", () => {
  it("flags and overrides a decision", async () => {
    const [trace] = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.learnerId, "liam"));
    await flagDecision(db, teacher, "liam", trace.id);
    await overrideDecision(db, teacher, "liam", trace.id);
    const [after] = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.id, trace.id));
    expect(after.flagged).toBe(true);
    expect(after.overridden).toBe(true);
  });
});
