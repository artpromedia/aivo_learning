/**
 * C06 — historical observation-without-event reconciliation, on real
 * Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when unset). Synthetic
 * pre-C06 rows are inserted straight into the tables (that is exactly what
 * a historical gap looks like: goal-linked row, no `recorded_event_id`,
 * no fingerprint, and — for the true gap — no outbox row at all). Proves
 * the dry run is a faithful, write-free preview; the apply run enqueues
 * ids-only events from stored evidence, binds rows whose event already
 * exists instead of duplicating it, skips excluded/superseded rows, writes
 * a hash-chained audit row, never touches a value column; and a second run
 * finds nothing left to do.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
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
  reconcileObservationEvents,
} from "./observation-event-reconciliation.js";

let db: Database | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(() => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) return;
  db = createDb(url);
}, 120_000);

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
  };
}

async function tenantEvents(d: Database, tenantId: string) {
  return d
    .select()
    .from(spedOutbox)
    .where(and(eq(spedOutbox.tenantId, tenantId), eq(spedOutbox.eventType, EVENTS.IEP_GOAL_OBSERVATION_RECORDED)));
}

async function obs(d: Database, id: string) {
  const [row] = await d.select().from(spedGoalObservations).where(eq(spedGoalObservations.id, id));
  return row!;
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
    expect([...byId.keys()].sort()).toEqual([f.gap, f.orphanEvent.observationId, f.excluded, f.superseded].sort());
    expect(byId.get(f.gap)!.action).toBe("enqueue_missing_event");
    expect(byId.get(f.gap)!.existingEventId).toBeNull();
    expect(byId.get(f.orphanEvent.observationId)!.action).toBe("bind_existing_event");
    expect(byId.get(f.orphanEvent.observationId)!.existingEventId).toBe(f.orphanEvent.envelopeId);
    expect(byId.get(f.excluded)!.action).toBe("skip_excluded");
    expect(byId.get(f.superseded)!.action).toBe("skip_superseded");
    expect(report.summary).toEqual({ enqueue_missing_event: 1, bind_existing_event: 1, skip_excluded: 1, skip_superseded: 1 });
    expect(report.unlinkedRows).toBe(1);
    expect(report.remainingBeyondLimit).toBe(0);
    // A candidate never carries a value — the report is ids/times only.
    for (const c of report.candidates) expect(c).not.toHaveProperty("valueRaw");

    expect(await tenantEvents(db, f.tenantId)).toHaveLength(eventsBefore.length);
    for (const id of [f.gap, f.orphanEvent.observationId, f.excluded, f.superseded]) {
      expect((await obs(db, id)).recordedEventId).toBeNull();
    }
  }, 30_000);

  it("apply enqueues ids-only events from stored evidence, binds existing events without duplicating, skips retired rows, audits, and is idempotent", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedFixture(db);
    const runId = `c06-test-${crypto.randomUUID()}`;
    const eventsBefore = await tenantEvents(db, f.tenantId);
    expect(eventsBefore).toHaveLength(1); // the orphan's pre-existing event

    const report = await reconcileObservationEvents(db, { dryRun: false, tenantId: f.tenantId, runId });
    expect(report.mode).toBe("apply");
    const applied = report.applied!;
    expect(applied.enqueued.map((e) => e.observationId)).toEqual([f.gap]);
    expect(applied.bound).toEqual([{ observationId: f.orphanEvent.observationId, eventId: f.orphanEvent.envelopeId }]);
    expect(applied.skipped.sort()).toEqual([f.excluded, f.superseded].sort());
    expect(applied.alreadyRepaired).toEqual([]);
    expect(applied.auditError).toBeNull();
    expect(applied.auditRowIds).toHaveLength(1);

    // Exactly ONE new outbox row (the gap's); the orphan's existing event was reused.
    const eventsAfter = await tenantEvents(db, f.tenantId);
    expect(eventsAfter).toHaveLength(2);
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

    // Pointers set from real events; values untouched; retired rows untouched.
    expect((await obs(db, f.gap)).recordedEventId).toBe(applied.enqueued[0]!.eventId);
    expect((await obs(db, f.gap)).valueRaw).toBe(61);
    expect((await obs(db, f.orphanEvent.observationId)).recordedEventId).toBe(f.orphanEvent.envelopeId);
    expect((await obs(db, f.orphanEvent.observationId)).valueRaw).toBe(62);
    expect((await obs(db, f.excluded)).recordedEventId).toBeNull();
    expect((await obs(db, f.superseded)).recordedEventId).toBeNull();
    expect((await obs(db, f.unlinked)).recordedEventId).toBeNull();

    // Hash-chained audit row for the run.
    const audits = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, f.tenantId), eq(auditEvents.eventType, "IEP_OBSERVATION_EVENT_RECONCILED")));
    expect(audits).toHaveLength(1);
    expect(audits[0]!.details).toMatchObject({
      runId,
      enqueuedObservationIds: [f.gap],
      boundObservationIds: [f.orphanEvent.observationId],
    });
    expect(audits[0]!.hash).toMatch(/^[0-9a-f]{64}$/);

    // Idempotent: a second run has only the two retired rows to list and writes nothing.
    const second = await reconcileObservationEvents(db, { dryRun: false, tenantId: f.tenantId });
    expect(second.summary).toEqual({ enqueue_missing_event: 0, bind_existing_event: 0, skip_excluded: 1, skip_superseded: 1 });
    expect(second.applied!.enqueued).toEqual([]);
    expect(second.applied!.bound).toEqual([]);
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(2);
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
    expect(await tenantEvents(db, f.tenantId)).toHaveLength(1); // still only the orphan's pre-existing event
  }, 30_000);

  it("honours --limit with oldest-first ordering and reports the remainder", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const f = await seedFixture(db);
    const plan = await planObservationEventReconciliation(db, { tenantId: f.tenantId, limit: 2 });
    expect(plan.candidates.map((c) => c.observationId)).toEqual([f.gap, f.orphanEvent.observationId]);
    expect(plan.remainingBeyondLimit).toBe(2);
    expect(
      Number(
        (
          await db.execute(
            sql`SELECT count(*)::int AS n FROM sped_goal_observations WHERE tenant_id = ${f.tenantId} AND goal_id IS NOT NULL AND recorded_event_id IS NULL`,
          )
        )[0]!.n,
      ),
    ).toBe(4);
  }, 30_000);
});
