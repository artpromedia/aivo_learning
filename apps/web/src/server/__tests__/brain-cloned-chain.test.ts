/**
 * brain.cloned chain — proves the per-learner Brain Clone instantiation pipeline end-to-end on the
 * durable spine:
 *   1. createBrainClone instantiates the brain_states row + initial snapshot AND publishing
 *      EVENTS.BRAIN_CLONED persists it to event_log (the auditable spine).
 *   2. the durable "brain-cloned-initializer" consumer produces its real side-effect exactly once: a
 *      FERPA audit entry + a seeded unified decision trace + a follow-on DECISION_TRACED event.
 *   3. redelivering the SAME event id does NOT repeat any side-effect (idempotency via the consumer
 *      offset + the idempotent trace seed).
 *
 * Self-contained: registers only this chain's consumer (no bootstrap import — other consumers may not
 * be wired). Runs on in-memory PGlite with real migrations.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent, type BrainClonedPayload } from "../events/types";
import { dispatchLocal, _resetSubscribers } from "../events/bus";
import {
  createBrainClone,
  registerBrainClonedConsumer,
  _resetBrainClonedConsumer,
  initialCloneTraceId,
} from "../services/brain/cloneEvents";

const T = "tenant-brain-cloned";
const LEARNER = "learner-bc-1";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetBrainClonedConsumer(); // allow a fresh wire after the subscriber reset
  registerBrainClonedConsumer(); // ONLY this chain's consumer
});
afterEach(() => {
  _resetSubscribers();
  _resetBrainClonedConsumer();
});

describe("brain.cloned chain — createBrainClone + durable initializer", () => {
  it("creates the clone, persists brain.cloned to event_log, and seeds the downstream exactly once", async () => {
    const created = await createBrainClone(db, {
      tenantId: T,
      learnerId: LEARNER,
      functioningLevel: "SUPPORTED",
      masteryLevels: { reading: 0.4, math: 0.3 },
    });

    // (a) the clone row exists, pre-review (teach gate closed).
    const [state] = await db
      .select()
      .from(s.brainStates)
      .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)));
    expect(state).toBeTruthy();
    expect(state.approvalStatus).toBe("pending_parent_review");
    expect(state.version).toBe(1);
    expect(created.brainStateId).toBe(state.id);

    // initial_clone snapshot written (append-only history).
    const snaps = await db
      .select()
      .from(s.brainStateSnapshots)
      .where(and(eq(s.brainStateSnapshots.tenantId, T), eq(s.brainStateSnapshots.learnerId, LEARNER)));
    expect(snaps).toHaveLength(1);
    expect(snaps[0].trigger).toBe("initial_clone");

    // (1) publishing persisted the event to event_log.
    const logged = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.BRAIN_CLONED)));
    expect(logged).toHaveLength(1);
    const payload = logged[0].payload as unknown as BrainClonedPayload;
    expect(payload.learnerId).toBe(LEARNER);
    expect(payload.brainStateId).toBe(state.id);
    expect(payload.snapshotId).toBe(snaps[0].id);
    expect(payload.approvalStatus).toBe("pending_parent_review");

    // (2) the durable consumer ran exactly once (committed one offset).
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(
        and(
          eq(s.eventConsumerOffsets.consumerId, "brain-cloned-initializer"),
          eq(s.eventConsumerOffsets.eventId, logged[0].id),
        ),
      );
    expect(offsets).toHaveLength(1);

    // side-effect A: FERPA audit entry for the instantiation.
    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "initialize_brain_clone")));
    expect(audits).toHaveLength(1);
    expect(audits[0].subjectId).toBe(LEARNER);

    // side-effect B: a unified decision trace seeded for the new clone.
    const traceId = initialCloneTraceId(LEARNER);
    const traces = await db
      .select()
      .from(s.decisionTraces)
      .where(
        and(
          eq(s.decisionTraces.tenantId, T),
          eq(s.decisionTraces.learnerId, LEARNER),
          eq(s.decisionTraces.decision, `instantiate brain clone (${traceId})`),
        ),
      );
    expect(traces).toHaveLength(1);
    expect(traces[0].sourceEventIds).toContain(logged[0].id);

    // side-effect C: a follow-on DECISION_TRACED event announced on the spine.
    const followOn = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.DECISION_TRACED)));
    expect(followOn).toHaveLength(1);
    expect((followOn[0].payload as { traceId?: string }).traceId).toBe(traceId);
  });

  it("does NOT repeat the side-effect when the same event id is redelivered (idempotency)", async () => {
    await createBrainClone(db, {
      tenantId: T,
      learnerId: LEARNER,
      functioningLevel: "STANDARD",
    });

    const [logged] = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.BRAIN_CLONED)));
    expect(logged).toBeTruthy();

    // Rebuild the exact same event (same id) and redeliver it twice.
    const event: AivoEvent = {
      id: logged.id,
      type: EVENTS.BRAIN_CLONED,
      tenantId: logged.tenantId,
      subjectId: logged.subjectId,
      source: logged.source,
      payload: logged.payload as Record<string, unknown>,
      occurredAt: logged.occurredAt,
    };
    await dispatchLocal(db, event);
    await dispatchLocal(db, event);

    // audit, decision trace, and follow-on event each remain singular.
    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "initialize_brain_clone")));
    expect(audits).toHaveLength(1);

    const traces = await db
      .select()
      .from(s.decisionTraces)
      .where(and(eq(s.decisionTraces.tenantId, T), eq(s.decisionTraces.learnerId, LEARNER)));
    expect(traces).toHaveLength(1);

    const followOn = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.DECISION_TRACED)));
    expect(followOn).toHaveLength(1);

    // exactly one committed offset for this consumer + event.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(
        and(
          eq(s.eventConsumerOffsets.consumerId, "brain-cloned-initializer"),
          eq(s.eventConsumerOffsets.eventId, logged.id),
        ),
      );
    expect(offsets).toHaveLength(1);
  });
});
