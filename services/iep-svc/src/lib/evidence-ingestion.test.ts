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
});
