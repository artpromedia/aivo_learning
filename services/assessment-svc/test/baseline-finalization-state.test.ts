/**
 * The discovery run's durable state machine (migration 0394), end to end
 * through the real routes against Postgres:
 *
 *   in_progress ──last answer──▶ awaiting_finalization ──finalize──▶ completed
 *
 * Before 0394 the last /respond set status='completed' with no revision, and
 * /start looked only for 'in_progress': a learner whose finalize response was
 * lost was offered a NEW run. This file pins what replaced that.
 *
 * Pinned guarantees:
 *   - the last answer leaves the run AWAITING FINALIZATION — every response
 *     saved, no revision — and /start (repeated, and concurrent) returns that
 *     exact session with `done` + `awaitingFinalization`, never a second run;
 *   - an answer whose response was lost replays its stored outcome when the
 *     retry carries the same operation id — the current pending item, or
 *     `done` for the last answer — and nothing is scored twice. A different
 *     operation id on an answered serving is refused as stale;
 *   - finalize returns a receipt bound to THIS session and the revision
 *     written from it (`revisionMatchesSession`), with the durable
 *     baseline.finalized outbox event and one clone job; a retried finalize
 *     replays the same revision and appends nothing;
 *   - GET /finalization reports the exact phase (collecting → pending →
 *     finalized) and never presents another run's revision as this run's;
 *   - a REBASELINE keeps the old governing revision apart: while the new run
 *     is unfinished its `revision` is null and the old profile is reported as
 *     `priorGoverningRevision`; the new finalize names it as prior;
 *   - an ABANDONED run cannot be finalized by a stale client;
 *   - a write computed against a state the run has since left is refused
 *     (optimistic state version) and nothing of it is kept;
 *   - a blocked finalize is recorded on the run and readable as `blocked`;
 *   - the reconciliation worker finalizes a run awaiting finalization, never
 *     sweeps a client-authoritative completion, and attempts the least
 *     recently attempted run first.
 *
 * Skips without a database on ordinary runs (FAILS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); needs the reviewed v2 bank imported
 * (pnpm assessment:bank:import:v2), like the other baseline suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { withReconciliationSweepLock } from "./helpers/reconciliation-sweep-lock.js";
import {
  createBaselineRunFixture,
  holdUncommitted,
  waitUntilBlockedBy,
  type BaselineRunFixture,
  type RespondBody,
  type StartBody,
} from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Finalization-state Tenant");
});

after(async () => {
  if (SKIP) return;
  await fx.cleanup();
});

const instancesOf = (sessionId: string) =>
  fx.rows<{ id: string; sequence: number; status: string; answered_capability: string | null; answer_operation_id: string | null }>(
    sql`SELECT id, sequence, status, answered_capability, answer_operation_id
          FROM baseline_generated_items WHERE session_id = ${sessionId} ORDER BY sequence`,
  );
const revisionsOf = (learnerId: string) =>
  fx.rows<{ id: string; profile_version: number; source_baseline_session_id: string | null }>(
    sql`SELECT id, profile_version, source_baseline_session_id
          FROM learner_adaptive_profiles WHERE learner_id = ${learnerId} ORDER BY profile_version`,
  );

test("the last answer leaves the run awaiting finalization, and /start returns that exact session — never a new run", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId, answers } = await fx.runToLastAnswer(learnerId, fx.parentToken);

  const last = answers.at(-1)!.body;
  assert.equal(last.done, true);
  assert.equal(last.awaitingFinalization, true, "the client is told the run awaits its finalize");
  assert.equal(last.sessionId, sessionId);

  const row = await fx.session(sessionId);
  assert.equal(row.status, "awaiting_finalization");
  assert.ok(row.completed_at, "the run's own completion is recorded");
  assert.equal(row.finalized_at, null, "no revision exists yet");
  assert.equal(row.state_version, answers.length, "every answer bumped the state version once");
  assert.deepEqual(await revisionsOf(learnerId), [], "nothing was derived by the last answer");

  // The finalize response is lost / the app is closed. On return, /start must
  // hand back the finished run, not offer another one.
  for (let i = 0; i < 3; i += 1) {
    const res = await fx.start(learnerId, fx.parentToken);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as StartBody;
    assert.equal(body.sessionId, sessionId, `start #${i + 1} returns the same session`);
    assert.equal(body.done, true);
    assert.equal(body.item, null);
    assert.equal(body.awaitingFinalization, true);
    assert.equal(body.itemsAnswered, last.itemsAnswered);
    assert.equal(body.finalization?.phase, "pending");
    assert.equal(body.finalization?.revision, null);
  }
  // Concurrent starts (two tabs, a double tap) agree too.
  const parallel = await Promise.all([1, 2, 3, 4].map(() => fx.start(learnerId, fx.parentToken)));
  for (const res of parallel) {
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((res.json() as StartBody).sessionId, sessionId);
  }
  assert.deepEqual(await fx.sessionsOf(learnerId), [{ id: sessionId, status: "awaiting_finalization" }]);

  // A late answer from a stale client is the typed awaiting-finalization
  // refusal: the one thing left is to finalize this session.
  const stale = await fx.respond(learnerId, fx.parentToken, { ...answers.at(-1)!.payload, operationId: `op-${randomUUID()}` });
  assert.equal(stale.statusCode, 409, stale.body);
  assert.deepEqual(stale.json(), {
    error: "Session already completed",
    code: "baseline_awaiting_finalization",
    action: "finalize",
    retryable: false,
    sessionId,
  });
});

test("an answer whose response was lost replays its outcome on the same operation id; nothing is scored twice", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const started = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  const [first] = await fx.answer(learnerId, fx.parentToken, started, { count: 1 });
  assert.equal(first.body.done, false);
  const versionAfterFirst = (await fx.session(started.sessionId)).state_version;

  // MID-RUN: the client never saw the response and retries the same request.
  const replay = await fx.respond(learnerId, fx.parentToken, first.payload);
  assert.equal(replay.statusCode, 200, replay.body);
  const replayed = replay.json() as RespondBody;
  assert.equal(replayed.replayed, true);
  assert.equal(replayed.done, false);
  assert.equal(replayed.item?.servedItemId, first.body.item?.servedItemId, "the SAME pending serving, not a new one");
  assert.equal(replayed.itemsAnswered, first.body.itemsAnswered);
  assert.equal((await fx.session(started.sessionId)).state_version, versionAfterFirst, "a replay writes nothing");
  assert.deepEqual(
    (await instancesOf(started.sessionId)).map((i) => i.status),
    ["answered", "served"],
    "one answered serving and one pending — no extra serving was frozen",
  );

  // The same served item with a DIFFERENT operation id is a second attempt at
  // an answered serving: refused, never re-scored.
  const second = await fx.respond(learnerId, fx.parentToken, { ...first.payload, operationId: `op-${randomUUID()}` });
  assert.equal(second.statusCode, 409, second.body);
  assert.equal((second.json() as { error: string }).error, "stale_served_item");

  // LAST ANSWER: finish the run, then replay its final request.
  const rest = await fx.answer(learnerId, fx.parentToken, { sessionId: started.sessionId, item: first.body.item });
  const final = rest.at(-1)!;
  assert.equal(final.body.done, true);
  const before = await fx.session(started.sessionId);
  const lastReplay = await fx.respond(learnerId, fx.parentToken, final.payload);
  assert.equal(lastReplay.statusCode, 200, lastReplay.body);
  const lastBody = lastReplay.json() as RespondBody;
  assert.equal(lastBody.replayed, true);
  assert.equal(lastBody.done, true);
  assert.equal(lastBody.awaitingFinalization, true);
  assert.equal(lastBody.item, null);
  assert.equal(lastBody.itemsAnswered, final.body.itemsAnswered);
  const afterReplay = await fx.session(started.sessionId);
  assert.equal(afterReplay.state_version, before.state_version);
  assert.equal(afterReplay.status, "awaiting_finalization");
  const instances = await instancesOf(started.sessionId);
  assert.ok(instances.every((i) => i.status === "answered"), "every serving answered exactly once");
  assert.equal(new Set(instances.map((i) => i.answer_operation_id)).size, instances.length, "one operation id per answer");

  // An OLDER answer's operation id is not a replay of the run's latest state.
  const older = await fx.respond(learnerId, fx.parentToken, first.payload);
  assert.equal(older.statusCode, 409, older.body);
  assert.equal((older.json() as { code: string }).code, "baseline_awaiting_finalization");
});

test("finalize returns a receipt bound to this session and its own revision; a retry replays it and appends nothing", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);

  const res = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(res.statusCode, 200, res.body);
  const receipt = res.json() as Record<string, any>;
  assert.equal(receipt.sessionId, sessionId);
  assert.equal(receipt.alreadyFinalized, false);
  assert.equal(receipt.revisionMatchesSession, true);
  assert.equal(receipt.priorGoverningRevision, null, "a first baseline has no prior profile");

  const revisions = await revisionsOf(learnerId);
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].id, receipt.adaptiveProfileId, "the receipt names the revision that was written");
  assert.equal(revisions[0].profile_version, receipt.adaptiveProfileVersion);
  assert.equal(revisions[0].source_baseline_session_id, sessionId, "and that revision was finalized from THIS session");

  const row = await fx.session(sessionId);
  assert.equal(row.status, "completed");
  assert.ok(row.finalized_at);
  assert.equal(row.last_finalize_outcome, "finalized");
  assert.equal(row.finalize_attempts, 1);

  // Durable effects, atomic with the finalize.
  const outbox = await fx.rows<{ event_type: string; idempotency_key: string }>(
    sql`SELECT event_type, idempotency_key FROM adaptive_event_outbox
         WHERE aggregate_id = ${sessionId} ORDER BY created_at`,
  );
  assert.ok(
    outbox.some((e) => e.idempotency_key === `baseline_finalized:${sessionId}`),
    "the baseline.finalized event is durably queued",
  );
  const jobs = await fx.rows<{ profile_revision: number }>(
    sql`SELECT profile_revision FROM brain_clone_jobs WHERE learner_id = ${learnerId}`,
  );
  assert.deepEqual(jobs.map((j) => j.profile_revision), [receipt.adaptiveProfileVersion], "one clone job, for this revision");

  // The response is lost; the client retries. Same revision, nothing appended.
  const retry = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(retry.statusCode, 200, retry.body);
  const replay = retry.json() as Record<string, any>;
  assert.equal(replay.alreadyFinalized, true);
  assert.equal(replay.sessionId, sessionId);
  assert.equal(replay.adaptiveProfileId, receipt.adaptiveProfileId);
  assert.equal(replay.revisionMatchesSession, true);
  assert.equal((await revisionsOf(learnerId)).length, 1, "no duplicate revision");
  assert.equal(
    (await fx.rows(sql`SELECT 1 FROM brain_clone_jobs WHERE learner_id = ${learnerId}`)).length,
    1,
    "no duplicate clone job",
  );
  assert.equal(
    (await fx.rows(sql`SELECT 1 FROM adaptive_event_outbox WHERE idempotency_key = ${`baseline_finalized:${sessionId}`}`)).length,
    1,
    "no duplicate outbox event",
  );

  // After the run is finalized, /start opens a new run only when asked again
  // (a rebaseline) — the finished session is no longer unfinished.
  const status = await fx.finalization(learnerId, fx.parentToken, sessionId);
  assert.equal(status.statusCode, 200, status.body);
  const fin = (status.json() as { finalization: Record<string, any> }).finalization;
  assert.equal(fin.phase, "finalized");
  assert.deepEqual(fin.revision && { id: fin.revision.id, profileVersion: fin.revision.profileVersion }, {
    id: receipt.adaptiveProfileId,
    profileVersion: receipt.adaptiveProfileVersion,
  });
  assert.equal(fin.priorGoverningRevision, null);
  assert.equal(fin.policyPin.policyHash, row.policy_hash, "the readiness policy the run started under");
  assert.ok(fin.pool.itemPoolSnapshotHash, "the exact pool the run measured against");
});

test("GET /finalization reports collecting, then pending, and never another learner's or run's revision", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const other = await fx.seedLearner();
  const started = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;

  const collecting = await fx.finalization(learnerId, fx.parentToken);
  assert.equal(collecting.statusCode, 200, collecting.body);
  const c = (collecting.json() as { finalization: Record<string, any> }).finalization;
  assert.equal(c.sessionId, started.sessionId);
  assert.equal(c.phase, "collecting");
  assert.equal(c.revision, null);
  assert.equal(c.startedBy.capability, "guardian_facilitator");

  await fx.answer(learnerId, fx.parentToken, started);
  const pending = (await fx.finalization(learnerId, fx.parentToken)).json() as { finalization: Record<string, any> };
  assert.equal(pending.finalization.sessionId, started.sessionId);
  assert.equal(pending.finalization.phase, "pending");
  assert.equal(pending.finalization.status, "awaiting_finalization");

  // A session id that is not this learner's answers like one that does not exist.
  const crossed = await fx.finalization(other.learnerId, fx.parentToken, started.sessionId);
  assert.equal(crossed.statusCode, 404, crossed.body);
  const none = await fx.finalization(other.learnerId, fx.parentToken);
  assert.equal(none.statusCode, 404, none.body);
});

test("a rebaseline keeps the old governing profile apart from the new run until the new run finalizes", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const firstRun = await fx.runToLastAnswer(learnerId, fx.parentToken);
  const first = (await fx.finalize(learnerId, fx.parentToken, firstRun.sessionId)).json() as Record<string, any>;
  assert.equal(first.alreadyFinalized, false);

  // A second run (rebaseline). The old profile keeps governing.
  const startRes = await fx.start(learnerId, fx.parentToken);
  assert.equal(startRes.statusCode, 200, startRes.body);
  const second = startRes.json() as StartBody;
  assert.notEqual(second.sessionId, firstRun.sessionId, "a finalized run is not unfinished: a new run opens");
  assert.ok(second.item);

  const during = (await fx.finalization(learnerId, fx.parentToken)).json() as { finalization: Record<string, any> };
  assert.equal(during.finalization.sessionId, second.sessionId, "the status is about the NEW run");
  assert.equal(during.finalization.phase, "collecting");
  assert.equal(during.finalization.revision, null, "the old revision is never reported as the new run's");
  assert.deepEqual(during.finalization.priorGoverningRevision, {
    id: first.adaptiveProfileId,
    profileVersion: first.adaptiveProfileVersion,
    sourceBaselineSessionId: firstRun.sessionId,
  });

  // Responses complete, finalize not yet committed: still the old profile.
  await fx.answer(learnerId, fx.parentToken, second);
  const awaiting = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  assert.equal(awaiting.sessionId, second.sessionId);
  assert.equal(awaiting.awaitingFinalization, true);
  assert.equal(awaiting.finalization?.revision, null);
  assert.equal(awaiting.finalization?.priorGoverningRevision?.id, first.adaptiveProfileId);
  assert.equal((await revisionsOf(learnerId)).length, 1, "the unfinished rebaseline wrote nothing");

  const done = (await fx.finalize(learnerId, fx.parentToken, second.sessionId)).json() as Record<string, any>;
  assert.equal(done.sessionId, second.sessionId);
  assert.equal(done.revisionMatchesSession, true);
  assert.notEqual(done.adaptiveProfileId, first.adaptiveProfileId);
  assert.deepEqual(done.priorGoverningRevision, {
    id: first.adaptiveProfileId,
    profileVersion: first.adaptiveProfileVersion,
  });
  const revisions = await revisionsOf(learnerId);
  assert.deepEqual(
    revisions.map((r) => r.source_baseline_session_id),
    [firstRun.sessionId, second.sessionId],
    "each revision is bound to the run it was finalized from",
  );
  // The first run's receipt replays unchanged: its revision, not the newer one.
  const firstAgain = (await fx.finalize(learnerId, fx.parentToken, firstRun.sessionId)).json() as Record<string, any>;
  assert.equal(firstAgain.adaptiveProfileId, first.adaptiveProfileId);
  assert.equal(firstAgain.revisionMatchesSession, true);
});

test("an abandoned run cannot be finalized by a stale client", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const started = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await fx.answer(learnerId, fx.parentToken, started, { count: 3 });
  // The run was superseded (what /start does to a run it cannot resume).
  await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET status = 'abandoned' WHERE id = ${started.sessionId}`);

  const res = await fx.finalize(learnerId, fx.parentToken, started.sessionId);
  assert.equal(res.statusCode, 409, res.body);
  assert.deepEqual(res.json(), {
    error: "baseline_session_not_in_progress",
    code: "baseline_session_not_in_progress",
    status: "abandoned",
    retryable: false,
  });
  assert.deepEqual(await revisionsOf(learnerId), [], "no profile was written from the superseded run");
  const row = await fx.session(started.sessionId);
  assert.equal(row.status, "abandoned");
  assert.equal(row.finalized_at, null);
});

test("an answer computed against a state the run has since left is refused and nothing of it is kept", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const started = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  const before = await fx.session(started.sessionId);

  // Another writer (a pause, another tab) is moving the run: it holds the row
  // with a bumped state version, uncommitted, while this answer is in flight.
  const mover = await holdUncommitted(
    fx.db,
    sql`UPDATE adaptive_baseline_sessions SET state_version = state_version + 1 WHERE id = ${started.sessionId}`,
  );
  const pending = fx.respond(learnerId, fx.parentToken, fx.answerPayload(started.sessionId, started.item!));
  await waitUntilBlockedBy(fx.db, mover.pid);
  await mover.commit();
  const res = await pending;
  assert.equal(res.statusCode, 409, res.body);
  assert.deepEqual(res.json(), {
    error: "baseline_session_state_conflict",
    code: "baseline_session_state_conflict",
    retryable: true,
    action: "resume",
    sessionId: started.sessionId,
  });
  const after = await fx.session(started.sessionId);
  assert.equal(after.state_version, before.state_version + 1, "only the other writer's bump");
  assert.deepEqual(after.state.run.administered ?? [], before.state.run.administered ?? [], "no response was recorded");
  assert.deepEqual(
    (await instancesOf(started.sessionId)).map((i) => i.status),
    ["served"],
    "the serving is still pending: the answered transition rolled back with the state write",
  );
  // The recovery the refusal names works: /start re-serves the same item.
  const resumed = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  assert.equal(resumed.sessionId, started.sessionId);
  assert.equal(resumed.item?.servedItemId, started.item?.servedItemId);
});

test("a finalize the readiness policy refuses is recorded on the run and read back as blocked; the same session finalizes once resolved", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  // The required parent assessment is withdrawn mid-run: the PINNED policy is
  // no longer satisfied at finalize.
  const saved = await fx.rows<{ id: string }>(sql`SELECT id FROM parent_assessments WHERE learner_id = ${learnerId}`);
  await fx.db.execute(sql`UPDATE parent_assessments SET completed_at = NULL WHERE learner_id = ${learnerId}`);

  const blocked = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(blocked.statusCode, 409, blocked.body);
  const body = blocked.json() as Record<string, any>;
  assert.equal(body.code, "baseline_prerequisites_incomplete");
  assert.equal(body.state, "pending_resolution");
  assert.equal(body.sessionId, sessionId);

  const row = await fx.session(sessionId);
  assert.equal(row.status, "awaiting_finalization", "the run is still the learner's one unfinished run");
  assert.equal(row.last_finalize_outcome, "blocked");
  assert.equal(row.finalize_attempts, 1);
  const status = (await fx.finalization(learnerId, fx.parentToken)).json() as { finalization: Record<string, any> };
  assert.equal(status.finalization.phase, "blocked");
  assert.equal(status.finalization.lastFinalize.outcome, "blocked");
  assert.deepEqual(await revisionsOf(learnerId), []);
  // /start still returns this run — a blocked finalize never opens another.
  assert.equal(((await fx.start(learnerId, fx.parentToken)).json() as StartBody).sessionId, sessionId);

  await fx.db.execute(sql`UPDATE parent_assessments SET completed_at = now() WHERE id = ${saved[0].id}`);
  const ok = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal((ok.json() as Record<string, any>).sessionId, sessionId);
  const done = await fx.session(sessionId);
  assert.equal(done.last_finalize_outcome, "finalized");
  assert.equal(done.finalize_attempts, 2);
});

test("the reconciliation worker finalizes a run awaiting finalization and never sweeps a client-authoritative completion", { skip: SKIP }, async () => {
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);

  // A completion the retired client-authoritative route wrote: 'completed',
  // no finalized_at, no pinned bank. It is a finished run, not a candidate.
  const legacy = await fx.seedLearner();
  const legacyId = randomUUID();
  await fx.db.execute(sql`
    INSERT INTO adaptive_baseline_sessions (id, tenant_id, learner_id, status, state, completed_at, updated_at)
    VALUES (${legacyId}, ${fx.tenantId}, ${legacy.learnerId}, 'completed',
            '{"theta":0,"infoSum":0,"administered":[]}'::jsonb, now() - interval '1 day', now() - interval '1 day')`);

  // Other files of the suite sweep the same database, so from the back-dating
  // to the last assertion this test takes one turn at the sweep.
  await withReconciliationSweepLock(fx.db, async () => {
    const log = { info() {}, warn() {}, error() {} };
    // The sweep is global, so it runs with the worker's default grace window:
    // only a run a suite deliberately backdated is past it, and a concurrent
    // suite's live run is never finalized from here. The assertions are on this
    // suite's own sessions.
    await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '1 hour' WHERE id = ${sessionId}`);
    let finalized = false;
    for (let i = 0; i < 20 && !finalized; i += 1) {
      await reconcileUnfinalizedBaselinesOnce(fx.db, log, { estimator: "sgd", limit: 50 });
      finalized = (await fx.session(sessionId)).finalized_at != null;
    }
    assert.ok(finalized, "the worker finalized the awaiting run");
    const row = await fx.session(sessionId);
    assert.equal(row.status, "completed");
    assert.equal(row.last_finalize_outcome, "finalized");
    const revisions = await revisionsOf(learnerId);
    assert.equal(revisions.length, 1);
    assert.equal(revisions[0].source_baseline_session_id, sessionId);

    const legacyRow = await fx.session(legacyId);
    assert.equal(legacyRow.status, "completed", "the client-authoritative completion is untouched");
    assert.equal(legacyRow.finalize_attempts, 0, "and was never attempted");
    assert.equal(legacyRow.last_finalize_outcome, null);
    assert.deepEqual(await revisionsOf(legacy.learnerId), []);
  });
});

test("the reconciliation sweep is fair: a run that cannot finalize yet does not starve the ones behind it", { skip: SKIP }, async () => {
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const log = { info() {}, warn() {}, error() {} };

  // An OLDER run that is honestly blocked (its required parent assessment is
  // withdrawn), and a NEWER run that can finalize.
  const blockedLearner = await fx.seedLearner();
  const blockedRun = await fx.runToLastAnswer(blockedLearner.learnerId, fx.parentToken);
  await fx.db.execute(sql`UPDATE parent_assessments SET completed_at = NULL WHERE learner_id = ${blockedLearner.learnerId}`);
  const readyLearner = await fx.seedLearner();
  const readyRun = await fx.runToLastAnswer(readyLearner.learnerId, fx.parentToken);
  // Other files of the suite sweep the same database, so from the back-dating
  // to the last assertion this test takes one turn at the sweep.
  await withReconciliationSweepLock(fx.db, async () => {
    await fx.db.execute(sql`
      UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '3 hours' WHERE id = ${blockedRun.sessionId}`);
    await fx.db.execute(sql`
      UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '2 hours' WHERE id = ${readyRun.sessionId}`);

    // The sweep order the worker uses, restricted to these two runs: never
    // attempted first, then least recently attempted; ties by updated_at.
    const order = () =>
      fx.rows<{ id: string }>(sql`
        SELECT id FROM adaptive_baseline_sessions
         WHERE id IN (${blockedRun.sessionId}, ${readyRun.sessionId}) AND status = 'awaiting_finalization'
         ORDER BY last_finalize_at ASC NULLS FIRST, updated_at ASC`);
    assert.deepEqual((await order()).map((r) => r.id), [blockedRun.sessionId, readyRun.sessionId]);

    // One attempt on the blocked run stamps last_finalize_at: it now sorts
    // AFTER the run that has never been attempted.
    const blocked = await fx.finalize(blockedLearner.learnerId, fx.parentToken, blockedRun.sessionId);
    assert.equal(blocked.statusCode, 409, blocked.body);
    assert.deepEqual((await order()).map((r) => r.id), [readyRun.sessionId, blockedRun.sessionId]);

    let finalized = false;
    for (let i = 0; i < 20 && !finalized; i += 1) {
      await reconcileUnfinalizedBaselinesOnce(fx.db, log, { estimator: "sgd", limit: 50 });
      finalized = (await fx.session(readyRun.sessionId)).finalized_at != null;
    }
    assert.ok(finalized, "the run behind the blocked one was finalized");
    const still = await fx.session(blockedRun.sessionId);
    assert.equal(still.status, "awaiting_finalization", "the blocked run stays the learner's unfinished run");
    assert.equal(still.last_finalize_outcome, "blocked");
    assert.deepEqual(await revisionsOf(blockedLearner.learnerId), []);
  });
});
