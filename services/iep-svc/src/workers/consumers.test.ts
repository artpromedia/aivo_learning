/**
 * F10 — durable evidence ingestion integration tests (real Postgres via
 * `AIVO_TEST_DATABASE_URL`, skip cleanly when unset; the shared
 * `vitest.config.ts` globalSetup migrates the scratch database once).
 * Drives the REAL `POST /api/iep/internal/events` route through
 * `buildApp(db).inject()` — the exact surface a producer's transactional
 * outbox delivers to — because the regression under test is transactional
 * (claim + ingest must commit or roll back together) and a fake
 * query-builder cannot exercise that.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, like } from "drizzle-orm";
import { spedEventConsumers, spedGoalObservations, spedIepPlans, spedIepVersions } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { setupTestStack, type TestStack } from "../routes/__tests__/helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

// Off-production receiver fallback (@aivo/security internal-service-token).
const SERVICE_TOKEN = "aivo-internal-dev-token";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

/** Plan-with-active-version fixture (same shape apply-saga-runner.test.ts seeds). */
async function seedActivePlan(db: TestStack["db"]) {
  const tenantId = crypto.randomUUID();
  const learnerId = crypto.randomUUID();
  return activatePlanFor(db, tenantId, learnerId);
}

/** Activate an IEP plan for an EXISTING (tenant, learner) — the "plan activated later" step. */
async function activatePlanFor(db: TestStack["db"], tenantId: string, learnerId: string) {
  const districtId = crypto.randomUUID();
  const schoolId = crypto.randomUUID();
  const actorId = crypto.randomUUID();

  const [plan] = await db
    .insert(spedIepPlans)
    .values({ tenantId, districtId, schoolId, learnerId, lifecycleState: "active", createdBy: actorId })
    .returning();
  const versionId = crypto.randomUUID();
  await db.insert(spedIepVersions).values({
    id: versionId,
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
  });
  await db.update(spedIepPlans).set({ activeVersionId: versionId }).where(eq(spedIepPlans.id, plan!.id));
  return { tenantId, learnerId, planId: plan!.id };
}

function postEvent(app: TestStack["app"], body: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/iep/internal/events",
    headers: { "x-service-token": SERVICE_TOKEN },
    payload: body,
  });
}

async function claimRowsContaining(db: TestStack["db"], key: string) {
  return db
    .select()
    .from(spedEventConsumers)
    .where(and(eq(spedEventConsumers.consumer, "iep-svc.external-evidence"), like(spedEventConsumers.eventId, `%${key}%`)));
}

describe("POST /api/iep/internal/events (durable evidence consumer)", () => {
  it("refuses an unsupported event type BEFORE any write — no claim is burned for a later deploy", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const key = `unsupported-${crypto.randomUUID()}`;
    const res = await postEvent(stack.app, {
      eventType: "some.future_event",
      tenantId: crypto.randomUUID(),
      learnerId: crypto.randomUUID(),
      idempotencyKey: key,
      payload: {},
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ processed: false, reason: "unsupported_event_type", disposition: "refused" });
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(0);
  }, 30_000);

  it("refuses missing tenant/learner BEFORE any write", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const key = `missing-scope-${crypto.randomUUID()}`;
    const res = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      idempotencyKey: key,
      payload: {},
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ processed: false, reason: "missing_tenant_or_learner", disposition: "refused" });
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(0);
  }, 30_000);

  it("rolls the claim back with a failed ingestion (500), so the SAME idempotencyKey still does real work on redelivery", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);
    const key = `retryable-${crypto.randomUUID()}`;

    // Non-uuid tenant makes the plan lookup throw INSIDE the transaction
    // (PG 22P02) after the claim insert — the old code had already committed
    // the claim, so the retry was swallowed as "duplicate" and the evidence
    // was lost forever.
    const failed = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId: "not-a-uuid",
      learnerId,
      idempotencyKey: key,
      payload: { canonicalSourceType: "teacher_assessments" },
    });
    expect(failed.statusCode).toBe(500);
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(0);

    // Corrected redelivery with the SAME producer idempotencyKey completes
    // the work: one observation row, processed:true.
    const retried = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      payload: { canonicalSourceType: "teacher_assessments" },
    });
    expect(retried.statusCode).toBe(200);
    expect(retried.json().processed).toBe(true);

    const rows = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, key)));
    expect(rows).toHaveLength(1);
  }, 30_000);

  it("does NOT burn the claim for a learner without an active plan: the same key does real work once a plan is activated later", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const key = `no-plan-${crypto.randomUUID()}`;
    const body = {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      payload: { newScore: 40 },
    };

    // No IEP plan yet: nothing is written AND nothing is claimed — the
    // refusal is visible in the body, but the key stays free.
    const first = await postEvent(stack.app, body);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ processed: false, reason: "no_active_plan", disposition: "deferred" });
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(0);
    expect(
      await stack.db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, key))),
    ).toHaveLength(0);

    // The plan is activated afterwards; the redelivery of the SAME producer
    // key is not laundered into "duplicate" — it ingests.
    await activatePlanFor(stack.db, tenantId, learnerId);
    const redelivered = await postEvent(stack.app, body);
    expect(redelivered.statusCode).toBe(200);
    expect(redelivered.json().processed).toBe(true);
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(1);
    const rows = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, key)));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.valueRaw).toBe(40);

    // And now it IS a duplicate.
    const again = await postEvent(stack.app, body);
    expect(again.json()).toEqual({ processed: false, reason: "duplicate", disposition: "duplicate" });
  }, 30_000);

  it("answers a deterministic payload conflict / ownership mismatch as {processed:false, reason} (200), never a 500 the producer would retry — claim not burned, nothing written", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);
    const other = await activatePlanFor(stack.db, tenantId, crypto.randomUUID());
    const key = `refusal-${crypto.randomUUID()}`;
    const occurredAt = "2026-09-10T14:00:00.000Z";

    const first = await postEvent(stack.app, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      occurredAt,
      payload: { newScore: 40 },
    });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().processed).toBe(true);
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(1);

    // Same producer key, same learner, a DIFFERENT payload under another
    // event type (so the claim key differs and the core is reached). Verify-
    // round-2 N2: this was a 500 (EvidenceReplayConflictError through the
    // default handler) that every redelivery re-ran until the dead letter.
    const conflicting = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      occurredAt,
      payload: { canonicalSourceType: "teacher_assessments" },
    });
    expect(conflicting.statusCode, conflicting.body).toBe(200);
    expect(conflicting.json()).toEqual({ processed: false, reason: "payload_conflict", disposition: "refused" });
    // The refusal never echoes the stored row.
    expect(conflicting.body).not.toContain("40");

    // Same producer key for ANOTHER learner of the tenant (A05 ownership),
    // again under an event type whose claim key is free.
    const foreign = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId,
      learnerId: other.learnerId,
      idempotencyKey: key,
      occurredAt,
      payload: { canonicalSourceType: "teacher_assessments" },
    });
    expect(foreign.statusCode, foreign.body).toBe(200);
    expect(foreign.json()).toEqual({ processed: false, reason: "ownership_mismatch", disposition: "refused" });
    expect(foreign.body).not.toContain(learnerId);

    // Only the first delivery's claim exists; exactly one row (the first
    // payload) for the key; the foreign learner got nothing.
    const claims = await claimRowsContaining(stack.db, key);
    expect(claims).toHaveLength(1);
    expect(claims[0]!.eventId).toContain(EVENTS.MASTERY_UPDATED);
    const rows = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), like(spedGoalObservations.sourceEventId, `${key}%`)));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.learnerId).toBe(learnerId);
    expect(rows[0]!.valueRaw).toBe(40);
    expect(rows[0]!.sourceKind).toBe("mastery_evidence");

    // The refusal did not consume the key: an IDENTICAL redelivery under the
    // conflicting event type is refused the same way (deterministic), while
    // the original stream's redelivery is a true duplicate.
    const again = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      occurredAt,
      payload: { canonicalSourceType: "teacher_assessments" },
    });
    expect(again.json()).toEqual({ processed: false, reason: "payload_conflict", disposition: "refused" });
    const dup = await postEvent(stack.app, { eventType: EVENTS.MASTERY_UPDATED, tenantId, learnerId, idempotencyKey: key, occurredAt, payload: { newScore: 40 } });
    expect(dup.json()).toEqual({ processed: false, reason: "duplicate", disposition: "duplicate" });
    expect(await claimRowsContaining(stack.db, key)).toHaveLength(1);
  }, 30_000);

  it("treats a true redelivery as a duplicate with exactly one observation row in effect", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);
    const key = `dup-${crypto.randomUUID()}`;
    const body = {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      payload: { newScore: 41.5 },
    };

    const first = await postEvent(stack.app, body);
    expect(first.statusCode).toBe(200);
    expect(first.json().processed).toBe(true);

    const second = await postEvent(stack.app, body);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ processed: false, reason: "duplicate", disposition: "duplicate" });

    const rows = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, key)));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.valueRaw).toBe(41.5);
  }, 30_000);

  it("stores a score-less event as an EXPLICIT unknown (NULL), never 0", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);
    const key = `scoreless-${crypto.randomUUID()}`;
    const res = await postEvent(stack.app, {
      eventType: EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      // AssessmentEvidencePayload carries NO score field at all.
      payload: { canonicalSourceType: "parent_assessments", canonicalSourceId: crypto.randomUUID(), requirementGrade: true },
    });
    expect(res.statusCode).toBe(200);
    const [row] = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, key)));
    expect(row).toBeTruthy();
    expect(row!.valueRaw).toBeNull();
    expect(row!.valueRaw).not.toBe(0);
  }, 30_000);

  it("preserves the producer's ORIGINAL observation time, even for out-of-order delivery", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);
    const later = "2026-09-02T10:00:00.000Z";
    const earlier = "2026-08-15T08:30:00.000Z";
    const keyLater = `ooo-later-${crypto.randomUUID()}`;
    const keyEarlier = `ooo-earlier-${crypto.randomUUID()}`;

    // The LATER event arrives first; the EARLIER one second — each row keeps
    // its own original time instead of collapsing into delivery time.
    for (const [key, occurredAt, newScore] of [
      [keyLater, later, 55],
      [keyEarlier, earlier, 50],
    ] as const) {
      const res = await postEvent(stack.app, {
        eventType: EVENTS.MASTERY_UPDATED,
        tenantId,
        learnerId,
        idempotencyKey: key,
        occurredAt,
        payload: { newScore },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().processed).toBe(true);
    }

    const rows = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), like(spedGoalObservations.sourceEventId, "ooo-%")));
    const byKey = new Map(rows.map((r) => [r.sourceEventId, r]));
    expect(byKey.get(keyLater)!.observedAt.toISOString()).toBe(later);
    expect(byKey.get(keyEarlier)!.observedAt.toISOString()).toBe(earlier);
  }, 30_000);

  it("falls back to receipt time ONLY when the producer sent no original time", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);
    const key = `receipt-${crypto.randomUUID()}`;
    const before = Date.now();
    await postEvent(stack.app, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: key,
      payload: { newScore: 12 },
    });
    const after = Date.now();
    const [row] = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, key)));
    const observed = row!.observedAt.getTime();
    expect(observed).toBeGreaterThanOrEqual(before - 1000);
    expect(observed).toBeLessThanOrEqual(after + 1000);
  }, 30_000);

  it("never assumes independence: unlabeled machine evidence lands in the supported channel with the gap named; a declared channel is carried", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { tenantId, learnerId } = await seedActivePlan(stack.db);

    const unlabeled = `chan-default-${crypto.randomUUID()}`;
    await postEvent(stack.app, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: unlabeled,
      payload: { newScore: 70 },
    });
    const [defaulted] = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, unlabeled)));
    expect(defaulted!.channel).toBe("supported");
    expect(defaulted!.supportDetail).toBe("channel not reported by producer");

    const declared = `chan-declared-${crypto.randomUUID()}`;
    await postEvent(stack.app, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: declared,
      payload: { newScore: 71, channel: "independent" },
    });
    const [independent] = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, declared)));
    expect(independent!.channel).toBe("independent");
    expect(independent!.supportDetail).toBeNull();

    const supported = `chan-supported-${crypto.randomUUID()}`;
    await postEvent(stack.app, {
      eventType: EVENTS.MASTERY_UPDATED,
      tenantId,
      learnerId,
      idempotencyKey: supported,
      payload: { newScore: 72, channel: "supported", supportDetail: "verbal prompt every step" },
    });
    const [supportedRow] = await stack.db
      .select()
      .from(spedGoalObservations)
      .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.sourceEventId, supported)));
    expect(supportedRow!.channel).toBe("supported");
    expect(supportedRow!.supportDetail).toBe("verbal prompt every step");
  }, 30_000);

  it("namespaces the claim by tenant: the same producer key in two tenants is two ingestions, not one", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const a = await seedActivePlan(stack.db);
    const b = await seedActivePlan(stack.db);
    const key = `shared-key-${crypto.randomUUID()}`;
    for (const t of [a, b]) {
      const res = await postEvent(stack.app, {
        eventType: EVENTS.MASTERY_UPDATED,
        tenantId: t.tenantId,
        learnerId: t.learnerId,
        idempotencyKey: key,
        payload: { newScore: 33 },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().processed).toBe(true);
    }
    for (const t of [a, b]) {
      const rows = await stack.db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.tenantId, t.tenantId), eq(spedGoalObservations.sourceEventId, key)));
      expect(rows).toHaveLength(1);
    }
  }, 30_000);
});
