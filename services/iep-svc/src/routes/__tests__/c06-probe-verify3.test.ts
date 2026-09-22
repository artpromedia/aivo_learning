process.env.NODE_ENV = "test";

/**
 * C06 verification probes, round 3 — refutation attempts against the
 * fix-round-3 claim ("a retry is compared against the plan the family was
 * RECORDED under, so a plan archived or replaced between the request and
 * its retry leaves the retry a verified replay of the original scoped
 * result"). Real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when
 * unset), the same `buildApp()` this service boots, real tokens, mounted
 * routes only.
 *
 *   Y1  the replay pin follows the row's CURRENT `plan_id`, but the human
 *       assign-goal route rewrites `plan_id` to the goal's plan. An unlinked
 *       observation recorded against plan P1, assigned by the case manager
 *       to a goal of the learner's NEW plan P2, is then retried with the
 *       identical original body: the family is owned, the row exists, the
 *       event exists — the retry must be a replay (200, original row), not
 *       a refusal.
 *   Y2  a LEGACY (NULL-fingerprint, event-less) row recorded against P1,
 *       retried identically after P1 was archived and P2 activated: the
 *       column compare must run against P1 (replay 200, event repaired,
 *       fingerprint stamped), never against P2 (409).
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
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, type SeededIdentity } from "./helpers.js";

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
}

const SKILL_A = { skillGraphId: "sg-c06v3", skillId: "reading-fluency" };
const SKILL_B = { skillGraphId: "sg-c06v3", skillId: "math-facts" };
const SKILL_NONE = { skillGraphId: "sg-c06v3", skillId: "matches-no-goal" };

async function seedGoalWithActivePlan(
  d: Database,
  identity: SeededIdentity,
  planId: string,
  versionId: string,
  skill: { skillGraphId: string; skillId: string },
): Promise<{ goalId: string; measurementPlanId: string }> {
  const scope = {
    tenantId: identity.tenantId,
    districtId: identity.tenantId,
    schoolId: identity.schoolId,
    learnerId: identity.learnerId,
    planId,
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
  const goalA = await seedGoalWithActivePlan(d, identity, identity.planId!, versionId, SKILL_A);
  return { identity, versionId, goalA };
}

/** Archive P1 and stand up a NEW active plan P2 (through the real plan/version routes) with one goal. */
async function replacePlan(d: Database, a: App, scope: Scope) {
  await d.update(spedIepPlans).set({ lifecycleState: "archived" }).where(eq(spedIepPlans.id, scope.identity.planId!));
  const { planId, versionId } = await createDraftPlanAndVersion(a, scope.identity.caseManager.token, scope.identity.learnerId);
  await d.update(spedIepPlans).set({ activeVersionId: versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, planId));
  const goalB = await seedGoalWithActivePlan(d, scope.identity, planId, versionId, SKILL_B);
  return { planId, versionId, goalB };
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

describe("C06 probes (verify round 3) — replay pinned to the recorded plan survives assignment and legacy rows", () => {
  it("Y1: an unlinked row recorded under P1, assigned by a human to a goal of the learner's NEW plan P2, still replays its original request (200, original row) instead of a 409", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const key = `c06v3-y1-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_NONE] });

    const first = await postObservation(app, token, body);
    expect(first.statusCode, first.body).toBe(200);
    const original = first.json() as { linked: boolean; observationId: string; taskId: string };
    expect(original.linked).toBe(false);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);

    // Plan lifecycle moves on: P1 archived, P2 active (real routes), goal B in P2.
    const p2 = await replacePlan(db, app, scope);

    // The case manager resolves the unlinked evidence onto goal B of P2.
    const assign = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${original.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${token}` },
      payload: { goalId: p2.goalB.goalId },
    });
    expect(assign.statusCode, assign.body).toBe(200);
    const [linkedRow] = await observationRows(db, scope.identity.tenantId, key);
    expect(linkedRow!.goalId).toBe(p2.goalB.goalId);
    expect(linkedRow!.planId).toBe(p2.planId);
    expect(linkedRow!.recordedEventId).toBeTruthy();
    expect(await recordedEvents(db, key)).toHaveLength(1);

    // The identical original request (lost response / client retry). The
    // family is owned by this learner, the row and its event exist: this
    // must be a replay of the original scoped result, never a refusal.
    const retry = await postObservation(app, token, body);
    expect(retry.statusCode, retry.body).toBe(200);
    expect(retry.json()).toMatchObject({ linked: true, observations: [{ id: original.observationId }] });

    // Nothing new was written either way.
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(1);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(1);
  }, 30_000);

  it("Y2: a LEGACY row (NULL fingerprint, no event) recorded under P1 is replayed against P1 after P1 was archived and P2 activated: 200, event repaired, fingerprint stamped", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const key = `c06v3-y2-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { value: { raw: 33.3 }, normalizedValue: 0.3 });

    // A pre-0283 row: written by the old split path, no pointer, no
    // fingerprint, no outbox row — against plan P1 / goal A.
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
        skillRefs: [],
        observerRole: "special_education_teacher",
        setting: "resource room",
        channel: "independent",
        accessBarriers: [],
        valueRaw: 33.3,
        normalizedValue: 0.3,
        quality: "high",
        observedAt: new Date("2026-09-10T14:00:00.000Z"),
        sourceEventId: key,
        createdBy: scope.identity.caseManager.id,
        source: "human_entry",
      })
      .returning();
    expect(legacy!.inputFingerprint).toBeNull();
    expect(legacy!.recordedEventId).toBeNull();

    await replacePlan(db, app, scope);

    const retry = await postObservation(app, token, body);
    expect(retry.statusCode, retry.body).toBe(200);
    expect(retry.json()).toMatchObject({ linked: true, observations: [{ id: legacy!.id, planId: scope.identity.planId }] });
    const [row] = await observationRows(db, scope.identity.tenantId, key);
    expect(row!.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(row!.recordedEventId).toBeTruthy();
    expect(row!.valueRaw).toBe(33.3);
    const events = await recordedEvents(db, key);
    expect(events).toHaveLength(1);
    const env = events[0]!.envelope as { id: string; payload: Record<string, unknown> };
    expect(env.id).toBe(row!.recordedEventId);
    expect(env.payload).toMatchObject({ observationId: legacy!.id, goalId: scope.goalA.goalId, planId: scope.identity.planId, replayRepair: true });
    expect(env.payload).not.toHaveProperty("value");

    // A different measurement under the recorded key is still a conflict.
    const conflict = await postObservation(app, token, observationBody(scope, key, { value: { raw: 33.4 }, normalizedValue: 0.3 }));
    expect(conflict.statusCode, conflict.body).toBe(409);
    expect(await recordedEvents(db, key)).toHaveLength(1);
  }, 30_000);
});
