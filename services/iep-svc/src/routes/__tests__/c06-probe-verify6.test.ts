process.env.NODE_ENV = "test";

/**
 * C06 verification probes, round 6 — refutation attempts against the
 * round-6 claim "every committed reconciliation repair is audited in the
 * repair's own transaction, and a partial run is fully correlatable".
 * Real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset), the
 * same `buildApp()` this service boots, real tokens, the mounted human
 * route where a live path is involved.
 *
 *   U1  two CONCURRENT apply runs of the same plan (two operators, two run
 *       ids): every candidate is repaired exactly once and audited exactly
 *       once, under the run that committed it; the loser reports it as
 *       `alreadyRepaired` with no audit row; no duplicate event.
 *   U2  an apply run racing the LIVE replay repair of the same gap row
 *       (identical human retry on the mounted route): exactly one event,
 *       the pointer names it, and an audit row exists iff the reconciliation
 *       won (the live repair is not a reconciliation repair).
 *   U3  three candidates, the MIDDLE one faulted: the first is committed and
 *       audited, the second untouched, the third NOT attempted and reported
 *       as such; the re-run repairs and audits exactly the two open ones.
 *
 * Fault injection: a BEFORE INSERT trigger on `sped_outbox` keyed on this
 * file's own marker table (`c06v6_fault_injection`, distinct names).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, asc, eq, like, sql } from "drizzle-orm";
import {
  auditEvents,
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
import {
  applyObservationEventReconciliation,
  planObservationEventReconciliation,
  ReconciliationApplyError,
  reconcileObservationEvents,
} from "../../lib/observation-event-reconciliation.js";
import { createDraftVersion, seedIdentity, type SeededIdentity } from "./helpers.js";

type App = Awaited<ReturnType<typeof buildApp>>;

let db: Database | null = null;
let app: App | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

const FAULT_DDL = `
CREATE TABLE IF NOT EXISTS c06v6_fault_injection (
  match_value text PRIMARY KEY
);
CREATE OR REPLACE FUNCTION c06v6_fault_outbox_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06v6_fault_injection f
             WHERE coalesce(NEW.envelope->'payload'->>'observationId', '') = f.match_value) THEN
    RAISE EXCEPTION 'c06v6 injected fault: during_outbox';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS c06v6_fault_outbox_before_trg ON sped_outbox;
CREATE TRIGGER c06v6_fault_outbox_before_trg BEFORE INSERT ON sped_outbox FOR EACH ROW EXECUTE FUNCTION c06v6_fault_outbox_before();
`;
const FAULT_TEARDOWN = `
DROP TRIGGER IF EXISTS c06v6_fault_outbox_before_trg ON sped_outbox;
DROP FUNCTION IF EXISTS c06v6_fault_outbox_before();
DROP TABLE IF EXISTS c06v6_fault_injection;
`;
async function armFault(d: Database, matchValue: string): Promise<void> {
  await d.execute(sql`INSERT INTO c06v6_fault_injection (match_value) VALUES (${matchValue}) ON CONFLICT DO NOTHING`);
}
async function clearFault(d: Database, matchValue: string): Promise<void> {
  await d.execute(sql`DELETE FROM c06v6_fault_injection WHERE match_value = ${matchValue}`);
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

const SKILL_A = { skillGraphId: "sg-c06v6", skillId: "reading-fluency" };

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

function observationBody(scope: Scope, sourceEventId: string, observedAt = "2026-09-10T14:00:00.000Z") {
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
    observedAt,
    sourceEventId,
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

/** An outbox `recorded` envelope that already announces the row (so the row is a `bind_existing_event` candidate). */
async function insertAnnouncingEnvelope(d: Database, scope: Scope, observationId: string, key: string): Promise<string> {
  const envelopeId = crypto.randomUUID();
  await d.insert(spedOutbox).values({
    tenantId: scope.identity.tenantId,
    eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
    envelope: {
      envelopeVersion: 1,
      id: envelopeId,
      type: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
      source: "iep-svc",
      occurredAt: "2026-09-01T12:00:01.000Z",
      payload: { observationId, goalId: scope.goalA.goalId, planId: scope.identity.planId, sourceEventId: key },
      tenantId: scope.identity.tenantId,
      learnerId: scope.identity.learnerId,
    },
  });
  return envelopeId;
}

/* ------------------------------ table reads ------------------------------ */

async function obs(d: Database, id: string) {
  const [row] = await d.select().from(spedGoalObservations).where(eq(spedGoalObservations.id, id));
  return row!;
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

interface ReconciliationAuditDetails {
  runId: string;
  correlationId: string;
  action: "enqueue_missing_event" | "bind_existing_event";
  observationId: string;
  eventId: string;
}
async function reconciliationAudits(d: Database, tenantId: string) {
  const rows = await d
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.tenantId, tenantId), eq(auditEvents.eventType, "IEP_OBSERVATION_EVENT_RECONCILED")))
    .orderBy(asc(auditEvents.seq));
  return rows.map((r) => ({ row: r, d: (r.details ?? {}) as ReconciliationAuditDetails }));
}

/* --------------------------------- tests --------------------------------- */

describe("C06 probes (verify round 6) — concurrent apply runs, apply vs live replay repair, middle-candidate fault", () => {
  it("U1: two concurrent apply runs of the same plan repair and audit every candidate exactly once, each under the run that committed it", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const tenantId = scope.identity.tenantId;
    const keys = [1, 2, 3].map((n) => `c06v6-u1-${n}-${crypto.randomUUID()}`);
    const rows = [];
    for (let i = 0; i < keys.length; i++) rows.push(await insertLegacyGapRow(db, scope, keys[i]!, `2026-09-0${i + 1}T12:00:00.000Z`));
    const bindEnvelope = await insertAnnouncingEnvelope(db, scope, rows[0]!.id, keys[0]!);

    const runA = `c06v6-u1-A-${crypto.randomUUID()}`;
    const runB = `c06v6-u1-B-${crypto.randomUUID()}`;
    const planA = await planObservationEventReconciliation(db, { tenantId, runId: runA });
    const planB = await planObservationEventReconciliation(db, { tenantId, runId: runB });
    expect(planA.candidates.map((c) => [c.observationId, c.action])).toEqual([
      [rows[0]!.id, "bind_existing_event"],
      [rows[1]!.id, "enqueue_missing_event"],
      [rows[2]!.id, "enqueue_missing_event"],
    ]);
    expect(planB.candidates.map((c) => c.observationId)).toEqual(planA.candidates.map((c) => c.observationId));

    const [resA, resB] = await Promise.all([applyObservationEventReconciliation(db, planA), applyObservationEventReconciliation(db, planB)]);
    const repairedA = [...resA.bound, ...resA.enqueued].map((r) => r.observationId);
    const repairedB = [...resB.bound, ...resB.enqueued].map((r) => r.observationId);
    // Every candidate repaired by exactly one run; the other run saw it as already repaired.
    expect([...repairedA, ...repairedB].sort()).toEqual(rows.map((r) => r.id).sort());
    expect([...resA.alreadyRepaired, ...resB.alreadyRepaired].sort()).toEqual(rows.map((r) => r.id).sort());
    expect(repairedA.filter((id) => repairedB.includes(id))).toEqual([]);
    expect(resA.auditRowIds).toHaveLength(repairedA.length);
    expect(resB.auditRowIds).toHaveLength(repairedB.length);

    // Exactly one audit row per candidate, under the run that committed it; no row for the loser.
    const audits = await reconciliationAudits(db, tenantId);
    expect(audits).toHaveLength(3);
    for (const r of rows) {
      const mine = audits.filter((a) => a.d.observationId === r.id);
      expect(mine).toHaveLength(1);
      const expectedRun = repairedA.includes(r.id) ? runA : runB;
      expect(mine[0]!.d.runId).toBe(expectedRun);
      expect(mine[0]!.row.resourceId).toBe(r.id);
      expect(mine[0]!.d.eventId).toBe((await obs(db, r.id)).recordedEventId);
    }
    // One event per enqueue candidate, none for the bound one; pointers name them.
    expect((await obs(db, rows[0]!.id)).recordedEventId).toBe(bindEnvelope);
    expect(await recordedEvents(db, keys[0]!)).toHaveLength(1); // the pre-existing announcing envelope only
    for (const i of [1, 2]) {
      const events = await recordedEvents(db, keys[i]!);
      expect(events).toHaveLength(1);
      expect(envelopeOf(events[0]!).id).toBe((await obs(db, rows[i]!.id)).recordedEventId);
      const auditRun = audits.find((a) => a.d.observationId === rows[i]!.id)!.d.runId;
      expect((envelopeOf(events[0]!).payload as { reconciliation: { runId: string } }).reconciliation.runId).toBe(auditRun);
      expect(envelopeOf(events[0]!).payload).not.toHaveProperty("value");
    }
    expect((await planObservationEventReconciliation(db, { tenantId })).candidates).toHaveLength(0);
  }, 30_000);

  it("U2: an apply run racing the LIVE replay repair of the same gap row leaves one event, one pointer, and an audit row iff the reconciliation won", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const tenantId = scope.identity.tenantId;
    let reconciliationWins = 0;
    let liveWins = 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      const key = `c06v6-u2-${attempt}-${crypto.randomUUID()}`;
      const legacy = await insertLegacyGapRow(db, scope, key, "2026-09-10T14:00:00.000Z");
      const runId = `c06v6-u2-run-${attempt}-${crypto.randomUUID()}`;
      const plan = await planObservationEventReconciliation(db, { tenantId, runId });
      expect(plan.candidates.map((c) => c.observationId)).toEqual([legacy.id]);

      const [applied, live] = await Promise.all([
        applyObservationEventReconciliation(db, plan),
        postObservation(app, scope.identity.caseManager.token, observationBody(scope, key)),
      ]);
      expect(live.statusCode, live.body).toBe(200);
      const replayed = (live.json() as { observations: { id: string; recordedEventId: string | null }[] }).observations[0]!;
      expect(replayed.id).toBe(legacy.id);

      const row = await obs(db, legacy.id);
      const events = await recordedEvents(db, key);
      expect(events).toHaveLength(1);
      expect(row.recordedEventId).toBe(envelopeOf(events[0]!).id);
      expect(replayed.recordedEventId).toBe(row.recordedEventId);
      expect(row.valueRaw).toBe(62);
      const payload = envelopeOf(events[0]!).payload as { reconciliation?: { runId: string }; replayRepair?: boolean };
      const audits = (await reconciliationAudits(db, tenantId)).filter((a) => a.d.observationId === legacy.id);
      if (payload.reconciliation) {
        reconciliationWins++;
        expect(payload.reconciliation.runId).toBe(runId);
        expect(applied.enqueued.map((e) => e.observationId)).toEqual([legacy.id]);
        expect(audits).toHaveLength(1);
        expect(audits[0]!.d).toMatchObject({ runId, action: "enqueue_missing_event", eventId: row.recordedEventId });
      } else {
        liveWins++;
        expect(payload.replayRepair).toBe(true);
        expect(applied.alreadyRepaired).toEqual([legacy.id]);
        expect(applied.enqueued).toEqual([]);
        expect(applied.auditRowIds).toEqual([]);
        expect(audits).toHaveLength(0);
      }
      expect((await planObservationEventReconciliation(db, { tenantId })).candidates).toHaveLength(0);
    }
    // Informational: which side won is timing-dependent; the invariants above hold either way.
    expect(reconciliationWins + liveWins).toBe(4);
  }, 60_000);

  it("U3: three candidates with the MIDDLE one faulted: first committed + audited, second untouched, third not attempted and reported; the re-run repairs and audits exactly the two open ones", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const scope = await seedScope(db, app);
    const tenantId = scope.identity.tenantId;
    const keys = [1, 2, 3].map((n) => `c06v6-u3-${n}-${crypto.randomUUID()}`);
    const rows = [];
    for (let i = 0; i < keys.length; i++) rows.push(await insertLegacyGapRow(db, scope, keys[i]!, `2026-09-0${i + 1}T12:00:00.000Z`));
    const bindEnvelope = await insertAnnouncingEnvelope(db, scope, rows[0]!.id, keys[0]!);
    const runId = `c06v6-u3-${crypto.randomUUID()}`;
    const plan = await planObservationEventReconciliation(db, { tenantId, runId });
    expect(plan.candidates.map((c) => c.observationId)).toEqual(rows.map((r) => r.id));

    await armFault(db, rows[1]!.id);
    let thrown: unknown;
    try {
      await applyObservationEventReconciliation(db, plan);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(ReconciliationApplyError);
    const err = thrown as ReconciliationApplyError;
    expect(err.runId).toBe(runId);
    expect(err.partial.bound).toEqual([{ observationId: rows[0]!.id, eventId: bindEnvelope }]);
    expect(err.partial.enqueued).toEqual([]);
    expect(err.partial.auditRowIds).toHaveLength(1);
    expect(err.failed).toMatchObject({ observationId: rows[1]!.id, action: "enqueue_missing_event", tenantId });
    expect(err.notAttempted).toEqual([rows[2]!.id]);
    expect(err.message).toContain("after 1 committed and audited repair(s), 1 not attempted");

    expect((await obs(db, rows[0]!.id)).recordedEventId).toBe(bindEnvelope);
    expect((await obs(db, rows[1]!.id)).recordedEventId).toBeNull();
    expect((await obs(db, rows[2]!.id)).recordedEventId).toBeNull();
    expect(await recordedEvents(db, keys[1]!)).toHaveLength(0);
    expect(await recordedEvents(db, keys[2]!)).toHaveLength(0);
    const auditsAfter = await reconciliationAudits(db, tenantId);
    expect(auditsAfter.map((a) => [a.d.observationId, a.d.runId, a.d.action])).toEqual([[rows[0]!.id, runId, "bind_existing_event"]]);
    expect(auditsAfter[0]!.row.id).toBe(err.partial.auditRowIds[0]);
    expect((await planObservationEventReconciliation(db, { tenantId })).candidates.map((c) => c.observationId)).toEqual([rows[1]!.id, rows[2]!.id]);

    await clearFault(db, rows[1]!.id);
    const rerunId = `${runId}-rerun`;
    const rerun = await reconcileObservationEvents(db, { dryRun: false, tenantId, runId: rerunId });
    expect(rerun.applied!.bound).toEqual([]);
    expect(rerun.applied!.enqueued.map((e) => e.observationId)).toEqual([rows[1]!.id, rows[2]!.id]);
    expect(rerun.applied!.alreadyRepaired).toEqual([]);
    expect(rerun.applied!.auditRowIds).toHaveLength(2);
    for (const i of [1, 2]) {
      const events = await recordedEvents(db, keys[i]!);
      expect(events).toHaveLength(1);
      expect(envelopeOf(events[0]!).id).toBe((await obs(db, rows[i]!.id)).recordedEventId);
    }
    const auditsFinal = await reconciliationAudits(db, tenantId);
    expect(auditsFinal.map((a) => [a.d.observationId, a.d.runId])).toEqual([
      [rows[0]!.id, runId],
      [rows[1]!.id, rerunId],
      [rows[2]!.id, rerunId],
    ]);
    expect((await planObservationEventReconciliation(db, { tenantId })).candidates).toHaveLength(0);
  }, 30_000);
});
