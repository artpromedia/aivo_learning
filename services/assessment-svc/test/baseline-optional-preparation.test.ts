/**
 * Discovery preparation is OPTIONAL (owner decision on 9d4f595cb).
 *
 * A completed preparation round is used when one exists, but a missing,
 * ambiguous or still-collecting round must never block the baseline: /start
 * opens the run under the readiness rules that applied before preparation
 * existed, and the start projections (/waiting, /state) say "startable"
 * exactly when /start would open a run. Those readiness rules still gate as
 * before: a missing REQUIRED input refuses the start (409, with the readiness
 * projection in the body) whether or not a round exists.
 *
 * Through the real routes against Postgres. Skips without a database on
 * ordinary runs (FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1); needs the
 * reviewed v2 bank imported, like the other baseline suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;
const learnersWithRounds: string[] = [];

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Optional-preparation Tenant");
});

after(async () => {
  if (SKIP) return;
  for (const learnerId of learnersWithRounds) {
    await fx.db.execute(sql`
      DELETE FROM prelearner_requests
       WHERE cycle_id IN (SELECT id FROM prelearner_cycles WHERE learner_id = ${learnerId})`);
    await fx.db.execute(sql`DELETE FROM prelearner_cycles WHERE learner_id = ${learnerId}`);
  }
  await fx.cleanup();
});

/** A round still collecting: the coordinator's own request is not submitted yet. */
async function openRound(learnerId: string, source: "family" | "district", coordinatorId: string): Promise<string> {
  if (!learnersWithRounds.includes(learnerId)) learnersWithRounds.push(learnerId);
  const role = source === "family" ? "primary" : "teacher";
  const [cycle] = await fx.rows<{ id: string }>(sql`
    INSERT INTO prelearner_cycles (tenant_id, learner_id, source, coordinator_id)
    VALUES (${fx.tenantId}, ${learnerId}, ${source}, ${coordinatorId}) RETURNING id`);
  await fx.db.execute(sql`
    INSERT INTO prelearner_requests (cycle_id, respondent_id, role, is_self, status)
    VALUES (${cycle.id}, ${coordinatorId}, ${role}, true, 'requested')`);
  return cycle.id;
}

const roundStarted = async (cycleId: string) =>
  (await fx.rows<{ started_at: string | null }>(sql`SELECT started_at FROM prelearner_cycles WHERE id = ${cycleId}`))[0]
    .started_at;

async function waitingState(learnerId: string): Promise<{ state: string; canContinue: boolean }> {
  const res = await fx.get(`/api/baseline/${learnerId}/waiting`, fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as { state: string; canContinue: boolean };
}

test("a round still collecting neither hides the start nor blocks it; the run uses no round", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const cycleId = await openRound(learnerId, "family", fx.parentId);

  const waiting = await waitingState(learnerId);
  assert.equal(waiting.state, "ready_to_start", "the start projection does not wait on the optional round");
  assert.equal(waiting.canContinue, true);

  const res = await fx.start(learnerId, fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
  const { sessionId } = res.json() as { sessionId: string };
  const session = await fx.session(sessionId);
  assert.equal(session.state?.preparation, undefined, "an incomplete round is not pinned to the run");
  assert.equal(await roundStarted(cycleId), null, "the round stays open for its respondents");
});

test("naming an incomplete round still starts the baseline", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const cycleId = await openRound(learnerId, "family", fx.parentId);
  const res = await fx.start(learnerId, fx.parentToken, { preparation: { source: "family", cycleId } });
  assert.equal(res.statusCode, 200, res.body);
  const { sessionId } = res.json() as { sessionId: string };
  assert.equal((await fx.session(sessionId)).state?.preparation, undefined);
  assert.equal(await roundStarted(cycleId), null);

  // The learner's one unfinished run resumes whichever round a later start
  // names (or none) — never a refusal, never a second run.
  const resumed = await fx.start(learnerId, fx.parentToken, {
    preparation: { source: "district", cycleId: "00000000-0000-4000-8000-000000000000" },
  });
  assert.equal(resumed.statusCode, 200, resumed.body);
  assert.equal((resumed.json() as { sessionId: string }).sessionId, sessionId);
  assert.deepEqual(await fx.sessionsOf(learnerId), [{ id: sessionId, status: "in_progress" }]);
});

test("two sponsors' rounds (ambiguous) do not block the start", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner();
  const teacher = await fx.addUser("TEACHER");
  await openRound(learnerId, "family", fx.parentId);
  await openRound(learnerId, "district", teacher.id);
  assert.equal((await waitingState(learnerId)).state, "ready_to_start");
  const res = await fx.start(learnerId, fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
});

test("the pre-existing readiness gate still refuses a missing required input, with the readiness projection", { skip: SKIP }, async () => {
  const { learnerId } = await fx.seedLearner({ parentAssessment: false });
  await openRound(learnerId, "family", fx.parentId);
  const res = await fx.start(learnerId, fx.parentToken);
  assert.equal(res.statusCode, 409, res.body);
  const body = res.json() as { error: string; code: string; readiness?: { canStart: boolean } };
  assert.equal(body.code, "baseline_prerequisites_incomplete");
  assert.equal(body.readiness?.canStart, false, "the 409 carries the readiness projection again");
  assert.deepEqual(await fx.sessionsOf(learnerId), [], "a refused start opens no run");
});

test("advisory Discovery refuses an incomplete primary assessment across all entry paths", { skip: SKIP }, async (t) => {
  const { learnerId } = await fx.seedLearner();
  // An older completed row can still lack a required access field. This also
  // gets past the legacy chapter route's completedAt-only preliminary check.
  await fx.db.execute(sql`UPDATE parent_assessments SET response_method = NULL WHERE learner_id = ${learnerId}`);
  const headers = { authorization: `Bearer ${fx.parentToken}` };
  const policy = await fx.app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers,
    payload: { requirements: [], startGate: "advisory" },
  });
  assert.equal(policy.statusCode, 200, policy.body);
  assert.equal(policy.json().requirementSet.startGate, "advisory");
  const cycleId = await openRound(learnerId, "family", fx.parentId);
  const teacher = await fx.addUser("TEACHER");
  await openRound(learnerId, "district", teacher.id);

  const baseline = await fx.start(learnerId, fx.parentToken);
  assert.equal(baseline.statusCode, 409, baseline.body);
  assert.equal(baseline.json().code, "baseline_prerequisites_incomplete");
  assert.equal(baseline.json().readiness.canStart, false);
  // Exercise the alternate player itself. With canonical writes enabled,
  // this endpoint routes the client back to the baseline tested above.
  const prior = process.env.AIVO_BRAIN_CANONICAL_WRITES;
  t.after(() => {
    if (prior === undefined) delete process.env.AIVO_BRAIN_CANONICAL_WRITES;
    else process.env.AIVO_BRAIN_CANONICAL_WRITES = prior;
  });
  process.env.AIVO_BRAIN_CANONICAL_WRITES = "false";
  const discovery = await fx.app.inject({
    method: "POST",
    url: `/api/discovery/${learnerId}/start`,
    headers,
    payload: { preparationSource: "family", preparationCycle: cycleId },
  });
  assert.equal(discovery.statusCode, 409, discovery.body);
  assert.equal(discovery.json().reason, "conflict");
  const chapter = await fx.app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${learnerId}/chapter`,
    headers,
    payload: { chapter: {} },
  });
  assert.equal(chapter.statusCode, 409, chapter.body);
  assert.equal(chapter.json().code, "baseline_prerequisites_incomplete");
  assert.equal(await roundStarted(cycleId), null);
  assert.deepEqual(await fx.sessionsOf(learnerId), []);
  assert.deepEqual(await fx.rows(sql`SELECT id FROM discovery_player_runs WHERE learner_id = ${learnerId}`), []);
});
