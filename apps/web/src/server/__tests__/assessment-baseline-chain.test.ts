/**
 * assessment.baseline.completed → clone-readiness chain (services/assessment/baselineEvents.ts).
 *
 * Proves the production guarantees for this PRD chain end-to-end on in-memory PGlite:
 *   1. publishBaselineCompleted persists the event to event_log (the durable spine).
 *   2. The durable consumer ("assessment-baseline-readiness") produces its real side-effect exactly
 *      once: a FERPA audit entry + a clone-readiness decision trace + a follow-on DECISION_TRACED event.
 *   3. A redelivery of the SAME event id does NOT repeat the side-effect (idempotency).
 *
 * Self-contained: registers only this chain's consumer (no bootstrap import — other consumers may not
 * be wired yet). Follows event-durability.test.ts (createTestDb, _resetSubscribers, dispatchLocal).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AssessmentBaselineCompletedPayload, type AivoEvent } from "../events/types";
import { bridgeFromTransport, dispatchLocal, _resetSubscribers } from "../events/bus";
import { createInMemoryTransport, subjectFor } from "../events/transport";
import {
  publishBaselineCompleted,
  registerBaselineCompletedConsumer,
  _resetBaselineConsumerForTests,
} from "../services/assessment/baselineEvents";

const T = "tenant-baseline-chain";
const LEARNER = "learner-baseline-1";

const PAYLOAD = {
  tenantId: T,
  learnerId: LEARNER,
  baselineId: "baseline-xyz",
  score: 18,
  total: 20,
  domainScores: { reading: 9, math: 9 },
  functioningLevel: "ADVANCED",
} as const;

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetBaselineConsumerForTests();
});
afterEach(() => {
  _resetSubscribers();
  _resetBaselineConsumerForTests();
});

async function readinessTraces() {
  return db
    .select()
    .from(s.decisionTraces)
    .where(
      and(
        eq(s.decisionTraces.tenantId, T),
        eq(s.decisionTraces.learnerId, LEARNER),
        eq(s.decisionTraces.subject, "Brain Clone Readiness"),
      ),
    );
}

async function baselineAudits() {
  return db
    .select()
    .from(s.auditEvents)
    .where(
      and(
        eq(s.auditEvents.tenantId, T),
        eq(s.auditEvents.subjectId, LEARNER),
        eq(s.auditEvents.action, "baseline_completed"),
      ),
    );
}

describe("assessment.baseline.completed chain", () => {
  it("publishing persists the event to event_log", async () => {
    registerBaselineCompletedConsumer();
    const event = await publishBaselineCompleted(db, { ...PAYLOAD });

    const logged = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.ASSESSMENT_BASELINE_COMPLETED)));
    expect(logged).toHaveLength(1);
    expect(logged[0].id).toBe(event.id);
    expect(logged[0].subjectId).toBe(LEARNER);
    const payload = logged[0].payload as AssessmentBaselineCompletedPayload;
    expect(payload.baselineId).toBe("baseline-xyz");
    expect(payload.functioningLevel).toBe("ADVANCED");
  });

  it("the durable consumer produces its side-effect exactly once", async () => {
    registerBaselineCompletedConsumer();
    await publishBaselineCompleted(db, { ...PAYLOAD });

    // FERPA audit recorded exactly once.
    const audits = await baselineAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0].outcome).toBe("OK");
    expect((audits[0].details as { baselineId?: string }).baselineId).toBe("baseline-xyz");

    // Clone-readiness decision trace recorded exactly once, tagged with the source event id.
    const traces = await readinessTraces();
    expect(traces).toHaveLength(1);
    expect((traces[0].outcome as { status?: string }).status).toBe("ready_to_build");
    expect(traces[0].confidence).toBe(1);

    // The follow-on DECISION_TRACED event was published to the spine.
    const followOn = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.DECISION_TRACED)));
    expect(followOn).toHaveLength(1);
    expect((followOn[0].payload as { reason?: string }).reason).toBe("baseline_completed");

    // The durable offset was committed for this consumer + event.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(
        and(
          eq(s.eventConsumerOffsets.consumerId, "assessment-baseline-readiness"),
          eq(s.eventConsumerOffsets.eventType, EVENTS.ASSESSMENT_BASELINE_COMPLETED),
        ),
      );
    expect(offsets).toHaveLength(1);
  });

  it("redelivery of the same event id does NOT repeat the side-effect (idempotent)", async () => {
    registerBaselineCompletedConsumer();
    // First delivery happens inside publish (fan-out). Capture the built event to redeliver it.
    const event = await publishBaselineCompleted(db, { ...PAYLOAD });

    // Redeliver the SAME event id twice more.
    await dispatchLocal(db, event as unknown as AivoEvent);
    await dispatchLocal(db, event as unknown as AivoEvent);

    // Still exactly one audit + one readiness trace despite three deliveries.
    expect(await baselineAudits()).toHaveLength(1);
    expect(await readinessTraces()).toHaveLength(1);

    // Still exactly one follow-on DECISION_TRACED event (no duplicate downstream publishes).
    const followOn = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.DECISION_TRACED)));
    expect(followOn).toHaveLength(1);

    // And a single committed offset.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(eq(s.eventConsumerOffsets.consumerId, "assessment-baseline-readiness"));
    expect(offsets).toHaveLength(1);
  });

  it("the server-scored finalize's spine frame (assessment-svc) reaches the consumer through the transport bridge exactly once", async () => {
    // The production producer since the client-scored route was retired:
    // assessment-svc's outbox drain publishes this frame (its
    // services/durable-events.ts durableEventFrame) on
    // aivo.events.assessment.baseline.completed. The id is its outbox row id.
    registerBaselineCompletedConsumer();
    const transport = createInMemoryTransport({ contract: "jetstream" });
    await bridgeFromTransport(db, transport);
    const frame = {
      id: "0b8f7a9e-2c51-4d1e-9a51-6f0b6c1d2e3f",
      type: EVENTS.ASSESSMENT_BASELINE_COMPLETED,
      tenantId: T,
      learnerId: LEARNER,
      subjectId: LEARNER,
      source: "assessment-svc",
      payload: {
        learnerId: LEARNER,
        baselineId: "7c1d3e5f-0000-4000-8000-000000000001",
        score: 7,
        total: 12,
        domainScores: { reading: 3, math: 4 },
        functioningLevel: "STANDARD",
      },
      idempotencyKey: "assessment_baseline_completed:7c1d3e5f-0000-4000-8000-000000000001",
      correlationId: null,
      occurredAt: "2026-11-24T00:00:00.000Z",
      at: "2026-11-24T00:00:00.000Z",
    };
    const data = new TextEncoder().encode(JSON.stringify(frame));
    // A broker redelivery of the same frame is a no-op.
    await transport.publish(subjectFor(EVENTS.ASSESSMENT_BASELINE_COMPLETED), data);
    await transport.publish(subjectFor(EVENTS.ASSESSMENT_BASELINE_COMPLETED), data);

    const audits = await baselineAudits();
    expect(audits).toHaveLength(1);
    expect((audits[0].details as { baselineId?: string }).baselineId).toBe(frame.payload.baselineId);
    const traces = await readinessTraces();
    expect(traces).toHaveLength(1);
    expect(traces[0].sourceEventIds).toEqual([frame.id]);
    expect((traces[0].signal as { detail?: string }).detail).toBe("7/12 (58%)");
  });
});

describe("assessment.baseline.completed → brain.cloned (production trigger)", () => {
  async function clones() {
    return db
      .select()
      .from(s.brainStates)
      .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)));
  }
  async function brainClonedEvents() {
    return db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.BRAIN_CLONED)));
  }

  it("does NOT instantiate a clone when the learner has no active consent (COPPA gate)", async () => {
    registerBaselineCompletedConsumer();
    await publishBaselineCompleted(db, { ...PAYLOAD });
    expect(await clones()).toHaveLength(0);
    expect(await brainClonedEvents()).toHaveLength(0);
  });

  it("instantiates exactly one clone + publishes brain.cloned when consent is active", async () => {
    await db
      .insert(s.consents)
      .values({ tenantId: T, learnerId: LEARNER, guardianId: "guardian-1", status: "active" });
    registerBaselineCompletedConsumer();

    const event = await publishBaselineCompleted(db, { ...PAYLOAD });

    const created = await clones();
    expect(created).toHaveLength(1);
    expect(created[0].approvalStatus).toBe("pending_parent_review"); // born gated, cannot teach yet
    expect(created[0].functioningLevel).toBe("ADVANCED");

    const cloned = await brainClonedEvents();
    expect(cloned).toHaveLength(1);
    expect((cloned[0].payload as { brainStateId?: string }).brainStateId).toBe(created[0].id);

    // Idempotent: redelivering the same baseline event must NOT build a second clone.
    await dispatchLocal(db, event as unknown as AivoEvent);
    expect(await clones()).toHaveLength(1);
    expect(await brainClonedEvents()).toHaveLength(1);

    // And a brand-new baseline completion (distinct event) still won't double-build (clone exists).
    await publishBaselineCompleted(db, { ...PAYLOAD });
    expect(await clones()).toHaveLength(1);
  });
});
