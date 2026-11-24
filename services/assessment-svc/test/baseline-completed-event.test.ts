/**
 * assessment.baseline.completed from the SERVER-SCORED completion path
 * (services/baseline-completed-event.ts, services/durable-events.ts).
 *
 * The web BFF's client-scored POST /api/learners/:id/baseline is retired and
 * was the event's only publisher. These cases pin its replacement:
 *
 *   - the payload is the unchanged AssessmentBaselineCompletedPayload
 *     (learnerId, baselineId, score, total, domainScores, functioningLevel)
 *     that the web consumers read, scored from the server's own answers;
 *   - delivery is a durable publish on the web spine subject
 *     (aivo.events.assessment.baseline.completed) in the spine's envelope,
 *     with a JetStream PubAck and the idempotency key as broker msgID; no
 *     broker / no ack is retryable, never a silent success;
 *   - (DB) a finalize enqueues EXACTLY ONE row in the same transaction; a
 *     retried or concurrent finalize enqueues nothing more; the drain hands
 *     the spine the frame the web's decodeEvent reads; a PreK observational
 *     completion enqueues exactly one too, and its replay none.
 *
 * DB cases skip without a database on ordinary runs (FAIL under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); they need the reviewed v2 bank imported,
 * like the other baseline suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture } from "./helpers/baseline-run.js";
import {
  BASELINE_COMPLETED_AUDIENCE,
  BASELINE_COMPLETED_SUBJECT,
  baselineCompletedIdempotencyKey,
  baselineCompletedPayload,
} from "../src/services/baseline-completed-event.js";
import { durableEventFrame, publishDurableEvent } from "../src/services/durable-events.js";
import { deliverAssessmentOutboxRow } from "../src/services/outbox-delivery.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

/** A broker double that records every JetStream publish and acks it. */
function recordingBroker(ack: unknown = { stream: "AIVO_EVENTS", seq: 7 }) {
  const published: Array<{ subject: string; frame: any; msgID: string }> = [];
  let closed = 0;
  const connect = (async () => ({
    jetstream: () => ({
      publish: async (subject: string, data: Uint8Array, opts: { msgID: string }) => {
        published.push({ subject, frame: JSON.parse(new TextDecoder().decode(data)), msgID: opts.msgID });
        return ack;
      },
    }),
    close: async () => {
      closed += 1;
    },
  })) as any;
  return { connect, published, closed: () => closed };
}

async function withNatsUrl<T>(fn: () => Promise<T>): Promise<T> {
  const prior = process.env.NATS_URL;
  process.env.NATS_URL = "nats://test-only";
  try {
    return await fn();
  } finally {
    if (prior === undefined) delete process.env.NATS_URL;
    else process.env.NATS_URL = prior;
  }
}

// ── pure contract ───────────────────────────────────────────────────────────

test("the payload keeps the consumers' contract, scored from the server's answers", () => {
  const items: Record<string, { subjectId?: string | null; role?: string | null }> = {
    r1: { subjectId: "reading" },
    r2: { subjectId: "reading" },
    m1: { subjectId: "math" },
    m2: { subjectId: "math" },
    sel: { subjectId: "social", role: "sel_task" },
    loose: {},
  };
  const payload = baselineCompletedPayload({
    learnerId: "learner-1",
    sessionId: "session-1",
    answers: [
      { itemId: "r1", correct: true },
      { itemId: "r2", correct: false },
      { itemId: "m1", correct: true },
      // A skip (and an access barrier, which rides as one) is never a wrong answer.
      { itemId: "m2", correct: false, skipped: true },
      // An SEL task is never scored evidence.
      { itemId: "sel", correct: true },
      { itemId: "loose", correct: true },
    ],
    itemFor: (id) => items[id],
    functioningLevel: "SUPPORTED",
  });
  assert.deepEqual(payload, {
    learnerId: "learner-1",
    baselineId: "session-1",
    score: 3,
    total: 4,
    domainScores: { reading: 1, math: 1, general: 1 },
    functioningLevel: "SUPPORTED",
  });
  assert.deepEqual(Object.keys(payload).sort(), ["baselineId", "domainScores", "functioningLevel", "learnerId", "score", "total"]);
});

test("a run with no scored answer reports the retired route's overall shape and the neutral level", () => {
  const payload = baselineCompletedPayload({
    learnerId: "l",
    sessionId: "s",
    answers: [],
    itemFor: () => undefined,
    functioningLevel: null,
  });
  assert.deepEqual(payload.domainScores, { overall: 0 });
  assert.equal(payload.score, 0);
  assert.equal(payload.total, 0);
  assert.equal(payload.functioningLevel, "STANDARD");
  assert.equal(BASELINE_COMPLETED_SUBJECT, "aivo.events.assessment.baseline.completed");
  assert.equal(BASELINE_COMPLETED_AUDIENCE, "jetstream:aivo.events.assessment.baseline.completed");
  assert.equal(baselineCompletedIdempotencyKey("s"), "assessment_baseline_completed:s");
});

test("the spine frame is the web envelope, keyed on the outbox row id", () => {
  const frame = durableEventFrame(
    {
      id: "row-1",
      tenantId: "tenant-1",
      learnerId: "learner-1",
      eventType: "assessment.baseline.completed",
      payload: { learnerId: "learner-1" },
      idempotencyKey: "assessment_baseline_completed:s",
      correlationId: null,
    },
    new Date("2026-11-24T00:00:00.000Z"),
  );
  assert.deepEqual(frame, {
    id: "row-1",
    type: "assessment.baseline.completed",
    tenantId: "tenant-1",
    learnerId: "learner-1",
    subjectId: "learner-1",
    source: "assessment-svc",
    payload: { learnerId: "learner-1" },
    idempotencyKey: "assessment_baseline_completed:s",
    correlationId: null,
    occurredAt: "2026-11-24T00:00:00.000Z",
    at: "2026-11-24T00:00:00.000Z",
  });
});

test("the durable publish needs a persisted PubAck and a broker; it carries the idempotency key as msgID", async () => {
  await withNatsUrl(async () => {
    const broker = recordingBroker();
    await publishDurableEvent(BASELINE_COMPLETED_SUBJECT, { id: "x" }, "key-1", broker.connect);
    assert.deepEqual(broker.published, [{ subject: BASELINE_COMPLETED_SUBJECT, frame: { id: "x" }, msgID: "key-1" }]);
    assert.equal(broker.closed(), 1);
    await assert.rejects(
      publishDurableEvent(BASELINE_COMPLETED_SUBJECT, {}, "key-1", recordingBroker({}).connect),
      /durable_event_ack_invalid/,
    );
    await assert.rejects(publishDurableEvent("aivo.events.>", {}, "key-1", broker.connect), /identity_invalid/);
  });
  const prior = process.env.NATS_URL;
  delete process.env.NATS_URL;
  try {
    await assert.rejects(
      publishDurableEvent(BASELINE_COMPLETED_SUBJECT, {}, "key-1", recordingBroker().connect),
      /durable_event_broker_unconfigured/,
    );
  } finally {
    if (prior !== undefined) process.env.NATS_URL = prior;
  }
});

test("the outbox deliverer routes spine rows to the durable publish; a failure is retryable", async () => {
  const row = {
    id: "row-2",
    tenantId: "t",
    learnerId: "l",
    eventType: "assessment.baseline.completed",
    payload: { learnerId: "l" },
    audience: BASELINE_COMPLETED_AUDIENCE,
    targetPath: null,
    correlationId: null,
    causationId: null,
    idempotencyKey: "assessment_baseline_completed:s2",
    attempts: 0,
  };
  await withNatsUrl(async () => {
    const broker = recordingBroker();
    assert.deepEqual(await deliverAssessmentOutboxRow(row, { connect: broker.connect }), { ok: true });
    assert.equal(broker.published.length, 1);
    assert.equal(broker.published[0].subject, BASELINE_COMPLETED_SUBJECT);
    assert.equal(broker.published[0].msgID, row.idempotencyKey);
    assert.equal(broker.published[0].frame.id, row.id);
    const lost = await deliverAssessmentOutboxRow(row, { connect: recordingBroker({}).connect });
    assert.deepEqual(lost, { ok: false, error: "durable_event_ack_invalid", retryable: true });
  });
  const prior = process.env.NATS_URL;
  delete process.env.NATS_URL;
  try {
    const unconfigured = await deliverAssessmentOutboxRow(row, { connect: recordingBroker().connect });
    assert.deepEqual(unconfigured, { ok: false, error: "durable_event_broker_unconfigured", retryable: true });
  } finally {
    if (prior !== undefined) process.env.NATS_URL = prior;
  }
});

// ── through the real routes against Postgres ───────────────────────────────

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Baseline-completed-event Tenant");
});

after(async () => {
  if (SKIP) return;
  await fx.cleanup();
});

const completedRows = (sessionId: string) =>
  fx.rows<{ id: string; event_type: string; audience: string; status: string; tenant_id: string; learner_id: string; payload: any; idempotency_key: string }>(
    sql`SELECT id, event_type, audience, status, tenant_id, learner_id, payload, idempotency_key
          FROM adaptive_event_outbox
         WHERE event_type = 'assessment.baseline.completed' AND aggregate_id = ${sessionId}`,
  );

test("a finalize enqueues exactly one completion event, atomically; a retry enqueues nothing more", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId, answers } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  assert.deepEqual(await completedRows(sessionId), [], "nothing is announced before the finalize commits");

  const res = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(res.statusCode, 200, res.body);
  const rows = await completedRows(sessionId);
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert.equal(row.audience, BASELINE_COMPLETED_AUDIENCE);
  assert.equal(row.status, "pending");
  assert.equal(row.tenant_id, fx.tenantId);
  assert.equal(row.learner_id, learnerId);
  assert.equal(row.idempotency_key, baselineCompletedIdempotencyKey(sessionId));
  assert.equal(row.payload.learnerId, learnerId);
  assert.equal(row.payload.baselineId, sessionId);
  assert.equal(row.payload.functioningLevel, "STANDARD");
  assert.ok(Number.isInteger(row.payload.score) && Number.isInteger(row.payload.total));
  assert.ok(row.payload.total > 0 && row.payload.total <= answers.length, "scored answers of this run");
  assert.ok(row.payload.score <= row.payload.total);
  const domainTotal = Object.values(row.payload.domainScores as Record<string, number>).reduce((a, b) => a + b, 0);
  assert.equal(domainTotal, row.payload.score, "domain scores are the run's correct answers by subject");

  const retry = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(retry.statusCode, 200, retry.body);
  assert.equal((retry.json() as { alreadyFinalized: boolean }).alreadyFinalized, true);
  assert.equal((await completedRows(sessionId)).length, 1, "a replayed finalize announces nothing new");
});

test("concurrent finalizes of one run enqueue one completion event", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  const results = await Promise.all([1, 2, 3].map(() => fx.finalize(learnerId, fx.parentToken, sessionId)));
  for (const r of results) assert.equal(r.statusCode, 200, r.body);
  assert.equal((await completedRows(sessionId)).length, 1);
});

test("the drain publishes the completion on the spine in the envelope the web consumers read", { skip: SKIP }, async () => {
  const { drainAdaptiveOutboxOnce } = await import("@aivo/db");
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  assert.equal((await fx.finalize(learnerId, fx.parentToken, sessionId)).statusCode, 200);
  const [row] = await completedRows(sessionId);

  const broker = recordingBroker();
  const stats = await withNatsUrl(() =>
    drainAdaptiveOutboxOnce(fx.db, {
      sourceService: "assessment-svc",
      idempotencyKeys: [row.idempotency_key],
      deliver: (r) => deliverAssessmentOutboxRow(r, { connect: broker.connect }),
    }),
  );
  assert.equal(stats.delivered, 1);
  assert.equal(broker.published.length, 1);
  const [sent] = broker.published;
  assert.equal(sent.subject, "aivo.events.assessment.baseline.completed");
  assert.equal(sent.msgID, row.idempotency_key);
  // What apps/web/src/server/events/transport.ts decodeEvent + the durable
  // consumers read: id (claim key), type, tenantId, subjectId, source,
  // payload, occurredAt.
  assert.equal(sent.frame.id, row.id);
  assert.equal(sent.frame.type, "assessment.baseline.completed");
  assert.equal(sent.frame.tenantId, fx.tenantId);
  assert.equal(sent.frame.subjectId, learnerId);
  assert.equal(sent.frame.source, "assessment-svc");
  assert.ok(!Number.isNaN(new Date(sent.frame.occurredAt).getTime()));
  assert.deepEqual(sent.frame.payload, row.payload);
  assert.equal((await completedRows(sessionId))[0].status, "delivered");
});

test("a PreK observational completion enqueues one completion event; its replay none", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner({ gradeLevel: "PreK" });
  const first = await fx.start(learnerId, fx.parentToken);
  assert.equal(first.statusCode, 200, first.body);
  const body = first.json() as { sessionId: string; done: boolean; resumed: boolean; mode: string };
  assert.equal(body.done, true);
  assert.equal(body.resumed, false);
  const rows = await completedRows(body.sessionId);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].payload, {
    learnerId,
    baselineId: body.sessionId,
    score: 0,
    total: 0,
    domainScores: { overall: 0 },
    functioningLevel: "STANDARD",
  });

  const again = await fx.start(learnerId, fx.parentToken);
  assert.equal(again.statusCode, 200, again.body);
  assert.equal((again.json() as { sessionId: string; resumed: boolean }).resumed, true);
  assert.equal((again.json() as { sessionId: string }).sessionId, body.sessionId);
  assert.equal((await completedRows(body.sessionId)).length, 1);
});
