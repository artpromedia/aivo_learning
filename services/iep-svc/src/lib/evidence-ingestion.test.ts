/**
 * Audit A05 — every IEP observation and replay must bind to the SAME child.
 *
 * Real Postgres 16, same skip-cleanly convention as apply-saga-runner.test.ts
 * (`AIVO_TEST_DATABASE_URL`). Two learners in ONE tenant. Proves that
 * `ingestEvidence`:
 *
 *   1. refuses an explicit planId that belongs to a DIFFERENT learner
 *      (plan_learner_mismatch) — B's plan can never enter A's evidence write;
 *   2. refuses a sourceEventId already owned by a DIFFERENT learner and does
 *      NOT return/disclose that row (source_event_owner_mismatch);
 *   3. still ingests a learner's own evidence (own active plan / own event).
 */
import { beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { eq } from "drizzle-orm";
import {
  createDb,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedMeasurementPlans,
  spedObjectives,
  spedTasks,
  type Database,
} from "@aivo/db";
// C06: `ingestEvidence` is typed on a transaction handle; the pool-level
// entry point (the human route's transaction owner) is the atomic wrapper.
import { ingestEvidenceAtomically, EvidenceOwnershipError } from "./evidence-ingestion.js";

let db: Database | null = null;
let skipReason = "";

function migrateTestDatabase(url: string): void {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPackageDir = path.resolve(here, "..", "..", "..", "..", "packages", "db");
  execFileSync("pnpm", ["run", "db:migrate"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}

beforeAll(() => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
    return;
  }
  migrateTestDatabase(url);
  db = createDb(url);
}, 120_000);

async function seedActivePlan(d: Database, tenantId: string, districtId: string, schoolId: string, learnerId: string, actorId: string) {
  const [plan] = await d
    .insert(spedIepPlans)
    .values({ tenantId, districtId, schoolId, learnerId, lifecycleState: "active", createdBy: actorId })
    .returning();
  const [version] = await d
    .insert(spedIepVersions)
    .values({
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      versionNumber: 1,
      state: "active",
      contentHash: "test-hash",
      reason: "initial",
      activatedAt: new Date(),
      createdBy: actorId,
    })
    .returning();
  await d.update(spedIepPlans).set({ activeVersionId: version!.id }).where(eq(spedIepPlans.id, plan!.id));
  return { planId: plan!.id as string, versionId: version!.id as string };
}

function evidence(learnerId: string, sourceEventId: string, extra: Record<string, unknown> = {}) {
  return {
    tenantId: "", // set by caller
    learnerId,
    sourceKind: "external_assessment",
    instrument: "unit-test",
    observerRole: "system",
    setting: "external",
    channel: "independent" as const,
    quality: "medium" as const,
    observedAt: new Date().toISOString(),
    sourceEventId,
    recordSource: "human_entry" as const,
    ...extra,
  };
}

describe("ingestEvidence child binding (A05)", () => {
  it("refuses an explicit planId owned by another learner", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerA = crypto.randomUUID();
    const learnerB = crypto.randomUUID();
    const actor = crypto.randomUUID();
    await seedActivePlan(db, tenantId, districtId, schoolId, learnerA, actor);
    const planB = await seedActivePlan(db, tenantId, districtId, schoolId, learnerB, actor);

    let caught: unknown;
    try {
      await ingestEvidenceAtomically(db, { ...evidence(learnerA, crypto.randomUUID(), { planId: planB.planId }), tenantId });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(EvidenceOwnershipError);
    expect((caught as EvidenceOwnershipError).code).toBe("plan_learner_mismatch");
  });

  it("refuses a sourceEventId owned by another learner without disclosing it", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerA = crypto.randomUUID();
    const learnerB = crypto.randomUUID();
    const actor = crypto.randomUUID();
    await seedActivePlan(db, tenantId, districtId, schoolId, learnerA, actor);
    const planB = await seedActivePlan(db, tenantId, districtId, schoolId, learnerB, actor);

    // B owns this source event key.
    const sharedKey = `shared-${crypto.randomUUID()}`;
    await db.insert(spedGoalObservations).values({
      tenantId,
      districtId,
      schoolId,
      learnerId: learnerB,
      planId: planB.planId,
      versionId: planB.versionId,
      sourceKind: "external_assessment",
      instrument: "b-owned",
      observerRole: "system",
      setting: "external",
      channel: "independent",
      quality: "medium",
      observedAt: new Date(),
      sourceEventId: sharedKey,
      source: "human_entry",
    } as any);

    let caught: unknown;
    try {
      await ingestEvidenceAtomically(db, { ...evidence(learnerA, sharedKey), tenantId });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(EvidenceOwnershipError);
    expect((caught as EvidenceOwnershipError).code).toBe("source_event_owner_mismatch");

    // And B's row is untouched — no A-owned row was created for that key.
    const rows = await db
      .select()
      .from(spedGoalObservations)
      .where(eq(spedGoalObservations.sourceEventId, sharedKey));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.learnerId).toBe(learnerB);
  });

  it("still ingests a learner's own evidence (own active plan)", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerA = crypto.randomUUID();
    const actor = crypto.randomUUID();
    const planA = await seedActivePlan(db, tenantId, districtId, schoolId, learnerA, actor);

    // Own plan id, own event → unlinked (no goals) but persisted for the learner.
    const res = await ingestEvidenceAtomically(db, {
      ...evidence(learnerA, `own-${crypto.randomUUID()}`, { planId: planA.planId }),
      tenantId,
    });
    expect(res.linked).toBe(false);
    if (res.linked === false) {
      expect(res.observationId).toBeTruthy();
    }
  });

  it("links brain.mastery.updated skill refs to an objective and replays with the same objective", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();
    const active = await seedActivePlan(db, tenantId, districtId, schoolId, learnerId, actorId);
    const scope = { tenantId, districtId, schoolId, learnerId, planId: active.planId, versionId: active.versionId };
    const skillRef = { skillGraphId: "math-core-2025", skillId: "math.fractions.equivalence" };

    const [goal] = await db
      .insert(spedGoals)
      .values({
        ...scope,
        statement: "Recognize equivalent fractions.",
        domain: "mathematics",
        skillRefs: [],
        baselineStatement: "Needs support to identify equivalent fractions.",
        targetStatement: "Identifies equivalent fractions independently.",
        createdBy: actorId,
      })
      .returning();
    const [measurementPlan] = await db
      .insert(spedMeasurementPlans)
      .values({
        ...scope,
        goalId: goal!.id,
        instrument: "Mastery probability",
        metricType: "percent_correct",
        unit: "mastery_probability",
        direction: "increase",
        baselineValue: 0,
        baselineAsOf: "2026-01-01",
        targetValue: 1,
        targetBy: "2026-12-31",
        decisionRuleKind: "consecutive_vs_aimline",
        cadencePeriod: "weekly",
        cadencePerPeriod: 1,
        responsibleCollectorRole: "special_education_teacher",
        minimumObservations: 2,
        effectiveStart: "2026-01-01",
        createdBy: actorId,
      })
      .returning();
    await db.update(spedGoals).set({ measurementPlanId: measurementPlan!.id }).where(eq(spedGoals.id, goal!.id));

    const firstObjectiveId = crypto.randomUUID();
    const secondObjectiveId = crypto.randomUUID();
    await db.insert(spedObjectives).values([
      {
        ...scope,
        id: secondObjectiveId,
        goalId: goal!.id,
        statement: "Compare numerator and denominator.",
        sequence: 2,
        criterion: "Correctly compares two fractions.",
        skillRefs: [skillRef],
        createdBy: actorId,
      },
      {
        ...scope,
        id: firstObjectiveId,
        goalId: goal!.id,
        statement: "Identify equivalent fractions with visual models.",
        sequence: 1,
        criterion: "Correctly identifies equivalent fractions in a visual model.",
        skillRefs: [skillRef],
        createdBy: actorId,
      },
    ]);

    const sourceEventId = `brain.mastery.updated:${crypto.randomUUID()}`;
    const masteryEvent = {
      eventType: "brain.mastery.updated",
      tenantId,
      learnerId,
      idempotencyKey: sourceEventId,
      occurredAt: "2026-12-14T12:00:00.000Z",
      payload: {
        newScore: 0.72,
        scale: "probability_0_1",
        unit: "mastery_probability",
        channel: "supported" as const,
        supportDetail: "model_mastery_probability",
        goalLinks: { skillRefs: [skillRef] },
      },
    };
    const input = {
      ...evidence(masteryEvent.learnerId, masteryEvent.idempotencyKey, {
        sourceKind: "mastery_evidence",
        instrument: masteryEvent.eventType,
        channel: masteryEvent.payload.channel,
        supportDetail: masteryEvent.payload.supportDetail,
        skillRefs: masteryEvent.payload.goalLinks.skillRefs,
        measurementScale: masteryEvent.payload.scale,
        measurementUnit: masteryEvent.payload.unit,
        value: { raw: masteryEvent.payload.newScore },
        normalizedValue: masteryEvent.payload.newScore,
        observedAt: masteryEvent.occurredAt,
        recordSource: "integration_sync",
      }),
      tenantId: masteryEvent.tenantId,
    };

    const first = await ingestEvidenceAtomically(db, input);
    expect(first.linked).toBe(true);
    const [observation] = await db
      .select()
      .from(spedGoalObservations)
      .where(eq(spedGoalObservations.sourceEventId, sourceEventId));
    expect(observation).toMatchObject({
      goalId: goal!.id,
      objectiveId: firstObjectiveId,
      measurementPlanId: measurementPlan!.id,
      skillRefs: [skillRef],
    });

    const replay = await ingestEvidenceAtomically(db, input);
    expect(replay.linked).toBe(true);
    const replayRows = await db
      .select()
      .from(spedGoalObservations)
      .where(eq(spedGoalObservations.sourceEventId, sourceEventId));
    expect(replayRows).toHaveLength(1);
    expect(replayRows[0]!.objectiveId).toBe(firstObjectiveId);
  });

  it("Finding 12: unmatched lesson mastery writes 0 observations and 0 tasks across 3 completions, while other source kinds keep unlinked task behaviour", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();
    const { planId, versionId } = await seedActivePlan(db, tenantId, districtId, schoolId, learnerId, actorId);
    const scope = { tenantId, districtId, schoolId, learnerId };
    await db.insert(spedGoals).values({
      ...scope,
      planId,
      versionId,
      domain: "math",
      statement: "Add two-digit numbers.",
      baselineStatement: "50%",
      targetStatement: "80%",
      skillRefs: [{ skillGraphId: "k12w1-math-k-8", skillId: "math.g2.add_2digit" }],
      createdBy: actorId,
    });

    for (let i = 1; i <= 3; i++) {
      const res = await ingestEvidenceAtomically(db, {
        ...evidence(learnerId, `f12-unmatched-${i}-${crypto.randomUUID()}`, {
          sourceKind: "mastery_evidence",
          instrument: "brain.mastery.updated",
          channel: "supported",
          supportDetail: "model_mastery_probability",
          skillRefs: [{ skillGraphId: "k12w1-math-k-8", skillId: `math.g4.unmatched_${i}` }],
          measurementScale: "probability_0_1",
          measurementUnit: "mastery_probability",
          value: { raw: 0.65 },
          normalizedValue: 0.65,
          recordSource: "integration_sync",
        }),
        tenantId,
      });
      expect(res).toEqual({
        linked: false,
        reason: "no_matching_goal",
        taskId: null,
        observationId: null,
      });
    }

    const obsAfterMastery = await db
      .select()
      .from(spedGoalObservations)
      .where(eq(spedGoalObservations.learnerId, learnerId));
    const tasksAfterMastery = await db
      .select()
      .from(spedTasks)
      .where(eq(spedTasks.learnerId, learnerId));
    expect(obsAfterMastery).toHaveLength(0);
    expect(tasksAfterMastery).toHaveLength(0);

    // Control: other source kinds (e.g. teacher_entry) still create an unlinked observation + task.
    const manual = await ingestEvidenceAtomically(db, {
      ...evidence(learnerId, `f12-manual-${crypto.randomUUID()}`, {
        sourceKind: "teacher_entry",
        skillRefs: [{ skillGraphId: "k12w1-math-k-8", skillId: "math.g4.unmatched_manual" }],
      }),
      tenantId,
    });
    expect(manual.linked).toBe(false);
    if (!manual.linked) {
      expect(manual.observationId).toBeTruthy();
      expect(manual.taskId).toBeTruthy();
    }
  });

  it("Finding 12: matched lesson mastery with incompatible unit or no active measurement plan opens 1 task per learner+goal across 3 completions", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();
    const { planId, versionId } = await seedActivePlan(db, tenantId, districtId, schoolId, learnerId, actorId);
    const scope = { tenantId, districtId, schoolId, learnerId };
    const incompatibleRef = { skillGraphId: "k12w1-math-k-8", skillId: "math.g4.fractions_incompat" };
    const planlessRef = { skillGraphId: "k12w1-math-k-8", skillId: "math.g4.fractions_planless" };

    const [incompatGoal] = await db
      .insert(spedGoals)
      .values({
        ...scope,
        planId,
        versionId,
        domain: "math",
        statement: "Solve fraction items at 80% accuracy.",
        baselineStatement: "40%",
        targetStatement: "80%",
        skillRefs: [incompatibleRef],
        createdBy: actorId,
      })
      .returning();
    const [mp] = await db
      .insert(spedMeasurementPlans)
      .values({
        ...scope,
        planId,
        versionId,
        goalId: incompatGoal!.id,
        instrument: "Weekly percent probe",
        metricType: "percent_correct",
        unit: "percent",
        direction: "increase",
        baselineValue: 40,
        baselineAsOf: "2026-01-01",
        targetValue: 80,
        targetBy: "2026-12-31",
        decisionRuleKind: "consecutive_vs_aimline",
        cadencePeriod: "weekly",
        cadencePerPeriod: 1,
        responsibleCollectorRole: "special_education_teacher",
        minimumObservations: 2,
        skillRefs: [incompatibleRef],
        effectiveStart: "2026-01-01",
        createdBy: actorId,
      })
      .returning();
    await db.update(spedGoals).set({ measurementPlanId: mp!.id }).where(eq(spedGoals.id, incompatGoal!.id));

    await db.insert(spedGoals).values({
      ...scope,
      planId,
      versionId,
      domain: "math",
      statement: "Goal without an active measurement plan.",
      baselineStatement: "0",
      targetStatement: "4/5",
      skillRefs: [planlessRef],
      createdBy: actorId,
    });

    const incompatTaskIds = new Set<string>();
    const planlessTaskIds = new Set<string>();
    for (let i = 1; i <= 3; i++) {
      const r1 = await ingestEvidenceAtomically(db, {
        ...evidence(learnerId, `f12-incompat-${i}-${crypto.randomUUID()}`, {
          sourceKind: "mastery_evidence",
          instrument: "brain.mastery.updated",
          channel: "supported",
          supportDetail: "model_mastery_probability",
          skillRefs: [incompatibleRef],
          measurementScale: "probability_0_1",
          measurementUnit: "mastery_probability",
          value: { raw: 0.7 },
          normalizedValue: 0.7,
          recordSource: "integration_sync",
        }),
        tenantId,
      });
      expect(r1.linked).toBe(false);
      if (!r1.linked) {
        expect(r1.reason).toBe("incompatible_measurement_unit");
        expect(r1.taskId).toBeTruthy();
        incompatTaskIds.add(r1.taskId!);
      }

      const r2 = await ingestEvidenceAtomically(db, {
        ...evidence(learnerId, `f12-planless-${i}-${crypto.randomUUID()}`, {
          sourceKind: "mastery_evidence",
          instrument: "brain.mastery.updated",
          channel: "supported",
          supportDetail: "model_mastery_probability",
          skillRefs: [planlessRef],
          measurementScale: "probability_0_1",
          measurementUnit: "mastery_probability",
          value: { raw: 0.7 },
          normalizedValue: 0.7,
          recordSource: "integration_sync",
        }),
        tenantId,
      });
      expect(r2.linked).toBe(false);
      if (!r2.linked) {
        expect(r2.reason).toBe("goal_has_no_active_plan");
        expect(r2.taskId).toBeTruthy();
        planlessTaskIds.add(r2.taskId!);
      }
    }

    expect(incompatTaskIds.size).toBe(1);
    expect(planlessTaskIds.size).toBe(1);

    const allTasks = await db
      .select()
      .from(spedTasks)
      .where(eq(spedTasks.learnerId, learnerId));
    expect(allTasks).toHaveLength(2);
  });
});
