/**
 * TEMPORARY verification probe (not part of the repository). Run against a copy
 * of the scratch database in which learner_skill_mastery has no server defaults
 * on its migration-0123 columns (see drift-learner-skill-mastery.sql): the shape
 * mastery-svc's create_all() gives the table when it runs before the Drizzle
 * migration. A FRESH learner, a fresh run, through the real routes.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
let fx: BaselineRunFixture;
before(async () => {
  delete process.env.AIVO_BASELINE_DISCOVERY_SECTIONS;
  fx = await createBaselineRunFixture(URL, "Probe drift finalize");
});
after(async () => {
  try { await fx.cleanup(); } catch { /* scratch database */ }
});

test("a fresh run on a database whose learner_skill_mastery has no server defaults: finalize fails at mastery_seed, for the route and for the worker", async () => {
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const { learnerId } = await fx.seedLearner();
  const { sessionId, answers } = await fx.runToLastAnswer(learnerId, fx.parentToken);
  console.log(`# answers=${answers.length}`);

  const viaRoute = await fx.finalize(learnerId, fx.parentToken, sessionId);
  console.log(`# route finalize -> ${viaRoute.statusCode} ${viaRoute.body}`);
  assert.equal(viaRoute.statusCode, 500);
  assert.equal((viaRoute.json() as any).code, "finalize_failed");

  const logged: any[] = [];
  const log = { info() {}, warn(o: any, m: string) { logged.push({ m, ...o }); }, error(o: any, m: string) { logged.push({ m, ...o }); } };
  await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '1 hour' WHERE id = ${sessionId}`);
  for (let i = 0; i < 3; i += 1) {
    const stats = await reconcileUnfinalizedBaselinesOnce(fx.db, log, { estimator: "sgd", limit: 50 });
    console.log(`# worker sweep ${i + 1}: ${JSON.stringify(stats)}`);
    await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '1 hour' WHERE id = ${sessionId}`);
  }
  const f = logged.find((l) => l.m === "baseline_finalize_transaction_failed");
  console.log(`# worker failure facts: stage=${f?.stage} sqlstate=${f?.sqlstate} constraint=${f?.constraint} table=${f?.table} err=${String(f?.err_message).replace(/\s+/g, " ").slice(0, 400)}`);
  assert.equal(f?.stage, "mastery_seed");

  const start = (await fx.start(learnerId, fx.parentToken)).json() as any;
  const fin = (await fx.finalization(learnerId, fx.parentToken)).json() as any;
  console.log(`# /start afterwards: sessionId same=${start.sessionId === sessionId} item=${JSON.stringify(start.item)} done=${start.done} resumed=${start.resumed} awaitingFinalization=${start.awaitingFinalization} itemsAnswered=${start.itemsAnswered} phase=${start.phase}`);
  console.log(`# finalization: ${JSON.stringify({ status: fin.finalization.status, phase: fin.finalization.phase, finalizedAt: fin.finalization.finalizedAt, revision: fin.finalization.revision, priorGoverningRevision: fin.finalization.priorGoverningRevision, lastFinalize: fin.finalization.lastFinalize })}`);
  const revs = await fx.rows(sql`SELECT 1 FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`);
  const prof = await fx.rows(sql`SELECT 1 FROM learner_profiles WHERE learner_id = ${learnerId}`);
  console.log(`# rows written for the learner: revisions=${revs.length} learner_profiles=${prof.length}`);
  assert.equal(revs.length, 0);
});
