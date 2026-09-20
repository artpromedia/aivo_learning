process.env.NODE_ENV = "test";

/**
 * F04 — progress-report goal-list scope binding on real Postgres. The POST
 * body's `goals[].goalId` list previously resolved each latest snapshot by
 * goalId ALONE — a cross-tenant oracle for another child's progress status
 * that also corrupted the legal communication record. Proves: a foreign
 * goal id (WITH real snapshots in its own tenant) gets the byte-identical
 * `missing_snapshot` response as an unknown id, writes no report row, and
 * the plan's own goals still report normally.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { spedGoals, spedIepPlans, spedMeasurementPlans, spedProgressReports, spedProgressSnapshots } from "@aivo/db";
import { setupTestStack, seedIdentity, createDraftVersion, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

/**
 * Direct-fixture goal + measurement plan + latest snapshot on an existing
 * draft version, plus `activeVersionId` stamped on the plan head (the
 * report route requires an active version; the full activation flow is not
 * what this test exercises).
 */
async function seedGoalWithSnapshot(db: TestStack["db"], identity: SeededIdentity, versionId: string): Promise<{ goalId: string; snapshotId: string }> {
  const scope = {
    tenantId: identity.tenantId,
    districtId: identity.tenantId,
    schoolId: identity.schoolId,
    learnerId: identity.learnerId,
    planId: identity.planId!,
    versionId,
  };
  await db.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, identity.planId!));
  const [goal] = await db
    .insert(spedGoals)
    .values({
      ...scope,
      statement: "Given a grade-level passage, reads 90 wcpm with 95% accuracy by the annual review.",
      domain: "reading_fluency",
      baselineStatement: "Reads 40 wcpm on grade-level passages.",
      targetStatement: "Reads 90 wcpm on grade-level passages.",
      createdBy: identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  const [plan] = await db
    .insert(spedMeasurementPlans)
    .values({
      ...scope,
      goalId: goal!.id,
      instrument: "CBM oral reading probe",
      metricType: "rate",
      unit: "wcpm",
      direction: "increase",
      baselineValue: 40,
      baselineAsOf: "2026-01-12",
      targetValue: 90,
      targetBy: "2026-12-18",
      decisionRuleKind: "four_point_trend",
      cadencePeriod: "weekly",
      cadencePerPeriod: 2,
      responsibleCollectorRole: "special_education_teacher",
      minimumObservations: 4,
      effectiveStart: "2026-01-12",
      createdBy: identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  const [snapshot] = await db
    .insert(spedProgressSnapshots)
    .values({
      ...scope,
      goalId: goal!.id,
      measurementPlanId: plan!.id,
      measurementPlanVersion: 1,
      computedAt: new Date(),
      status: "on_track",
      sufficiency: "Cadence met for the reporting window.",
      observationCount: 6,
      dataFreshAsOf: new Date(),
      createdBy: identity.caseManager.id,
      source: "system",
    })
    .returning();
  return { goalId: goal!.id, snapshotId: snapshot!.id };
}

describe("progress reports — goal-list scope binding", () => {
  it("denies a foreign tenant's goalId (with real snapshots) exactly like an unknown id, writes nothing, and still reports the plan's own goals", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const foreign = await seedIdentity(db);
    const ownVersionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
    const foreignVersionId = await createDraftVersion(app, foreign.caseManager.token, foreign.planId!);
    const own = await seedGoalWithSnapshot(db, identity, ownVersionId);
    const foreignGoal = await seedGoalWithSnapshot(db, foreign, foreignVersionId);

    const post = (goalId: string) =>
      app.inject({
        method: "POST",
        url: `/api/iep/plans/${identity.planId}/progress-reports`,
        headers: { authorization: `Bearer ${identity.caseManager.token}` },
        payload: {
          reportingPeriod: { start: "2026-08-15", end: "2026-10-15", label: "Q1" },
          goals: [{ goalId, narrative: "Team-entered narrative." }],
        },
      });

    const foreignRes = await post(foreignGoal.goalId);
    const unknownRes = await post(crypto.randomUUID());
    for (const res of [foreignRes, unknownRes]) {
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().code).toBe("missing_snapshot");
    }
    const reports = await db.select().from(spedProgressReports).where(eq(spedProgressReports.planId, identity.planId!));
    expect(reports.length).toBe(0);

    const ok = await post(own.goalId);
    expect(ok.statusCode, ok.body).toBe(201);
    const entry = (ok.json().goals as Record<string, unknown>[])[0]!;
    expect(entry.goalId).toBe(own.goalId);
    expect(entry.progressSnapshotId).toBe(own.snapshotId);
  }, 30_000);
});
