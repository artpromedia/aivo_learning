/**
 * Pre-plan evidence reaches the learner's FIRST plan on every path that
 * creates one (real Postgres; skips cleanly when `AIVO_TEST_DATABASE_URL`
 * is unset).
 *
 * Before `lib/pre-plan-evidence.ts`, only plan creation reconciled, and only
 * the 50 most recent canonical rows; the case-manager bootstrap — which also
 * creates a learner's first plan head — reconciled nothing.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, like } from "drizzle-orm";
import { assessmentEvidence, spedGoalObservations } from "@aivo/db";
import { bootstrapCaseManager, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";
import { reconcilePrePlanEvidence } from "../../lib/pre-plan-evidence.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const SOURCES = 60;

async function parked(s: TestStack, tenantId: string, learnerId: string) {
  return s.db
    .select({ sourceEventId: spedGoalObservations.sourceEventId, observedAt: spedGoalObservations.observedAt, planId: spedGoalObservations.planId, goalId: spedGoalObservations.goalId, supportDetail: spedGoalObservations.supportDetail })
    .from(spedGoalObservations)
    .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.learnerId, learnerId), like(spedGoalObservations.sourceEventId, "canonical:%")));
}

describe("pre-plan canonical evidence is reconciled onto the first plan", () => {
  it("the case-manager bootstrap parks every pre-plan source (more than one page, no 50-row cap) with its own observed time and a stable key; a re-run adds nothing", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { bootstrap: false });
    const base = Date.parse("2026-03-01T15:00:00.000Z");
    const rows = Array.from({ length: SOURCES }, (_, i) => ({
      tenantId: identity.tenantId,
      learnerId: identity.learnerId,
      sourceAssessmentId: `baseline-${i}`,
      sourceKind: "baseline_session",
      contributorRole: "teacher",
      constructId: "reading_fluency",
      domain: "reading",
      evidenceKind: "score",
      observedTo: new Date(base + i * 3600_000),
    }));
    // Two rows for one source: the later record carries the observed time. One row with no source id: not reconcilable.
    await s.db.insert(assessmentEvidence).values([
      ...rows,
      { ...rows[0]!, observedTo: new Date(base + 999 * 3600_000) },
      { ...rows[0]!, sourceAssessmentId: null },
    ]);
    expect(await parked(s, identity.tenantId, identity.learnerId)).toHaveLength(0);

    const planId = await bootstrapCaseManager(s.app, identity.schoolAdmin.token, identity.learnerId, identity.caseManager.id);

    const after = await parked(s, identity.tenantId, identity.learnerId);
    expect(after).toHaveLength(SOURCES);
    expect(new Set(after.map((r) => r.sourceEventId))).toEqual(new Set(rows.map((r) => `canonical:baseline_session:${r.sourceAssessmentId}:iep`)));
    // Parked on the new plan, unlinked (a human assigns the goal), never presented as independent progress.
    expect(after.every((r) => r.planId === planId && r.goalId === null && r.supportDetail === "reconciled_from_pre_plan_canonical_evidence")).toBe(true);
    // The source's observed time — not the time of reconciliation.
    const byKey = new Map(after.map((r) => [r.sourceEventId, r.observedAt.toISOString()]));
    expect(byKey.get("canonical:baseline_session:baseline-7:iep")).toBe(new Date(base + 7 * 3600_000).toISOString());
    expect(byKey.get("canonical:baseline_session:baseline-0:iep")).toBe(new Date(base + 999 * 3600_000).toISOString());

    // Idempotent: running the reconciliation again writes nothing new.
    const rerun = await s.db.transaction((tx) => reconcilePrePlanEvidence(tx, { tenantId: identity.tenantId, learnerId: identity.learnerId, planId }));
    expect(rerun).toEqual({ scanned: SOURCES + 2, sources: SOURCES, skippedWithoutSource: 1 });
    expect(await parked(s, identity.tenantId, identity.learnerId)).toHaveLength(SOURCES);
  }, 120_000);
});
