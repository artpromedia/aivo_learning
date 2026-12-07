/**
 * Mastery-signal emitter (ADR 0011): payload shape, level bucketing,
 * flag gating, durable outbox enqueue, and authenticated drain delivery
 * with response inspection (the historic fire-and-forget fetch is gone).
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  buildMasterySignals,
  buildSnapshotSignals,
  deliverLearningOutboxRow,
  emitMasterySignals,
  masteryLevelFromScore,
} from "../src/services/mastery-signal-emitter.js";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2;
});

/** Recording fake of the outbox insert chain used by enqueueAdaptiveEvent. */
function fakeOutboxDb() {
  const rows: Array<Record<string, unknown>> = [];
  return {
    rows,
    db: {
      insert: () => ({
        values: (v: Record<string, unknown>) => {
          rows.push(v);
          return {
            onConflictDoNothing: () => ({
              returning: async () => [{ id: "outbox-1" }],
            }),
          };
        },
      }),
      select: () => ({}),
      update: () => ({}),
    },
  };
}

test("buildMasterySignals carries the metadata the progression rules read", () => {
  const [signal] = buildMasterySignals([
    { skillId: "skl-1", subjectId: "math", before: 0.5, after: 0.7 },
  ]);
  assert.equal(signal!.metric, "mastery_signal");
  assert.equal(signal!.source, "lesson");
  assert.equal(signal!.value, 0.7);
  assert.deepEqual(signal!.metadata, {
    skillId: "skl-1",
    subjectId: "math",
    before: 0.5,
    after: 0.7,
    levelBefore: "approaching",
    levelAfter: "on_grade_level",
  });
});

test("movement and snapshot signals carry only finite confidence in range", () => {
  const values = [undefined, Number.NaN, Infinity, -0.1, 1.1, 0, 0.6, 1];
  const movements = buildMasterySignals(values.map((confidence) => ({
    skillId: "skl-1", subjectId: "math", before: 0.5, after: 0.7, confidence,
  })));
  const snapshots = buildSnapshotSignals(values.map((confidence) => ({
    skillId: "skl-2", score: 0.7, confidence,
  })), { subjectId: "math" });
  for (const signals of [movements, snapshots]) {
    assert.deepEqual(signals.map(({ metadata }) => metadata.confidence), [
      undefined, undefined, undefined, undefined, undefined, 0, 0.6, 1,
    ]);
    assert.ok(signals.slice(0, 5).every(({ metadata }) => !("confidence" in metadata)));
  }
});

test("buildMasterySignals carries explicit goalLinks.skillRefs when the caller supplies them", () => {
  const [signal] = buildMasterySignals([
    {
      skillId: "skl-1",
      subjectId: "math",
      before: 0.5,
      after: 0.7,
      skillRefs: [{ skillGraphId: "math-graph-2026", skillId: "math.fractions.equivalence" }],
    },
  ]);
  assert.deepEqual((signal!.metadata as { goalLinks?: unknown }).goalLinks, {
    skillRefs: [{ skillGraphId: "math-graph-2026", skillId: "math.fractions.equivalence" }],
  });
});

test("buildMasterySignals omits goalLinks entirely when no skillRefs are supplied (never derived)", () => {
  const [withoutField] = buildMasterySignals([
    { skillId: "skl-1", subjectId: "math", before: 0.5, after: 0.7 },
  ]);
  assert.equal(Object.prototype.hasOwnProperty.call(withoutField!.metadata, "goalLinks"), false);

  const [withEmptyArray] = buildMasterySignals([
    { skillId: "skl-1", subjectId: "math", before: 0.5, after: 0.7, skillRefs: [] },
  ]);
  assert.equal(Object.prototype.hasOwnProperty.call(withEmptyArray!.metadata, "goalLinks"), false);
});

test("masteryLevelFromScore buckets match the canonical web thresholds", () => {
  assert.equal(masteryLevelFromScore(0.9), "stretching");
  assert.equal(masteryLevelFromScore(0.65), "on_grade_level");
  assert.equal(masteryLevelFromScore(0.5), "approaching");
  assert.equal(masteryLevelFromScore(0.2), "emerging");
  assert.equal(masteryLevelFromScore(0.1), "not_started");
  assert.equal(masteryLevelFromScore(0), "not_started");
});

test("emitMasterySignals enqueues ONE durable outbox row (no direct fetch)", async () => {
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "1";
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  const { db, rows } = fakeOutboxDb();

  await emitMasterySignals({
    db: db as never,
    tenantId: "t-1",
    learnerId: "lrn-1",
    sessionId: "sess-1",
    movements: [{ skillId: "skl-1", subjectId: "math", before: 0.5, after: 0.7 }],
    currentProfile: {
      deliveryLevel: "3",
      gradeBand: "5",
      baselineCompletedAt: "2026-01-01T00:00:00.000Z",
    },
  });

  assert.equal(fetchCalls, 0); // durable path — the drain worker delivers
  assert.equal(rows.length, 1);
  const row = rows[0]!;
  assert.equal(row.eventType, "learning.mastery_signals");
  assert.equal(row.audience, "recommendation-svc");
  assert.equal(row.targetPath, "/api/recommendations/candidates");
  assert.equal(row.sourceService, "learning-svc");
  assert.equal(row.tenantId, "t-1");
  assert.equal(row.idempotencyKey, "mastery-signals:sess-1");
  const payload = row.payload as { learnerId: string; tenantId: string; signals: unknown[] };
  assert.equal(payload.learnerId, "lrn-1");
  assert.equal(payload.tenantId, "t-1");
  assert.equal(payload.signals.length, 1);
});

test("emitMasterySignals threads explicit skillRefs through to the enqueued signal's goalLinks", async () => {
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "1";
  const { db, rows } = fakeOutboxDb();

  await emitMasterySignals({
    db: db as never,
    tenantId: "t-1",
    learnerId: "lrn-1",
    sessionId: "sess-2",
    movements: [
      {
        skillId: "skl-1",
        subjectId: "math",
        before: 0.5,
        after: 0.7,
        skillRefs: [{ skillGraphId: "math-graph-2026", skillId: "math.fractions.equivalence" }],
      },
    ],
  });

  assert.equal(rows.length, 2);
  const recRow = rows.find((r) => r.audience === "recommendation-svc")!;
  const iepRow = rows.find((r) => r.audience === "iep-svc")!;
  assert.ok(recRow && iepRow);
  const payload = recRow.payload as { signals: Array<{ metadata: { goalLinks?: unknown } }> };
  assert.deepEqual(payload.signals[0]!.metadata.goalLinks, {
    skillRefs: [{ skillGraphId: "math-graph-2026", skillId: "math.fractions.equivalence" }],
  });
  assert.equal(iepRow.eventType, "brain.mastery.updated");
  assert.equal(iepRow.targetPath, "/api/iep/internal/events");
  const iepEnvelope = iepRow.payload as {
    eventType: string;
    idempotencyKey: string;
    payload: { scale: string; unit: string; newScore: number; goalLinks: unknown };
  };
  assert.equal(iepEnvelope.eventType, "brain.mastery.updated");
  assert.equal(iepEnvelope.payload.scale, "probability_0_1");
  assert.equal(iepEnvelope.payload.unit, "mastery_probability");
  assert.equal(iepEnvelope.payload.newScore, 0.7);
  assert.deepEqual(iepEnvelope.payload.goalLinks, {
    skillRefs: [{ skillGraphId: "math-graph-2026", skillId: "math.fractions.equivalence" }],
  });
});

test("emitMasterySignals is a no-op when the flag is explicitly off or nothing moved", async () => {
  const { db, rows } = fakeOutboxDb();
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "0";
  await emitMasterySignals({
    db: db as never,
    tenantId: "t-1",
    learnerId: "lrn-1",
    movements: [{ skillId: "s", subjectId: "m", before: 0, after: 0.5 }],
  });
  process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2 = "1";
  await emitMasterySignals({ db: db as never, tenantId: "t-1", learnerId: "lrn-1", movements: [] });
  assert.equal(rows.length, 0);
});

test("deliverLearningOutboxRow sends service auth headers and succeeds on 2xx", async () => {
  const captured: Array<{ url: string; headers: Record<string, string> }> = [];
  globalThis.fetch = (async (url: any, init: any) => {
    captured.push({ url: String(url), headers: init.headers });
    return new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  const result = await deliverLearningOutboxRow({
    id: "o1",
    tenantId: "t-1",
    learnerId: "lrn-1",
    eventType: "learning.mastery_signals",
    payload: { learnerId: "lrn-1", tenantId: "t-1", signals: [] },
    audience: "recommendation-svc",
    targetPath: "/api/recommendations/candidates",
    correlationId: "corr-1",
    causationId: null,
    idempotencyKey: "mastery-signals:sess-1",
    attempts: 0,
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(captured.length, 1);
  const headers = captured[0]!.headers;
  // The canonical internal service contract: identity + audience + scope.
  assert.ok(headers["x-service-token"], "must present the service secret");
  assert.equal(headers["x-internal-service"], "learning-svc");
  assert.equal(headers["x-aivo-audience"], "recommendation-svc");
  assert.equal(headers["x-tenant-id"], "t-1");
  assert.equal(headers["x-idempotency-key"], "mastery-signals:sess-1");
});

test("deliverLearningOutboxRow inspects non-2xx: 401 dead-letters, 503 retries", async () => {
  globalThis.fetch = (async () =>
    new Response("denied", { status: 401 })) as typeof fetch;
  const denied = await deliverLearningOutboxRow({
    id: "o1",
    tenantId: "t-1",
    learnerId: "lrn-1",
    eventType: "learning.mastery_signals",
    payload: {},
    audience: "recommendation-svc",
    targetPath: "/api/recommendations/candidates",
    correlationId: null,
    causationId: null,
    idempotencyKey: "k1",
    attempts: 0,
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.equal(denied.retryable, false); // auth failure is not retryable
    assert.match(denied.error, /401/);
  }

  globalThis.fetch = (async () =>
    new Response("busy", { status: 503 })) as typeof fetch;
  const busy = await deliverLearningOutboxRow({
    id: "o2",
    tenantId: "t-1",
    learnerId: "lrn-1",
    eventType: "learning.mastery_signals",
    payload: {},
    audience: "recommendation-svc",
    targetPath: "/api/recommendations/candidates",
    correlationId: null,
    causationId: null,
    idempotencyKey: "k2",
    attempts: 0,
  });
  assert.equal(busy.ok, false);
  if (!busy.ok) assert.equal(busy.retryable, true);
});
