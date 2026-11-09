process.env.NODE_ENV = "test";

/**
 * C06 verification probes, round 5 — fault injection on the FOUR
 * transactions the slice claims are atomic but that no earlier suite ever
 * faulted: the human assign-goal link + event, the correction row +
 * supersession + `corrected` event, the replay repair of a legacy gap
 * (fingerprint stamp + pointer + event), and the reconciliation apply loop.
 * Real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset), the
 * same `buildApp()` this service boots, real tokens, mounted routes.
 *
 * Fault injection is at the database (a BEFORE INSERT trigger on
 * `sped_outbox`) keyed on a marker table of this file's own
 * (`c06v5_fault_injection`, distinct trigger/function names) so it never
 * clobbers the atomic suite's triggers when the files run in parallel. A
 * marker matches an envelope by `payload.sourceEventId` prefix, or by
 * `payload.correctionOfId` / `payload.observationId` equality (the
 * `corrected` envelope carries no sourceEventId).
 *
 *   X1  assign-goal: an outbox failure rolls the link back (row stays
 *       unlinked, no pointer, no event, task intact); the retry links and
 *       enqueues exactly one event; a second assignment is 409.
 *   X2  correction: an outbox failure leaves no correction row, the original
 *       not superseded and its own event untouched; the retry creates one
 *       correction bound to one `corrected` envelope.
 *   X3  replay repair: an outbox failure rolls the fingerprint stamp AND the
 *       pointer back with it (nothing half-stamped); the retry repairs once;
 *       a third replay adds nothing.
 *   X4  reconciliation apply: a failure on the SECOND candidate must not
 *       leave the FIRST candidate's committed repair without an audit row —
 *       every committed repair is audited, or nothing is committed. (Red by
 *       design against the current module: the audit row is written only
 *       after the whole loop, so a mid-run failure leaves an unaudited,
 *       untraceable `bind_existing_event` repair that a re-run can never
 *       audit because the guard now skips it.)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, desc, eq, like, sql } from "drizzle-orm";
import {
  auditEvents,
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
import {
  applyObservationEventReconciliation,
  planObservationEventReconciliation,
} from "../../lib/observation-event-reconciliation.js";
import { createDraftVersion, seedIdentity, type SeededIdentity } from "./helpers.js";

type App = Awaited<ReturnType<typeof buildApp>>;

let db: Database | null = null;
let app: App | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

const FAULT_DDL = `
CREATE TABLE IF NOT EXISTS c06v5_fault_injection (
  match_value text PRIMARY KEY
);
CREATE OR REPLACE FUNCTION c06v5_fault_outbox_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06v5_fault_injection f
             WHERE coalesce(NEW.envelope->'payload'->>'sourceEventId', '') LIKE f.match_value || '%'
                OR coalesce(NEW.envelope->'payload'->>'correctionOfId', '') = f.match_value
                OR coalesce(NEW.envelope->'payload'->>'observationId', '') = f.match_value) THEN
    RAISE EXCEPTION 'c06v5 injected fault: during_outbox';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS c06v5_fault_outbox_before_trg ON sped_outbox;
CREATE TRIGGER c06v5_fault_outbox_before_trg BEFORE INSERT ON sped_outbox FOR EACH ROW EXECUTE FUNCTION c06v5_fault_outbox_before();
`;

const FAULT_TEARDOWN = `
DROP TRIGGER IF EXISTS c06v5_fault_outbox_before_trg ON sped_outbox;
DROP FUNCTION IF EXISTS c06v5_fault_outbox_before();
DROP TABLE IF EXISTS c06v5_fault_injection;
`;

async function armFault(d: Database, matchValue: string): Promise<void> {
  await d.execute(sql`INSERT INTO c06v5_fault_injection (match_value) VALUES (${matchValue}) ON CONFLICT DO NOTHING`);
}
async function clearFault(d: Database, matchValue: string): Promise<void> {
  await d.execute(sql`DELETE FROM c06v5_fault_injection WHERE match_value = ${matchValue}`);
}

beforeAll(async () => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) return;
  db = createDb(url);
  await db.execute(sql.raw(FAULT_DDL));
  app = await buildApp(db);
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
}

const SKILL_A = { skillGraphId: "sg-c06v5", skillId: "reading-fluency" };
const SKILL_NONE = { skillGraphId: "sg-c06v5", skillId: "matches-no-goal" };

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
  return { identity, versionId, goalA };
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

function postObservation(a: App, token: string, body: Record<string, unknown>) {
  return a.inject({ method: "POST", url: "/api/iep/observations", headers: { authorization: `Bearer ${token}` }, payload: body });
}

/** A pre-C06 goal-linked row: no pointer, no fingerprint, no pin, no outbox row. */
async function insertLegacyGapRow(d: Database, scope: Scope, key: string, observedAt: string) {
  const [row] = await d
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
      observedAt: new Date(observedAt),
      sourceEventId: key,
      createdBy: scope.identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  return row!;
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

async function correctedEventsFor(d: Database, originalId: string) {
  return d
    .select()
    .from(spedOutbox)
    .where(
      and(eq(spedOutbox.eventType, EVENTS.IEP_GOAL_OBSERVATION_CORRECTED), eq(sql`${spedOutbox.envelope}->'payload'->>'correctionOfId'`, originalId)),
    );
}

function envelopeOf(row: typeof spedOutbox.$inferSelect) {
  return row.envelope as { id: string; payload: Record<string, unknown> };
}

async function reconciliationAudits(d: Database, tenantId: string) {
  return d
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.tenantId, tenantId), eq(auditEvents.eventType, "IEP_OBSERVATION_EVENT_RECONCILED")))
    .orderBy(desc(auditEvents.seq));
}

function auditedObservationIds(rows: (typeof auditEvents.$inferSelect)[]): string[] {
  return rows.flatMap((r) => {
    const d = (r.details ?? {}) as { enqueuedObservationIds?: string[]; boundObservationIds?: string[] };
    return [...(d.enqueuedObservationIds ?? []), ...(d.boundObservationIds ?? [])];
  });
}

/* --------------------------------- tests --------------------------------- */

describe("C06 probes (verify round 5) — fault injection on the assign-goal, correction, replay-repair and reconciliation transactions", () => {
  it("X1: an outbox failure inside assign-goal rolls the link back (unlinked, no pointer, no event, task intact); the retry links + enqueues exactly once", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06v5-assign-${crypto.randomUUID()}`;
    const body = observationBody(scope, key, { skillRefs: [SKILL_NONE] });
    delete (body as Record<string, unknown>).goalId;

    const first = await postObservation(app, scope.identity.caseManager.token, body);
    expect(first.statusCode, first.body).toBe(200);
    const unlinked = first.json() as { linked: boolean; observationId: string; taskId: string };
    expect(unlinked.linked).toBe(false);

    await armFault(db, key);
    const failed = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${unlinked.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { goalId: scope.goalA.goalId },
    });
    expect(failed.statusCode, failed.body).toBe(500);
    // G-016: the 500 is masked (no statement text, no params); the fault is
    // the armed outbox trigger, proven by the rollback assertions below.
    expect(failed.json()).toMatchObject({ error: "internal_error" });
    expect(failed.body).not.toContain("sped_outbox");

    // The whole assignment rolled back: still the literal unlinked row.
    const [afterFault] = await observationRows(db, scope.identity.tenantId, key);
    expect(afterFault!.id).toBe(unlinked.observationId);
    expect(afterFault!.goalId).toBeNull();
    expect(afterFault!.measurementPlanId).toBeNull();
    expect(afterFault!.recordedEventId).toBeNull();
    expect(afterFault!.planId).toBe(scope.identity.planId);
    expect(afterFault!.updatedBy).toBeNull();
    expect(await recordedEvents(db, key)).toHaveLength(0);
    expect(await db.select().from(spedTasks).where(eq(spedTasks.id, unlinked.taskId))).toHaveLength(1);
    // The original request is still a replay of the UNLINKED result.
    const replayUnlinked = await postObservation(app, scope.identity.caseManager.token, body);
    expect(replayUnlinked.statusCode, replayUnlinked.body).toBe(200);
    expect(replayUnlinked.json()).toMatchObject({ linked: false, observationId: unlinked.observationId, taskId: unlinked.taskId });

    await clearFault(db, key);
    const retried = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${unlinked.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { goalId: scope.goalA.goalId },
    });
    expect(retried.statusCode, retried.body).toBe(200);
    const [linked] = await observationRows(db, scope.identity.tenantId, key);
    expect(linked!.goalId).toBe(scope.goalA.goalId);
    expect(linked!.recordedEventId).toBeTruthy();
    const events = await recordedEvents(db, key);
    expect(events).toHaveLength(1);
    expect(envelopeOf(events[0]!).id).toBe(linked!.recordedEventId);
    expect(envelopeOf(events[0]!).payload).toMatchObject({ observationId: unlinked.observationId, goalId: scope.goalA.goalId, assigned: true });

    const again = await app.inject({
      method: "PATCH",
      url: `/api/iep/observations/${unlinked.observationId}/assign-goal`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { goalId: scope.goalA.goalId },
    });
    expect(again.statusCode).toBe(409);
    expect(again.json().code).toBe("already_linked");
    expect(await recordedEvents(db, key)).toHaveLength(1);
    // And the original request now replays the LINKED row with its event id.
    const replayLinked = await postObservation(app, scope.identity.caseManager.token, body);
    expect(replayLinked.statusCode, replayLinked.body).toBe(200);
    const replayed = replayLinked.json() as { linked: boolean; observations: { id: string; goalId: string; recordedEventId: string }[] };
    expect(replayed.linked).toBe(true);
    expect(replayed.observations).toHaveLength(1);
    expect(replayed.observations[0]).toMatchObject({ id: unlinked.observationId, goalId: scope.goalA.goalId, recordedEventId: linked!.recordedEventId });
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);
  }, 30_000);

  it("X2: an outbox failure inside the correction leaves no correction row and the original un-superseded; the retry creates one correction bound to one `corrected` envelope", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06v5-correct-${crypto.randomUUID()}`;
    const first = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(first.statusCode, first.body).toBe(200);
    const original = (first.json() as { observations: { id: string; recordedEventId: string }[] }).observations[0]!;

    await armFault(db, original.id); // matches the `corrected` envelope's correctionOfId
    const failed = await app.inject({
      method: "POST",
      url: `/api/iep/observations/${original.id}/correct`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { reason: "Transcription error: 62 was 65.", value: { raw: 65 } },
    });
    expect(failed.statusCode, failed.body).toBe(500);
    // G-016: the 500 is masked (no statement text, no params); the fault is
    // the armed outbox trigger, proven by the rollback assertions below.
    expect(failed.json()).toMatchObject({ error: "internal_error" });
    expect(failed.body).not.toContain("sped_outbox");

    // Nothing of the correction survived: no row, no supersession, no event;
    // the original's own recorded event is untouched.
    expect(await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.correctionOfId, original.id))).toHaveLength(0);
    const [orig] = await observationRows(db, scope.identity.tenantId, key);
    expect(orig!.id).toBe(original.id);
    expect(orig!.supersededById).toBeNull();
    expect(orig!.recordedEventId).toBe(original.recordedEventId);
    expect(orig!.valueRaw).toBe(62);
    expect(await correctedEventsFor(db, original.id)).toHaveLength(0);
    expect(await recordedEvents(db, key)).toHaveLength(1);
    // Still one row for the key overall (the correction row key would have been `${key}:correction:<uuid>`).
    expect(await observationRows(db, scope.identity.tenantId, key)).toHaveLength(1);

    await clearFault(db, original.id);
    const retried = await app.inject({
      method: "POST",
      url: `/api/iep/observations/${original.id}/correct`,
      headers: { authorization: `Bearer ${scope.identity.caseManager.token}` },
      payload: { reason: "Transcription error: 62 was 65.", value: { raw: 65 } },
    });
    expect(retried.statusCode, retried.body).toBe(201);
    const correction = retried.json() as { id: string; recordedEventId: string; correctionOfId: string };
    expect(correction.correctionOfId).toBe(original.id);
    const corrections = await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.correctionOfId, original.id));
    expect(corrections).toHaveLength(1);
    expect(corrections[0]!.recordedEventId).toBe(correction.recordedEventId);
    const [superseded] = await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.id, original.id));
    expect(superseded!.supersededById).toBe(correction.id);
    const corrected = await correctedEventsFor(db, original.id);
    expect(corrected).toHaveLength(1);
    expect(envelopeOf(corrected[0]!).id).toBe(correction.recordedEventId);
    expect(envelopeOf(corrected[0]!).payload).toMatchObject({ observationId: correction.id, correctionOfId: original.id, goalId: scope.goalA.goalId });
    expect(await recordedEvents(db, key)).toHaveLength(1);
    const plan = await planObservationEventReconciliation(db, { tenantId: scope.identity.tenantId });
    expect(plan.candidates).toHaveLength(0);
    expect(plan.needsDecision).toHaveLength(0);
  }, 30_000);

  it("X3: an outbox failure inside the replay repair of a legacy gap rolls the fingerprint stamp and the pointer back together; the retry repairs exactly once", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const key = `c06v5-repair-${crypto.randomUUID()}`;
    const legacy = await insertLegacyGapRow(db, scope, key, "2026-09-10T14:00:00.000Z");
    expect(legacy.recordedEventId).toBeNull();
    expect(legacy.inputFingerprint).toBeNull();
    expect(legacy.inputFingerprintPlanId).toBeNull();

    await armFault(db, key);
    const failed = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(failed.statusCode, failed.body).toBe(500);
    // G-016: the 500 is masked (no statement text, no params); the fault is
    // the armed outbox trigger, proven by the rollback assertions below.
    expect(failed.json()).toMatchObject({ error: "internal_error" });
    expect(failed.body).not.toContain("sped_outbox");

    // All or nothing: the verified-replay stamp did NOT survive the failed
    // repair, and the guarded pointer update rolled back with the enqueue.
    const [afterFault] = await observationRows(db, scope.identity.tenantId, key);
    expect(afterFault!.id).toBe(legacy.id);
    expect(afterFault!.recordedEventId).toBeNull();
    expect(afterFault!.inputFingerprint).toBeNull();
    expect(afterFault!.inputFingerprintPlanId).toBeNull();
    expect(afterFault!.valueRaw).toBe(62);
    expect(await recordedEvents(db, key)).toHaveLength(0);
    const plan = await planObservationEventReconciliation(db, { tenantId: scope.identity.tenantId });
    expect(plan.candidates.map((c) => c.observationId)).toEqual([legacy.id]);
    expect(plan.candidates[0]!.action).toBe("enqueue_missing_event");

    await clearFault(db, key);
    const retried = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(retried.statusCode, retried.body).toBe(200);
    const replayed = (retried.json() as { observations: { id: string; recordedEventId: string; inputFingerprint: string; inputFingerprintPlanId: string }[] }).observations[0]!;
    expect(replayed.id).toBe(legacy.id);
    expect(replayed.recordedEventId).toBeTruthy();
    expect(replayed.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(replayed.inputFingerprintPlanId).toBe(scope.identity.planId);
    const events = await recordedEvents(db, key);
    expect(events).toHaveLength(1);
    expect(envelopeOf(events[0]!).id).toBe(replayed.recordedEventId);
    expect(envelopeOf(events[0]!).payload).toMatchObject({ observationId: legacy.id, goalId: scope.goalA.goalId, replayRepair: true });
    expect(envelopeOf(events[0]!).payload).not.toHaveProperty("value");

    const third = await postObservation(app, scope.identity.caseManager.token, observationBody(scope, key));
    expect(third.statusCode, third.body).toBe(200);
    expect(await recordedEvents(db, key)).toHaveLength(1);
    expect((await planObservationEventReconciliation(db, { tenantId: scope.identity.tenantId })).candidates).toHaveLength(0);
  }, 30_000);

  it("X4: a reconciliation apply that fails on its second candidate must not leave the first candidate's committed repair unaudited (every committed repair audited, or nothing committed)", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const tenantId = scope.identity.tenantId;
    const k1 = `c06v5-recon-a-${crypto.randomUUID()}`; // older: bind_existing_event (its event exists, pointer missing)
    const k2 = `c06v5-recon-b-${crypto.randomUUID()}`; // newer: enqueue_missing_event (faulted)
    const row1 = await insertLegacyGapRow(db, scope, k1, "2026-09-01T12:00:00.000Z");
    const row2 = await insertLegacyGapRow(db, scope, k2, "2026-09-02T12:00:00.000Z");
    const existingEnvelopeId = crypto.randomUUID();
    await db.insert(spedOutbox).values({
      tenantId,
      eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
      envelope: {
        envelopeVersion: 1,
        id: existingEnvelopeId,
        type: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
        source: "iep-svc",
        occurredAt: "2026-09-01T12:00:01.000Z",
        payload: { observationId: row1.id, goalId: scope.goalA.goalId, planId: scope.identity.planId, sourceEventId: k1 },
        tenantId,
        learnerId: scope.identity.learnerId,
      },
    });

    const runId = `c06v5-run-${crypto.randomUUID()}`;
    const plan = await planObservationEventReconciliation(db, { tenantId, runId });
    expect(plan.candidates.map((c) => [c.observationId, c.action])).toEqual([
      [row1.id, "bind_existing_event"],
      [row2.id, "enqueue_missing_event"],
    ]);
    expect(await reconciliationAudits(db, tenantId)).toHaveLength(0);

    await armFault(db, k2);
    await expect(applyObservationEventReconciliation(db, plan)).rejects.toThrow(/insert into "sped_outbox"/);

    const [after1] = await observationRows(db, tenantId, k1);
    const [after2] = await observationRows(db, tenantId, k2);
    // The faulted candidate is untouched (its own transaction rolled back).
    expect(after2!.recordedEventId).toBeNull();
    expect(await recordedEvents(db, k2)).toHaveLength(0);
    const auditsAfterFailure = await reconciliationAudits(db, tenantId);
    const auditedAfterFailure = auditedObservationIds(auditsAfterFailure);
    if (after1!.recordedEventId !== null) {
      // A repair that COMMITTED must be on the audit trail — this is the
      // module's own contract ("one hash-chained audit_events row per
      // tenant touched listing the observation ids").
      expect.soft(after1!.recordedEventId).toBe(existingEnvelopeId);
      expect.soft(auditedAfterFailure, `row ${row1.id} was repaired (pointer -> ${after1!.recordedEventId}) but no IEP_OBSERVATION_EVENT_RECONCILED audit row names it`).toContain(row1.id);
      // ... and the run must be traceable somewhere: a bind_existing_event
      // repair writes no envelope, so the audit row is the ONLY trace.
      const envelopesWithRun = await db
        .select({ id: spedOutbox.id })
        .from(spedOutbox)
        .where(and(eq(spedOutbox.tenantId, tenantId), eq(sql`${spedOutbox.envelope}->'payload'->'reconciliation'->>'runId'`, runId)));
      expect.soft(auditsAfterFailure.length + envelopesWithRun.length, `nothing (no audit row, no envelope) records run ${runId} although it repaired ${row1.id}`).toBeGreaterThan(0);
    }

    // A re-run after the fault is cleared can only ever audit what is STILL
    // a candidate: the guard skips the already-repaired row.
    await clearFault(db, k2);
    const plan2 = await planObservationEventReconciliation(db, { tenantId, runId: `${runId}-rerun` });
    const applied2 = await applyObservationEventReconciliation(db, plan2);
    expect(applied2.auditError).toBeNull();
    const [final1] = await observationRows(db, tenantId, k1);
    const [final2] = await observationRows(db, tenantId, k2);
    expect(final1!.recordedEventId).toBe(existingEnvelopeId);
    expect(final2!.recordedEventId).toBeTruthy();
    expect(await recordedEvents(db, k2)).toHaveLength(1);
    expect((await planObservationEventReconciliation(db, { tenantId })).candidates).toHaveLength(0);
    const auditedFinal = auditedObservationIds(await reconciliationAudits(db, tenantId));
    expect(auditedFinal).toContain(row2.id);
    expect.soft(auditedFinal, `after both runs, the committed repair of ${row1.id} is on no audit row at all`).toContain(row1.id);
  }, 30_000);
});
