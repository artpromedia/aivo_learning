/**
 * LJ WS3, finding C-A5, server side: an access barrier is not a skip.
 *
 * Route: POST /api/baseline/:learnerId/respond (assessment-svc), against
 * Postgres, synthetic people only. The orchestrator rule already had a unit
 * test (baseline-access-barrier.test.ts, no Fastify); this suite proves it
 * through the route a client calls:
 *
 *   - two access barriers in a row keep the run going: each answer is
 *     `done: false` with a next item, the session stays in progress, one
 *     access-barrier event row is written per report, and nothing is scored;
 *   - an access barrier between two real skips does not reset the learner's
 *     own skip signal: the second skip still ends the run;
 *   - a barrier kind outside the published taxonomy is refused (400);
 *   - after one real skip the answer carries `skipWarning` (one more skip ends
 *     the run) BEFORE the stop rule fires, a barrier does not raise or clear
 *     it, and an answered item clears it (WS3, Devin item 3).
 *
 * The kind "cannot_access" that the gated journey
 * e2e/tests/learner-journeys/ws3-discovery-child.discovery.spec.ts expected is
 * not in the taxonomy; the web runner sends "input-method-unavailable" for
 * "Can't access this item". See docs/e2e-closure/cc-4-lj-wave-verification.md.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  createBaselineRunFixture,
  type BaselineRunFixture,
  type RespondBody,
  type RunItem,
  type StartBody,
} from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "LJ WS3 C-A5 (synthetic)");
});

after(async () => {
  if (SKIP) return;
  // access_barrier_events keys are text columns; the fixture does not know the table.
  await fx.db.execute(sql`DELETE FROM access_barrier_events WHERE tenant_id = ${fx.tenantId}`);
  await fx.cleanup();
});

async function startRun(): Promise<{ learnerId: string; sessionId: string; item: RunItem }> {
  const learner = await fx.seedLearner({ gradeLevel: "3" });
  const res = await fx.start(learner.learnerId, fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
  const started = res.json() as StartBody;
  assert.ok(started.item, "a first item is served");
  return { learnerId: learner.learnerId, sessionId: started.sessionId, item: started.item };
}

function report(learnerId: string, sessionId: string, item: RunItem, extra: Record<string, unknown>) {
  return fx.respond(learnerId, fx.parentToken, {
    sessionId,
    servedActivityId: item.servedActivityId,
    servedItemId: item.servedItemId,
    responseTimeMs: 800,
    ...extra,
  });
}

test("C-A5: two access barriers in a row do not end the run", { skip: SKIP }, async () => {
  const run = await startRun();
  let item = run.item;
  for (const attempt of [1, 2]) {
    const res = await report(run.learnerId, run.sessionId, item, {
      accessBarrier: { kind: "input-method-unavailable", responseMode: "touch" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as RespondBody;
    assert.equal(body.done, false, `barrier ${attempt} does not end the run`);
    assert.ok(body.item, `barrier ${attempt} is followed by a next item`);
    assert.notEqual(body.item.servedItemId, item.servedItemId, "a different serving follows");
    item = body.item;
  }

  const session = await fx.session(run.sessionId);
  assert.equal(session.status, "in_progress");
  const events = await fx.rows(sql`SELECT barrier_kind FROM access_barrier_events WHERE learner_id = ${run.learnerId}`);
  assert.equal(events.length, 2, "one access-barrier event per report");
  const administered =
    (session.state as { run?: { administered?: Array<{ accessBarrier?: boolean; skipped?: boolean }> } }).run
      ?.administered ?? [];
  assert.equal(administered.filter((r) => r.accessBarrier).length, 2);
  assert.equal(administered.filter((r) => !r.skipped).length, 0, "nothing was scored");
});

test("C-A5: a barrier between two real skips does not reset the learner's own skip signal", { skip: SKIP }, async () => {
  const run = await startRun();
  const first = await report(run.learnerId, run.sessionId, run.item, { skipped: true });
  assert.equal(first.statusCode, 200, first.body);
  const afterFirst = first.json() as RespondBody;
  assert.equal(afterFirst.done, false, "one skip does not end the run");
  assert.ok(afterFirst.item);
  assert.deepEqual(
    (first.json() as { skipWarning?: unknown }).skipWarning,
    { skipsInARow: 1, endsRunAfter: 1 },
    "the learner is warned before the stop rule fires",
  );

  const barrier = await report(run.learnerId, run.sessionId, afterFirst.item, {
    accessBarrier: { kind: "device-failure" },
  });
  assert.equal(barrier.statusCode, 200, barrier.body);
  const afterBarrier = barrier.json() as RespondBody;
  assert.equal(afterBarrier.done, false);
  assert.ok(afterBarrier.item);

  assert.deepEqual(
    (barrier.json() as { skipWarning?: unknown }).skipWarning,
    { skipsInARow: 1, endsRunAfter: 1 },
    "a barrier neither raises nor clears the warning the first skip set",
  );

  const second = await report(run.learnerId, run.sessionId, afterBarrier.item, { skipped: true });
  assert.equal(second.statusCode, 200, second.body);
  assert.equal((second.json() as RespondBody).done, true, "the second real skip ends the run, as before");
});

test("C-A5: a barrier kind outside the taxonomy is refused", { skip: SKIP }, async () => {
  const run = await startRun();
  const res = await report(run.learnerId, run.sessionId, run.item, { accessBarrier: { kind: "cannot_access" } });
  assert.equal(res.statusCode, 400, res.body);
  assert.equal((res.json() as { error: string }).error, "unknown_barrier_kind");
});

test("C-A5: an answered item clears the skip warning; barriers alone never raise it", { skip: SKIP }, async () => {
  const run = await startRun();
  const barrier = await report(run.learnerId, run.sessionId, run.item, {
    accessBarrier: { kind: "input-method-unavailable" },
  });
  assert.equal(barrier.statusCode, 200, barrier.body);
  const afterBarrier = barrier.json() as RespondBody & { skipWarning?: unknown };
  assert.equal(afterBarrier.skipWarning, null, "a barrier is not a skip");
  assert.ok(afterBarrier.item);

  const skip = await report(run.learnerId, run.sessionId, afterBarrier.item, { skipped: true });
  const afterSkip = skip.json() as RespondBody & { skipWarning?: unknown };
  assert.deepEqual(afterSkip.skipWarning, { skipsInARow: 1, endsRunAfter: 1 });
  assert.ok(afterSkip.item);

  const answered = await fx.respond(run.learnerId, fx.parentToken, fx.answerPayload(run.sessionId, afterSkip.item));
  assert.equal(answered.statusCode, 200, answered.body);
  const afterAnswer = answered.json() as RespondBody & { skipWarning?: unknown };
  assert.equal(afterAnswer.skipWarning, null, "an answer resets the learner's skip signal");
});
