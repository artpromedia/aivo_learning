process.env.NODE_ENV = "test";

/**
 * C06 verification probes, round 2 — refutation attempts against the
 * fix-round-2 claim ("writers of one logical key are serialized by a
 * transaction-scoped advisory lock inside the single ingestion core, so the
 * human route and the internal consumer are serialized against each other
 * too; legacy rows compare at float32; live replay and reconciliation share
 * one policy"). Real Postgres (`AIVO_TEST_DATABASE_URL`, skip cleanly when
 * unset), the same `buildApp()` this service boots, real tokens.
 *
 *   W1  concurrent UNLINKED shapes: two identical unlinked writes under one
 *       key commit one row + one task and both answer 200 with the same ids;
 *       an explicit-goal write racing an unlinked write under one key (both
 *       produce row key `k`) ends [200, 409] with exactly one shape.
 *   W2  two concurrent identical replays of a legacy gap row (NULL
 *       fingerprint, no event) repair exactly ONE event and stamp the
 *       fingerprint once — the guarded update plus the lock, not luck.
 *   W3  cross-entry-point serialization on the MOUNTED internal route: a
 *       human write of key `k` is held open in its transaction while the
 *       real `POST /api/iep/internal/events` delivers a producer event with
 *       idempotencyKey `k` for the same learner. The consumer must wait for
 *       the human commit and then refuse the divergent payload without
 *       burning its claim; the tables hold exactly the human's row + event.
 *   W4  sequential: the same producer key delivered under two event types
 *       (two different claim keys) with different payloads never yields a
 *       second row or a silent `processed:true`.
 *   W5  the lock does not over-serialize: two different keys for one
 *       learner in flight together both commit.
 *   W6  every live post-C06 flow (ingest, unlinked + assign-goal, correct,
 *       exclude) leaves the tenant with ZERO reconciliation candidates and
 *       ZERO needs-decision rows — the script is for pre-C06 rows only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, like, sql } from "drizzle-orm";
import {
  createDb,
  spedEventConsumers,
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
import { ingestEvidence } from "../../lib/evidence-ingestion.js";
import { planObservationEventReconciliation } from "../../lib/observation-event-reconciliation.js";
import { createDraftVersion, seedIdentity, type SeededIdentity } from "./helpers.js";

type App = Awaited<ReturnType<typeof buildApp>>;

let db: Database | null = null;
let app: App | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
const SERVICE_TOKEN = "aivo-internal-dev-token";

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

const SKILL_A = { skillGraphId: "sg-c06v2", skillId: "reading-fluency" };
const SKILL_SHARED = { skillGraphId: "sg-c06v2", skillId: "shared-skill" };
const SKILL_NONE = { skillGraphId: "sg-c06v2", skillId: "matches-no-goal" };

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

function postInternalEvent(a: App, body: Record<string, unknown>) {
  return a.inject({ method: "POST", url: "/api/iep/internal/events", headers: { "x-service-token": SERVICE_TOKEN }, payload: body });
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

async function tasksFor(d: Database, key: string) {
  return d.select().from(spedTasks).where(like(spedTasks.dedupeKey, `%${key}%`));
}

async function claimRowsContaining(d: Database, key: string) {
  return d
    .select()
    .from(spedEventConsumers)
    .where(and(eq(spedEventConsumers.consumer, "iep-svc.external-evidence"), like(spedEventConsumers.eventId, `%${key}%`)));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("C06 probes (verify round 2) — cross-entry-point serialization, unlinked races, double repair, live flows leave no gaps", () => {
  it("W1: concurrent unlinked shapes — identical unlinked writes replay each other; explicit-goal vs unlinked under one key ends [200, 409] with one shape", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const token = scope.identity.caseManager.token;

    // Two identical unlinked writes in flight together.
    const key = `c06v2-unlinked-race-${crypto.randomUUID()}`;
    const unlinked = observationBody(scope, key, { goalId: undefined, skillRefs: [SKILL_NONE] });
    const [a, b] = await Promise.all([postObservation(app, token, unlinked), postObservation(app, token, unlinked)]);
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    const ra = a.json() as { linked: boolean; observationId: string; taskId: string };
    const rb = b.json() as { linked: boolean; observationId: string; taskId: string };
    expect(ra.linked).toBe(false);
    expect(rb.linked).toBe(false);
    expect(ra.observationId).toBeTruthy();
    expect(ra.taskId).toBeTruthy();
    expect(rb.observationId).toBe(ra.observationId);
    expect(rb.taskId).toBe(ra.taskId);
    expect(await observationRows(d, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await tasksFor(d, key)).toHaveLength(1);
    expect(await recordedEvents(d, key)).toHaveLength(0);

    // Explicit goal A vs unlinked under one key, both submit orders.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const k = `c06v2-mixed-race-${attempt}-${crypto.randomUUID()}`;
      const explicitA = observationBody(scope, k);
      const none = observationBody(scope, k, { goalId: undefined, skillRefs: [SKILL_NONE] });
      const requests = attempt % 2 === 0 ? [explicitA, none] : [none, explicitA];
      const [x, y] = await Promise.all(requests.map((body) => postObservation(app!, token, body)));
      expect([x.statusCode, y.statusCode].sort(), `attempt ${attempt}: ${x.body} | ${y.body}`).toEqual([200, 409]);
      const rows = await observationRows(d, scope.identity.tenantId, k);
      expect(rows).toHaveLength(1);
      const events = await recordedEvents(d, k);
      const tasks = await tasksFor(d, k);
      if (rows[0]!.goalId) {
        expect(rows[0]!.goalId).toBe(scope.goalA.goalId);
        expect(events).toHaveLength(1);
        expect(tasks).toHaveLength(0);
      } else {
        expect(events).toHaveLength(0);
        expect(tasks).toHaveLength(1);
      }
    }
  }, 30_000);

  it("W2: two concurrent identical replays of a legacy gap row repair exactly one event and stamp the fingerprint once", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const key = `c06v2-double-repair-${crypto.randomUUID()}`;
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
        valueRaw: 33.3,
        normalizedValue: 0.7,
        quality: "high",
        observedAt: new Date("2026-09-10T14:00:00.000Z"),
        sourceEventId: key,
        createdBy: scope.identity.caseManager.id,
        source: "human_entry",
      })
      .returning();
    expect(legacy!.recordedEventId).toBeNull();

    const body = observationBody(scope, key, { value: { raw: 33.3 }, normalizedValue: 0.7 });
    const [a, b] = await Promise.all([
      postObservation(app, scope.identity.caseManager.token, body),
      postObservation(app, scope.identity.teacher.token, body),
    ]);
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    const ea = (a.json() as { observations: { id: string; recordedEventId: string }[] }).observations[0]!;
    const eb = (b.json() as { observations: { id: string; recordedEventId: string }[] }).observations[0]!;
    expect(ea.id).toBe(legacy!.id);
    expect(eb.id).toBe(legacy!.id);
    expect(ea.recordedEventId).toBeTruthy();
    expect(eb.recordedEventId).toBe(ea.recordedEventId);
    const events = await recordedEvents(d, key);
    expect(events).toHaveLength(1);
    expect((events[0]!.envelope as { id: string }).id).toBe(ea.recordedEventId);
    const [after] = await observationRows(d, scope.identity.tenantId, key);
    expect(after!.recordedEventId).toBe(ea.recordedEventId);
    expect(after!.inputFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(after!.valueRaw).toBeCloseTo(33.3, 5);
  }, 30_000);

  it("W3: the mounted internal consumer route is serialized behind an in-flight human write of the same key and refuses the divergent payload without burning its claim", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const a = app;
    const scope = await seedScope(d, a);
    const key = `c06v2-xentry-${crypto.randomUUID()}`;

    // Human write held open past its writes (commit still in flight).
    let release!: () => void;
    const released = new Promise<void>((r) => (release = r));
    const human = d.transaction(async (tx) => {
      const res = await ingestEvidence(tx, {
        ...(observationBody(scope, key) as Omit<Parameters<typeof ingestEvidence>[1], "tenantId" | "recordSource">),
        tenantId: scope.identity.tenantId,
        actorId: scope.identity.caseManager.id,
        recordSource: "human_entry",
      });
      await released;
      return res;
    });
    await sleep(50);

    // The producer's outbox delivers the same key for the same learner with
    // a machine payload (different sourceKind/instrument/observer/channel).
    const started = Date.now();
    const consumer = postInternalEvent(a, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId: scope.identity.tenantId,
      learnerId: scope.identity.learnerId,
      idempotencyKey: key,
      occurredAt: "2026-09-10T14:00:00.000Z",
      payload: { newScore: 62, goalId: scope.goalA.goalId },
    });
    let consumerDone = false;
    void consumer.then(() => (consumerDone = true));
    await sleep(400);
    // While the human transaction is open, the consumer must still be waiting.
    expect(consumerDone, "consumer answered before the human write committed").toBe(false);
    release();
    const [humanRes, consumerRes] = await Promise.all([human, consumer]);
    expect(humanRes.linked).toBe(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(400);

    // Never a silent success and never a second row / event / burned claim.
    const bodyText = consumerRes.body;
    expect(bodyText).not.toContain('"processed":true');
    const rows = await observationRows(d, scope.identity.tenantId, key);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.source).toBe("human_entry");
    expect(rows[0]!.valueRaw).toBe(62);
    expect(await recordedEvents(d, key)).toHaveLength(1);
    expect(await claimRowsContaining(d, key)).toHaveLength(0);
    // Document the wire answer for the fixer/ops (a 500 = bounded producer
    // retries into the dead letter; a 200 processed:false = producer-side
    // delivered). Either surfaces; neither may claim success.
    expect([200, 409, 500]).toContain(consumerRes.statusCode);
  }, 30_000);

  it("W4: one producer key under two event types (two claim keys) with different payloads never yields a second row or a silent success", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const key = `c06v2-two-types-${crypto.randomUUID()}`;
    const first = await postInternalEvent(app, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId: scope.identity.tenantId,
      learnerId: scope.identity.learnerId,
      idempotencyKey: key,
      occurredAt: "2026-09-10T14:00:00.000Z",
      payload: { newScore: 40, unit: "wcpm", goalId: scope.goalA.goalId },
    });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().processed).toBe(true);
    expect(await observationRows(d, scope.identity.tenantId, key)).toHaveLength(1);
    expect(await recordedEvents(d, key)).toHaveLength(1);

    const second = await postInternalEvent(app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId: scope.identity.tenantId,
      learnerId: scope.identity.learnerId,
      idempotencyKey: key,
      occurredAt: "2026-09-10T14:00:00.000Z",
      payload: { canonicalSourceType: "teacher_assessments", goalId: scope.goalA.goalId },
    });
    expect(second.body).not.toContain('"processed":true');
    const rows = await observationRows(d, scope.identity.tenantId, key);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.valueRaw).toBe(40);
    expect(rows[0]!.sourceKind).toBe("mastery_evidence");
    expect(await recordedEvents(d, key)).toHaveLength(1);
    // Only the first delivery's claim exists; the refused one burned nothing.
    const claims = await claimRowsContaining(d, key);
    expect(claims).toHaveLength(1);
    expect(claims[0]!.eventId).toContain(EVENTS.MASTERY_UPDATED);
  }, 30_000);

  it("W5: the lock is per logical key — two different keys for one learner in flight together both commit", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const scope = await seedScope(d, app);
    const token = scope.identity.caseManager.token;
    const prefix = `c06v2-parallel-${crypto.randomUUID()}`;
    const [a, b] = await Promise.all([
      postObservation(app, token, observationBody(scope, `${prefix}-1`)),
      postObservation(app, token, observationBody(scope, `${prefix}-2`, { observedAt: "2026-09-11T14:00:00.000Z" })),
    ]);
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    expect(await observationRows(d, scope.identity.tenantId, prefix)).toHaveLength(2);
    expect(await recordedEvents(d, prefix)).toHaveLength(2);
  }, 30_000);

  it("W6: every live post-C06 flow (ingest, unlinked + assign-goal, correct, exclude, replay-repair) leaves ZERO reconciliation candidates and ZERO needs-decision rows for the tenant", async (ctx) => {
    if (!db || !app) return ctx.skip(skipReason);
    const d = db;
    const a = app;
    const scope = await seedScope(d, a);
    const token = scope.identity.caseManager.token;

    const k1 = `c06v2-flow-ingest-${crypto.randomUUID()}`;
    const r1 = await postObservation(a, token, observationBody(scope, k1));
    expect(r1.statusCode, r1.body).toBe(200);
    const obs1 = (r1.json() as { observations: { id: string }[] }).observations[0]!.id;

    const k2 = `c06v2-flow-multi-${crypto.randomUUID()}`;
    const r2 = await postObservation(a, token, observationBody(scope, k2, { goalId: undefined, skillRefs: [SKILL_SHARED] }));
    expect(r2.statusCode, r2.body).toBe(200);

    const k3 = `c06v2-flow-unlinked-${crypto.randomUUID()}`;
    const r3 = await postObservation(a, token, observationBody(scope, k3, { goalId: undefined, skillRefs: [SKILL_NONE] }));
    expect(r3.statusCode, r3.body).toBe(200);
    const obs3 = (r3.json() as { observationId: string }).observationId;
    const assigned = await a.inject({
      method: "PATCH",
      url: `/api/iep/observations/${obs3}/assign-goal`,
      headers: { authorization: `Bearer ${token}` },
      payload: { goalId: scope.goalA.goalId },
    });
    expect(assigned.statusCode, assigned.body).toBe(200);

    const corrected = await a.inject({
      method: "POST",
      url: `/api/iep/observations/${obs1}/correct`,
      headers: { authorization: `Bearer ${token}` },
      payload: { reason: "Transcription error: 62 was 65.", value: { raw: 65 } },
    });
    expect(corrected.statusCode, corrected.body).toBe(201);
    const correctionId = (corrected.json() as { id: string }).id;

    const excluded = await a.inject({
      method: "PATCH",
      url: `/api/iep/observations/${correctionId}/exclude`,
      headers: { authorization: `Bearer ${token}` },
      payload: { reason: "Probe administered under the wrong conditions." },
    });
    expect(excluded.statusCode, excluded.body).toBe(200);

    // A legacy gap replayed through the route is repaired live.
    const k4 = `c06v2-flow-legacy-${crypto.randomUUID()}`;
    await d.insert(spedGoalObservations).values({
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
      sourceEventId: k4,
      createdBy: scope.identity.caseManager.id,
      source: "human_entry",
    });
    const before = await planObservationEventReconciliation(d, { tenantId: scope.identity.tenantId });
    expect(before.candidates.map((c) => c.sourceEventId)).toEqual([k4]);
    const r4 = await postObservation(a, token, observationBody(scope, k4));
    expect(r4.statusCode, r4.body).toBe(200);

    const plan = await planObservationEventReconciliation(d, { tenantId: scope.identity.tenantId });
    expect(plan.candidates).toEqual([]);
    expect(plan.needsDecision).toEqual([]);
    expect(plan.summary).toEqual({ enqueue_missing_event: 0, bind_existing_event: 0 });
    expect(plan.unlinkedRows).toBe(0);

    // Every goal-linked row of the tenant points at a real outbox envelope.
    const rows = await d.select().from(spedGoalObservations).where(eq(spedGoalObservations.tenantId, scope.identity.tenantId));
    expect(rows.length).toBe(6); // k1, k2 x2, k3 (assigned), correction of k1, k4
    for (const row of rows) {
      expect(row.goalId, row.sourceEventId).toBeTruthy();
      expect(row.recordedEventId, row.sourceEventId).toBeTruthy();
      const [env] = await d
        .select()
        .from(spedOutbox)
        .where(and(eq(spedOutbox.tenantId, scope.identity.tenantId), eq(sql`${spedOutbox.envelope}->>'id'`, row.recordedEventId!)));
      expect(env, `envelope ${row.recordedEventId} for ${row.sourceEventId}`).toBeTruthy();
      expect((env!.envelope as { payload: { observationId: string } }).payload.observationId).toBe(row.id);
    }
  }, 30_000);
});
