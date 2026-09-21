process.env.NODE_ENV = "test";

/**
 * C06 verification probes — replay identity on the mounted human route.
 *
 * Each case is a refutation attempt against the C06 claim "a reused key
 * with conflicting ownership or payload must not silently succeed; a
 * successful replay returns the original scoped result; unlinked-
 * observation/manual-task writes are in the consistency design; the
 * reconciliation repairs historical gaps and only those". Real Postgres via
 * `AIVO_TEST_DATABASE_URL` (skip cleanly when unset), the same `buildApp()`
 * this service boots, driven through the real routes with real tokens.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, like, sql } from "drizzle-orm";
import {
  createDb,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedMeasurementPlans,
  spedOutbox,
  spedTasks,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { buildApp } from "../../index.js";
import { planObservationEventReconciliation } from "../../lib/observation-event-reconciliation.js";
import { createDraftVersion, seedIdentity, type SeededIdentity } from "./helpers.js";

type App = Awaited<ReturnType<typeof buildApp>>;

let db: Database | null = null;
let app: App | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) return;
  db = createDb(url);
  app = await buildApp(db);
  await app.ready();
}, 120_000);

afterAll(async () => {
  await app?.close();
});

interface Scope {
  identity: SeededIdentity;
  versionId: string;
  goalA: { goalId: string; measurementPlanId: string };
  goalM1: { goalId: string; measurementPlanId: string };
  goalM2: { goalId: string; measurementPlanId: string };
}

const SKILL_A = { skillGraphId: "sg-c06p", skillId: "reading-fluency" };
const SKILL_SHARED = { skillGraphId: "sg-c06p", skillId: "shared-skill" };
const SKILL_NONE = { skillGraphId: "sg-c06p", skillId: "matches-no-goal" };

async function seedGoalWithActivePlan(
  d: Database,
  identity: SeededIdentity,
  versionId: string,
  skill: { skillGraphId: string; skillId: string },
): Promise<{ goalId: string; measurementPlanId: string }> {
  const scope = {
    tenantId: identity.tenantId,
    districtId: identity.tenantId,
    schoolId: identity.schoolId,
    learnerId: identity.learnerId,
    planId: identity.planId!,
    versionId,
  };
  const [goal] = await d
    .insert(spedGoals)
    .values({
      ...scope,
      statement: "Given a grade-level passage, reads 90 wcpm with 95% accuracy by the annual review.",
      domain: "reading_fluency",
      skillRefs: [skill],
      baselineStatement: "Reads 40 wcpm on grade-level passages.",
      targetStatement: "Reads 90 wcpm on grade-level passages.",
      createdBy: identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  const [mp] = await d
    .insert(spedMeasurementPlans)
    .values({
      ...scope,
      goalId: goal!.id,
      skillRefs: [skill],
      instrument: "CBM oral reading probe",
      metricType: "rate",
      unit: "wcpm",
      direction: "increase",
      baselineValue: 40,
      baselineAsOf: "2026-01-12",
      targetValue: 90,
      targetBy: "2026-12-18",
      decisionRuleKind: "consecutive_vs_aimline",
      cadencePeriod: "weekly",
      cadencePerPeriod: 2,
      responsibleCollectorRole: "special_education_teacher",
      minimumObservations: 4,
      channels: ["independent", "supported"],
      effectiveStart: "2026-01-12",
      approvedByTeamAt: new Date(),
      createdBy: identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  await d.update(spedGoals).set({ measurementPlanId: mp!.id }).where(eq(spedGoals.id, goal!.id));
  return { goalId: goal!.id, measurementPlanId: mp!.id };
}

async function seedScope(d: Database, a: App): Promise<Scope> {
  const identity = await seedIdentity(d);
  const versionId = await createDraftVersion(a, identity.caseManager.token, identity.planId!);
  await d
    .update(spedIepPlans)
    .set({ activeVersionId: versionId, lifecycleState: "active" })
    .where(eq(spedIepPlans.id, identity.planId!));
  const goalA = await seedGoalWithActivePlan(d, identity, versionId, SKILL_A);
  const goalM1 = await seedGoalWithActivePlan(d, identity, versionId, SKILL_SHARED);
  const goalM2 = await seedGoalWithActivePlan(d, identity, versionId, SKILL_SHARED);
  return { identity, versionId, goalA, goalM1, goalM2 };
}

function observationBody(scope: Scope, sourceEventId: string, extra: Record<string, unknown> = {}) {
  const body: Record<string, unknown> = {
    learnerId: scope.identity.learnerId,
    goalId: scope.goalA.goalId,
    sourceKind: "probe",
    instrument: "CBM oral reading probe",
    observerRole: "special_education_teacher",
    setting: "resource room",
    channel: "independent",
    value: { raw: 62 },
    quality: "high",
    observedAt: "2026-09-10T14:00:00.000Z",
    sourceEventId,
    ...extra,
  };
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  return body;
}

function postObservation(a: App, token: string, body: Record<string, unknown>) {
  return a.inject({ method: "POST", url: "/api/iep/observations", headers: { authorization: `Bearer ${token}` }, payload: body });
}

async function observationRows(d: Database, tenantId: string, keyPrefix: string) {
  return d
    .select()
    .from(spedGoalObservations)
    .where(and(eq(spedGoalObservations.tenantId, tenantId), like(spedGoalObservations.sourceEventId, `${keyPrefix}%`)));
}

async function recordedEvents(d: Database, keyPrefix: string) {
  return d
    .select()
    .from(spedOutbox)
    .where(
      and(
        eq(spedOutbox.eventType, EVENTS.IEP_GOAL_OBSERVATION_RECORDED),
        like(sql`${spedOutbox.envelope}->'payload'->>'sourceEventId'`, `${keyPrefix}%`),
      ),
    );
}

describe("C06 probes — replay identity and consistency design", () => {
  it("P1: a reused sourceEventId that re-resolves to DIFFERENT goals (explicit goal first, then multi-goal skill refs) is refused, not written as extra rows", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06p-regoal-${crypto.randomUUID()}`;

    const first = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(first.statusCode, first.body).toBe(200);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);

    // Same key, same learner, same measurement — but now bound by skill refs
    // that resolve to two OTHER goals. Under the suffix scheme these land as
    // `${key}:${goalId}` rows and never touch the (tenant, source_event_id)
    // conflict, so the fingerprint check is never reached.
    const rebound = await postObservation(
      app,
      scope.identity.caseManager.token,
      observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_SHARED] }),
    );
    expect(rebound.statusCode, rebound.body).toBe(409);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(1);
  }, 30_000);

  it("P1b: the reverse order (multi-goal first, then an explicit single goal under the same key) is refused too", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06p-regoal2-${crypto.randomUUID()}`;

    const first = await postObservation(
      app,
      scope.identity.caseManager.token,
      observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_SHARED] }),
    );
    expect(first.statusCode, first.body).toBe(200);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(2);

    // Now the same key explicitly bound to goal M1 — which ALREADY has a row
    // for this logical observation (`${key}:${M1}`). A duplicate data point
    // for the same goal from one source event double-counts in progress.
    const single = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key, { goalId: scope.goalM1.goalId }));
    // Consequence check first: goal M1's progress must still count ONE data
    // point for this source event.
    const progress = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${scope.goalM1.goalId}/progress`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
    });
    expect(progress.statusCode, progress.body).toBe(200);
    expect((progress.json() as { observationCount: number }).observationCount, "one source event, one data point").toBe(1);
    expect(single.statusCode, single.body).toBe(409);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(2);
    expect(await recordedEvents(db, key)).toHaveLength(2);
  }, 30_000);

  it("P2: a replay of an UNLINKED observation returns the original scoped result (observation id + task id), not nulls", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06p-unlinked-replay-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_NONE] });

    const first = await postObservation(app, scope.identity.caseManager.token, body);
    expect(first.statusCode, first.body).toBe(200);
    const original = first.json() as { linked: boolean; reason: string; taskId: string | null; observationId: string | null };
    expect(original.linked).toBe(false);
    expect(original.observationId).toBeTruthy();
    expect(original.taskId).toBeTruthy();

    // Identical request (lost response / client retry).
    const replay = await postObservation(app, scope.identity.caseManager.token, body);
    expect(replay.statusCode, replay.body).toBe(200);
    const again = replay.json() as typeof original;
    expect(again.linked).toBe(false);
    expect(again.observationId).toBe(original.observationId);
    expect(again.taskId).toBe(original.taskId);

    // Still one row, one task, no event (no goal yet).
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(0);
  }, 30_000);

  it("P3: a correction row written by POST /:id/correct is NOT a reconciliation 'historical gap' (it must not get a spurious recorded event)", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06p-correct-${crypto.randomUUID()}`;

    const first = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(first.statusCode, first.body).toBe(200);
    const originalId = (first.json() as { observations: { id: string }[] }).observations[0]!.id;

    const corrected = await app.inject({
      method: "POST",
      url: `/api/iep/observations/${originalId}/correct`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { reason: "Transcription error: 62 was 65.", value: { raw: 65 } },
    });
    expect(corrected.statusCode, corrected.body).toBe(201);
    const correctionId = (corrected.json() as { id: string }).id;

    // Post-C06 row, announced by its own `iep.goal_observation.corrected`
    // event — a fresh correction is not a pre-C06 split write.
    const plan = await planObservationEventReconciliation(db, { tenantId: scope.identity.tenantId });
    const candidate = plan.candidates.find((c) => c.observationId === correctionId);
    expect(candidate, JSON.stringify(candidate)).toBeUndefined();
    expect(plan.summary.enqueue_missing_event).toBe(0);
  }, 30_000);

  it("P4: two concurrent identical requests commit exactly one observation and one event, both answering 200 with the same row", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06p-concurrent-${crypto.randomUUID()}`;
    const body = observationBody(scope, key);

    const [a, b] = await Promise.all([
      postObservation(app, scope.identity.caseManager.token, body),
      postObservation(app, scope.identity.caseManager.token, body),
    ]);
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    const idA = (a.json() as { observations: { id: string }[] }).observations[0]!.id;
    const idB = (b.json() as { observations: { id: string }[] }).observations[0]!.id;
    expect(idA).toBe(idB);
    const rows = await observationRows(db, scope.identity.tenantId, key);
    expect(rows).toHaveLength(1);
    const events = await recordedEvents(db, key);
    expect(events).toHaveLength(1);
    expect((events[0]!.envelope as { id: string }).id).toBe(rows[0]!.recordedEventId);
  }, 30_000);

  it("P5: a pre-0283 row (NULL fingerprint) replayed with a DIFFERENT measurement is refused — its stored columns are the payload of record", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06p-legacy-conflict-${crypto.randomUUID()}`;
    const [legacy] = await db
      .insert(spedGoalObservations)
      .values({
        tenantId: scope.identity.tenantId,
        districtId: scope.identity.tenantId,
        schoolId: scope.identity.schoolId,
        learnerId: scope.identity.learnerId,
        planId: scope.identity.planId!,
        versionId: scope.versionId,
        goalId: scope.goalA.goalId,
        measurementPlanId: scope.goalA.measurementPlanId,
        measurementPlanVersion: 1,
        sourceKind: "probe",
        instrument: "CBM oral reading probe",
        observerRole: "special_education_teacher",
        setting: "resource room",
        channel: "independent",
        valueRaw: 62,
        quality: "high",
        observedAt: new Date("2026-09-10T14:00:00.000Z"),
        sourceEventId: key,
        createdBy: scope.identity.caseManager.id,
        source: "human_entry",
      })
      .returning();
    expect(legacy!.inputFingerprint).toBeNull();

    const conflicting = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key, { value: { raw: 70 } }));
    expect(conflicting.statusCode, conflicting.body).toBe(409);
    expect(await recordedEvents(db, key)).toHaveLength(0);
    const [after] = await observationRows(db, scope.identity.tenantId, key);
    expect(after!.valueRaw).toBe(62);
  }, 30_000);
});
