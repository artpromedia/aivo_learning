/**
 * TEMPORARY verification probe (not part of the repository). Copied into
 * services/assessment-svc/test/ as zz-tmp-probe-legacy-finalize.test.ts, run,
 * and deleted again.
 *
 * Question: why can finalizeBaselineSession answer kind "failed" for a
 * long-lived, legacy-shaped run when it succeeds for a fresh one? Each variant
 * builds a run through the real routes, changes ONE thing to resemble an old
 * run or an old learner, drives it to awaiting_finalization and calls the
 * finalizer exactly as the reconciliation worker does, with a log that keeps
 * the failure facts (stage, sqlstate, message).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type StartBody } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
let fx: BaselineRunFixture;
let finalizeBaselineSession: any;
let serviceAuditRequest: any;
const results: string[] = [];

before(async () => {
  delete process.env.AIVO_BASELINE_DISCOVERY_SECTIONS; // staging/prod config: legacy selection
  fx = await createBaselineRunFixture(URL, "Probe legacy finalize");
  ({ finalizeBaselineSession, serviceAuditRequest } = await import("../src/services/baseline-finalizer.js"));
});
after(async () => {
  console.log("\n# ==== PROBE SUMMARY ====");
  for (const r of results) console.log(`# ${r}`);
  try {
    await fx.cleanup();
  } catch (e: any) {
    console.log(`# cleanup incomplete (probe rows left in the scratch database): ${String(e?.message).slice(0, 120)}`);
  }
});

/** Finalize as the reconciliation worker does; return the outcome and the failure facts logged. */
async function workerFinalize(sessionId: string) {
  const logged: any[] = [];
  const log = {
    info() {},
    warn(o: any, m: string) {
      logged.push({ level: "warn", m, ...o });
    },
    error(o: any, m: string) {
      logged.push({ level: "error", m, ...o });
    },
  };
  const [row] = (await fx.db.execute(sql`SELECT id FROM adaptive_baseline_sessions WHERE id = ${sessionId}`)) as any;
  assert.ok(row);
  const { adaptiveBaselineSessions, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [session] = await fx.db.select().from(adaptiveBaselineSessions).where(eq(adaptiveBaselineSessions.id, sessionId)).limit(1);
  const [learner] = await fx.db.select().from(learners).where(eq(learners.id, session.learnerId)).limit(1);
  const outcome = await finalizeBaselineSession({
    db: fx.db,
    learner,
    row: session,
    estimator: "sgd",
    request: serviceAuditRequest(log, "assessment-svc:baseline-reconciliation"),
    log,
    requestId: "probe",
  });
  const failure = logged.find((l) => l.m === "baseline_finalize_transaction_failed") ?? null;
  return { outcome, failure, logged };
}

/** Answer every remaining item; `legacy` omits servedItemId (pre-instance sessions). */
async function answerAll(learnerId: string, started: StartBody & { phase?: string }, opts: { legacy?: boolean; responseTimeMs?: number | (() => number); max?: number } = {}) {
  let item: any = started.item;
  let n = 0;
  while (item && n < (opts.max ?? 400)) {
    const rt = typeof opts.responseTimeMs === "function" ? opts.responseTimeMs() : (opts.responseTimeMs ?? 2000);
    const payload: Record<string, unknown> = {
      sessionId: started.sessionId,
      servedActivityId: item.servedActivityId,
      ...(opts.legacy ? {} : { servedItemId: item.servedItemId, operationId: `op-${randomUUID()}` }),
      response: item.choices?.[0]?.id ?? "0",
      responseTimeMs: rt,
      supported: item.support != null,
    };
    const res = await fx.respond(learnerId, fx.parentToken, payload);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    n += 1;
    item = body.done ? null : body.item;
  }
  return n;
}

function record(name: string, r: Awaited<ReturnType<typeof workerFinalize>>) {
  const f = r.failure;
  const line = `${name}: outcome=${r.outcome.kind}${r.outcome.stage ? ` stage=${r.outcome.stage}` : ""}${
    f ? ` sqlstate=${f.sqlstate ?? "-"} constraint=${f.constraint ?? "-"} table=${f.table ?? "-"} err=${String(f.err_message).replace(/\s+/g, " ").slice(0, 260)}` : ""
  }`;
  results.push(line);
  console.log(`# ${line}`);
}

test("A control: fresh legacy-selection run, finalized by the worker path", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await answerAll(learnerId, s);
  const r = await workerFinalize(s.sessionId);
  record("A control", r);
  assert.equal(r.outcome.kind, "finalized");
});

test("B pre-instance session: no servedCount / servedInstance in state, answers carry no servedItemId", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET state = state - 'servedCount' - 'servedInstance', started_by_capability = NULL WHERE id = ${s.sessionId}`);
  await fx.db.execute(sql`DELETE FROM baseline_generated_items WHERE session_id = ${s.sessionId}`);
  const n = await answerAll(learnerId, s, { legacy: true });
  const row = await fx.session(s.sessionId);
  const r = await workerFinalize(s.sessionId);
  record(`B pre-instance (answers=${n}, status before=${row.status})`, r);
});

test("C state without accessContext / accessPreferences / readAloudRequested / admittedModeState / placementLanguage", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await fx.db.execute(sql`
    UPDATE adaptive_baseline_sessions
       SET state = jsonb_set(state - 'accessContext' - 'accessPreferences' - 'readAloudRequested' - 'admittedModeState',
                             '{bankParams}', (state->'bankParams') - 'placementLanguage' - 'selectionVersion'),
           started_by_capability = NULL
     WHERE id = ${s.sessionId}`);
  await answerAll(learnerId, s);
  record("C stripped access/placement fields", await workerFinalize(s.sessionId));
});

for (const [label, ctx] of [
  ["D1 accessContext without sources", { requiresReadAloud: false, requiresAAC: false, responseMode: null }],
  ["D2 accessContext with boolean extendedTime, no sources", { requiresReadAloud: true, requiresAAC: false, responseMode: "touch", extendedTime: true, breaksPreferred: false }],
  ["D3 accessContext null", null],
  ["D4 accessContext with sources but no iepProfileIds", { requiresReadAloud: false, requiresAAC: false, responseMode: null, sources: { profileRevisionId: null, profileVersion: null } }],
] as const) {
  test(label, async () => {
    const { learnerId } = await fx.seedLearner();
    const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
    await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET state = jsonb_set(state, '{accessContext}', ${JSON.stringify(ctx)}::jsonb) WHERE id = ${s.sessionId}`);
    let n = 0;
    try {
      n = await answerAll(learnerId, s);
    } catch (e: any) {
      results.push(`${label}: could not be answered to the end: ${String(e?.message).slice(0, 200)}`);
      return;
    }
    record(`${label} (answers=${n})`, await workerFinalize(s.sessionId));
  });
}

test("E a learner with an earlier finalized baseline, a built brain state, a consumed clone job and mastery-svc rows", async () => {
  const { learnerId } = await fx.seedLearner();
  const first = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await answerAll(learnerId, first);
  record("E first run", await workerFinalize(first.sessionId));
  // What other services did since: brain-svc built the brain and closed the job,
  // mastery-svc moved the baseline anchors.
  await fx.db.execute(sql`INSERT INTO brain_states (tenant_id, learner_id, version, curriculum_alignment) VALUES (${fx.tenantId}, ${learnerId}, 3, '{"grade_band":"3","delivery_level":"3"}'::jsonb)`);
  await fx.db.execute(sql`UPDATE brain_clone_jobs SET status = 'completed' WHERE learner_id = ${learnerId}`);
  await fx.db.execute(sql`UPDATE learner_skill_mastery SET model_version = 'bkt-irt-v1', n_obs = n_obs + 7 WHERE learner_id = ${learnerId}`);
  const second = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  assert.notEqual(second.sessionId, first.sessionId);
  await answerAll(learnerId, second);
  record("E second run (rebaseline with brain state present)", await workerFinalize(second.sessionId));
});

test("F a learner_profiles row and a curriculum alignment written by other writers before the run", async () => {
  const { learnerId } = await fx.seedLearner();
  await fx.db.execute(sql`
    INSERT INTO learner_profiles (tenant_id, learner_id, theta_placement, modality_fit, processing_speed_ms, frustration_rate, attention_run_length, frustration_tolerance, items_administered, baseline_completed_at)
    VALUES (${fx.tenantId}, ${learnerId}, 0, '[]'::jsonb, 0, 0, 0, 'not_assessed', 0, now())`);
  await fx.db.execute(sql`UPDATE learners SET curriculum_alignment = '{"grade_band":"3","delivery_level":"2","delivery_levels":{"math":"2"},"standards":["CCSS.MATH.3.OA.A.1"],"syllabus":{"objectives":["1-1"]}}'::jsonb WHERE id = ${learnerId}`);
  await fx.db.execute(sql`INSERT INTO brain_states (tenant_id, learner_id, version) VALUES (${fx.tenantId}, ${learnerId}, 1)`);
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await answerAll(learnerId, s);
  record("F fixture-shaped learner rows", await workerFinalize(s.sessionId));
});

test("G the run's pinned requirement set was superseded by a newer active set", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  const row = await fx.session(s.sessionId);
  await fx.db.execute(sql`UPDATE baseline_requirement_sets SET status = 'superseded' WHERE id = ${row.requirement_set_id}`);
  await answerAll(learnerId, s);
  record(`G superseded pinned set (pin=${row.requirement_set_id ? "present" : "absent"})`, await workerFinalize(s.sessionId));
});

for (const grade of ["K", "PreK", "12", "Grade 3", "13", ""]) {
  test(`H learner grade changed mid-run to "${grade}"`, async () => {
    const { learnerId } = await fx.seedLearner();
    const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
    await answerAll(learnerId, s, { max: 5 });
    await fx.db.execute(sql`UPDATE learners SET grade_level = ${grade === "" ? null : grade} WHERE id = ${learnerId}`);
    const again = await fx.start(learnerId, fx.parentToken);
    if (again.statusCode !== 200) {
      results.push(`H grade "${grade}": resume after grade change answered ${again.statusCode} ${again.body.slice(0, 160)}`);
      return;
    }
    const resumed = again.json() as StartBody;
    if (resumed.sessionId !== s.sessionId) {
      results.push(`H grade "${grade}": resume opened a different session (old abandoned)`);
      return;
    }
    try {
      await answerAll(learnerId, resumed);
    } catch (e: any) {
      results.push(`H grade "${grade}": could not be answered to the end: ${String(e?.message).slice(0, 200)}`);
      return;
    }
    record(`H grade "${grade}"`, await workerFinalize(s.sessionId));
  });
}

test("I response times a client may send: fractional, and larger than a 32-bit integer", async () => {
  for (const [label, rt] of [
    ["I1 fractional responseTimeMs 2345.678", 2345.678],
    ["I2 responseTimeMs 1794777218327 (Date.now() minus an unset shownAt of 0)", 1794777218327],
  ] as const) {
    const { learnerId } = await fx.seedLearner();
    const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
    await answerAll(learnerId, s, { responseTimeMs: rt });
    record(label, await workerFinalize(s.sessionId));
  }
});

test("J one answer per day over weeks: started_at and answers far in the past", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET started_at = now() - interval '40 days', created_at = now() - interval '40 days' WHERE id = ${s.sessionId}`);
  await fx.db.execute(sql`UPDATE parent_assessments SET completed_at = now() - interval '60 days', created_at = now() - interval '60 days' WHERE learner_id = ${learnerId}`);
  await fx.db.execute(sql`UPDATE consents SET created_at = now() - interval '60 days' WHERE subject_id = ${learnerId}`);
  await answerAll(learnerId, s);
  record("J long-lived run", await workerFinalize(s.sessionId));
});
