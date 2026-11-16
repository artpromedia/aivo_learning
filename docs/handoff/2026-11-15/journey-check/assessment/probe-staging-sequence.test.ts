/**
 * TEMPORARY verification probe (not part of the repository). Copied into
 * services/assessment-svc/test/ under the name zz-tmp-probe-staging-sequence.test.ts,
 * run, and deleted again.
 *
 * It replays, through the real assessment-svc routes against Postgres, the
 * exact request sequence that e2e/tests/staging/parent-write-journeys.spec.ts
 * (as updated by 21dc22a5e) sends through the web BFF, and checks every
 * assertion that spec makes on the service's answers.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type StartBody, type RespondBody } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
let fx: BaselineRunFixture;
before(async () => {
  fx = await createBaselineRunFixture(URL, "Probe staging sequence");
});
after(async () => {
  await fx.cleanup();
});

/** The body the staging spec posts to /respond (no operationId). */
const stagingRespond = (s: { sessionId: string; item: any; phase?: string }) => ({
  sessionId: s.sessionId,
  servedActivityId: s.item.servedActivityId,
  ...(s.item.servedItemId ? { servedItemId: s.item.servedItemId } : {}),
  response: s.item.choices[0].id,
  responseTimeMs: 2000,
  ...(s.phase === "supported_retest" ? { supported: true } : {}),
});

const postIntake = (learnerId: string) =>
  fx.app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fx.parentToken}` },
    payload: { learnerId, communicationMode: "verbal", deviceInteraction: "independent", responseMethod: "touch_select" },
  });

test("P1 staging sequence: start, answer to the end, start again (same session awaiting finalization), finalize 200, start again (new session with an item)", async () => {
  const { learnerId } = await fx.seedLearner();
  const start = await fx.start(learnerId, fx.parentToken);
  assert.equal(start.statusCode, 200, start.body);
  let s1 = start.json() as StartBody & { phase?: string };
  assert.ok(s1.item, "the run serves an item");

  // Answer with the staging spec's own respond body until the ladder closes.
  let cur: any = s1;
  let last: RespondBody | null = null;
  let n = 0;
  while (cur.item && n < 400) {
    const before = cur.itemsAnswered ?? 0;
    const inRetest = cur.phase === "supported_retest";
    const res = await fx.respond(learnerId, fx.parentToken, stagingRespond(cur));
    assert.equal(res.statusCode, 200, res.body);
    const r = res.json() as RespondBody;
    if (inRetest) assert.equal(r.itemsAnswered, before, "retest answers do not move itemsAnswered");
    else assert.ok(r.itemsAnswered > before, "an independent answer increments itemsAnswered");
    // The spec's leakage assertion.
    const text = JSON.stringify(r);
    for (const needle of ['"answerKey"', '"correct"', '"irt', '"difficulty"', '"discrimination"']) {
      assert.ok(!text.includes(needle), `respond payload leaks ${needle}`);
    }
    last = r;
    n += 1;
    if (r.done) break;
    // The spec re-reads through a FRESH start on an open run: same session, resumed.
    if (n === 1) {
      const again = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
      assert.equal(again.sessionId, s1.sessionId);
      assert.equal(again.resumed, true);
      assert.ok((again.itemsAnswered ?? 0) >= r.itemsAnswered);
    }
    cur = { sessionId: s1.sessionId, item: r.item, phase: r.phase, itemsAnswered: r.itemsAnswered };
  }
  assert.ok(last && last.done === true, `the ladder closed after ${n} answers`);

  // The spec's done:true branch (lines 281-293 of the updated spec).
  const again = await fx.start(learnerId, fx.parentToken);
  assert.equal(again.statusCode, 200, again.body);
  const s2 = again.json() as StartBody;
  assert.equal(s2.sessionId, s1.sessionId, "the closed run must be the one awaiting finalization");
  assert.equal(s2.awaitingFinalization, true);
  assert.equal(s2.done, true);
  assert.equal(s2.item ?? null, null);
  assert.ok((s2.itemsAnswered ?? 0) >= last!.itemsAnswered);

  // finalizeRun(): expects exactly 200.
  const fin = await fx.finalize(learnerId, fx.parentToken, s1.sessionId);
  assert.equal(fin.statusCode, 200, fin.body);

  // The NEXT certification cycle: start must be 200 and serve an item.
  const next = await fx.start(learnerId, fx.parentToken);
  assert.equal(next.statusCode, 200, next.body);
  const s3 = next.json() as StartBody;
  assert.notEqual(s3.sessionId, s1.sessionId, "a NEW session after finalize");
  assert.ok(s3.item, "the new session serves an item");
  assert.notEqual(s3.awaitingFinalization, true);
  console.log(`# P1 answers=${n} first=${s1.sessionId} next=${s3.sessionId}`);
});

test("P2 the spec's no-item self-heal: a run found already awaiting finalization is finalized, then a fresh start serves an item", async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  // A later certification run opens here.
  const s1 = (await fx.start(learnerId, fx.parentToken, { accessPreferences: { responseMode: "touch", readAloud: "onRequest" } })).json() as StartBody;
  assert.equal(s1.sessionId, sessionId);
  assert.equal(s1.item, null);
  assert.equal(s1.awaitingFinalization, true);
  const fin = await fx.finalize(learnerId, fx.parentToken, s1.sessionId);
  assert.equal(fin.statusCode, 200, fin.body);
  const fresh = await fx.start(learnerId, fx.parentToken);
  assert.equal(fresh.statusCode, 200, fresh.body);
  const s = fresh.json() as StartBody;
  assert.notEqual(s.sessionId, sessionId);
  assert.ok(s.item);
});

test("P3 finalize with readiness prerequisites incomplete answers 409 baseline_prerequisites_incomplete (not 200); the parent intake through the real route resolves it", async () => {
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  // The fixture parent's intake row is gone / no longer requirement-grade.
  await fx.db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);

  // /start still answers 200 for the parked run: the spec's startRun() self-heal
  // (which keys on a 409 from /start) never fires.
  const st = await fx.start(learnerId, fx.parentToken);
  assert.equal(st.statusCode, 200, st.body);
  assert.equal((st.json() as StartBody).awaitingFinalization, true);

  const blocked = await fx.finalize(learnerId, fx.parentToken, sessionId);
  console.log(`# P3 finalize with intake missing -> ${blocked.statusCode} ${blocked.body.slice(0, 220)}`);
  assert.equal(blocked.statusCode, 409, blocked.body);
  const b = blocked.json() as Record<string, any>;
  assert.equal(b.code, "baseline_prerequisites_incomplete");
  assert.equal(b.state, "pending_resolution");
  assert.ok(
    b.readiness.blockers.every((x: any) => x.evidenceType === "parent_assessment" && x.role === "parent"),
    JSON.stringify(b.readiness.blockers),
  );

  // What the spec's startRun does for a 409 on /start, applied here by hand.
  const intake = await postIntake(learnerId);
  assert.equal(intake.statusCode, 200, intake.body);
  const ok = await fx.finalize(learnerId, fx.parentToken, sessionId);
  assert.equal(ok.statusCode, 200, ok.body);
});

test("P4 a NEW start with the parent intake missing is the typed 409 the spec self-heals; after the intake the start is 200 with an item", async () => {
  const { learnerId } = await fx.seedLearner({ parentAssessment: false });
  const refused = await fx.start(learnerId, fx.parentToken);
  assert.equal(refused.statusCode, 409, refused.body);
  const body = refused.json() as Record<string, any>;
  assert.equal(body.code, "baseline_prerequisites_incomplete");
  const blockers = body.readiness?.blockers ?? [];
  assert.ok(blockers.length > 0);
  assert.ok(
    blockers.every((b: any) => b?.evidenceType === "parent_assessment" && b?.role === "parent"),
    `blockers the spec can self-complete: ${JSON.stringify(blockers)}`,
  );
  assert.deepEqual(await fx.sessionsOf(learnerId), [], "no session row for a refused start");
  const intake = await postIntake(learnerId);
  assert.equal(intake.statusCode, 200, intake.body);
  const start = await fx.start(learnerId, fx.parentToken);
  assert.equal(start.statusCode, 200, start.body);
  assert.ok((start.json() as StartBody).item);
});

test("P5 finalize twice in parallel and finalize racing the reconciliation worker: one revision, one outbox event, one clone job", async () => {
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const { learnerId } = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  // Make the run eligible for the sweep regardless of its age threshold.
  await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET completed_at = now() - interval '2 hours', updated_at = now() - interval '2 hours' WHERE id = ${sessionId}`);
  const [a, b, c, sweep] = await Promise.all([
    fx.finalize(learnerId, fx.parentToken, sessionId),
    fx.finalize(learnerId, fx.parentToken, sessionId),
    fx.finalize(learnerId, fx.parentToken, sessionId),
    (reconcileUnfinalizedBaselinesOnce as any)(fx.db, { info() {}, warn() {}, error() {} }, { estimator: "sgd", limit: 50 }).catch((e: any) => ({ threw: String(e?.message ?? e) })),
  ]);
  console.log(`# P5 statuses ${a.statusCode} ${b.statusCode} ${c.statusCode} sweep=${JSON.stringify(sweep)}`);
  for (const r of [a, b, c]) assert.equal(r.statusCode, 200, r.body);
  const ids = new Set([a, b, c].map((r) => (r.json() as any).adaptiveProfileId));
  assert.equal(ids.size, 1, "every finalize names the same revision");
  const revs = await fx.rows(sql`SELECT id FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`);
  assert.equal(revs.length, 1);
  const outbox = await fx.rows(sql`SELECT 1 FROM adaptive_event_outbox WHERE idempotency_key = ${`baseline_finalized:${sessionId}`}`);
  assert.equal(outbox.length, 1);
  const jobs = await fx.rows(sql`SELECT 1 FROM brain_clone_jobs WHERE learner_id = ${learnerId}`);
  assert.equal(jobs.length, 1);
});

test("P6 two devices: a double submit of the same answer without an operation id, and two different answers to the same serving", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody & { phase?: string };
  const body = stagingRespond(s as any);
  const [r1, r2] = await Promise.all([
    fx.respond(learnerId, fx.parentToken, body),
    fx.respond(learnerId, fx.parentToken, body),
  ]);
  console.log(`# P6 double submit (no operationId) -> ${r1.statusCode} / ${r2.statusCode} :: ${r1.body.slice(0, 120)} :: ${r2.body.slice(0, 160)}`);
  const codes = [r1.statusCode, r2.statusCode].sort();
  assert.ok(codes[0] === 200, "one of them is accepted");
  assert.ok([200, 409].includes(codes[1]), `the other is a replay or a typed 409, got ${codes[1]}`);
  for (const r of [r1, r2]) assert.ok(r.statusCode < 500, r.body);
  const row = await fx.session(s.sessionId);
  assert.equal((row.state.run.administered ?? []).length + (row.state.run.skipped ?? []).length <= 1, true, "the serving was recorded at most once");
  // The loser's recovery: /start serves the current pending item.
  const resumed = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  assert.equal(resumed.sessionId, s.sessionId);
  assert.ok(resumed.item);
  assert.notEqual(resumed.item!.servedItemId, s.item!.servedItemId, "the answered serving is not re-served");
});
