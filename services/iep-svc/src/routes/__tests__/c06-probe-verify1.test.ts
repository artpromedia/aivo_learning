process.env.NODE_ENV = "test";

/**
 * C06 verification probes, round 1 — refutation attempts against the
 * fix-round-1 claim on the mounted human route (`POST /api/iep/observations`)
 * with real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset).
 *
 *   V1  check-then-act race: the family lookup is not serialized against a
 *       concurrent first write of a DIFFERENT shape under the same logical
 *       key. Writer 1 (explicit goal A → row key `k`) is held open inside
 *       its transaction; writer 2 (skill refs → rows `k:M1`, `k:M2`) runs
 *       through the route meanwhile. Nothing collides on the
 *       (tenant_id, source_event_id) index, so both commit and one source
 *       event becomes three rows / three events. Invariant asserted: one
 *       logical observation per key — writer 2 must be refused (409) once
 *       writer 1 commits, never merged into extra rows.
 *   V2  legacy (NULL-fingerprint) replay with a fractional measurement:
 *       `real` columns come back from postgres-js as the shortest
 *       round-trip decimal (`62.1`), and `Math.fround(62.1) !== 62.1`, so an
 *       IDENTICAL retry of a pre-0283 row is refused as a payload mismatch
 *       (409) and its missing event is never repaired by replay.
 *   V3  positive: two concurrent identical multi-goal requests commit two
 *       rows + two events exactly once and both answer 200 (serialized by
 *       the unique row key).
 *   V4  positive: two concurrent assign-goal requests on one unlinked row
 *       link it once and enqueue one event (guarded update).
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
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { buildApp } from "../../index.js";
import { ingestEvidence } from "../../lib/evidence-ingestion.js";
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

const SKILL_A = { skillGraphId: "sg-c06v1", skillId: "reading-fluency" };
const SKILL_SHARED = { skillGraphId: "sg-c06v1", skillId: "shared-skill" };
const SKILL_NONE = { skillGraphId: "sg-c06v1", skillId: "matches-no-goal" };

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("C06 probes (verify round 1) — replay identity under concurrency, legacy value comparison", () => {
  it("V1: a concurrent first write of a DIFFERENT shape under one key is serialized and refused — never merged into extra rows", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const key = `c06v1-race-${crypto.randomUUID()}`;

    // Writer 1: the real ingestion core inside a transaction that is held
    // open past its writes (a request whose commit is still in flight).
    let release!: () => void;
    const released = new Promise<void>((r) => (release = r));
    const writer1 = d.transaction(async (tx) => {
      const res = await ingestEvidence(tx, {
        ...(observationBody(scope, key) as Omit<Parameters<typeof ingestEvidence>[1], "tenantId" | "recordSource">),
        tenantId: scope.identity.tenantId,
        actorId: scope.identity.caseManager.id,
        recordSource: "human_entry",
      });
      await released;
      return res;
    });

    // Writer 2: the same key, same learner, same measurement, bound by skill
    // refs that resolve to goals M1 + M2 (row keys `${key}:${goalId}`).
    const multi = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_SHARED] });
    const writer2 = postObservation(app, scope.identity.caseManager.token, multi);

    // Give writer 2 a real window while writer 1 is uncommitted, then let
    // writer 1 commit. (With a serialized family lookup writer 2 simply
    // waits here; with the current code it has already committed.)
    await sleep(400);
    release();
    const [first, second] = await Promise.all([writer1, writer2]);
    expect(first.linked).toBe(true);

    const rows = await observationRows(d, scope.identity.tenantId, key);
    const events = await recordedEvents(d, key);
    const goals = rows.map((r) => r.goalId).sort();
    // One logical observation per key: the committed shape is writer 1's,
    // and writer 2 was refused as a divergent goal binding.
    expect(second.statusCode, `writer 2 answered ${second.statusCode}: ${second.body}; rows=${JSON.stringify(goals)}`).toBe(409);
    expect(goals).toEqual([scope.goalA.goalId]);
    expect(events).toHaveLength(1);
  }, 30_000);

  it("V2: an IDENTICAL replay of a pre-0283 row with a fractional measurement is a replay (200) and repairs its event, not a 409", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const key = `c06v1-legacy-frac-${crypto.randomUUID()}`;
    const [legacy] = await d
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
        valueRaw: 62.1,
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

    const replay = await postObservation(
      app,
      scope.identity.caseManager.token,
      observationBody(scope, key, { value: { raw: 62.1 }, normalizedValue: 0.3 }),
    );
    expect(replay.statusCode, replay.body).toBe(200);
    const body = replay.json() as { observations: { id: string; recordedEventId: string | null }[] };
    expect(body.observations[0]!.id).toBe(legacy!.id);
    expect(body.observations[0]!.recordedEventId).toBeTruthy();
    expect(await recordedEvents(d, key)).toHaveLength(1);
    // And a genuinely different fractional value is still refused.
    const conflicting = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key, { value: { raw: 62.2 }, normalizedValue: 0.3 }));
    expect(conflicting.statusCode, conflicting.body).toBe(409);
  }, 30_000);

  it("V3: two concurrent identical multi-goal requests commit two rows + two events exactly once, both answering 200", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const key = `c06v1-multi-concurrent-${crypto.randomUUID()}`;
    const multi = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_SHARED] });

    const [a, b] = await Promise.all([
      postObservation(app, scope.identity.caseManager.token, multi),
      postObservation(app, scope.identity.caseManager.token, multi),
    ]);
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    const idsA = (a.json() as { observations: { id: string }[] }).observations.map((o) => o.id).sort();
    const idsB = (b.json() as { observations: { id: string }[] }).observations.map((o) => o.id).sort();
    expect(idsA).toEqual(idsB);
    const rows = await observationRows(d, scope.identity.tenantId, key);
    expect(rows.map((r) => r.goalId).sort()).toEqual([scope.goalM1.goalId, scope.goalM2.goalId].sort());
    const events = await recordedEvents(d, key);
    expect(events).toHaveLength(2);
    for (const row of rows) expect(events.some((e) => (e.envelope as { id: string }).id === row.recordedEventId)).toBe(true);
  }, 30_000);

  it("V4: two concurrent assign-goal requests on one unlinked row link it once and enqueue exactly one event", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const key = `c06v1-assign-race-${crypto.randomUUID()}`;
    const unlinked = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_NONE] }));
    expect(unlinked.statusCode, unlinked.body).toBe(200);
    const { observationId } = unlinked.json() as { observationId: string };

    const assign = (goalId: string) =>
      app!.inject({
        method: "PATCH",
        url: `/api/iep/observations/${observationId}/assign-goal`,
        headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
        payload: { goalId },
      });
    const [x, y] = await Promise.all([assign(scope.goalA.goalId), assign(scope.goalM1.goalId)]);
    expect([x.statusCode, y.statusCode].sort()).toEqual([200, 409]);
    const rows = await observationRows(d, scope.identity.tenantId, key);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.goalId).toBeTruthy();
    const events = await recordedEvents(d, key);
    expect(events).toHaveLength(1);
    expect((events[0]!.envelope as { id: string }).id).toBe(rows[0]!.recordedEventId);
  }, 30_000);
});
