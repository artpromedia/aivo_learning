/**
 * C06 — historical observation-without-event reconciliation, on real
 * Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset). Synthetic
 * pre-C06 rows are inserted straight into the tables (that is exactly what
 * a historical gap looks like: goal-linked row, no `recorded_event_id`,
 * no fingerprint, and — for the true gap — no outbox row at all). Proves
 * the dry run is a faithful, write-free preview; the apply run enqueues
 * ids-only events from stored evidence, binds rows whose event already
 * exists instead of duplicating it (a `recorded` one for an ingested row, a
 * `corrected` one for a correction row — retired rows included), lists
 * excluded/superseded/correction rows WITHOUT any announcing event under
 * `needsDecision` (never acted on, paged apart from candidates), writes one
 * hash-chained audit row PER REPAIR in the repair's own transaction, never
 * touches a value column; and a second run finds zero candidates.
 *
 * Fault injection (real Postgres triggers keyed on this file's own marker
 * table `c06_recon_fault_injection`, distinct names so a parallel suite's
 * triggers are never clobbered): an outbox failure on the SECOND candidate
 * leaves the first candidate's repair committed AND audited under the run
 * id and the second untouched (still a candidate), the error carries the
 * committed subset, and the re-run repairs and audits only what is left;
 * an audit-row failure rolls the repair itself back (pointer NULL, no
 * event, still a candidate) — every committed repair is audited, or
 * nothing is committed.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  auditEvents,
  createDb,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedOutbox,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { enqueueOutboxEvent } from "./outbox.js";
import {
  applyObservationEventReconciliation,
  planObservationEventReconciliation,
  ReconciliationApplyError,
  reconcileObservationEvents,
} from "./observation-event-reconciliation.js";

let db: Database | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

/**
 * Database-level fault injection. `kind = 'outbox'` fails the `sped_outbox`
 * insert whose envelope names the observation (`payload.observationId`);
 * `kind = 'audit'` fails the `audit_events` insert whose details carry the
 * run id. Both are BEFORE INSERT triggers, so the statement fails inside
 * the module's transaction exactly like a real Postgres error would.
 */
const FAULT_DDL = `
CREATE TABLE IF NOT EXISTS c06_recon_fault_injection (
  kind text NOT NULL,
  match_value text NOT NULL,
  PRIMARY KEY (kind, match_value)
);
CREATE OR REPLACE FUNCTION c06_recon_fault_outbox_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06_recon_fault_injection f
             WHERE f.kind = 'outbox' AND coalesce(NEW.envelope->'payload'->>'observationId', '') = f.match_value) THEN
    RAISE EXCEPTION 'c06 reconciliation injected fault: during_outbox';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION c06_recon_fault_audit_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM c06_recon_fault_injection f
             WHERE f.kind = 'audit' AND coalesce(NEW.details->>'runId', '') = f.match_value) THEN
    RAISE EXCEPTION 'c06 reconciliation injected fault: during_audit';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS c06_recon_fault_outbox_before_trg ON sped_outbox;
CREATE TRIGGER c06_recon_fault_outbox_before_trg BEFORE INSERT ON sped_outbox FOR EACH ROW EXECUTE FUNCTION c06_recon_fault_outbox_before();
DROP TRIGGER IF EXISTS c06_recon_fault_audit_before_trg ON audit_events;
CREATE TRIGGER c06_recon_fault_audit_before_trg BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION c06_recon_fault_audit_before();
`;
const FAULT_TEARDOWN = `
DROP TRIGGER IF EXISTS c06_recon_fault_outbox_before_trg ON sped_outbox;
DROP TRIGGER IF EXISTS c06_recon_fault_audit_before_trg ON audit_events;
DROP FUNCTION IF EXISTS c06_recon_fault_outbox_before();
DROP FUNCTION IF EXISTS c06_recon_fault_audit_before();
DROP TABLE IF EXISTS c06_recon_fault_injection;
`;
async function armFault(d: Database, kind: "outbox" | "audit", matchValue: string): Promise<void> {
  await d.execute(sql`INSERT INTO c06_recon_fault_injection (kind, match_value) VALUES (${kind}, ${matchValue}) ON CONFLICT DO NOTHING`);
}
async function clearFault(d: Database, kind: "outbox" | "audit", matchValue: string): Promise<void> {
  await d.execute(sql`DELETE FROM c06_recon_fault_injection WHERE kind = ${kind} AND match_value = ${matchValue}`);
}

beforeAll(async () => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) return;
  db = createDb(url);
  await db.execute(sql.raw(FAULT_DDL));
}, 120_000);

afterAll(async () => {
  if (db) await db.execute(sql.raw(FAULT_TEARDOWN));
});

interface Fixture {
  tenantId: string;
  learnerId: string;
  planId: string;
  versionId: string;
  goalId: string;
  gap: string;
  orphanEvent: { observationId: string; envelopeId: string };
  excluded: string;
  superseded: string;
  unlinked: string;
  healthy: string;
  /** Correction row announced by its `corrected` envelope but without the pointer (written before this fix). */
  correction: { observationId: string; envelopeId: string };
  /** Excluded row whose `recorded` event exists without the pointer. */
  excludedWithEvent: { observationId: string; envelopeId: string };
  /** Correction row with no announcing event at all. */
  correctionNoEvent: string;
}

async function seedFixture(d: Database): Promise<Fixture> {
  const tenantId = crypto.randomUUID();
  const districtId = crypto.randomUUID();
  const schoolId = crypto.randomUUID();
  const learnerId = crypto.randomUUID();
  const actorId = crypto.randomUUID();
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
      contentHash: "fixture",
      reason: "initial",
      activatedAt: new Date(),
      createdBy: actorId,
    })
    .returning();
  await d.update(spedIepPlans).set({ activeVersionId: version!.id }).where(eq(spedIepPlans.id, plan!.id));
  const [goal] = await d
    .insert(spedGoals)
    .values({
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      versionId: version!.id,
      statement: "Fixture goal.",
      domain: "reading_fluency",
      baselineStatement: "40 wcpm",
      targetStatement: "90 wcpm",
      createdBy: actorId,
    })
    .returning();

  const base = {
    tenantId,
    districtId,
    schoolId,
    learnerId,
    planId: plan!.id,
    versionId: version!.id,
    sourceKind: "probe",
    instrument: "fixture",
    observerRole: "special_education_teacher",
    setting: "resource room",
    channel: "independent",
    quality: "high",
    source: "human_entry",
    createdBy: actorId,
  };
  const insertObs = async (values: Record<string, unknown>) => {
    const [row] = await d.insert(spedGoalObservations).values({ ...base, ...values } as never).returning();
    return row!;
  };
  const day = (n: number) => new Date(Date.UTC(2026, 8, n, 12));

  const gap = await insertObs({ goalId: goal!.id, valueRaw: 61, observedAt: day(1), sourceEventId: `recon-gap-${crypto.randomUUID()}` });
  const orphan = await insertObs({ goalId: goal!.id, valueRaw: 62, observedAt: day(2), sourceEventId: `recon-orphan-${crypto.randomUUID()}` });
  // Its event exists (pre-C06 happy path) but the row has no pointer.
  const { id: envelopeId } = await enqueueOutboxEvent(d, {
    eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
    tenantId,
    learnerId,
    payload: { observationId: orphan.id, goalId: goal!.id, planId: plan!.id, sourceEventId: orphan.sourceEventId },
  });
  const excluded = await insertObs({
    goalId: goal!.id,
    valueRaw: 63,
    observedAt: day(3),
    sourceEventId: `recon-excluded-${crypto.randomUUID()}`,
    excludedAt: new Date(),
    excludedBy: actorId,
    excludedReason: "fixture",
  });
  const superseded = await insertObs({
    goalId: goal!.id,
    valueRaw: 64,
    observedAt: day(4),
    sourceEventId: `recon-superseded-${crypto.randomUUID()}`,
    supersededById: gap.id,
  });
  const unlinked = await insertObs({ valueRaw: 65, observedAt: day(5), sourceEventId: `recon-unlinked-${crypto.randomUUID()}` });
  const healthy = await insertObs({
    goalId: goal!.id,
    valueRaw: 66,
    observedAt: day(6),
    sourceEventId: `recon-healthy-${crypto.randomUUID()}`,
    recordedEventId: crypto.randomUUID(),
  });
  const correction = await insertObs({
    goalId: goal!.id,
    valueRaw: 67,
    observedAt: day(7),
    sourceEventId: `${healthy.sourceEventId}:correction:${crypto.randomUUID()}`,
    correctionOfId: healthy.id,
    correctionReason: "fixture",
  });
  const { id: correctionEnvelopeId } = await enqueueOutboxEvent(d, {
    eventType: EVENTS.IEP_GOAL_OBSERVATION_CORRECTED,
    tenantId,
    learnerId,
    payload: { observationId: correction.id, correctionOfId: healthy.id, goalId: goal!.id, reason: "fixture" },
  });
  const excludedWithEvent = await insertObs({
    goalId: goal!.id,
    valueRaw: 68,
    observedAt: day(8),
    sourceEventId: `recon-excluded-orphan-${crypto.randomUUID()}`,
    excludedAt: new Date(),
    excludedBy: actorId,
    excludedReason: "fixture",
  });
  const { id: excludedEnvelopeId } = await enqueueOutboxEvent(d, {
    eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
    tenantId,
    learnerId,
    payload: { observationId: excludedWithEvent.id, goalId: goal!.id, planId: plan!.id, sourceEventId: excludedWithEvent.sourceEventId },
  });
  const correctionNoEvent = await insertObs({
    goalId: goal!.id,
    valueRaw: 69,
    observedAt: day(9),
    sourceEventId: `${orphan.sourceEventId}:correction:${crypto.randomUUID()}`,
    correctionOfId: orphan.id,
    correctionReason: "fixture",
  });

  return {
    tenantId,
    learnerId,
    planId: plan!.id,
    versionId: version!.id,
    goalId: goal!.id,
    gap: gap.id,
    orphanEvent: { observationId: orphan.id, envelopeId },
    excluded: excluded.id,
    superseded: superseded.id,
    unlinked: unlinked.id,
    healthy: healthy.id,
    correction: { observationId: correction.id, envelopeId: correctionEnvelopeId },
    excludedWithEvent: { observationId: excludedWithEvent.id, envelopeId: excludedEnvelopeId },
    correctionNoEvent: correctionNoEvent.id,
  };
}

async function tenantEvents(d: Database, tenantId: string, eventType: string = EVENTS.IEP_GOAL_OBSERVATION_RECORDED) {
  return d
    .select()
    .from(spedOutbox)
    .where(and(eq(spedOutbox.tenantId, tenantId), eq(spedOutbox.eventType, eventType)));
}

async function obs(d: Database, id: string) {
  const [row] = await d.select().from(spedGoalObservations).where(eq(spedGoalObservations.id, id));
  return row!;
}

async function reconciliationAudits(d: Database, tenantId: string) {
  return d
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.tenantId, tenantId), eq(auditEvents.eventType, "IEP_OBSERVATION_EVENT_RECONCILED")))
    .orderBy(asc(auditEvents.seq));
}

interface ReconciliationAuditDetails {
  runId: string;
  correlationId: string;
  action: "enqueue_missing_event" | "bind_existing_event";
  observationId: string;
  eventId: string;
  enqueuedObservationIds: string[];
  boundObservationIds: string[];
}
function detailsOf(row: typeof auditEvents.$inferSelect): ReconciliationAuditDetails {
  return (row.details ?? {}) as ReconciliationAuditDetails;
}
/** Every message on an error's `cause` chain, joined (drizzle wraps the Postgres error). */
function causeChainMessages(err: unknown): string {
  const parts: string[] = [];
  let cur: unknown = err;
  for (let i = 0; i < 8 && cur; i++) {
    parts.push(cur instanceof Error ? cur.message : String(cur));
    cur = cur instanceof Error ? cur.cause : undefined;
  }
  return parts.join(" <- ");
}

/**
 * Two live gap rows in one tenant: `first` (older) is announced by an
 * existing `recorded` envelope without the pointer (`bind_existing_event`),
 * `second` (newer) has no envelope at all (`enqueue_missing_event`).
 */
async function seedTwoCandidateFixture(d: Database) {
  const f = await seedFixture(d);
  // Retire the fixture rows we do not want as candidates here so the plan is exactly [orphan(bind), gap(enqueue)]:
  // make `gap` the newer of the two by moving its observedAt after the orphan's.
  await d.update(spedGoalObservations).set({ observedAt: new Date(Date.UTC(2026, 8, 20, 12)) }).where(eq(spedGoalObservations.id, f.gap));
  await d
    .update(spedGoalObservations)
    .set({ recordedEventId: crypto.randomUUID() })
    .where(and(eq(spedGoalObservations.tenantId, f.tenantId), inArray(spedGoalObservations.id, [f.correction.observationId, f.excludedWithEvent.observationId])));
  return { ...f, first: f.orphanEvent, second: f.gap };
}

describe("observation-event reconciliation (C06)", () => {
  it("dry run previews exactly the gap rows with their actions and writes nothing", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedFixture(db);
    const eventsBefore = await tenantEvents(db, f.tenantId);

    const report = await reconcileObservationEvents(db, { dryRun: true, tenantId: f.tenantId });
    expect(report.mode).toBe("dry_run");
    expect(report.applied).toBeNull();
    const byId = new Map(report.candidates.map((c) => [c.observationId, c]));
    expect([...byId.keys()].sort()).toEqual(
      [f.gap, f.orphanEvent.observationId, f.correction.observationId, f.excludedWithEvent.observationId].sort(),
    );
    expect(byId.get(f.gap)!.action).toBe("enqueue_missing_event");
    expect(byId.get(f.gap)!.existingEventId).toBeNull();
    expect(byId.get(f.orphanEvent.observationId)!.action).toBe("bind_existing_event");
    expect(byId.get(f.orphanEvent.observationId)!.existingEventId).toBe(f.orphanEvent.envelopeId);
    expect(byId.get(f.orphanEvent.observationId)!.existingEventType).toBe(EVENTS.IEP_GOAL_OBSERVATION_RECORDED);
    // A correction row is announced by its `corrected` envelope: bound, never re-announced as `recorded`.
    expect(byId.get(f.correction.observationId)!.action).toBe("bind_existing_event");
    expect(byId.get(f.correction.observationId)!.existingEventId).toBe(f.correction.envelopeId);
    expect(byId.get(f.correction.observationId)!.existingEventType).toBe(EVENTS.IEP_GOAL_OBSERVATION_CORRECTED);
    // A retired row whose event exists is bound too (pointer only, no event).
    expect(byId.get(f.excludedWithEvent.observationId)!.action).toBe("bind_existing_event");
    expect(byId.get(f.excludedWithEvent.observationId)!.existingEventId).toBe(f.excludedWithEvent.envelopeId);
    expect(report.summary).toEqual({ enqueue_missing_event: 1, bind_existing_event: 3 });
    // Retired/correction rows WITHOUT any announcing event are not candidates: a human decides.
    const decisions = new Map(report.needsDecision.map((c) => [c.observationId, c.reason]));
    expect(decisions).toEqual(
      new Map([
        [f.excluded, "excluded_without_event"],
        [f.superseded, "superseded_without_event"],
        [f.correctionNoEvent, "correction_without_event"],
      ]),
    );
    expect(report.needsDecisionSummary).toEqual({ excluded_without_event: 1, superseded_without_event: 1, correction_without_event: 1 });
    expect(report.unlinkedRows).toBe(1);
    expect(report.remainingBeyondLimit).toBe(0);
    expect(report.retiredBeyondLimit).toBe(0);
    // A candidate never carries a value — the report is ids/times only.
    for (const c of [...report.candidates, ...report.needsDecision]) expect(c).not.toHaveProperty("valueRaw");

    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore.length);
    for (const id of [f.gap, f.orphanEvent.observationId, f.excluded, f.superseded, f.correction.observationId, f.excludedWithEvent.observationId, f.correctionNoEvent]) {
      expect((await obs(db, id)).recordedEventId).toBeNull();
    }
  }, 30_000);

  it("apply enqueues ids-only events from stored evidence, binds existing events (recorded or corrected) without duplicating, leaves needs-decision rows alone, audits, and is idempotent", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedFixture(db);
    const runId = `c06-test-${crypto.randomUUID()}`;
    const eventsBefore = await tenantEvents(db, f.tenantId);
    expect(eventsBefore).toHaveLength(2); // the orphan's and the excluded row's pre-existing recorded events
    const correctedBefore = await tenantEvents(db, f.tenantId, EVENTS.IEP_GOAL_OBSERVATION_CORRECTED);
    expect(correctedBefore).toHaveLength(1);

    const report = await reconcileObservationEvents(db, { dryRun: false, tenantId: f.tenantId, runId });
    expect(report.mode).toBe("apply");
    const applied = report.applied!;
    expect(applied.enqueued.map((e) => e.observationId)).toEqual([f.gap]);
    expect(applied.bound).toEqual([
      { observationId: f.orphanEvent.observationId, eventId: f.orphanEvent.envelopeId },
      { observationId: f.correction.observationId, eventId: f.correction.envelopeId },
      { observationId: f.excludedWithEvent.observationId, eventId: f.excludedWithEvent.envelopeId },
    ]);
    expect(applied.alreadyRepaired).toEqual([]);
    expect(applied.auditError).toBeNull();
    // One audit row per committed repair (written in that repair's transaction).
    expect(applied.auditRowIds).toHaveLength(4);
    expect(new Set(applied.auditRowIds).size).toBe(4);

    // Exactly ONE new outbox row (the gap's); every existing event was reused; no `corrected` was re-emitted.
    const eventsAfter = await tenantEvents(db, f.tenantId);
    expect(eventsAfter).toHaveLength(3);
    expect(await tenantEvents(db, f.tenantId, EVENTS.IEP_GOAL_OBSERVATION_CORRECTED)).toHaveLength(1);
    const enqueued = eventsAfter.find((e) => (e.envelope as { id: string }).id === applied.enqueued[0]!.eventId)!;
    expect(enqueued).toBeTruthy();
    expect(enqueued.correlationId).toBe(`reconcile:${runId}`);
    const payload = (enqueued.envelope as { payload: Record<string, unknown> }).payload;
    expect(payload).toEqual({
      observationId: f.gap,
      goalId: f.goalId,
      planId: f.planId,
      sourceEventId: (await obs(db, f.gap)).sourceEventId,
      reconciliation: { runId, reason: "historical_gap" },
    });
    expect(payload).not.toHaveProperty("value");
    expect(payload).not.toHaveProperty("valueRaw");

    // Pointers set from real events; values untouched; needs-decision rows untouched.
    expect((await obs(db, f.gap)).recordedEventId).toBe(applied.enqueued[0]!.eventId);
    expect((await obs(db, f.gap)).valueRaw).toBe(61);
    expect((await obs(db, f.orphanEvent.observationId)).recordedEventId).toBe(f.orphanEvent.envelopeId);
    expect((await obs(db, f.orphanEvent.observationId)).valueRaw).toBe(62);
    expect((await obs(db, f.correction.observationId)).recordedEventId).toBe(f.correction.envelopeId);
    expect((await obs(db, f.correction.observationId)).valueRaw).toBe(67);
    expect((await obs(db, f.excludedWithEvent.observationId)).recordedEventId).toBe(f.excludedWithEvent.envelopeId);
    expect((await obs(db, f.excluded)).recordedEventId).toBeNull();
    expect((await obs(db, f.superseded)).recordedEventId).toBeNull();
    expect((await obs(db, f.correctionNoEvent)).recordedEventId).toBeNull();
    expect((await obs(db, f.unlinked)).recordedEventId).toBeNull();

    // Hash-chained audit rows for the run: one per repair, each naming its
    // observation, action, event and run; together they list exactly the
    // repaired rows (ids only — never a value).
    const audits = await reconciliationAudits(db, f.tenantId);
    expect(audits).toHaveLength(4);
    expect(audits.map((a) => a.id).sort()).toEqual([...applied.auditRowIds].sort());
    for (const a of audits) {
      expect(a.resourceType).toBe("sped_goal_observation");
      expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
      const d = detailsOf(a);
      expect(d.runId).toBe(runId);
      expect(d.correlationId).toBe(`reconcile:${runId}`);
      expect(a.resourceId).toBe(d.observationId);
      expect(d).not.toHaveProperty("value");
      expect(d).not.toHaveProperty("valueRaw");
    }
    const byObservation = new Map(audits.map((a) => [detailsOf(a).observationId, detailsOf(a)]));
    expect(byObservation.get(f.gap)).toMatchObject({
      action: "enqueue_missing_event",
      eventId: applied.enqueued[0]!.eventId,
      enqueuedObservationIds: [f.gap],
      boundObservationIds: [],
    });
    for (const b of applied.bound) {
      expect(byObservation.get(b.observationId)).toMatchObject({
        action: "bind_existing_event",
        eventId: b.eventId,
        enqueuedObservationIds: [],
        boundObservationIds: [b.observationId],
      });
    }
    expect([...byObservation.keys()].sort()).toEqual(
      [f.gap, f.orphanEvent.observationId, f.correction.observationId, f.excludedWithEvent.observationId].sort(),
    );

    // Idempotent: a second run has ZERO candidates; only the needs-decision rows remain listed, and nothing is written.
    const second = await reconcileObservationEvents(db, { dryRun: false, tenantId: f.tenantId });
    expect(second.candidates).toEqual([]);
    expect(second.summary).toEqual({ enqueue_missing_event: 0, bind_existing_event: 0 });
    expect(second.needsDecision.map((c) => c.observationId).sort()).toEqual([f.excluded, f.superseded, f.correctionNoEvent].sort());
    expect(second.applied!.enqueued).toEqual([]);
    expect(second.applied!.bound).toEqual([]);
    expect(second.applied!.auditRowIds).toEqual([]);
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(3);
    expect(await tenantEvents(db, f.tenantId, EVENTS.IEP_GOAL_OBSERVATION_CORRECTED)).toHaveLength(1);
  }, 30_000);

  it("a candidate repaired between plan and apply (concurrent live replay) is reported, never double-enqueued", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedFixture(db);
    const plan = await planObservationEventReconciliation(db, { tenantId: f.tenantId });
    // Simulate the live replay-repair landing first.
    const liveEventId = crypto.randomUUID();
    await db.update(spedGoalObservations).set({ recordedEventId: liveEventId }).where(eq(spedGoalObservations.id, f.gap));

    const applied = await applyObservationEventReconciliation(db, plan);
    expect(applied.alreadyRepaired).toEqual([f.gap]);
    expect(applied.enqueued).toEqual([]);
    expect((await obs(db, f.gap)).recordedEventId).toBe(liveEventId);
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(2); // still only the pre-existing events
    // No audit row claims a repair that did not happen: only the three bound rows are audited.
    const audited = (await reconciliationAudits(db, f.tenantId)).map((a) => detailsOf(a).observationId);
    expect(audited).not.toContain(f.gap);
    expect(audited.sort()).toEqual(applied.bound.map((b) => b.observationId).sort());
    expect(applied.auditRowIds).toHaveLength(3);
  }, 30_000);

  it("an outbox failure on the SECOND candidate leaves the first repair committed AND audited under the run id, the second untouched; the error carries the committed subset; the re-run repairs and audits only the rest", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedTwoCandidateFixture(db);
    const runId = `c06-fault-${crypto.randomUUID()}`;
    const plan = await planObservationEventReconciliation(db, { tenantId: f.tenantId, runId });
    expect(plan.candidates.map((c) => [c.observationId, c.action])).toEqual([
      [f.first.observationId, "bind_existing_event"],
      [f.second, "enqueue_missing_event"],
    ]);
    expect(await reconciliationAudits(db, f.tenantId)).toHaveLength(0);
    const eventsBefore = (await tenantEvents(db, f.tenantId)).length;

    await armFault(db, "outbox", f.second);
    let thrown: unknown;
    try {
      await applyObservationEventReconciliation(db, plan);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(ReconciliationApplyError);
    const err = thrown as ReconciliationApplyError;
    expect(err.message).toMatch(/insert into "sped_outbox"/);
    expect(err.message).toContain(runId);
    expect(err.message).toContain(`failed on candidate ${f.second} (enqueue_missing_event) after 1 committed and audited repair(s), 0 not attempted`);
    expect(err.runId).toBe(runId);
    expect(err.failed).toMatchObject({ observationId: f.second, tenantId: f.tenantId, action: "enqueue_missing_event" });
    expect(err.notAttempted).toEqual([]);
    expect(err.partial.bound).toEqual([{ observationId: f.first.observationId, eventId: f.first.envelopeId }]);
    expect(err.partial.enqueued).toEqual([]);
    expect(err.partial.alreadyRepaired).toEqual([]);
    expect(err.partial.auditRowIds).toHaveLength(1);
    expect(err.partial.auditError).toBeNull();

    // The faulted candidate is untouched (its own transaction rolled back): no pointer, no event, still a candidate.
    expect((await obs(db, f.second)).recordedEventId).toBeNull();
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore);
    // The committed candidate is audited under THIS run — the only trace a bind_existing_event repair has.
    expect((await obs(db, f.first.observationId)).recordedEventId).toBe(f.first.envelopeId);
    const auditsAfterFailure = await reconciliationAudits(db, f.tenantId);
    expect(auditsAfterFailure).toHaveLength(1);
    expect(auditsAfterFailure[0]!.id).toBe(err.partial.auditRowIds[0]);
    expect(detailsOf(auditsAfterFailure[0]!)).toMatchObject({
      runId,
      correlationId: `reconcile:${runId}`,
      action: "bind_existing_event",
      observationId: f.first.observationId,
      eventId: f.first.envelopeId,
      boundObservationIds: [f.first.observationId],
      enqueuedObservationIds: [],
    });
    const replan = await planObservationEventReconciliation(db, { tenantId: f.tenantId });
    expect(replan.candidates.map((c) => c.observationId)).toEqual([f.second]);

    // Fault cleared: the re-run repairs and audits exactly the remaining candidate; the trail names both rows, each under its own run.
    await clearFault(db, "outbox", f.second);
    const rerunId = `${runId}-rerun`;
    const rerun = await reconcileObservationEvents(db, { dryRun: false, tenantId: f.tenantId, runId: rerunId });
    expect(rerun.applied!.enqueued.map((e) => e.observationId)).toEqual([f.second]);
    expect(rerun.applied!.bound).toEqual([]);
    expect(rerun.applied!.auditRowIds).toHaveLength(1);
    expect((await obs(db, f.second)).recordedEventId).toBe(rerun.applied!.enqueued[0]!.eventId);
    expect((await obs(db, f.second)).valueRaw).toBe(61);
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore + 1);
    expect((await planObservationEventReconciliation(db, { tenantId: f.tenantId })).candidates).toHaveLength(0);
    const auditsFinal = await reconciliationAudits(db, f.tenantId);
    expect(auditsFinal.map((a) => [detailsOf(a).observationId, detailsOf(a).runId, detailsOf(a).action])).toEqual([
      [f.first.observationId, runId, "bind_existing_event"],
      [f.second, rerunId, "enqueue_missing_event"],
    ]);
  }, 30_000);

  it("an audit-row failure rolls the repair itself back: pointer NULL, no event, still a candidate — every committed repair is audited or nothing is committed", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedTwoCandidateFixture(db);
    const runId = `c06-audit-fault-${crypto.randomUUID()}`;
    const plan = await planObservationEventReconciliation(db, { tenantId: f.tenantId, runId });
    expect(plan.candidates).toHaveLength(2);
    const eventsBefore = (await tenantEvents(db, f.tenantId)).length;

    await armFault(db, "audit", runId);
    let thrown: unknown;
    try {
      await applyObservationEventReconciliation(db, plan);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(ReconciliationApplyError);
    const err = thrown as ReconciliationApplyError;
    // The failed statement is the audit_events insert; the injected trigger text is on the cause chain.
    expect(err.message).toMatch(/insert into "audit_events"/);
    expect(causeChainMessages(err)).toMatch(/injected fault: during_audit/);
    // The FIRST candidate failed (its audit row could not be written), so nothing at all was committed.
    expect(err.failed).toMatchObject({ observationId: f.first.observationId, action: "bind_existing_event" });
    expect(err.notAttempted).toEqual([f.second]);
    expect(err.partial.bound).toEqual([]);
    expect(err.partial.enqueued).toEqual([]);
    expect(err.partial.auditRowIds).toEqual([]);
    expect((await obs(db, f.first.observationId)).recordedEventId).toBeNull();
    expect((await obs(db, f.second)).recordedEventId).toBeNull();
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore);
    expect(await reconciliationAudits(db, f.tenantId)).toHaveLength(0);
    expect((await planObservationEventReconciliation(db, { tenantId: f.tenantId })).candidates.map((c) => c.observationId)).toEqual([
      f.first.observationId,
      f.second,
    ]);

    // Same for an enqueue_missing_event candidate: the enqueued outbox row rolls back with the failed audit row.
    await clearFault(db, "audit", runId);
    const secondRunId = `${runId}-second`;
    await armFault(db, "audit", secondRunId);
    const planSecondOnly = await planObservationEventReconciliation(db, { tenantId: f.tenantId, runId: secondRunId });
    planSecondOnly.candidates = planSecondOnly.candidates.filter((c) => c.observationId === f.second);
    await expect(applyObservationEventReconciliation(db, planSecondOnly)).rejects.toThrow(/insert into "audit_events"/);
    expect((await obs(db, f.second)).recordedEventId).toBeNull();
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore);
    expect(await reconciliationAudits(db, f.tenantId)).toHaveLength(0);

    // Fault cleared: both repair, both audited, converged.
    await clearFault(db, "audit", secondRunId);
    const finalRunId = `${runId}-final`;
    const rerun = await reconcileObservationEvents(db, { dryRun: false, tenantId: f.tenantId, runId: finalRunId });
    expect(rerun.applied!.bound).toEqual([{ observationId: f.first.observationId, eventId: f.first.envelopeId }]);
    expect(rerun.applied!.enqueued.map((e) => e.observationId)).toEqual([f.second]);
    expect(rerun.applied!.auditRowIds).toHaveLength(2);
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore + 1);
    expect((await planObservationEventReconciliation(db, { tenantId: f.tenantId })).candidates).toHaveLength(0);
    const audits = await reconciliationAudits(db, f.tenantId);
    expect(audits.map((a) => [detailsOf(a).observationId, detailsOf(a).runId])).toEqual([
      [f.first.observationId, finalRunId],
      [f.second, finalRunId],
    ]);
  }, 30_000);

  it("honours --limit with oldest-first ordering, pages needs-decision rows apart from candidates, and reports both remainders", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedFixture(db);
    const plan = await planObservationEventReconciliation(db, { tenantId: f.tenantId, limit: 1 });
    // Live gaps: gap (day 1), orphan (day 2) — the oldest one is taken.
    expect(plan.candidates.map((c) => c.observationId)).toEqual([f.gap]);
    expect(plan.remainingBeyondLimit).toBe(1);
    // Retired/correction gaps are paged separately, so they can never starve live gaps out of a limited run.
    expect(plan.needsDecision.map((c) => c.observationId)).toEqual([f.excluded]);
    expect(plan.retiredBeyondLimit).toBe(4);
    expect(
      Number(
        (
          await db.execute(
            sql`SELECT count(*)::int AS n FROM sped_goal_observations WHERE tenant_id = ${f.tenantId} AND goal_id IS NOT NULL AND recorded_event_id IS NULL`,
          )
        )[0]!.n,
      ),
    ).toBe(7);
  }, 30_000);
});
