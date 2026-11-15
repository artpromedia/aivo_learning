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


test("K a profile revision of this learner stored under ANOTHER tenant id (tenant-scoped version allocation vs learner-scoped unique index)", async () => {
  const { learnerId } = await fx.seedLearner();
  // First run finalizes normally: revision v1 in the learner's tenant.
  const first = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await answerAll(learnerId, first);
  record("K first run", await workerFinalize(first.sessionId));
  // The revision is now held under a different tenant id (a learner whose tenant changed, or a seed that wrote another tenant).
  const other = await fx.addUser("PARENT", { tenantId: randomUUID() });
  const [{ tenant_id: otherTenant }] = await fx.rows<{ tenant_id: string }>(sql`SELECT tenant_id FROM users WHERE id = ${other.id}`);
  await fx.db.execute(sql`UPDATE learner_adaptive_profiles SET tenant_id = ${otherTenant} WHERE learner_id = ${learnerId}`);
  const second = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await answerAll(learnerId, second);
  const st = (await fx.finalization(learnerId, fx.parentToken)).json() as any;
  console.log(`# K status before finalize: revision=${JSON.stringify(st.finalization.revision)} prior=${JSON.stringify(st.finalization.priorGoverningRevision)}`);
  record("K second run, earlier revision under another tenant", await workerFinalize(second.sessionId));
  const viaRoute = await fx.finalize(learnerId, fx.parentToken, second.sessionId);
  results.push(`K route finalize: ${viaRoute.statusCode} ${viaRoute.body.slice(0, 200)}`);
});

test("L the route answer for a failed finalize, and what /start and GET /finalization say afterwards (fractional response time)", async () => {
  const { learnerId } = await fx.seedLearner();
  const s = (await fx.start(learnerId, fx.parentToken)).json() as StartBody;
  await answerAll(learnerId, s, { responseTimeMs: 2345.678 });
  const r1 = await fx.finalize(learnerId, fx.parentToken, s.sessionId);
  const r2 = await fx.finalize(learnerId, fx.parentToken, s.sessionId);
  const st = await fx.start(learnerId, fx.parentToken);
  const fin = (await fx.finalization(learnerId, fx.parentToken)).json() as any;
  results.push(`L finalize #1: ${r1.statusCode} ${r1.body.slice(0, 220)}`);
  results.push(`L finalize #2: ${r2.statusCode}`);
  results.push(`L start afterwards: ${st.statusCode} awaitingFinalization=${(st.json() as any).awaitingFinalization} item=${JSON.stringify((st.json() as any).item)}`);
  results.push(`L finalization: phase=${fin.finalization.phase} lastFinalize=${JSON.stringify(fin.finalization.lastFinalize)}`);
});
