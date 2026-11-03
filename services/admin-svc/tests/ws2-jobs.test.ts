/**
 * Addendum C6 (WS2) — explicit, persisted run lifecycle for "Run now".
 *
 *  - terminalRunState maps the owning service's answer exactly
 *    (ok → succeeded, failed/partial → failed, ran:false → cancelled,
 *    dispatch error → failed, ran without outcome → unknown);
 *  - run-now writes `requested`, moves to `running` before dispatch (the
 *    requester observes `running` in the store), then the terminal state;
 *  - GET /jobs/run-requests lists them newest first with jobName/state
 *    filters and disjoint/exhaustive cursor pages;
 *  - the default requester keeps the owning route's outcome.status;
 *  - typed 403; a store that cannot record the request refuses the run
 *    (503, nothing dispatched); the list fails closed with 503.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";
import type { RunNowResult } from "../src/routes/jobs.js";

const url = process.env.DATABASE_URL;
const JOB = "research.weekly-aggregation";
const OPERATOR = { sub: "c6c20000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-jobs@aivo.dev" };

async function buildApp(db: unknown, request: (jobName: string) => Promise<RunNowResult>) {
  const { registerJobsRoutes } = await import("../src/routes/jobs.js");
  const app = Fastify({ logger: false });
  registerJobsRoutes(app, db, { runNow: { request } });
  await app.ready();
  return app;
}

test("terminalRunState maps every answer", async () => {
  const { terminalRunState } = await import("../src/routes/jobs.js");
  assert.equal(terminalRunState({ ok: true, ran: true, jobOutcome: "ok" }).state, "succeeded");
  assert.equal(terminalRunState({ ok: true, ran: true, jobOutcome: "failed" }).state, "failed");
  assert.equal(terminalRunState({ ok: true, ran: true, jobOutcome: "partial" }).state, "failed");
  assert.equal(terminalRunState({ ok: true, ran: false, reason: "not-leader" }).state, "cancelled");
  assert.equal(terminalRunState({ ok: false, error: "service returned 500" }).state, "failed");
  assert.equal(terminalRunState({ ok: true, ran: true }).state, "unknown");
  assert.equal(terminalRunState({ ok: true, status: "queued" }).state, "unknown");
});

test("default requester keeps the owning route's outcome status", async () => {
  const { defaultRunNowRequester } = await import("../src/routes/jobs.js");
  const { JOB_REGISTRY } = await import("@aivo/scheduling");
  const owner = JOB_REGISTRY.find((j) => j.jobName === JOB)!;
  const envKey = `${owner.service.replace(/-/g, "_").toUpperCase()}_URL`;
  const prev = { url: process.env[envKey], secret: process.env.AIVO_INTERNAL_SECRET, fetch: globalThis.fetch };
  process.env[envKey] = "http://owner.test";
  process.env.AIVO_INTERNAL_SECRET = "s";
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ ok: true, ran: true, reason: null, outcome: { status: "partial" } }), { status: 200 })) as typeof fetch;
  try {
    const r = await defaultRunNowRequester.request(JOB, owner);
    assert.deepEqual(r, { ok: true, ran: true, reason: undefined, status: "ran", jobOutcome: "partial" });
  } finally {
    globalThis.fetch = prev.fetch;
    if (prev.url === undefined) delete process.env[envKey];
    else process.env[envKey] = prev.url;
    if (prev.secret === undefined) delete process.env.AIVO_INTERNAL_SECRET;
    else process.env.AIVO_INTERNAL_SECRET = prev.secret;
  }
});

test("jobs: typed 403; unrecordable request refuses the run; list 503", async () => {
  let dispatched = 0;
  const app = await buildApp(throwingDb(), async () => {
    dispatched += 1;
    return { ok: true, ran: true, jobOutcome: "ok" };
  });
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/jobs/run-requests",
      headers: await bearer({ sub: OPERATOR.sub, role: "SALES" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    capture("jobs-run-requests.403", denied);
    const auth = await bearer(OPERATOR);
    const refused = await app.inject({ method: "POST", url: `/api/admin-svc/jobs/${JOB}/run-now`, headers: auth });
    assert.equal(refused.statusCode, 503);
    assert.equal(refused.json().code, "temporarily_unavailable");
    assert.equal(dispatched, 0, "nothing dispatched without its lifecycle row");
    const down = await app.inject({ method: "GET", url: "/api/admin-svc/jobs/run-requests", headers: auth });
    assert.equal(down.statusCode, 503);
    capture("jobs-run-requests.503", down);
    const bad = await app.inject({ method: "GET", url: "/api/admin-svc/jobs/run-requests?state=queued", headers: auth });
    assert.equal(bad.statusCode, 422);
    assert.equal(bad.json().code, "invalid_state");
  } finally {
    await app.close();
  }
});

test("run-now persists requested → running → terminal; list filters + cursor", { skip: !url }, async () => {
  const { createDb, closeDb, jobRunRequests } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const db = createDb(url!);
  const answers: RunNowResult[] = [
    { ok: true, ran: true, status: "ran", jobOutcome: "ok" },
    { ok: true, ran: true, status: "ran", jobOutcome: "failed" },
    { ok: true, ran: false, status: "skipped", reason: "not-leader" },
    { ok: false, error: "service returned 500" },
  ];
  const observedDuringDispatch: string[] = [];
  let next = 0;
  const app = await buildApp(db, async (jobName) => {
    const [row] = await db
      .select()
      .from(jobRunRequests)
      .where(and(eq(jobRunRequests.jobName, jobName), eq(jobRunRequests.requestedBy, OPERATOR.sub), eq(jobRunRequests.state, "running")));
    observedDuringDispatch.push(row ? "running" : "missing");
    return answers[next++]!;
  });
  try {
    await db.delete(jobRunRequests).where(eq(jobRunRequests.jobName, JOB));
    const auth = await bearer(OPERATOR);
    const first = await app.inject({ method: "POST", url: `/api/admin-svc/jobs/${JOB}/run-now`, headers: auth });
    assert.equal(first.statusCode, 200);
    assert.equal(first.json().runRequest.state, "succeeded");
    assert.equal(first.json().runRequest.jobOutcome, "ok");
    assert.ok(first.json().runRequest.startedAt && first.json().runRequest.finishedAt);
    capture("jobs-run-now.200", first);
    const second = await app.inject({ method: "POST", url: `/api/admin-svc/jobs/${JOB}/run-now`, headers: auth });
    assert.equal(second.json().runRequest.state, "failed");
    const third = await app.inject({ method: "POST", url: `/api/admin-svc/jobs/${JOB}/run-now`, headers: auth });
    assert.equal(third.json().runRequest.state, "cancelled");
    assert.equal(third.json().runRequest.reason, "not-leader");
    const fourth = await app.inject({ method: "POST", url: `/api/admin-svc/jobs/${JOB}/run-now`, headers: auth });
    assert.equal(fourth.statusCode, 502);
    assert.equal(fourth.json().runRequest.state, "failed");
    assert.equal(fourth.json().runRequest.error, "service returned 500");
    assert.deepEqual(observedDuringDispatch, ["running", "running", "running", "running"], "running is persisted before dispatch");

    // List: newest first, filters, disjoint + exhaustive pages.
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await app.inject({
        method: "GET",
        url: `/api/admin-svc/jobs/run-requests?jobName=${JOB}&limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200);
      seen.push(...res.json().items.map((r: any) => r.state));
      if (pages === 0) capture("jobs-run-requests.200", res);
      cursor = res.json().nextCursor;
      pages += 1;
    } while (cursor && pages < 5);
    assert.equal(pages, 2);
    assert.deepEqual(seen, ["failed", "cancelled", "failed", "succeeded"]);
    const failedOnly = await app.inject({ method: "GET", url: `/api/admin-svc/jobs/run-requests?jobName=${JOB}&state=failed`, headers: auth });
    assert.equal(failedOnly.json().items.length, 2);
  } finally {
    await db.delete(jobRunRequests).where(eq(jobRunRequests.jobName, JOB));
    await app.close();
    await closeDb(db);
  }
});
