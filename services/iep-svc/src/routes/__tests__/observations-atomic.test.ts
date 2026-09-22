process.env.NODE_ENV = "test";

/**
 * C06 — a human IEP observation and its recorded event commit TOGETHER.
 *
 * Real Postgres via `AIVO_TEST_DATABASE_URL` (skip cleanly when unset), the
 * SAME `buildApp()` this service boots, driven through `POST
 * /api/iep/observations` with the case manager's real token. The audit's
 * probe (an injected outbox failure leaving one observation and zero
 * events, with the retry "succeeding" at zero events) is reproduced here
 * against the mounted route and must be impossible now.
 *
 * Fault injection is REAL and at the database: statement-level triggers
 * on `sped_goal_observations`, `sped_outbox` and `sped_tasks` raise for a
 * source-event prefix registered in a `c06_fault_injection` marker table.
 * Deleting the marker is the "process restart"; the retry is the identical
 * request. The "response lost after commit" case is an `onSend` hook that
 * throws for a request header, so the transaction has committed and the
 * client still sees a 500. Every case then asserts, from the tables: one
 * logical observation, one required event, the row pointing at the event
 * (`recorded_event_id` = envelope id) — or nothing at all.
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
import { createDraftPlanAndVersion, createDraftVersion, seedIdentity, type SeededIdentity } from "./helpers.js";

type App = Awaited<ReturnType<typeof buildApp>>;

let db: Database | null = null;
let app: App | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

const FAULT_HEADER = "x-c06-fault";

/** Trigger-based fault injection. Idempotent DDL; markers are per source-event prefix. */
const FAULT_DDL = `
CREATE TABLE IF NOT EXISTS c06_fault_injection (
  stage text NOT NULL,
  source_event_prefix text NOT NULL,
  PRIMARY KEY (stage, source_event_prefix)
);
CREATE OR REPLACE FUNCTION c06_fault_obs_after() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06_fault_injection f
             WHERE f.stage = 'after_observation' AND NEW.source_event_id LIKE f.source_event_prefix || '%') THEN
    RAISE EXCEPTION 'c06 injected fault: after_observation';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION c06_fault_obs_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Fires on the SECOND goal row of one logical observation (the first is
  -- already visible inside the same transaction).
  IF EXISTS (SELECT 1 FROM c06_fault_injection f
             WHERE f.stage = 'between_goal_writes'
               AND NEW.source_event_id LIKE f.source_event_prefix || '%'
               AND EXISTS (SELECT 1 FROM sped_goal_observations o
                           WHERE o.tenant_id = NEW.tenant_id
                             AND o.source_event_id LIKE f.source_event_prefix || '%')) THEN
    RAISE EXCEPTION 'c06 injected fault: between_goal_writes';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION c06_fault_outbox_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06_fault_injection f
             WHERE f.stage = 'during_outbox'
               AND (NEW.envelope->'payload'->>'sourceEventId') LIKE f.source_event_prefix || '%') THEN
    RAISE EXCEPTION 'c06 injected fault: during_outbox';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION c06_fault_task_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06_fault_injection f
             WHERE f.stage = 'during_task' AND NEW.dedupe_key LIKE '%' || f.source_event_prefix || '%') THEN
    RAISE EXCEPTION 'c06 injected fault: during_task';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS c06_fault_obs_after_trg ON sped_goal_observations;
CREATE TRIGGER c06_fault_obs_after_trg AFTER INSERT ON sped_goal_observations FOR EACH ROW EXECUTE FUNCTION c06_fault_obs_after();
DROP TRIGGER IF EXISTS c06_fault_obs_before_trg ON sped_goal_observations;
CREATE TRIGGER c06_fault_obs_before_trg BEFORE INSERT ON sped_goal_observations FOR EACH ROW EXECUTE FUNCTION c06_fault_obs_before();
DROP TRIGGER IF EXISTS c06_fault_outbox_before_trg ON sped_outbox;
CREATE TRIGGER c06_fault_outbox_before_trg BEFORE INSERT ON sped_outbox FOR EACH ROW EXECUTE FUNCTION c06_fault_outbox_before();
DROP TRIGGER IF EXISTS c06_fault_task_before_trg ON sped_tasks;
CREATE TRIGGER c06_fault_task_before_trg BEFORE INSERT ON sped_tasks FOR EACH ROW EXECUTE FUNCTION c06_fault_task_before();
`;

const FAULT_TEARDOWN = `
DROP TRIGGER IF EXISTS c06_fault_obs_after_trg ON sped_goal_observations;
DROP TRIGGER IF EXISTS c06_fault_obs_before_trg ON sped_goal_observations;
DROP TRIGGER IF EXISTS c06_fault_outbox_before_trg ON sped_outbox;
DROP TRIGGER IF EXISTS c06_fault_task_before_trg ON sped_tasks;
DROP FUNCTION IF EXISTS c06_fault_obs_after();
DROP FUNCTION IF EXISTS c06_fault_obs_before();
DROP FUNCTION IF EXISTS c06_fault_outbox_before();
DROP FUNCTION IF EXISTS c06_fault_task_before();
DROP TABLE IF EXISTS c06_fault_injection;
`;

type Stage = "after_observation" | "between_goal_writes" | "during_outbox" | "during_task";

async function armFault(d: Database, stage: Stage, prefix: string): Promise<void> {
  await d.execute(sql`INSERT INTO c06_fault_injection (stage, source_event_prefix) VALUES (${stage}, ${prefix}) ON CONFLICT DO NOTHING`);
}
/** "Process restart": the transient fault is gone; the retry is the same request. */
async function clearFault(d: Database, stage: Stage, prefix: string): Promise<void> {
  await d.execute(sql`DELETE FROM c06_fault_injection WHERE stage = ${stage} AND source_event_prefix = ${prefix}`);
}

beforeAll(async () => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) return;
  db = createDb(url);
  await db.execute(sql.raw(FAULT_DDL));
  app = await buildApp(db);
  // Response-delivery fault: the handler (and its transaction) completed;
  // the client never receives the 200.
  app.addHook("onSend", async (req, _reply, payload) => {
    if (req.headers[FAULT_HEADER] === "before-response") {
      throw new Error("c06 injected fault: before-response");
    }
    return payload;
  });
  await app.ready();
}, 120_000);

afterAll(async () => {
  if (db) await db.execute(sql.raw(FAULT_TEARDOWN));
  await app?.close();
});

/* ------------------------------ fixtures -------------------------------- */

interface Scope {
  identity: SeededIdentity;
  versionId: string;
  goalA: { goalId: string; measurementPlanId: string };
  /** Two goals that share one skill ref: evidence carrying it links to BOTH. */
  goalM1: { goalId: string; measurementPlanId: string };
  goalM2: { goalId: string; measurementPlanId: string };
}

const SKILL_A = { skillGraphId: "sg-c06", skillId: "reading-fluency" };
const SKILL_SHARED = { skillGraphId: "sg-c06", skillId: "shared-skill" };
const SKILL_NONE = { skillGraphId: "sg-c06", skillId: "matches-no-goal" };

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
  return {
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
}

function postObservation(a: App, token: string, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return a.inject({
    method: "POST",
    url: "/api/iep/observations",
    headers: { authorization: `Bearer ${token}`, ...headers },
    payload: body,
  });
}

/* ------------------------------ table reads ------------------------------ */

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

function envelopeOf(row: typeof spedOutbox.$inferSelect) {
  return row.envelope as { id: string; payload: Record<string, unknown> };
}

/** The invariant every positive case ends on: one row per goal, one durable event per row, row -> event pointer. */
async function expectOneLogicalObservation(d: Database, tenantId: string, key: string, expectedGoals: string[]) {
  const rows = await observationRows(d, tenantId, key);
  const events = await recordedEvents(d, key);
  expect(rows.map((r) => r.goalId).sort()).toEqual([...expectedGoals].sort());
  expect(events).toHaveLength(rows.length);
  for (const row of rows) {
    expect(row.recordedEventId).toBeTruthy();
    expect(row.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
    const event = events.find((e) => envelopeOf(e).id === row.recordedEventId);
    expect(event, `event ${row.recordedEventId} for observation ${row.id}`).toBeTruthy();
    expect(envelopeOf(event!).payload.observationId).toBe(row.id);
    expect(envelopeOf(event!).payload.goalId).toBe(row.goalId);
    // Durably present and due for the publisher: not lost, not dead-lettered.
    expect(event!.publishedAt).toBeNull();
    expect(event!.deadLetteredAt).toBeNull();
  }
  return { rows, events };
}

async function expectNothingWritten(d: Database, tenantId: string, key: string) {
  expect(await observationRows(d, tenantId, key)).toHaveLength(0);
  expect(await recordedEvents(d, key)).toHaveLength(0);
}

/* --------------------------------- tests --------------------------------- */

describe("POST /api/iep/observations — observation + recorded event commit together (C06)", () => {
  it("records a human observation with its event, then event -> progress -> recommendation trace", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-happy-${crypto.randomUUID()}`;

    const res = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as { linked: boolean; observations: { id: string; recordedEventId: string }[] };
    expect(body.linked).toBe(true);
    expect(body.observations).toHaveLength(1);
    expect(body.observations[0]!.recordedEventId).toBeTruthy();

    const { rows } = await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
    const observationId = rows[0]!.id;
    expect(body.observations[0]!.id).toBe(observationId);

    // event -> progress: the committed observation is what the progress
    // computation includes for the goal.
    const progress = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${scope.goalA.goalId}/progress`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
    });
    expect(progress.statusCode, progress.body).toBe(200);
    const snapshot = progress.json() as { includedObservationIds: string[]; observationCount: number };
    expect(snapshot.includedObservationIds).toContain(observationId);
    expect(snapshot.observationCount).toBe(1);

    // progress -> recommendation: a team recommendation citing exactly this
    // observation as its evidence is accepted and lands with its own event.
    const rec = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${scope.identity.planId}/recommendations`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: {
        baseVersionId: scope.versionId,
        title: "Raise the reading-fluency target",
        rationale: "The latest probe is above the aim line.",
        evidence: [{ evidenceId: observationId, kind: "goal_observation" }],
        sufficiency: "One probe above the aim line; more probes scheduled.",
        materiality: "minor",
        patches: [
          {
            kind: "update_goal_target",
            goalId: scope.goalA.goalId,
            from: { targetStatement: "Reads 90 wcpm on grade-level passages." },
            to: { targetStatement: "Reads 95 wcpm on grade-level passages." },
          },
        ],
        impact: "A higher fluency target.",
        idempotencyKey: crypto.randomUUID(),
      },
    });
    expect(rec.statusCode, rec.body).toBe(201);
    const recRow = rec.json() as { id: string; evidence: { evidenceId: string }[] };
    expect(recRow.evidence[0]!.evidenceId).toBe(observationId);
    const recEvents = await db
      .select()
      .from(spedOutbox)
      .where(
        and(
          eq(spedOutbox.eventType, EVENTS.IEP_RECOMMENDATION_CREATED),
          eq(sql`${spedOutbox.envelope}->'payload'->>'recommendationId'`, recRow.id),
        ),
      );
    expect(recEvents).toHaveLength(1);
  }, 30_000);

  it("fault AFTER the observation insert: nothing is committed; the retry lands one observation + one event", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-after-obs-${crypto.randomUUID()}`;
    await armFault(db, "after_observation", key);

    const failed = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(failed.statusCode, failed.body).toBe(500);
    await expectNothingWritten(db, scope.identity.tenantId, key);

    await clearFault(db, "after_observation", key);
    const retried = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(retried.statusCode, retried.body).toBe(200);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
  }, 30_000);

  it("fault DURING the outbox insert (the audit's probe): no observation survives without its event; retry completes both", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-outbox-${crypto.randomUUID()}`;
    await armFault(db, "during_outbox", key);

    const failed = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(failed.statusCode, failed.body).toBe(500);
    // Pre-C06: one observation, zero events, and the retry "succeeded" with
    // still zero events. Now: zero and zero.
    await expectNothingWritten(db, scope.identity.tenantId, key);

    await clearFault(db, "during_outbox", key);
    const retried = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(retried.statusCode, retried.body).toBe(200);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
  }, 30_000);

  it("fault BETWEEN two goal writes of one observation: neither goal row nor any event is committed; retry lands both rows + both events", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-multigoal-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_SHARED] });
    delete (body as Record<string, unknown>).goalId;
    await armFault(db, "between_goal_writes", key);

    const failed = await postObservation(app, scope.identity.caseManager.token, body);
    expect(failed.statusCode, failed.body).toBe(500);
    await expectNothingWritten(db, scope.identity.tenantId, key);

    await clearFault(db, "between_goal_writes", key);
    const retried = await postObservation(app, scope.identity.caseManager.token, body);
    expect(retried.statusCode, retried.body).toBe(200);
    expect((retried.json() as { observations: unknown[] }).observations).toHaveLength(2);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalM1.goalId, scope.goalM2.goalId]);
  }, 30_000);

  it("fault BEFORE response delivery: the write is committed; the retry returns the original scoped result with exactly one event", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-lost-response-${crypto.randomUUID()}`;

    const lost = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key), {
      [FAULT_HEADER]: "before-response",
    });
    expect(lost.statusCode).toBe(500);
    const { rows: committed } = await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);

    const retried = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(retried.statusCode, retried.body).toBe(200);
    const body = retried.json() as { linked: boolean; observations: { id: string; recordedEventId: string; valueRaw: number }[] };
    expect(body.linked).toBe(true);
    expect(body.observations.map((o) => o.id)).toEqual(committed.map((r) => r.id));
    expect(body.observations[0]!.recordedEventId).toBe(committed[0]!.recordedEventId);
    // Still one row and one event — the replay did not enqueue a second one.
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
  }, 30_000);

  it("a reused sourceEventId with a DIFFERENT payload is refused (409), leaving the original row and its single event untouched", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-conflict-${crypto.randomUUID()}`;

    const first = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(first.statusCode, first.body).toBe(200);

    for (const conflicting of [
      observationBody(scope, key, { value: { raw: 70 } }),
      observationBody(scope, key, { observedAt: "2026-09-11T14:00:00.000Z" }),
      observationBody(scope, key, { channel: "supported", supportDetail: "verbal prompts" }),
    ]) {
      const res = await postObservation(app, scope.identity.caseManager.token, conflicting);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json().code).toBe("source_event_payload_mismatch");
      // The refusal never echoes the stored row.
      expect(res.body).not.toContain("62");
    }
    const { rows } = await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
    expect(rows[0]!.valueRaw).toBe(62);

    // Field ORDER and a replayed-by-colleague request are still the same observation.
    const reordered = { ...observationBody(scope, key) };
    const sameByOtherStaff = await postObservation(app, scope.identity.teacher.token, {
      sourceEventId: reordered.sourceEventId,
      observedAt: reordered.observedAt,
      value: reordered.value,
      ...reordered,
    });
    expect(sameByOtherStaff.statusCode, sameByOtherStaff.body).toBe(200);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
  }, 30_000);

  it("a legitimate replay of a HISTORICAL row that has no event repairs the event in the same transaction", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-historical-${crypto.randomUUID()}`;

    // A pre-C06 row: goal-linked, no recorded_event_id, no fingerprint, and
    // no outbox row anywhere for it. Its measurement is deliberately NON-
    // dyadic (62.1 / 33.3 / 53.1 / 0.3): `real` columns come back from
    // Postgres as the shortest round-trip decimal, so a comparison that
    // rounds only the request side to float32 would refuse the identical
    // retry (verify-round-1 finding V2).
    const frac = { value: { raw: 62.1, numerator: 33.3, denominator: 53.1 }, normalizedValue: 0.3 };
    const legacyBody = (extra: Record<string, unknown> = {}) => observationBody(scope, key, { ...frac, ...extra });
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
        valueRaw: frac.value.raw,
        valueNumerator: frac.value.numerator,
        valueDenominator: frac.value.denominator,
        normalizedValue: frac.normalizedValue,
        quality: "high",
        observedAt: new Date("2026-09-10T14:00:00.000Z"),
        sourceEventId: key,
        createdBy: scope.identity.caseManager.id,
        source: "human_entry",
      })
      .returning();
    expect(legacy!.recordedEventId).toBeNull();
    expect(legacy!.inputFingerprint).toBeNull();
    expect(await recordedEvents(db, key)).toHaveLength(0);

    // A pre-0283 row has no fingerprint, but its stored columns are the
    // payload of record: a DIFFERENT measurement (integer or fractional) /
    // normalized value / time / channel / goal / artifact under its key is
    // a conflict (409), gets no repaired event, and leaves the stored value
    // alone.
    for (const conflicting of [
      legacyBody({ value: { raw: 70 } }),
      legacyBody({ value: { ...frac.value, raw: 62.2 } }),
      legacyBody({ value: { ...frac.value, denominator: 53.2 } }),
      legacyBody({ normalizedValue: 0.31 }),
      legacyBody({ observedAt: "2026-09-11T14:00:00.000Z" }),
      legacyBody({ channel: "supported", supportDetail: "verbal prompts" }),
      legacyBody({ goalId: scope.goalM1.goalId }),
      legacyBody({ evidenceArtifact: { evidenceId: crypto.randomUUID(), kind: "work_sample" } }),
    ]) {
      const res = await postObservation(app, scope.identity.caseManager.token, conflicting);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json().code).toBe("source_event_payload_mismatch");
      expect(res.body).not.toContain("62");
    }
    expect(await recordedEvents(db, key)).toHaveLength(0);
    const [untouched] = await observationRows(db, scope.identity.tenantId, key);
    expect(untouched!.valueRaw).toBeCloseTo(62.1, 5);
    expect(untouched!.recordedEventId).toBeNull();
    expect(untouched!.inputFingerprint).toBeNull();

    // The IDENTICAL fractional payload is a replay, not a mismatch.
    const replay = await postObservation(app, scope.identity.caseManager.token, legacyBody());
    expect(replay.statusCode, replay.body).toBe(200);
    const body = replay.json() as { observations: { id: string; recordedEventId: string; inputFingerprint: string }[] };
    expect(body.observations[0]!.id).toBe(legacy!.id);
    expect(body.observations[0]!.recordedEventId).toBeTruthy();
    // The verified match stamps the fingerprint so later replays compare exactly.
    expect(body.observations[0]!.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);

    const events = await recordedEvents(db, key);
    expect(events).toHaveLength(1);
    expect(envelopeOf(events[0]!).id).toBe(body.observations[0]!.recordedEventId);
    expect(envelopeOf(events[0]!).payload).toMatchObject({ observationId: legacy!.id, goalId: scope.goalA.goalId, replayRepair: true });
    // Repaired from the STORED row: no value in the payload, stored value unchanged.
    expect(envelopeOf(events[0]!).payload).not.toHaveProperty("value");
    const [after] = await observationRows(db, scope.identity.tenantId, key);
    expect(after!.valueRaw).toBeCloseTo(62.1, 5);
    expect(after!.valueNumerator).toBeCloseTo(33.3, 5);
    expect(after!.valueDenominator).toBeCloseTo(53.1, 5);
    expect(after!.normalizedValue).toBeCloseTo(0.3, 5);

    // A second replay is a pure read (now compared by the stamped
    // fingerprint): still one event.
    const again = await postObservation(app, scope.identity.caseManager.token, legacyBody());
    expect(again.statusCode, again.body).toBe(200);
    expect(await recordedEvents(db, key)).toHaveLength(1);
  }, 30_000);

  it("refuses another child's plan in the SAME tenant (403 plan_learner_mismatch) and writes nothing", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-foreign-plan-${crypto.randomUUID()}`;
    const [foreignPlan] = await db
      .insert(spedIepPlans)
      .values({
        tenantId: scope.identity.tenantId,
        districtId: scope.identity.tenantId,
        schoolId: scope.identity.schoolId,
        learnerId: crypto.randomUUID(),
        lifecycleState: "active",
        createdBy: scope.identity.schoolAdmin.id,
        source: "human_entry",
      })
      .returning();

    const res = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key, { planId: foreignPlan!.id }));
    expect(res.statusCode, res.body).toBe(403);
    expect(res.json().code).toBe("plan_learner_mismatch");
    await expectNothingWritten(db, scope.identity.tenantId, key);
  }, 30_000);

  it("refuses a sourceEventId owned by another child in the SAME tenant (403 source_event_owner_mismatch), discloses nothing, writes nothing", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-foreign-key-${crypto.randomUUID()}`;
    const otherLearner = crypto.randomUUID();
    const [otherPlan] = await db
      .insert(spedIepPlans)
      .values({
        tenantId: scope.identity.tenantId,
        districtId: scope.identity.tenantId,
        schoolId: scope.identity.schoolId,
        learnerId: otherLearner,
        lifecycleState: "active",
        createdBy: scope.identity.schoolAdmin.id,
        source: "human_entry",
      })
      .returning();
    const [theirs] = await db
      .insert(spedGoalObservations)
      .values({
        tenantId: scope.identity.tenantId,
        districtId: scope.identity.tenantId,
        schoolId: scope.identity.schoolId,
        learnerId: otherLearner,
        planId: otherPlan!.id,
        sourceKind: "probe",
        instrument: "b-owned",
        observerRole: "special_education_teacher",
        setting: "resource room",
        channel: "independent",
        valueRaw: 11,
        quality: "high",
        observedAt: new Date("2026-09-10T14:00:00.000Z"),
        sourceEventId: key,
        source: "human_entry",
      })
      .returning();

    const res = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(res.statusCode, res.body).toBe(403);
    expect(res.json().code).toBe("source_event_owner_mismatch");
    expect(res.body).not.toContain(theirs!.id);
    expect(res.body).not.toContain(otherLearner);

    const rows = await observationRows(db, scope.identity.tenantId, key);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.learnerId).toBe(otherLearner);
    expect(rows[0]!.recordedEventId).toBeNull();
    expect(await recordedEvents(db, key)).toHaveLength(0);
  }, 30_000);

  it("unlinked observation + its manual task commit together (fault during the task insert rolls the observation back too); assigning the goal later links + enqueues atomically", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-unlinked-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { skillRefs: [SKILL_NONE] });
    delete (body as Record<string, unknown>).goalId;
    await armFault(db, "during_task", key);

    const failed = await postObservation(app, scope.identity.caseManager.token, body);
    expect(failed.statusCode, failed.body).toBe(500);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(0);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(0);

    await clearFault(db, "during_task", key);
    const retried = await postObservation(app, scope.identity.caseManager.token, body);
    expect(retried.statusCode, retried.body).toBe(200);
    const result = retried.json() as { linked: boolean; reason: string; taskId: string; observationId: string };
    expect(result.linked).toBe(false);
    expect(result.reason).toBe("no_matching_goal");
    expect(result.taskId).toBeTruthy();
    expect(result.observationId).toBeTruthy();
    const [unlinked] = await observationRows(db, scope.identity.tenantId, key);
    expect(unlinked!.goalId).toBeNull();
    expect(unlinked!.recordedEventId).toBeNull(); // no goal, no recorded event yet
    expect(unlinked!.inputFingerprint).toMatch(/^sha256:/);
    expect(await db.select().from(spedTasks).where(eq(spedTasks.id, result.taskId))).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(0);

    // A conflicting payload under the same key is refused on the unlinked path too.
    const conflict = await postObservation(app, scope.identity.caseManager.token, { ...body, value: { raw: 99 } });
    expect(conflict.statusCode, conflict.body).toBe(409);

    // An identical replay (lost response) returns the ORIGINAL scoped
    // result — the same observation id and the same task id, never nulls —
    // and writes nothing new.
    const replay = await postObservation(app, scope.identity.caseManager.token, body);
    expect(replay.statusCode, replay.body).toBe(200);
    expect(replay.json()).toMatchObject({ linked: false, reason: "no_matching_goal", taskId: result.taskId, observationId: result.observationId });
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(1);
    expect(await recordedEvents(db, key)).toHaveLength(0);

    // Human resolution: link + recorded event commit together.
    const assigned = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${result.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { goalId: scope.goalA.goalId },
    });
    expect(assigned.statusCode, assigned.body).toBe(200);
    const { rows, events } = await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
    expect(rows[0]!.id).toBe(result.observationId);
    expect(envelopeOf(events[0]!).payload.assigned).toBe(true);

    // Assigning again cannot double-link or double-enqueue.
    const again = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${result.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { goalId: scope.goalM1.goalId },
    });
    expect(again.statusCode).toBe(409);
    expect(again.json().code).toBe("already_linked");
    expect(await recordedEvents(db, key)).toHaveLength(1);

    // A replay of the original request AFTER the human assignment returns
    // the now-linked row (with its recorded event id) — no second task, no
    // second row, no second event.
    const afterAssign = await postObservation(app, scope.identity.caseManager.token, body);
    expect(afterAssign.statusCode, afterAssign.body).toBe(200);
    const linkedReplay = afterAssign.json() as { linked: boolean; observations: { id: string; goalId: string; recordedEventId: string }[] };
    expect(linkedReplay.linked).toBe(true);
    expect(linkedReplay.observations.map((o) => o.id)).toEqual([result.observationId]);
    expect(linkedReplay.observations[0]!.goalId).toBe(scope.goalA.goalId);
    expect(linkedReplay.observations[0]!.recordedEventId).toBe(rows[0]!.recordedEventId);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(1);
  }, 30_000);

  it("a reused sourceEventId re-resolved to DIFFERENT goals is refused in both orders (409); one source event stays one logical observation and one data point per goal", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);

    // Explicit goal A first, then the same key via skill refs that resolve to M1+M2.
    const keyA = `c06-regoal-a-${crypto.randomUUID()}`;
    const firstA = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, keyA));
    expect(firstA.statusCode, firstA.body).toBe(200);
    const multiUnderA = observationBody(scope, keyA, { skillRefs: [SKILL_SHARED] });
    delete (multiUnderA as Record<string, unknown>).goalId;
    const rebound = await postObservation(app, scope.identity.caseManager.token, multiUnderA);
    expect(rebound.statusCode, rebound.body).toBe(409);
    expect(rebound.json().code).toBe("source_event_payload_mismatch");
    await expectOneLogicalObservation(db, scope.identity.tenantId, keyA, [scope.goalA.goalId]);

    // Multi-goal first (rows `${key}:${M1}` and `${key}:${M2}`), then the
    // same key explicitly bound to M1 — a duplicate data point for M1.
    const keyM = `c06-regoal-m-${crypto.randomUUID()}`;
    const multi = observationBody(scope, keyM, { skillRefs: [SKILL_SHARED] });
    delete (multi as Record<string, unknown>).goalId;
    const firstM = await postObservation(app, scope.identity.caseManager.token, multi);
    expect(firstM.statusCode, firstM.body).toBe(200);
    const single = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, keyM, { goalId: scope.goalM1.goalId }));
    expect(single.statusCode, single.body).toBe(409);
    expect(single.json().code).toBe("source_event_payload_mismatch");
    await expectOneLogicalObservation(db, scope.identity.tenantId, keyM, [scope.goalM1.goalId, scope.goalM2.goalId]);
    const progress = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${scope.goalM1.goalId}/progress`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
    });
    expect(progress.statusCode, progress.body).toBe(200);
    expect((progress.json() as { observationCount: number }).observationCount).toBe(1);

    // The identical multi-goal request is still a replay of both rows.
    const replayM = await postObservation(app, scope.identity.caseManager.token, multi);
    expect(replayM.statusCode, replayM.body).toBe(200);
    expect((replayM.json() as { observations: { goalId: string }[] }).observations.map((o) => o.goalId).sort()).toEqual(
      [scope.goalM1.goalId, scope.goalM2.goalId].sort(),
    );
    await expectOneLogicalObservation(db, scope.identity.tenantId, keyM, [scope.goalM1.goalId, scope.goalM2.goalId]);
  }, 30_000);

  it("a correction row is bound to its `corrected` envelope in the same transaction and is never a reconciliation gap", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06-correct-${crypto.randomUUID()}`;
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
    const correction = corrected.json() as { id: string; recordedEventId: string; sourceEventRoot: string; correctionOfId: string };
    expect(correction.correctionOfId).toBe(originalId);
    expect(correction.recordedEventId).toBeTruthy();
    expect(correction.sourceEventRoot).toBe(key);

    const correctedEvents = await db
      .select()
      .from(spedOutbox)
      .where(
        and(eq(spedOutbox.eventType, EVENTS.IEP_GOAL_OBSERVATION_CORRECTED), eq(sql`${spedOutbox.envelope}->'payload'->>'observationId'`, correction.id)),
      );
    expect(correctedEvents).toHaveLength(1);
    expect(envelopeOf(correctedEvents[0]!).id).toBe(correction.recordedEventId);
    expect(envelopeOf(correctedEvents[0]!).payload).toMatchObject({ correctionOfId: originalId, goalId: scope.goalA.goalId });
    // The correction is NOT announced as a fresh `recorded` observation.
    expect(await recordedEvents(db, key)).toHaveLength(1);

    const plan = await planObservationEventReconciliation(db, { tenantId: scope.identity.tenantId });
    expect(plan.candidates.find((c) => c.observationId === correction.id)).toBeUndefined();
    expect(plan.needsDecision.find((c) => c.observationId === correction.id)).toBeUndefined();
    expect(plan.summary.enqueue_missing_event).toBe(0);

    // The correction row is not part of the key's replay family: the
    // original request still replays the ORIGINAL row (now superseded).
    const replay = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(replay.statusCode, replay.body).toBe(200);
    expect((replay.json() as { observations: { id: string }[] }).observations.map((o) => o.id)).toEqual([originalId]);
  }, 30_000);

  it("a learner without an active IEP plan gets 422 no_active_plan and nothing is written (no silent 200)", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    await db.update(spedIepPlans).set({ lifecycleState: "archived" }).where(eq(spedIepPlans.id, scope.identity.planId!));
    const key = `c06-no-plan-${crypto.randomUUID()}`;

    const res = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(res.statusCode, res.body).toBe(422);
    expect(res.json().code).toBe("no_active_plan");
    await expectNothingWritten(db, scope.identity.tenantId, key);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(0);
  }, 30_000);

  it("an identical retry after the learner's plan was ARCHIVED is a replay of the original scoped result (200, same row + event), never a 422", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const key = `c06-archived-plan-${crypto.randomUUID()}`;
    const unlinkedKey = `c06-archived-plan-unlinked-${crypto.randomUUID()}`;
    const unlinkedBody = observationBody(scope, unlinkedKey, { skillRefs: [SKILL_NONE] });
    delete (unlinkedBody as Record<string, unknown>).goalId;

    const first = await postObservation(app, token, observationBody(scope, key));
    expect(first.statusCode, first.body).toBe(200);
    const original = (first.json() as { observations: { id: string; recordedEventId: string }[] }).observations[0]!;
    const firstUnlinked = await postObservation(app, token, unlinkedBody);
    expect(firstUnlinked.statusCode, firstUnlinked.body).toBe(200);
    const originalUnlinked = firstUnlinked.json() as { observationId: string; taskId: string };

    // The plan lifecycle moves on between the request and its retry.
    await db.update(spedIepPlans).set({ lifecycleState: "archived" }).where(eq(spedIepPlans.id, scope.identity.planId!));

    // Verify-round-2 N1: this used to answer 422 "the observation was not
    // recorded" (it was). The retry is compared against the plan the row was
    // RECORDED under and returns the original result — nothing new written.
    const retry = await postObservation(app, token, observationBody(scope, key));
    expect(retry.statusCode, retry.body).toBe(200);
    const replayed = retry.json() as { linked: boolean; observations: { id: string; recordedEventId: string }[] };
    expect(replayed.linked).toBe(true);
    expect(replayed.observations.map((o) => o.id)).toEqual([original.id]);
    expect(replayed.observations[0]!.recordedEventId).toBe(original.recordedEventId);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);

    // The unlinked shape replays the same way: original observation + task ids.
    const unlinkedRetry = await postObservation(app, token, unlinkedBody);
    expect(unlinkedRetry.statusCode, unlinkedRetry.body).toBe(200);
    expect(unlinkedRetry.json()).toMatchObject({ linked: false, observationId: originalUnlinked.observationId, taskId: originalUnlinked.taskId });
    expect(await observationRows(db, scope.identity.tenantId, unlinkedKey)).toHaveLength(1);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${unlinkedKey}%`))).toHaveLength(1);

    // A DIFFERENT payload under the recorded key is still a conflict, not a
    // "no plan" refusal — and still writes nothing.
    const conflict = await postObservation(app, token, observationBody(scope, key, { value: { raw: 70 } }));
    expect(conflict.statusCode, conflict.body).toBe(409);
    expect(conflict.json().code).toBe("source_event_payload_mismatch");
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);

    // A genuinely NEW observation for a learner without an active plan is
    // still refused (the 422 case above is unchanged).
    const fresh = await postObservation(app, token, observationBody(scope, `c06-archived-plan-new-${crypto.randomUUID()}`));
    expect(fresh.statusCode, fresh.body).toBe(422);
    expect(fresh.json().code).toBe("no_active_plan");
  }, 30_000);

  it("an identical retry after the learner's plan was REPLACED by a new active plan is a replay of the original row, never a payload mismatch", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const key = `c06-replaced-plan-${crypto.randomUUID()}`;
    const multiKey = `c06-replaced-plan-multi-${crypto.randomUUID()}`;
    const multiBody = observationBody(scope, multiKey, { skillRefs: [SKILL_SHARED] });
    delete (multiBody as Record<string, unknown>).goalId;

    const first = await postObservation(app, token, observationBody(scope, key));
    expect(first.statusCode, first.body).toBe(200);
    const original = (first.json() as { observations: { id: string; recordedEventId: string }[] }).observations[0]!;
    const firstMulti = await postObservation(app, token, multiBody);
    expect(firstMulti.statusCode, firstMulti.body).toBe(200);
    const originalMultiIds = (firstMulti.json() as { observations: { id: string }[] }).observations.map((o) => o.id).sort();

    // The old plan is archived and a NEW plan becomes the learner's active one.
    await db.update(spedIepPlans).set({ lifecycleState: "archived" }).where(eq(spedIepPlans.id, scope.identity.planId!));
    const [newPlan] = await db
      .insert(spedIepPlans)
      .values({
        tenantId: scope.identity.tenantId,
        districtId: scope.identity.tenantId,
        schoolId: scope.identity.schoolId,
        learnerId: scope.identity.learnerId,
        lifecycleState: "active",
        createdBy: scope.identity.schoolAdmin.id,
        source: "human_entry",
      })
      .returning();
    expect(newPlan!.id).not.toBe(scope.identity.planId);

    // Verify-round-2 N1: the identical body used to be refused as 409
    // `source_event_payload_mismatch` because only the RESOLVED plan id
    // differed. The retry is bound to the plan the family was recorded under.
    const retry = await postObservation(app, token, observationBody(scope, key));
    expect(retry.statusCode, retry.body).toBe(200);
    const replayed = retry.json() as { observations: { id: string; recordedEventId: string; planId: string }[] };
    expect(replayed.observations.map((o) => o.id)).toEqual([original.id]);
    expect(replayed.observations[0]!.recordedEventId).toBe(original.recordedEventId);
    expect(replayed.observations[0]!.planId).toBe(scope.identity.planId);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);

    // Multi-goal family under the replaced plan: both original rows, no extra
    // rows against the new plan, still one event per row.
    const multiRetry = await postObservation(app, token, multiBody);
    expect(multiRetry.statusCode, multiRetry.body).toBe(200);
    expect((multiRetry.json() as { observations: { id: string }[] }).observations.map((o) => o.id).sort()).toEqual(originalMultiIds);
    await expectOneLogicalObservation(db, scope.identity.tenantId, multiKey, [scope.goalM1.goalId, scope.goalM2.goalId]);

    // A conflicting payload is still refused; an explicit plan id that is not
    // the recorded one is a different observation (409), nothing written.
    for (const conflicting of [observationBody(scope, key, { value: { raw: 70 } }), observationBody(scope, key, { planId: newPlan!.id })]) {
      const res = await postObservation(app, token, conflicting);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json().code).toBe("source_event_payload_mismatch");
    }
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [scope.goalA.goalId]);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
  }, 30_000);

  it("an identical retry after a human assigned the unlinked row to a goal of the learner's NEW plan (cross-plan assignment re-scopes plan_id) is a replay of the now-linked row, never a payload mismatch", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;
    const key = `c06-crossplan-assign-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { skillRefs: [SKILL_NONE] });
    delete (body as Record<string, unknown>).goalId;

    const first = await postObservation(app, token, body);
    expect(first.statusCode, first.body).toBe(200);
    const original = first.json() as { linked: boolean; observationId: string; taskId: string };
    expect(original.linked).toBe(false);
    const [recorded] = await observationRows(db, scope.identity.tenantId, key);
    expect(recorded!.planId).toBe(scope.identity.planId);
    // 0292: the plan the fingerprint was computed with is recorded beside it.
    expect(recorded!.inputFingerprintPlanId).toBe(scope.identity.planId);

    // P1 archived; P2 stood up through the real plan/version routes, activated, with goal B.
    await db.update(spedIepPlans).set({ lifecycleState: "archived" }).where(eq(spedIepPlans.id, scope.identity.planId!));
    const p2 = await createDraftPlanAndVersion(app, token, scope.identity.learnerId);
    await db.update(spedIepPlans).set({ activeVersionId: p2.versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, p2.planId));
    const goalB = await seedGoalWithActivePlan(db, { ...scope.identity, planId: p2.planId }, p2.versionId, SKILL_A);

    // The case manager resolves the unlinked evidence onto goal B of P2: the
    // row is re-scoped to P2 (plan_id, version_id) and its event is enqueued.
    const assigned = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${original.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${token}` },
      payload: { goalId: goalB.goalId },
    });
    expect(assigned.statusCode, assigned.body).toBe(200);
    const { rows, events } = await expectOneLogicalObservation(db, scope.identity.tenantId, key, [goalB.goalId]);
    expect(rows[0]!.id).toBe(original.observationId);
    expect(rows[0]!.planId).toBe(p2.planId);
    expect(rows[0]!.versionId).toBe(p2.versionId);
    expect(envelopeOf(events[0]!).payload).toMatchObject({ planId: p2.planId, assigned: true });
    // The fingerprint pin does NOT move with the assignment.
    expect(rows[0]!.inputFingerprintPlanId).toBe(scope.identity.planId);
    expect(rows[0]!.inputFingerprint).toBe(recorded!.inputFingerprint);

    // Verify-round-3 Y1: the identical body used to be refused as 409
    // `source_event_payload_mismatch` because the retry's fingerprint was
    // recomputed with the row's CURRENT plan_id (P2) while the stored one
    // was computed with P1. The retry is a replay of the now-linked row.
    const retry = await postObservation(app, token, body);
    expect(retry.statusCode, retry.body).toBe(200);
    const replayed = retry.json() as {
      linked: boolean;
      observations: { id: string; goalId: string; planId: string; recordedEventId: string }[];
    };
    expect(replayed.linked).toBe(true);
    expect(replayed.observations.map((o) => o.id)).toEqual([original.observationId]);
    expect(replayed.observations[0]!.goalId).toBe(goalB.goalId);
    expect(replayed.observations[0]!.planId).toBe(p2.planId);
    expect(replayed.observations[0]!.recordedEventId).toBe(rows[0]!.recordedEventId);
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [goalB.goalId]);
    expect(await db.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`))).toHaveLength(1);

    // A different payload under the key is still refused, and an explicit
    // planId naming P2 is a different observation (the pin is P1) — nothing
    // written either way.
    for (const conflicting of [{ ...body, value: { raw: 70 } }, { ...body, planId: p2.planId }]) {
      const res = await postObservation(app, token, conflicting);
      expect(res.statusCode, res.body).toBe(409);
      expect(res.json().code).toBe("source_event_payload_mismatch");
    }
    await expectOneLogicalObservation(db, scope.identity.tenantId, key, [goalB.goalId]);
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);

    // The same request body for a genuinely NEW key is a first write against
    // the ACTIVE plan (P2), unaffected by the pin of another family.
    const freshKey = `c06-crossplan-fresh-${crypto.randomUUID()}`;
    const fresh = await postObservation(app, token, { ...body, sourceEventId: freshKey });
    expect(fresh.statusCode, fresh.body).toBe(200);
    const [freshRow] = await observationRows(db, scope.identity.tenantId, freshKey);
    expect(freshRow!.planId).toBe(p2.planId);
    expect(freshRow!.inputFingerprintPlanId).toBe(p2.planId);
  }, 30_000);

  it("CONCURRENT first writes of DIFFERENT shapes under one key (explicit goal vs multi-goal, both on the route) commit exactly one logical observation: one 200, one 409, never three rows", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const token = scope.identity.caseManager.token;

    // Verify-round-1 finding V1: the explicit-goal write stores row key `k`,
    // the multi-goal write stores `k:M1` and `k:M2`, so the row-key unique
    // index never serializes them; before the advisory lock both committed
    // (3 of 8 attempts on this route). Repeat several times in both submit
    // orders so a scheduling fluke cannot mask a regression.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const key = `c06-race-${attempt}-${crypto.randomUUID()}`;
      const explicitA = observationBody(scope, key);
      const multi = observationBody(scope, key, { skillRefs: [SKILL_SHARED] });
      delete (multi as Record<string, unknown>).goalId;
      const requests = attempt % 2 === 0 ? [explicitA, multi] : [multi, explicitA];
      const [x, y] = await Promise.all(requests.map((b) => postObservation(app!, token, b)));
      const statuses = [x.statusCode, y.statusCode].sort();
      expect(statuses, `attempt ${attempt}: ${x.body} | ${y.body}`).toEqual([200, 409]);
      const refused = x.statusCode === 409 ? x : y;
      expect(refused.json().code).toBe("source_event_payload_mismatch");

      // Whichever shape won, the tables hold exactly that shape: one row per
      // goal of the winner, one event per row, never both shapes.
      const rows = await observationRows(db, scope.identity.tenantId, key);
      const goals = rows.map((r) => r.goalId).sort();
      const winnerIsExplicit = goals.length === 1;
      expect(goals).toEqual(winnerIsExplicit ? [scope.goalA.goalId] : [scope.goalM1.goalId, scope.goalM2.goalId].sort());
      await expectOneLogicalObservation(db, scope.identity.tenantId, key, winnerIsExplicit ? [scope.goalA.goalId] : [scope.goalM1.goalId, scope.goalM2.goalId]);
    }
  }, 60_000);

  it("a legitimate replay of a RETIRED legacy row (excluded / superseded, no event) returns the row but does not announce it — same policy as the reconciliation's needsDecision", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const legacyRow = (key: string) => ({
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
      source: "human_entry" as const,
    });

    const excludedKey = `c06-retired-excluded-${crypto.randomUUID()}`;
    const [excluded] = await db
      .insert(spedGoalObservations)
      .values({
        ...legacyRow(excludedKey),
        excludedAt: new Date("2026-09-12T09:00:00.000Z"),
        excludedBy: scope.identity.caseManager.id,
        excludedReason: "Probe administered under the wrong conditions.",
      })
      .returning();
    const supersededKey = `c06-retired-superseded-${crypto.randomUUID()}`;
    const [superseded] = await db
      .insert(spedGoalObservations)
      .values({ ...legacyRow(supersededKey), supersededById: crypto.randomUUID() })
      .returning();

    for (const [key, row, reason] of [
      [excludedKey, excluded!, "excluded_without_event"],
      [supersededKey, superseded!, "superseded_without_event"],
    ] as const) {
      const replay = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
      expect(replay.statusCode, replay.body).toBe(200);
      const body = replay.json() as { observations: { id: string; recordedEventId: string | null; inputFingerprint: string | null }[] };
      // The original scoped result: the retired row itself ...
      expect(body.observations.map((o) => o.id)).toEqual([row.id]);
      // ... verified and stamped, but NOT announced as freshly recorded.
      expect(body.observations[0]!.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(body.observations[0]!.recordedEventId).toBeNull();
      expect(await recordedEvents(db, key)).toHaveLength(0);

      // A conflicting payload under the retired key is still refused.
      const conflicting = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key, { value: { raw: 70 } }));
      expect(conflicting.statusCode, conflicting.body).toBe(409);
      expect(await recordedEvents(db, key)).toHaveLength(0);

      // The reconciliation sees the same row the same way: a human decision,
      // never a candidate the script would announce.
      const plan = await planObservationEventReconciliation(db, { tenantId: scope.identity.tenantId });
      expect(plan.candidates.find((c) => c.observationId === row.id)).toBeUndefined();
      expect(plan.needsDecision.find((c) => c.observationId === row.id)?.reason).toBe(reason);
    }
  }, 30_000);
});
