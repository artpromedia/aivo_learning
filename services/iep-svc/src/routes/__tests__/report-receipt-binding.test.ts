import { beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { spedGoals, spedProgressReports, spedNotices } from "@aivo/db";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
beforeAll(async () => { stack = await setupTestStack(); }, 120_000);

async function released(s: TestStack) {
  const id = await seedIdentity(s.db);
  const scope = {
    tenantId: id.tenantId, districtId: id.tenantId, schoolId: id.schoolId,
    learnerId: id.learnerId, planId: id.planId!,
    versionId: await createDraftVersion(s.app, id.caseManager.token, id.planId!),
  };
  const [goal] = await s.db.insert(spedGoals).values({
    ...scope, statement: "Reading goal " + id.learnerId, domain: "reading",
    baselineStatement: "Starting point", targetStatement: "Target",
  }).returning();
  const [report] = await s.db.insert(spedProgressReports).values({
    ...scope, reportingPeriodStart: "2026-01-01", reportingPeriodEnd: "2026-03-01",
    reportingPeriodLabel: "Term 1", releasedAt: new Date(), contentHash: "a".repeat(64),
    goals: [{ goalId: goal!.id, status: "on_track", narrative: "Steady progress." }],
  }).returning();
  return { staff: id.caseManager, goal: goal!, report: report!, headers: { authorization: "Bearer " + id.guardian.token } };
}

describe("Family progress report revision binding", () => {
  it("rejects a delivery notice linked to another learner's report", async (ctx) => {
    if (!stack) return ctx.skip("AIVO_TEST_DATABASE_URL not set");
    const { db, app } = stack;
    const { report, staff } = await released(stack);
    const other = await released(stack);
    const [notice] = await db.insert(spedNotices).values({
      tenantId: report.tenantId, districtId: report.districtId, schoolId: report.schoolId,
      learnerId: report.learnerId, planId: report.planId, noticeType: "progress_report_delivery",
      documentId: other.report.id, deliveryState: "issued", issuedAt: new Date(), issuedBy: staff.id,
    }).returning();
    const res = await app.inject({ method: "POST", url: "/api/iep/notices/" + notice!.id + "/deliver",
      headers: { authorization: "Bearer " + staff.token }, payload: { state: "delivered", method: "portal" } });
    expect(res.statusCode, res.body).toBe(409);
    const [unchanged] = await db.select().from(spedProgressReports).where(eq(spedProgressReports.id, other.report.id));
    expect(unchanged?.deliveredAt).toBeNull();
    const [original] = await db.select().from(spedNotices).where(eq(spedNotices.id, notice!.id));
    expect(original?.deliveryState).toBe("issued");
  });

  for (const mode of ["read", "download"] as const) {
    it("excludes goal details outside the released plan on " + mode, async (ctx) => {
      if (!stack) return ctx.skip("AIVO_TEST_DATABASE_URL not set");
      const { db, app } = stack;
      const { report, headers, goal } = await released(stack);
      const other = await released(stack);
      // A migrated entry contains an unrelated goal reference.
      await db.update(spedProgressReports).set({ goals: [goal, other.goal].map(g => ({
        goalId: g.id, status: "on_track", narrative: "Steady progress.",
      })) }).where(eq(spedProgressReports.id, report.id));
      const url = mode === "read" ? "/api/iep/family/progress-reports/" + report.id
        : "/api/iep/progress-reports/" + report.id + "/download";
      const res = await app.inject({ method: "GET", url, headers });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.body).toContain(goal.statement);
      expect(res.body).not.toContain(other.goal.statement);
    });
  }

  for (const change of ["replacement", "withdrawal", "withdrawal during view"] as const) {
    it("rechecks the locked report after " + change, async (ctx) => {
      if (!stack) return ctx.skip("AIVO_TEST_DATABASE_URL not set");
      const { db, app } = stack;
      const { report, headers } = await released(stack);
      // Commit a concurrent change after the initial read and before the actual transaction.
      const transact = db.transaction.bind(db);
      const hook = vi.spyOn(db, "transaction").mockImplementationOnce(async (work, config) => {
        await db.update(spedProgressReports).set(change === "replacement"
          ? { contentHash: "b".repeat(64) } : { releasedAt: null }).where(eq(spedProgressReports.id, report.id));
        return transact(work, config);
      });
      try {
        const url = "/api/iep/family/progress-reports/" + report.id;
        const res = change === "withdrawal during view"
          ? await app.inject({ method: "GET", url, headers })
          : await app.inject({ method: "POST", url: url + "/acknowledge", headers, payload: { contentHash: report.contentHash } });
        expect(hook).toHaveBeenCalled();
        expect(res.statusCode, res.body).toBe(change === "replacement" ? 409 : 404);
        const [after] = await db.select().from(spedProgressReports).where(eq(spedProgressReports.id, report.id));
        expect(after?.acknowledgedAt).toBeNull();
        expect(after?.deliveredAt).toBeNull();
      } finally {
        hook.mockRestore();
      }
    });
  }
});
