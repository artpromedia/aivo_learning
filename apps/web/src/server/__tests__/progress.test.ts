import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getLearnerProgress, recordProbe, flagDecision, overrideDecision, exportTrace } from "../services/progress/service";
import { registerIepEngine } from "../services/iep/engine";
import { _resetSubscribers } from "../events/bus";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const parentSarah: Actor = { id: "sarah", role: "parent", tenantId: T };
const stranger: Actor = { id: "nobody", role: "parent", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); _resetSubscribers(); registerIepEngine(); });

describe("getLearnerProgress (real CBM analytics)", () => {
  it("computes trend, decision rule, projection and probe series from the probe store", async () => {
    const p = await getLearnerProgress(db, teacher, "liam");
    expect(p).toBeTruthy();
    expect(p!.monitoring.probesCollected).toBe(12);
    // improving 55→78 series → positive slope, above the aim line
    expect(p!.monitoring.trendSlope.startsWith("+")).toBe(true);
    expect(["Continue", "Raise goal", "Revise instruction"]).toContain(p!.monitoring.decisionRule);
    expect(p!.monitoring.scores.length).toBe(12);
    expect(p!.monitoring.weeks[0]).toBe("W1");
    // probes surfaced most-recent-first
    expect(p!.monitoring.probes[0].score).toBe(78);
    expect(p!.monitoring.method.reliability).toContain("r =");
  });

  it("joins the standards graph alignment", async () => {
    const p = await getLearnerProgress(db, teacher, "liam");
    expect(p!.standards.length).toBe(6);
    expect(p!.standards.some((x) => x.iep)).toBe(true);
    expect(p!.frameworks).toContain("CCSS");
  });

  it("surfaces the real unified decision trace (4 stages, never fabricated)", async () => {
    const p = await getLearnerProgress(db, teacher, "liam");
    expect(p!.trace.steps.map((x) => x.kind)).toEqual(["signal", "profile", "rule", "action"]);
    expect(p!.trace.decision.length).toBeGreaterThan(0);
  });

  it("audits every read and scopes parents to their learners", async () => {
    await getLearnerProgress(db, parentSarah, "liam");
    const rows = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "view_progress")));
    expect(rows.length).toBeGreaterThan(0);
    expect(await getLearnerProgress(db, stranger, "liam")).toBeNull();
  });
});

describe("exportTrace (real downloadable artifact + scope)", () => {
  it("streams a real decision-trace JSON artifact for an authorized reader", async () => {
    const art = await exportTrace(db, teacher, "liam");
    // Real artifact: JSON MIME, .json filename, non-empty, no placeholder URL.
    expect(art.contentType).toContain("application/json");
    expect(art.filename).toMatch(/^decision-trace-liam-.*\.json$/);
    expect(art.body).not.toContain("export://");
    const doc = JSON.parse(art.body) as { schema: string; learnerId: string; tenantId: string; count: number; traces: Array<{ stages: unknown; sourceEventIds?: unknown }> };
    expect(doc.schema).toBe("aivo.decision-trace.export.v1");
    expect(doc.learnerId).toBe("liam");
    expect(doc.tenantId).toBe(T);
    expect(doc.count).toBeGreaterThan(0);
    // Redaction: internal source-event correlation ids are NOT in the export.
    expect(doc.traces[0].sourceEventIds).toBeUndefined();
    expect(doc.traces[0].stages).toBeTruthy();
  });
  it("refuses to export a trace the caller may not read (scope re-check)", async () => {
    await expect(exportTrace(db, stranger, "liam")).rejects.toThrow(/forbidden/);
  });
});

describe("recordProbe → event spine → Living-IEP loop", () => {
  it("records a probe, advances the week, and (4 above aim) triggers a typed recommendation — never auto-applying", async () => {
    // fresh goal + series; the goal must live in the ACTIVE version content
    await db.insert(s.iepGoals).values({ id: "g-prog", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Fluency", standard: "RF.3.4", text: "Fluency", statusKind: "monitor", statusLabel: "Monitor", pct: 40, baseline: "30", target: "60%", measure: "CBM", criteria: "60% across 3 probes", probesLabel: "3 of 15", objectives: 1 });
    const { contentFromLiveTables, createVersion } = await import("../services/iep/versions");
    const content = await contentFromLiveTables(db, T, "iep-liam");
    await createVersion(db, { tenantId: T, profileId: "iep-liam", learnerId: "liam", content, source: "human_edit", createdByKind: "human", createdBy: "ppl-alvarez", changeSummary: "add fluency goal", status: "active" });
    await db.insert(s.cbmSeries).values({ id: "ser-prog", tenantId: T, learnerId: "liam", goalId: "g-prog", subject: "Fluency", baseline: 30, goal: 50, decisionRule: "4-point", cadence: "Weekly" });
    for (const sc of [44, 46, 48]) await db.insert(s.cbmProbes).values({ tenantId: T, seriesId: "ser-prog", week: (await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, "ser-prog"))).length + 1, score: sc, task: "probe" });

    const r = await recordProbe(db, teacher, "liam", { seriesId: "ser-prog", score: 52 }); // 4th, above aim
    expect(r.week).toBe(4);

    const recos = await db.select().from(s.iepRecommendations).where(eq(s.iepRecommendations.learnerId, "liam"));
    const created = recos.find((x) => x.type === "goal_target" && JSON.stringify(x.patch).includes("g-prog"));
    expect(created).toBeTruthy();
    expect(created!.status).toBe("open"); // proposed, not applied
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g-prog"));
    expect(goal.target).toBe("60%"); // untouched until the chain completes
  });
});

describe("decision-trace transparency controls", () => {
  it("flags and overrides a trace with audit", async () => {
    const [tr] = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.learnerId, "liam")).limit(1);
    await flagDecision(db, teacher, "liam", tr.id);
    await overrideDecision(db, teacher, "liam", tr.id);
    const [after] = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.id, tr.id));
    expect(after.flagged).toBe(true);
    expect(after.overridden).toBe(true);
  });
});
