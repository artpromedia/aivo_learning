process.env.NODE_ENV = "test";

/**
 * C06 verification probes, round 4 — refutation attempts against the
 * fix-round-4 claim ("the replay is compared against the IMMUTABLE
 * `input_fingerprint_plan_id` (0292) the fingerprint was computed with, so a
 * cross-plan human assignment between a request and its retry leaves the
 * retry a verified replay of the original scoped result"). Real Postgres
 * (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset), the same `buildApp()`
 * this service boots, real tokens, mounted routes only.
 *
 *   Z1  the EXPLICIT-plan shape of Y1: an unlinked write that NAMED plan P1
 *       explicitly, later assigned by the case manager to goal B of the
 *       learner's new plan P2. The identical retry (still naming P1, by then
 *       archived) must replay the now-linked row; naming P2 is a different
 *       observation (409, nothing written); the re-scoped row is the one goal
 *       B's progress counts (event -> progress for an assigned row); and a
 *       correction of the row afterwards leaves the original retry a replay
 *       of the (superseded) original with no new `recorded` event.
 *   Z2  a LEGACY (NULL-fingerprint) unlinked row cross-plan-assigned by a
 *       human: with no fingerprint the pin falls back to the row's current
 *       `plan_id` (P2). A retry whose stored skill refs resolve to the
 *       assigned goal under P2 replays (200), stamps fingerprint + pin against
 *       P2, and replays again identically afterwards; a retry whose skill refs
 *       resolve to nothing is the documented best-effort refusal (409) — never
 *       a silent success, never a 500, nothing written, the assigned row and
 *       its single event untouched.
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

const SKILL_A = { skillGraphId: "sg-c06v4", skillId: "reading-fluency" };
const SKILL_B = { skillGraphId: "sg-c06v4", skillId: "math-facts" };
const SKILL_NONE = { skillGraphId: "sg-c06v4", skillId: "matches-no-goal" };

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

/** Archive P1 and stand up a NEW active plan P2 (through the real plan/version routes) with one goal on SKILL_B. */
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

function assignGoal(a: App, token: string, observationId: string, goalId: string) {
  return a.inject({
    method: "PATCH",
    url: `/api/iep/observations/${observationId}/assign-goal`,
    headers: { authorization: `Bearer ${token}` },
    payload: { goalId },
  });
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

/** A pre-0283 UNLINKED row: no fingerprint, no pin, no pointer, no event, no task — recorded under P1. */
async function insertLegacyUnlinked(d: Database, scope: Scope, key: string, skill: { skillGraphId: string; skillId: string }) {
  const [row] = await d
    .insert(spedGoalObservations)
    .values({
      tenantId: scope.identity.tenantId,
      districtId: scope.identity.tenantId,
      schoolId: scope.identity.schoolId,
      learnerId: scope.identity.learnerId,
      planId: scope.identity.planId!,
      versionId: scope.versionId,
      sourceKind: "probe",
      instrument: "CBM oral reading probe",
      skillRefs: [skill],
      observerRole: "special_education_teacher",
      setting: "resource room",
      channel: "independent",
      accessBarriers: [],
      valueRaw: 62,
      quality: "high",
      observedAt: new Date("2026-09-10T14:00:00.000Z"),
      sourceEventId: key,
      createdBy: scope.identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  expect(row!.goalId).toBeNull();
  expect(row!.inputFingerprint).toBeNull();
  expect(row!.inputFingerprintPlanId).toBeNull();
  expect(row!.recordedEventId).toBeNull();
  return row!;
}

describe("C06 probes (verify round 4) — the immutable fingerprint pin under explicit plans, progress, corrections and legacy rows", () => {
  it("Z1: an unlinked write that NAMED plan P1 explicitly, cross-plan-assigned to goal B of P2, replays its original request (still naming P1); naming P2 is a 409; goal B's progress counts the row; a later correction leaves the retry a replay of the superseded original", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const key = `c06v4-z1-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_NONE], planId: scope.identity.planId });

    const first = await postObservation(app, token, body);
    expect(first.statusCode, first.body).toBe(200);
    const original = first.json() as { linked: boolean; observationId: string; taskId: string };
    expect(original.linked).toBe(false);
    const [recorded] = await observationRows(db, scope.identity.tenantId, key);
    expect(recorded!.planId).toBe(scope.identity.planId);
    expect(recorded!.inputFingerprintPlanId).toBe(scope.identity.planId);

    const p2 = await replacePlan(db, app, scope);
    const assign = await assignGoal(app, token, original.observationId, p2.goalB.goalId);
    expect(assign.statusCode, assign.body).toBe(200);
    const [linkedRow] = await observationRows(db, scope.identity.tenantId, key);
    expect(linkedRow!.goalId).toBe(p2.goalB.goalId);
    expect(linkedRow!.planId).toBe(p2.planId);
    expect(linkedRow!.inputFingerprintPlanId).toBe(scope.identity.planId);
    expect(linkedRow!.recordedEventId).toBeTruthy();
    expect(await recordedEvents(db, key)).toHaveLength(1);

    // The identical original request — explicit `planId: P1`, P1 archived —
    // is a replay of the now-linked row, not `plan_learner_mismatch`, not
    // `no_active_plan`, not a payload mismatch.
    const retry = await postObservation(app, token, body);
    expect(retry.statusCode, retry.body).toBe(200);
    const replayed = retry.json() as { linked: boolean; observations: { id: string; goalId: string; planId: string; recordedEventId: string }[] };
    expect(replayed.linked).toBe(true);
    expect(replayed.observations.map((o) => o.id)).toEqual([original.observationId]);
    expect(replayed.observations[0]!.goalId).toBe(p2.goalB.goalId);
    expect(replayed.observations[0]!.planId).toBe(p2.planId);
    expect(replayed.observations[0]!.recordedEventId).toBe(linkedRow!.recordedEventId);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(1);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(1);

    // Naming the NEW plan under the same key is a different observation.
    const namingP2 = await postObservation(app, token, { ...body, planId: p2.planId });
    expect(namingP2.statusCode, namingP2.body).toBe(409);
    expect(namingP2.json().code).toBe("source_event_payload_mismatch");
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(1);

    // event -> progress for the ASSIGNED (re-scoped) row: goal B counts it.
    const progress = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${p2.goalB.goalId}/progress`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(progress.statusCode, progress.body).toBe(200);
    const snapshot = progress.json() as { includedObservationIds: string[]; observationCount: number };
    expect(snapshot.includedObservationIds).toContain(original.observationId);
    expect(snapshot.observationCount).toBe(1);

    // A correction of the re-scoped row: the correction row is bound to its
    // own `corrected` envelope; the identical ORIGINAL retry still replays
    // the (superseded) original row and enqueues nothing new.
    const correct = await app.inject({
      method: "POST",
      url: `/api/iep/observations/${original.observationId}/correct`,
      headers: { authorization: `Bearer ${token}` },
      payload: { reason: "transcription error", value: { raw: 65 } },
    });
    expect(correct.statusCode, correct.body).toBe(201);
    const correction = correct.json() as { id: string; recordedEventId: string | null; planId: string };
    expect(correction.recordedEventId).toBeTruthy();
    expect(correction.planId).toBe(p2.planId);
    const retryAfterCorrection = await postObservation(app, token, body);
    expect(retryAfterCorrection.statusCode, retryAfterCorrection.body).toBe(200);
    const replayed2 = retryAfterCorrection.json() as { linked: boolean; observations: { id: string; supersededById: string | null; recordedEventId: string }[] };
    expect(replayed2.observations.map((o) => o.id)).toEqual([original.observationId]);
    expect(replayed2.observations[0]!.supersededById).toBe(correction.id);
    expect(replayed2.observations[0]!.recordedEventId).toBe(linkedRow!.recordedEventId);
    const allRows = await observationRows(db, scope.identity.tenantId, key);
    expect(allRows).toHaveLength(2); // original + its correction row
    expect(await recordedEvents(db, key)).toHaveLength(1); // the correction announces itself as `corrected`, never a second `recorded`
  }, 30_000);

  it("Z2: a LEGACY unlinked row cross-plan-assigned by a human: a retry whose skill refs resolve to the assigned goal replays and stamps the pin against P2; one whose refs resolve to nothing is the documented refusal (409) — never a silent success, nothing written", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const keyB = `c06v4-z2b-${crypto.randomUUID()}`; // stored skill refs = SKILL_B (matches goal B of P2, nothing under P1)
    const keyN = `c06v4-z2n-${crypto.randomUUID()}`; // stored skill refs = SKILL_NONE (matches nothing anywhere)
    const legacyB = await insertLegacyUnlinked(db, scope, keyB, SKILL_B);
    const legacyN = await insertLegacyUnlinked(db, scope, keyN, SKILL_NONE);

    const p2 = await replacePlan(db, app, scope);
    for (const row of [legacyB, legacyN]) {
      const assign = await assignGoal(app, token, row.id, p2.goalB.goalId);
      expect(assign.statusCode, assign.body).toBe(200);
    }
    expect(await recordedEvents(db, keyB)).toHaveLength(1);
    expect(await recordedEvents(db, keyN)).toHaveLength(1);

    // (a) refs resolve to the assigned goal under the fallback pin (P2): replay.
    const bodyB = observationBody(scope, keyB, { goalId: undefined, skillRefs: [SKILL_B] });
    const retryB = await postObservation(app, token, bodyB);
    expect(retryB.statusCode, retryB.body).toBe(200);
    expect(retryB.json()).toMatchObject({ linked: true, observations: [{ id: legacyB.id, goalId: p2.goalB.goalId, planId: p2.planId }] });
    const [stampedB] = await observationRows(db, scope.identity.tenantId, keyB);
    expect(stampedB!.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(stampedB!.inputFingerprintPlanId).toBe(p2.planId);
    expect(stampedB!.valueRaw).toBe(62);
    expect(await recordedEvents(db, keyB)).toHaveLength(1);
    // The stamp is self-consistent: the next identical retry is a fingerprint replay against the same pin.
    const retryB2 = await postObservation(app, token, bodyB);
    expect(retryB2.statusCode, retryB2.body).toBe(200);
    expect(retryB2.json()).toMatchObject({ linked: true, observations: [{ id: legacyB.id }] });
    const conflictB = await postObservation(app, token, { ...bodyB, value: { raw: 70 } });
    expect(conflictB.statusCode, conflictB.body).toBe(409);
    expect(await observationRows(db, scope.identity.tenantId, keyB)).toHaveLength(1);
    expect(await recordedEvents(db, keyB)).toHaveLength(1);

    // (b) refs resolve to nothing: without a fingerprint the module cannot
    // tell a human assignment from a divergent binding — the documented
    // best-effort refusal. It must be a 409 (not 200 with the wrong shape,
    // not 500), with nothing written and the assigned row untouched.
    const bodyN = observationBody(scope, keyN, { goalId: undefined, skillRefs: [SKILL_NONE] });
    const retryN = await postObservation(app, token, bodyN);
    expect(retryN.statusCode, retryN.body).toBe(409);
    expect(retryN.json().code).toBe("source_event_payload_mismatch");
    const [rowN] = await observationRows(db, scope.identity.tenantId, keyN);
    expect(rowN!.goalId).toBe(p2.goalB.goalId);
    expect(rowN!.inputFingerprint).toBeNull();
    expect(rowN!.valueRaw).toBe(62);
    expect(await observationRows(db, scope.identity.tenantId, keyN)).toHaveLength(1);
    expect(await recordedEvents(db, keyN)).toHaveLength(1);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${keyN}%`))).toHaveLength(0);
  }, 30_000);
});
