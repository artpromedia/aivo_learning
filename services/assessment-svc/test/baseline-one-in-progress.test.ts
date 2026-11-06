/**
 * One in-progress Discovery bundle per learner (migration 0297's
 * `adaptive_baseline_sessions_one_in_progress_uq`), end to end through the
 * real start routes against Postgres.
 *
 * Pinned guarantees:
 *   - concurrent POST /api/baseline/:id/start calls for one learner open ONE
 *     bundle: every call answers 200 with the same session (the losers of
 *     the insert race resume the winner), never a 500 and never a second row;
 *   - an in-progress run with nothing left to serve is abandoned (its answers
 *     stay in the row) and a fresh session opens — the index would otherwise
 *     refuse the new row — but only while it is still in progress: a run a
 *     concurrent writer completed keeps its status;
 *   - a start that loses the insert race to a winner it cannot resume answers
 *     the typed, retryable 409 `baseline_session_in_progress` and never
 *     abandons the winner;
 *   - POST /respond never re-opens a run that is not in progress: an
 *     abandoned run (the 0297 dedupe, /start's unresumable-run rule) answers
 *     the typed 409 `baseline_session_not_in_progress` — never the index's
 *     500 (whose driver message would carry the serialized run state), never
 *     a silent re-open — including when the abandon lands while the answer
 *     is in flight;
 *   - the retired client-authoritative start (flag-gated) always opens a new
 *     run: it abandons the learner's previous in-progress run in the same
 *     transaction instead of failing on the index, and when a concurrent
 *     start commits first it answers the typed, retryable 409
 *     `baseline_session_in_progress`, never a 500;
 *   - `isOneInProgressViolation` recognises only that index's violation,
 *     wrapped or not.
 *
 * The races are made deterministic with a second connection: a transaction
 * that writes the competing row and holds it uncommitted until the route's
 * statement is observed waiting on it (`pg_blocking_pids`), then commits.
 *
 * Skips without a database on ordinary runs (FAILS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); needs the reviewed v2 bank imported
 * (pnpm assessment:bank:import:v2), like the other baseline suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { ONE_IN_PROGRESS_INDEX, isOneInProgressViolation } from "../src/services/baseline-one-in-progress.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
const tenantId = randomUUID();
const parentId = randomUUID();
const learnerIds: string[] = [];
let adminToken = "";

/** Restored in `after` so this file cannot leak either flag into another suite. */
const flagsBefore: Record<string, string | undefined> = {};
const FLAGS = { AIVO_FEATURE_ADAPTIVE_BASELINE_V2: "true", AIVO_BASELINE_ITEM_MODE: "reviewed_bank" } as const;

async function seedLearner(): Promise<string> {
  const learnerId = randomUUID();
  const userId = randomUUID();
  learnerIds.push(learnerId);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'Learner User', 'LEARNER')`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'Test Learner', '3')`);
  // Requirement-grade parent assessment: satisfies the default readiness policy.
  // Guardian consent — readiness fails closed without it (BD-1 item 2); the
  // fixture records it the way real onboarding does.
  await db.execute(sql`
    INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
    VALUES (${tenantId}, ${learnerId}, 'learner', 'child_data_collection', true, ${parentId}, 'parent', 'in_app_attestation')
  `);
  await db.execute(sql`
    INSERT INTO parent_assessments
      (tenant_id, learner_id, submitted_by, submitter_relationship,
       verified_education_decision_authority, communication_mode,
       device_interaction, response_method, responses, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, ${parentId}, 'parent',
       true, 'verbal', 'independent', 'touch_select', '{}'::jsonb, now())`);
  return learnerId;
}

async function sessionsOf(learnerId: string): Promise<Array<{ id: string; status: string }>> {
  const r = await db.execute(sql`SELECT id, status FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId} ORDER BY started_at`);
  return (r.rows ?? r) as Array<{ id: string; status: string }>;
}

const start = (learnerId: string) =>
  app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {},
  });

interface StartedRun {
  sessionId: string;
  item: { servedActivityId: string; servedItemId: string; choices: Array<{ id: string }> };
}

/** Answer a started run's pending item (the first choice; correctness is irrelevant here). */
const respond = (learnerId: string, run: StartedRun, overrides: Record<string, unknown> = {}) =>
  app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/respond`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      sessionId: run.sessionId,
      servedActivityId: run.item.servedActivityId,
      servedItemId: run.item.servedItemId,
      response: run.item.choices[0].id,
      responseTimeMs: 900,
      ...overrides,
    },
  });

async function startedRun(learnerId: string): Promise<StartedRun> {
  const res = await start(learnerId);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as StartedRun;
  assert.ok(body.item?.servedItemId, "an instance-tracked serving");
  return body;
}

async function sessionStatus(sessionId: string): Promise<string> {
  const r = await db.execute(sql`SELECT status FROM adaptive_baseline_sessions WHERE id = ${sessionId}`);
  return ((r.rows ?? r) as Array<{ status: string }>)[0].status;
}

async function instanceStatuses(sessionId: string): Promise<string[]> {
  const r = await db.execute(sql`SELECT status FROM baseline_generated_items WHERE session_id = ${sessionId} ORDER BY sequence`);
  return ((r.rows ?? r) as Array<{ status: string }>).map((x) => x.status);
}

/**
 * Run `statement` in a transaction on its own connection and hold it
 * uncommitted — a competing writer caught mid-flight — until `commit()`.
 */
async function holdUncommitted(statement: ReturnType<typeof sql>): Promise<{ pid: number; commit: () => Promise<void> }> {
  let commit!: () => void;
  const released = new Promise<void>((resolve) => (commit = resolve));
  let holding!: (pid: number) => void;
  let failed!: (err: unknown) => void;
  const held = new Promise<number>((resolve, reject) => {
    holding = resolve;
    failed = reject;
  });
  const tx = db
    .transaction(async (t: any) => {
      const r = await t.execute(sql`SELECT pg_backend_pid() AS pid`);
      await t.execute(statement);
      holding(Number(((r.rows ?? r) as Array<{ pid: number }>)[0].pid));
      await released;
    })
    .catch((err: unknown) => {
      failed(err);
      throw err;
    });
  const pid = await held;
  return {
    pid,
    commit: async () => {
      commit();
      await tx;
    },
  };
}

/** Wait until some backend is blocked on a lock held by backend `pid` (this file's own held writer). */
async function waitUntilBlockedBy(pid: number): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    const r = await db.execute(sql`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`);
    if (Number(((r.rows ?? r) as Array<{ n: number }>)[0]?.n ?? 0) > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.fail(`no statement ever waited on the held writer (pid ${pid})`);
}

before(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(FLAGS)) {
    flagsBefore[k] = process.env[k];
    process.env[k] = v;
  }
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'One-in-progress Tenant', 'B2C_FAMILY')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'Parent User', 'PARENT')`);
  adminToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(flagsBefore)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  for (const learnerId of learnerIds) {
    await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM baseline_generated_items WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM consents WHERE subject_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
  }
  await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tenantId}`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
  await app?.close();
  await db?.$client?.end?.({ timeout: 2 });
});

test("isOneInProgressViolation recognises only the one-in-progress index, wrapped or not", () => {
  const violation = { code: "23505", constraint_name: ONE_IN_PROGRESS_INDEX };
  assert.equal(isOneInProgressViolation(violation), true);
  assert.equal(isOneInProgressViolation(new Error("failed query", { cause: violation })), true, "drizzle wraps the driver error");
  assert.equal(isOneInProgressViolation({ code: "23505", constraint_name: "uq_lap_baseline_session" }), false);
  assert.equal(isOneInProgressViolation({ code: "23514", constraint_name: ONE_IN_PROGRESS_INDEX }), false);
  assert.equal(isOneInProgressViolation(new Error("boom")), false);
  assert.equal(isOneInProgressViolation(null), false);
});

test("concurrent starts open ONE bundle: every call answers 200 with the same session", { skip: SKIP }, async () => {
  // Several learners, several racing starts each: the insert race is hit
  // repeatedly (without the recovery a loser answers 500).
  for (let round = 0; round < 3; round += 1) {
    const learnerId = await seedLearner();
    const responses = await Promise.all([start(learnerId), start(learnerId), start(learnerId), start(learnerId)]);
    for (const res of responses) assert.equal(res.statusCode, 200, res.body);
    const ids = new Set(responses.map((res) => (res.json() as { sessionId: string }).sessionId));
    assert.equal(ids.size, 1, `one bundle for round ${round}, got ${[...ids].join(", ")}`);
    for (const res of responses) assert.ok((res.json() as { item?: unknown }).item, "every caller is served the pending item");
    const rows = await sessionsOf(learnerId);
    assert.deepEqual(
      rows.map((r) => r.status),
      ["in_progress"],
      "exactly one session row: a losing start rolled its whole transaction back",
    );
  }
});

test("an in-progress run with nothing left to serve is abandoned and a fresh session opens", { skip: SKIP }, async () => {
  const learnerId = await seedLearner();
  const first = await start(learnerId);
  assert.equal(first.statusCode, 200, first.body);
  const firstId = (first.json() as { sessionId: string }).sessionId;
  // The run can no longer be resumed: its phase says done while the row is
  // still in progress (nothing left to re-serve).
  await db.execute(sql`
    UPDATE adaptive_baseline_sessions
       SET state = jsonb_set(state, '{run,phase}', '"done"')
     WHERE id = ${firstId}`);

  const second = await start(learnerId);
  assert.equal(second.statusCode, 200, second.body);
  const secondBody = second.json() as { sessionId: string; resumed?: boolean };
  assert.notEqual(secondBody.sessionId, firstId, "a fresh session");
  assert.equal(secondBody.resumed, undefined);
  const rows = await sessionsOf(learnerId);
  assert.deepEqual(
    rows.map((r) => [r.id, r.status]),
    [
      [firstId, "abandoned"],
      [secondBody.sessionId, "in_progress"],
    ],
  );
});

test("the retired client-authoritative start abandons the previous run instead of failing on the index", { skip: SKIP }, async () => {
  const flagWas = process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
  process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = "true";
  try {
    const learnerId = await seedLearner();
    const legacyStart = () =>
      app.inject({
        method: "POST",
        url: `/api/assessments/adaptive-baseline/${learnerId}/start`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { bank: [] },
      });
    const a = await legacyStart();
    assert.equal(a.statusCode, 200, a.body);
    const b = await legacyStart();
    assert.equal(b.statusCode, 200, b.body);
    const aId = (a.json() as { sessionId: string }).sessionId;
    const bId = (b.json() as { sessionId: string }).sessionId;
    assert.notEqual(aId, bId, "a start here always opens a new run");
    const rows = await sessionsOf(learnerId);
    assert.deepEqual(
      rows.map((r) => [r.id, r.status]),
      [
        [aId, "abandoned"],
        [bId, "in_progress"],
      ],
    );
  } finally {
    if (flagWas === undefined) delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
    else process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = flagWas;
  }
});

test("the retired client-authoritative start that loses the insert race answers 409 baseline_session_in_progress and leaves the winner", { skip: SKIP }, async () => {
  const flagWas = process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
  process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = "true";
  try {
    const learnerId = await seedLearner();
    // A concurrent start's row, not yet committed: the legacy start's abandon
    // cannot see it, so its own insert waits on the winner's.
    const winnerId = randomUUID();
    const winner = await holdUncommitted(sql`
      INSERT INTO adaptive_baseline_sessions (id, tenant_id, learner_id, status, state)
      VALUES (${winnerId}, ${tenantId}, ${learnerId}, 'in_progress', '{}'::jsonb)`);
    const pending = app.inject({
      method: "POST",
      url: `/api/assessments/adaptive-baseline/${learnerId}/start`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { bank: [] },
    });
    await waitUntilBlockedBy(winner.pid);
    await winner.commit();
    const loser = await pending;
    assert.equal(loser.statusCode, 409, loser.body);
    assert.deepEqual(loser.json(), {
      error: "baseline_session_in_progress",
      code: "baseline_session_in_progress",
      retryable: true,
    });
    assert.deepEqual(
      (await sessionsOf(learnerId)).map((r) => [r.id, r.status]),
      [[winnerId, "in_progress"]],
      "the loser rolled its whole transaction back and left the winner in progress",
    );
  } finally {
    if (flagWas === undefined) delete process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE;
    else process.env.AIVO_FEATURE_LEGACY_CLIENT_BASELINE = flagWas;
  }
});

test("an unresumable run is abandoned only while still in progress: a run completed meanwhile keeps its status", { skip: SKIP }, async () => {
  const learnerId = await seedLearner();
  const first = await startedRun(learnerId);
  await db.execute(sql`
    UPDATE adaptive_baseline_sessions
       SET state = jsonb_set(state, '{run,phase}', '"done"')
     WHERE id = ${first.sessionId}`);
  // A concurrent writer is completing the run while /start judges it
  // unresumable; /start's abandon waits on that row, then must not override it.
  const completing = await holdUncommitted(sql`
    UPDATE adaptive_baseline_sessions SET status = 'completed', completed_at = now()
     WHERE id = ${first.sessionId}`);
  const pending = start(learnerId);
  await waitUntilBlockedBy(completing.pid);
  await completing.commit();
  const second = await pending;
  assert.equal(second.statusCode, 200, second.body);
  const secondId = (second.json() as { sessionId: string }).sessionId;
  assert.notEqual(secondId, first.sessionId);
  assert.deepEqual(
    (await sessionsOf(learnerId)).map((r) => [r.id, r.status]),
    [
      [first.sessionId, "completed"],
      [secondId, "in_progress"],
    ],
  );
});

test("a start that loses the race to a winner it cannot resume answers 409 baseline_session_in_progress and never abandons it", { skip: SKIP }, async () => {
  const learnerId = await seedLearner();
  // A real run's state, as the winner's (its phase says done: nothing to re-serve).
  const template = await startedRun(learnerId);
  await db.execute(sql`UPDATE adaptive_baseline_sessions SET status = 'abandoned' WHERE id = ${template.sessionId}`);
  const winnerId = randomUUID();
  const winner = await holdUncommitted(sql`
    INSERT INTO adaptive_baseline_sessions (id, tenant_id, learner_id, status, state)
    SELECT ${winnerId}, tenant_id, learner_id, 'in_progress', jsonb_set(state, '{run,phase}', '"done"')
      FROM adaptive_baseline_sessions WHERE id = ${template.sessionId}`);
  // The start sees no in-progress run, then its insert waits on the winner's.
  const pending = start(learnerId);
  await waitUntilBlockedBy(winner.pid);
  await winner.commit();
  const loser = await pending;
  assert.equal(loser.statusCode, 409, loser.body);
  assert.deepEqual(loser.json(), {
    error: "baseline_session_in_progress",
    code: "baseline_session_in_progress",
    retryable: true,
  });
  assert.deepEqual(
    (await sessionsOf(learnerId)).map((r) => [r.id, r.status]),
    [
      [template.sessionId, "abandoned"],
      [winnerId, "in_progress"],
    ],
    "the loser rolled back and left the winner in progress",
  );
});

test("/respond on an abandoned run while a newer run is in progress is a typed 409, never a 500, and re-opens nothing", { skip: SKIP }, async () => {
  const learnerId = await seedLearner();
  const older = await startedRun(learnerId);
  // What the 0297 dedupe (or /start's unresumable-run rule) leaves behind.
  await db.execute(sql`UPDATE adaptive_baseline_sessions SET status = 'abandoned' WHERE id = ${older.sessionId}`);
  const newer = await startedRun(learnerId);
  assert.notEqual(newer.sessionId, older.sessionId);

  const res = await respond(learnerId, older);
  assert.equal(res.statusCode, 409, res.body);
  assert.deepEqual(res.json(), {
    error: "baseline_session_not_in_progress",
    code: "baseline_session_not_in_progress",
    status: "abandoned",
    retryable: false,
  });
  assert.doesNotMatch(res.body, /theta|administered|Failed query/, "no run state in the answer");
  assert.deepEqual(
    (await sessionsOf(learnerId)).map((r) => [r.id, r.status]),
    [
      [older.sessionId, "abandoned"],
      [newer.sessionId, "in_progress"],
    ],
  );
  assert.deepEqual(await instanceStatuses(older.sessionId), ["served"], "the answer was not recorded");
});

test("/respond on an abandoned run is refused before the answer is judged, and the run stays abandoned", { skip: SKIP }, async () => {
  const learnerId = await seedLearner();
  const run = await startedRun(learnerId);
  await db.execute(sql`UPDATE adaptive_baseline_sessions SET status = 'abandoned' WHERE id = ${run.sessionId}`);
  // No other run is in progress, so the index cannot refuse a re-open: only
  // the status rule keeps the stale run from becoming resumable again.
  const res = await respond(learnerId, run);
  assert.equal(res.statusCode, 409, res.body);
  assert.equal((res.json() as { code: string }).code, "baseline_session_not_in_progress");
  assert.equal(await sessionStatus(run.sessionId), "abandoned");
  assert.deepEqual(await instanceStatuses(run.sessionId), ["served"]);
  // The status decides first: even an answer this run could never take (no
  // served-instance id) is told the run is over, not how to fix the request.
  const bare = await respond(learnerId, run, { servedItemId: undefined });
  assert.equal(bare.statusCode, 409, bare.body);
  assert.equal((bare.json() as { code: string }).code, "baseline_session_not_in_progress");
  // A completed run keeps its existing answer.
  await db.execute(sql`UPDATE adaptive_baseline_sessions SET status = 'completed' WHERE id = ${run.sessionId}`);
  const done = await respond(learnerId, run);
  assert.equal(done.statusCode, 409, done.body);
  assert.deepEqual(done.json(), { error: "Session already completed" });
});

test("/respond racing an abandon commits nothing: the run stays abandoned and the answer is refused", { skip: SKIP }, async () => {
  const learnerId = await seedLearner();
  const run = await startedRun(learnerId);
  // The abandon lands after /respond read the run as in progress.
  const abandoning = await holdUncommitted(sql`
    UPDATE adaptive_baseline_sessions SET status = 'abandoned', updated_at = now()
     WHERE id = ${run.sessionId}`);
  const pending = respond(learnerId, run);
  await waitUntilBlockedBy(abandoning.pid);
  await abandoning.commit();
  const res = await pending;
  assert.equal(res.statusCode, 409, res.body);
  assert.deepEqual(res.json(), {
    error: "baseline_session_not_in_progress",
    code: "baseline_session_not_in_progress",
    status: "abandoned",
    retryable: false,
  });
  assert.equal(await sessionStatus(run.sessionId), "abandoned");
  assert.deepEqual(
    await instanceStatuses(run.sessionId),
    ["served"],
    "the answered-instance transition and the next serving rolled back",
  );
});
