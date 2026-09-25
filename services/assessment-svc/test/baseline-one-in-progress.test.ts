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
 *     refuse the new row;
 *   - the retired client-authoritative start (flag-gated) always opens a new
 *     run: it abandons the learner's previous in-progress run in the same
 *     transaction instead of failing on the index;
 *   - `isOneInProgressViolation` recognises only that index's violation,
 *     wrapped or not.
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
