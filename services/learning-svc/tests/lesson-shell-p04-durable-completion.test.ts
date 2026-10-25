/**
 * P04 — durable learner completion, proven at the mounted route against a
 * REAL migrated Postgres (no fake db, no mocked transaction semantics).
 *
 * Evidence this answers — and what it does NOT establish: nightly
 * 35815707186 android shard 1 (job 107041748628, hierarchy step 250) and the
 * tablet lane (job 107051867848 — its job log only shows the failed
 * assertion; its debug artifact 10733934885 has the same state at hierarchy
 * step 251), and the post-deploy run 35853001348 on 125545ab (android shard
 * 1, job 107163001756) tapped Next on the final, server-verified exit-ticket
 * step and landed on lesson-root-error-recoverable ("We couldn't save your
 * lesson") within one Maestro lookup (≤ ~10 s). The same walk PASSED on
 * android shard 1 of 35304423184 (Sept 18), before the atomic claim (F05,
 * b085d1ab) was deployed. WHICH effect fails in staging is NOT identified
 * (no HTTP status in any log, the pre-P04 client dropped the server's
 * answer); the "staging-shaped" test below replays the mobile sequence over
 * fixture-shaped state and completes — a negative reproduction, kept as
 * regression coverage. The shell-event savepoint tests (1, 2) pin a LATENT
 * hazard that is hardened here, not the verified cause. What these tests
 * pin:
 *
 *   1. A failing BEST-EFFORT shell event inside the claim (scaffold_adjusted,
 *      lesson_completed) cannot poison the transaction (latent hazard: no
 *      real constraint on lesson_shell_events can fail these inserts today;
 *      the failure is injected).
 *   2. A DETERMINISTIC effect failure (integrity SQLSTATE) answers a typed,
 *      NON-retryable body naming the failing stage, commits NOTHING, and a
 *      resend after the fault is gone lands every effect exactly once; a
 *      TRANSIENT failure (40001) is typed retryable; a non-database
 *      exception anywhere in the handler answers the same leak-free typed
 *      body (internal, non-retryable, with its stage) — never Fastify's
 *      default body with the raw message.
 *   3. Double submit / network-retry storm: concurrent and repeated
 *      completes return the same summary and write every effect (summary,
 *      policy outcome, engagement milestone, lesson_completed event,
 *      outbox commands/observations/signals, mastery evidence, usage
 *      commit) exactly once. Lesson completion feeds IEP only through these
 *      keyed outbox rows (iep-svc has no lesson-completion consumer), so
 *      exactly-once here is exactly-once downstream.
 *   4. The exact mobile request sequence (learner bearer, x-aivo-surface:
 *      mobile, resume offer → start fresh, wrong-then-right answers, speak
 *      attestation) completes durably, the parent sees the lesson, and the
 *      completion receipt reports it exactly once (another tenant is
 *      refused the receipt).
 *   5. A finished-but-unclaimed lesson (the device never confirmed the
 *      claim) is claimed by the SERVER's sweeper through the same route —
 *      by the sweeper's OWN request (asserted alone, not only in a race it
 *      could lose to a device call), once, even racing a late device
 *      completion — while unfinished or still-in-grace sessions are left
 *      alone. A refused sweeper identity (401/403) is a FAILED pass, never
 *      an "ok" pass that silently claims nothing.
 *
 * Fault injection is a REAL database failure: a NOT VALID check constraint
 * or a trigger scoped to the test's own session id (a statement PostgreSQL
 * rejects), added and dropped around the one request — never a production
 * code seam.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

// buildApp starts the real unclaimed-completion cron unless NODE_ENV=test; it swept this suite's aged lessons mid-test in CI.
process.env.NODE_ENV = "test";

let app: any;
let db: any;
let closeDb: any;
let dbm: any;
let orm: any;
const realFetch = globalThis.fetch;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbm.closeDb;
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  // Downstream services (brain-svc context, ai-svc) are best-effort in
  // prepare; refuse them so the test never depends on a live network.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
  learnerToken: string;
}

async function seedFamily(plan: "premium" | "free" = "premium"): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `p04-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Durable Parent", email: `p04-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Dana Durable", email: `p04-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Dana Durable", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
    baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan,
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
  };
}

async function call(token: string, method: string, url: string, payload?: unknown, mobile = false) {
  const res = await app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token}`, ...(mobile ? { "x-aivo-surface": "mobile" } : {}) },
    payload,
  });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: res.body as string };
}

const complete = (fam: Family, sessionId: string, mobile = true) =>
  call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {}, mobile);

async function serverLesson(sessionId: string): Promise<{ steps: Step[] }> {
  const [row] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.lesson;
}

/**
 * Walk the prepared lesson to its final verdict the way the Maestro walk
 * drives a learner: on practice steps the first (wrong) choice twice — the
 * server ladder reaches solve-together (support), which restores a scaffold
 * rung and so exercises the scaffold_adjusted branch — everything else with
 * the server's own correct response. The answer KEY is read server-side by
 * this test only (correctAnswerFor over the stored lesson); nothing here
 * reaches a client.
 */
async function walkToFinalVerdict(fam: Family, sessionId: string, mobile = true): Promise<void> {
  const { steps } = await serverLesson(sessionId);
  let i = 0;
  for (let guard = 0; guard < 80 && i < steps.length; guard++) {
    const step = steps[i]!;
    const wrongIndex = Array.isArray((step as any).choices)
      ? (step as any).choices.findIndex((c: { correct?: boolean }) => !c.correct)
      : -1;
    let verdict: any = null;
    if (wrongIndex >= 0 && step.stage === "practice") {
      for (let k = 0; k < 2; k++) {
        const r = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
          stepId: step.id, response: { choiceIndex: wrongIndex }, hintsUsed: 0, inputMode: "tap",
          clientEventId: `p04-w${k}-${sessionId}-${step.id}`,
        }, mobile);
        assert.equal(r.status, 200, JSON.stringify(r.body));
        verdict = r.body;
        if (verdict.result !== "incorrect") break;
      }
    }
    if (!verdict || verdict.result === "incorrect") {
      const r = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
        stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap",
        clientEventId: `p04-c-${sessionId}-${step.id}`,
      }, mobile);
      assert.equal(r.status, 200, JSON.stringify(r.body));
      verdict = r.body;
    }
    if (verdict.completed) return;
    i = verdict.nextStepIndex ?? i + 1;
  }
  assert.fail("the walk never reached the final verdict");
}

async function prepareFresh(fam: Family, mobile = true): Promise<string> {
  const prep = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", {
    learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true,
  }, mobile);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  return prep.body.sessionId as string;
}

/** Add a check constraint that makes PostgreSQL reject ONE statement shape for ONE session. */
async function withRejectedRows<T>(table: string, predicate: string, fn: () => Promise<T>): Promise<T> {
  const name = `p04_fault_${Math.random().toString(16).slice(2, 10)}`;
  await db.execute(orm.sql.raw(`alter table ${table} add constraint ${name} check (not (${predicate})) not valid`));
  try {
    return await fn();
  } finally {
    await db.execute(orm.sql.raw(`alter table ${table} drop constraint if exists ${name}`));
  }
}

async function count(sqlText: string): Promise<number> {
  const res = await db.execute(orm.sql.raw(sqlText));
  const rows = (res as any).rows ?? res;
  return Number(rows[0]?.n ?? 0);
}

async function effectCounts(fam: Family, sessionId: string) {
  const sid = sessionId.replace(/'/g, "");
  return {
    status: (await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId)))[0].status,
    summaries: await count(`select count(*)::int as n from lesson_session_summaries where lesson_session_id = '${sid}'`),
    policyOutcomes: await count(`select count(*)::int as n from adaptive_policy_outcomes where lesson_session_id = '${sid}'`),
    milestones: await count(`select count(*)::int as n from learner_milestones where metadata->>'sessionId' = '${sid}'`),
    completedEvents: await count(`select count(*)::int as n from lesson_shell_events where lesson_session_id = '${sid}' and event_type = 'lesson_completed'`),
    scaffoldEvents: await count(`select count(*)::int as n from lesson_shell_events where lesson_session_id = '${sid}' and event_type = 'scaffold_adjusted'`),
    explainability: await count(`select count(*)::int as n from adaptive_explainability_events where lesson_session_id = '${sid}'`),
    evidence: await count(`select count(*)::int as n from adaptive_mastery_evidence where lesson_session_id = '${sid}'`),
    outboxRows: await count(`select count(*)::int as n from adaptive_event_outbox where idempotency_key like '%${sid}%'`),
    outboxKeys: await count(`select count(distinct idempotency_key)::int as n from adaptive_event_outbox where idempotency_key like '%${sid}%'`),
    usageCommits: await count(
      `select count(*)::int as n from learning_usage_events e join learning_usage_sessions s on s.id = e.session_id where s.lesson_session_id = '${sid}' and e.kind = 'commit'`,
    ),
  };
}

for (const eventType of ["scaffold_adjusted", "lesson_completed"] as const) {
  test(`a failing best-effort ${eventType} event no longer strands the finished lesson`, { skip: SKIP }, async () => {
    const fam = await seedFamily();
    const sessionId = await prepareFresh(fam);
    await walkToFinalVerdict(fam, sessionId);
    const beforeCompletion = await effectCounts(fam, sessionId);

    const done = await withRejectedRows(
      "lesson_shell_events",
      `event_type = '${eventType}' and lesson_session_id = '${sessionId}'`,
      () => complete(fam, sessionId),
    );
    assert.equal(done.status, 200, `a best-effort row must not abort the claim: ${done.raw.slice(0, 200)}`);
    assert.equal(done.body.status, "COMPLETED");

    const c = await effectCounts(fam, sessionId);
    assert.equal(c.status, "COMPLETED", "the claim committed");
    assert.equal(c.summaries, 1, "the parent-visible summary committed with the claim");
    assert.equal(c.policyOutcomes, 1);
    assert.equal(c.milestones, 1);
    assert.ok(c.evidence > 0, "mastery evidence committed");
    // The branch under test really ran INSIDE the claim: solve-together
    // restored a rung, so the completion wrote its own explainability rows.
    assert.ok(c.explainability > beforeCompletion.explainability, "the completion's scaffold branch was exercised");
    // Only the rejected observability row is missing.
    if (eventType === "scaffold_adjusted") {
      assert.equal(c.scaffoldEvents, 0);
      assert.equal(c.completedEvents, 1);
    } else {
      assert.equal(c.completedEvents, 0);
      assert.equal(c.scaffoldEvents, 1);
    }
  });
}

test("a deterministic claim failure answers a typed NON-retryable body naming its stage, commits nothing, and a resend after the fix lands every effect once", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await prepareFresh(fam);
  await walkToFinalVerdict(fam, sessionId);
  // prepare / answer already wrote session-keyed rows of their own (the
  // lesson.source_served outbox row, answer-time explainability) — the
  // claim is judged against this snapshot, not against zero.
  const beforeCompletion = await effectCounts(fam, sessionId);

  const failed = await withRejectedRows(
    "lesson_session_summaries",
    `lesson_session_id = '${sessionId}'`,
    () => complete(fam, sessionId),
  );
  assert.equal(failed.status, 500);
  assert.deepEqual(
    {
      error: failed.body.error,
      retryable: failed.body.retryable,
      failureClass: failed.body.failureClass,
      stage: failed.body.stage,
      sessionId: failed.body.sessionId,
      sqlstate: failed.body.sqlstate,
    },
    // An integrity refusal fails the same way on every resend until the
    // server changes: NOT retryable (the client stops hammering it), and the
    // failing effect is named.
    { error: "completion_not_saved", retryable: false, failureClass: "integrity", stage: "session_summary", sessionId, sqlstate: "23514" },
  );
  assert.match(String(failed.body.correlationId), /\S{8,}/, "a correlation id the operator can find in the service log");
  // No driver message, no SQL, no schema, no parameter values on the wire.
  for (const leak of ["Failed query", "insert into", "lesson_session_summaries", "violates", fam.learnerId, fam.tenantId]) {
    assert.ok(!failed.raw.includes(leak), `the failure body must not carry "${leak}"`);
  }

  const aborted = await effectCounts(fam, sessionId);
  assert.equal(beforeCompletion.status, "IN_PROGRESS");
  assert.equal(beforeCompletion.summaries, 0);
  assert.deepEqual(
    { ...aborted, usageCommits: beforeCompletion.usageCommits },
    beforeCompletion,
    "an aborted claim commits NOTHING (usage reconcile runs outside the claim by design, with its own sweeper)",
  );

  const retried = await complete(fam, sessionId);
  assert.equal(retried.status, 200, retried.raw.slice(0, 200));
  const c = await effectCounts(fam, sessionId);
  assert.equal(c.status, "COMPLETED");
  assert.equal(c.summaries, 1);
  assert.equal(c.policyOutcomes, 1);
  assert.equal(c.milestones, 1);
  assert.equal(c.completedEvents, 1);
  assert.ok(c.outboxKeys > beforeCompletion.outboxKeys, "the completion's commands/observations were enqueued");
  assert.equal(c.outboxRows, c.outboxKeys, "every outbox key exactly once");
});

test("double submit and a network-retry storm complete ONCE: summary, outcome, engagement, outbox, evidence, usage", { skip: SKIP }, async () => {
  const fam = await seedFamily("free");
  const sessionId = await prepareFresh(fam);
  await walkToFinalVerdict(fam, sessionId);

  // Six simultaneous deliveries (double taps + a background flush racing the
  // live request), then two late retries of a response that was "lost".
  const burst = await Promise.all(Array.from({ length: 6 }, () => complete(fam, sessionId)));
  const late = [await complete(fam, sessionId), await complete(fam, sessionId)];
  const all = [...burst, ...late];
  for (const r of all) assert.equal(r.status, 200, r.raw.slice(0, 200));
  const lessons = new Set(all.map((r) => `${r.body.summary.lesson}|${r.body.summary.completed}|${r.body.summary.masteryTo}`));
  assert.equal(lessons.size, 1, "every delivery answers the same canonical summary");

  const c = await effectCounts(fam, sessionId);
  assert.equal(c.status, "COMPLETED");
  assert.equal(c.summaries, 1, "one summary");
  assert.equal(c.policyOutcomes, 1, "one policy outcome");
  assert.equal(c.milestones, 1, "one engagement milestone");
  assert.equal(c.completedEvents, 1, "one lesson_completed event");
  assert.ok(c.outboxKeys > 0, "mastery fold / signals / observations / scaffold commands were enqueued");
  assert.equal(c.outboxRows, c.outboxKeys, "each mastery/brain outbox key exactly once");
  const evidenceOnce = await count(
    `select count(*)::int as n from (select skill_id from adaptive_mastery_evidence where lesson_session_id = '${sessionId}' group by skill_id having count(*) > 1) d`,
  );
  assert.equal(evidenceOnce, 0, "mastery evidence written once per skill");
  assert.ok(c.usageCommits <= 1, `usage committed at most once (got ${c.usageCommits})`);
  const streaks = await count(`select count(*)::int as n from learner_streaks where learner_id = '${fam.learnerId}'`);
  assert.equal(streaks, 1);
});

test("the mobile request sequence (resume offer → start fresh → wrong-then-right → complete) is durable and parent-visible", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  // An earlier run abandoned a lesson mid-way: the resume offer greets the
  // next visit, exactly what both staging walks met (lesson-resume-start-fresh).
  const first = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" }, true);
  assert.equal(first.status, 200);
  const firstSteps = (await serverLesson(first.body.sessionId)).steps;
  for (const step of firstSteps.slice(0, 3)) {
    const r = await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${first.body.sessionId}/answer`, {
      stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `p04-pre-${step.id}`,
    }, true);
    assert.equal(r.status, 200);
  }
  const offer = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" }, true);
  assert.equal(offer.body.status, "resume");
  const sessionId = await prepareFresh(fam);
  await walkToFinalVerdict(fam, sessionId);

  const done = await complete(fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 200));
  assert.equal(done.body.summary.completed, true);

  const [abandoned] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, first.body.sessionId));
  assert.equal(abandoned.status, "ABANDONED");
  const surfaces = await db.execute(orm.sql.raw(
    `select distinct source_surface as s from adaptive_mastery_evidence where lesson_session_id = '${sessionId}'`,
  ));
  const surfaceRows = ((surfaces as any).rows ?? surfaces) as Array<{ s: string }>;
  assert.deepEqual(surfaceRows.map((r) => r.s), ["mobile_lesson_shell"], "mobile evidence stays attributable");

  // Parent-visible progress: the SAME summary on the parent's dashboard read.
  const parentView = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/summaries/${fam.learnerId}`);
  assert.equal(parentView.status, 200, parentView.raw.slice(0, 200));
  const rows = (Array.isArray(parentView.body) ? parentView.body : parentView.body.summaries ?? parentView.body.items ?? []) as Array<{ sessionId: string; summary: { completed: boolean } }>;
  const mine = rows.find((r) => r.sessionId === sessionId);
  assert.ok(mine, `the parent sees the completed lesson (got ${JSON.stringify(parentView.body).slice(0, 200)})`);
  assert.equal(mine!.summary.completed, true);
  assert.ok(!rows.some((r) => r.sessionId === first.body.sessionId), "the abandoned lesson is not reported as progress");

  // The completion receipt the device lanes read (parent credential):
  // exactly once, complete, counts only.
  const receipt = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/${sessionId}/completion-receipt`);
  assert.equal(receipt.status, 200, receipt.raw.slice(0, 200));
  assert.equal(receipt.body.status, "COMPLETED");
  assert.equal(receipt.body.exactlyOnce, true, JSON.stringify(receipt.body));
  assert.equal(receipt.body.complete, true, JSON.stringify(receipt.body));
  assert.deepEqual(
    [receipt.body.counts.summaries, receipt.body.counts.policyOutcomes, receipt.body.counts.milestones],
    [1, 1, 1],
  );
  assert.equal(receipt.body.outbox.missing.length, 0);
  for (const leak of [mine!.summary && JSON.stringify(mine!.summary).slice(0, 40)]) {
    assert.ok(!receipt.raw.includes(String(leak)), "the receipt carries counts, never the summary content");
  }
  // Another family is refused (tenant boundary, uniform 404 not_found), never shown the counts.
  const stranger = await seedFamily();
  const foreign = await call(stranger.parentToken, "GET", `/api/learning/lesson-shell/${sessionId}/completion-receipt`);
  assert.equal(foreign.status, 404);
  // An unclaimed lesson is honestly "not claimed", never complete.
  const unclaimedId = await prepareFresh(fam);
  await walkToFinalVerdict(fam, unclaimedId);
  const pending = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/${unclaimedId}/completion-receipt`);
  assert.equal(pending.status, 200);
  assert.equal(pending.body.complete, false);
  assert.deepEqual(pending.body.problems, ["not_claimed"]);
  assert.equal(pending.body.finishedAllSteps, true);
  await complete(fam, unclaimedId);
});

/** A trigger that makes PostgreSQL raise `sqlstate` for ONE session's row in `table`. */
async function withRaisingTrigger<T>(table: string, sessionId: string, sqlstate: string, fn: () => Promise<T>): Promise<T> {
  const name = `p04_raise_${Math.random().toString(16).slice(2, 10)}`;
  await db.execute(orm.sql.raw(`
    create function ${name}() returns trigger language plpgsql as $$
    begin
      if new.lesson_session_id = '${sessionId}'::uuid then
        raise exception 'p04 injected' using errcode = '${sqlstate}';
      end if;
      return new;
    end $$`));
  await db.execute(orm.sql.raw(`create trigger ${name} before insert on ${table} for each row execute function ${name}()`));
  try {
    return await fn();
  } finally {
    await db.execute(orm.sql.raw(`drop trigger if exists ${name} on ${table}`));
    await db.execute(orm.sql.raw(`drop function if exists ${name}()`));
  }
}

test("a TRANSIENT claim failure (serialization 40001) is typed retryable with its stage, and the resend lands once", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await prepareFresh(fam);
  await walkToFinalVerdict(fam, sessionId);
  const failed = await withRaisingTrigger("adaptive_policy_outcomes", sessionId, "40001", () => complete(fam, sessionId));
  assert.equal(failed.status, 500);
  assert.equal(failed.body.error, "completion_not_saved");
  assert.equal(failed.body.retryable, true, "a serialization failure can succeed on resend");
  assert.equal(failed.body.failureClass, "transient");
  assert.equal(failed.body.stage, "policy_outcome");
  assert.equal(failed.body.sqlstate, "40001");
  assert.ok(!failed.raw.includes("p04 injected"), "the driver message never leaves");
  const retried = await complete(fam, sessionId);
  assert.equal(retried.status, 200);
  const c = await effectCounts(fam, sessionId);
  assert.deepEqual([c.status, c.summaries, c.policyOutcomes, c.milestones], ["COMPLETED", 1, 1, 1]);
});

test("a non-database exception anywhere in the handler answers the typed leak-free body (internal, non-retryable, with stage)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sessionId = await prepareFresh(fam);
  await walkToFinalVerdict(fam, sessionId);
  const [before] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId));

  // (A) OUTSIDE the claim: stored outcomes no longer an array → the summary
  // build throws before any transaction. The route-level error handler must
  // answer the typed body, not Fastify's default body with the raw message.
  await db.execute(orm.sql.raw(
    `update lesson_sessions set session_data = jsonb_set(session_data, '{lessonShell,state,outcomes}', '"corrupt"') where id = '${sessionId}'`,
  ));
  const outside = await complete(fam, sessionId);
  assert.equal(outside.status, 500);
  assert.deepEqual(
    { error: outside.body.error, retryable: outside.body.retryable, failureClass: outside.body.failureClass, sqlstate: outside.body.sqlstate },
    { error: "completion_not_saved", retryable: false, failureClass: "internal", sqlstate: null },
  );
  assert.ok(["build_summary", "read_context"].includes(outside.body.stage), `a pre-claim stage (${outside.body.stage})`);
  for (const leak of ["TypeError", "is not", "corrupt", "outcomes", "statusCode"]) {
    assert.ok(!outside.raw.includes(leak), `the failure body must not carry "${leak}" (${outside.raw.slice(0, 200)})`);
  }
  await db.update(dbm.lessonSessions).set({ sessionData: before.sessionData }).where(orm.eq(dbm.lessonSessions.id, sessionId));

  // (B) INSIDE the claim: steps no longer an array (a bad deploy's data):
  // the claim throws a TypeError, not a database error.
  await db.execute(orm.sql.raw(
    `update lesson_sessions set session_data = jsonb_set(session_data, '{lessonShell,lesson,steps}', '"corrupt"') where id = '${sessionId}'`,
  ));
  const failed = await complete(fam, sessionId);
  assert.equal(failed.status, 500);
  assert.equal(failed.body.error, "completion_not_saved");
  assert.equal(failed.body.retryable, false, "a code/data bug fails the same way on every resend");
  assert.equal(failed.body.failureClass, "internal");
  assert.equal(failed.body.sqlstate, null);
  assert.ok(typeof failed.body.stage === "string" && failed.body.stage.length > 0, `stage named (${failed.body.stage})`);
  assert.match(String(failed.body.correlationId), /\S{8,}/);
  for (const leak of ["TypeError", "Cannot read", "is not", "corrupt", "steps", fam.learnerId]) {
    assert.ok(!failed.raw.includes(leak), `the failure body must not carry "${leak}" (${failed.raw.slice(0, 200)})`);
  }
  // The fix lands (data restored): the resend claims it exactly once.
  await db.update(dbm.lessonSessions).set({ sessionData: before.sessionData }).where(orm.eq(dbm.lessonSessions.id, sessionId));
  const retried = await complete(fam, sessionId);
  assert.equal(retried.status, 200);
  const c = await effectCounts(fam, sessionId);
  assert.deepEqual([c.status, c.summaries, c.milestones], ["COMPLETED", 1, 1]);
});

/** Move a finished session's final-verdict stamp into the past (the sweeper's grace window). */
async function ageFinishedStamp(sessionId: string, minutesAgo: number) {
  const iso = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  await db.execute(orm.sql.raw(
    `update lesson_sessions set session_data = jsonb_set(session_data, '{lessonShell,state,completedAt}', '"${iso}"') where id = '${sessionId}'`,
  ));
}

const quietLog = { info: () => {}, warn: () => {}, error: () => {} };

/**
 * The sweeper ALONE (no racing device call) must claim the lesson — the
 * previous suite only raced it against a device completion, so a sweeper
 * whose every inject was refused 401 (it sent no service token wherever the
 * auth hook ran on its dev fallback) still passed.
 */
test("the server sweeper ALONE claims a finished-but-unclaimed lesson: the parent sees it, every effect lands once, the pass reports ok", { skip: SKIP }, async () => {
  const { claimUnclaimedFinishedSessionsOnce, unclaimedSweepOutcome } = await import("../src/services/unclaimed-completion-sweeper.js");
  const fam = await seedFamily("free");
  const stranded = await prepareFresh(fam);
  await walkToFinalVerdict(fam, stranded);
  await ageFinishedStamp(stranded, 60);

  const stats = await claimUnclaimedFinishedSessionsOnce(app, db, quietLog, { tenantId: fam.tenantId });
  assert.deepEqual(stats, { scanned: 1, claimed: 1, failed: 0, refused: 0, unauthorized: 0 }, "the sweeper's own request claimed the lesson");
  assert.deepEqual(unclaimedSweepOutcome(stats), { status: "ok", sent: 1, failed: 0 });
  const c = await effectCounts(fam, stranded);
  assert.deepEqual(
    [c.status, c.summaries, c.policyOutcomes, c.milestones, c.completedEvents, c.outboxRows === c.outboxKeys],
    ["COMPLETED", 1, 1, 1, 1, true],
  );
  assert.equal(c.usageCommits, 1, "the Free usage session is committed once by the server-side claim");
  const parentView = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/summaries/${fam.learnerId}`);
  assert.ok((parentView.body as Array<{ sessionId: string }>).some((r) => r.sessionId === stranded), "the parent sees the swept lesson");
  const receipt = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/${stranded}/completion-receipt`);
  assert.equal(receipt.status, 200);
  assert.equal(receipt.body.complete, true, JSON.stringify(receipt.body));
  assert.equal(receipt.body.exactlyOnce, true, JSON.stringify(receipt.body));
  // The device's own late resend is the same completion, not a second one.
  const late = await complete(fam, stranded);
  assert.equal(late.status, 200);
  const after = await effectCounts(fam, stranded);
  assert.deepEqual(after, c, "a late device completion after the sweep changes nothing");
});

test("a refused sweeper identity is reported as a FAILED pass (never an ok pass that claims nothing) and leaves the lesson for the next pass", { skip: SKIP }, async () => {
  const { claimUnclaimedFinishedSessionsOnce, unclaimedSweepOutcome } = await import("../src/services/unclaimed-completion-sweeper.js");
  const fam = await seedFamily("free");
  const a = await prepareFresh(fam);
  await walkToFinalVerdict(fam, a);
  await ageFinishedStamp(a, 60);
  const b = await prepareFresh(fam);
  await walkToFinalVerdict(fam, b);
  await ageFinishedStamp(b, 60);

  const errors: Array<Record<string, unknown>> = [];
  const log = { info: () => {}, warn: () => {}, error: (o: object) => errors.push(o as Record<string, unknown>) };
  const refused = await claimUnclaimedFinishedSessionsOnce(app, db, log, { tenantId: fam.tenantId, serviceToken: "not-the-service-token" });
  assert.equal(refused.scanned, 2);
  assert.equal(refused.claimed, 0);
  assert.equal(refused.unauthorized, 1, "the pass stops at the first identity refusal");
  assert.deepEqual(unclaimedSweepOutcome(refused), { status: "failed", sent: 0, failed: 1 });
  assert.equal(errors.length, 1);
  assert.equal(errors[0]!.event, "lesson_shell.unclaimed_completion_sweep_unauthorized");
  assert.equal(errors[0]!.statusCode, 401);
  for (const id of [a, b]) {
    assert.equal((await effectCounts(fam, id)).status, "IN_PROGRESS", "nothing was claimed under a refused identity");
  }

  // The correctly wired identity (the default) claims both on the next pass.
  const fixed = await claimUnclaimedFinishedSessionsOnce(app, db, quietLog, { tenantId: fam.tenantId });
  assert.deepEqual(fixed, { scanned: 2, claimed: 2, failed: 0, refused: 0, unauthorized: 0 });
});

test("the server sweeper claims a finished-but-unclaimed lesson once (racing a late device completion); unfinished / in-grace ones are left alone", { skip: SKIP }, async () => {
  const { claimUnclaimedFinishedSessionsOnce, findUnclaimedFinishedSessions } = await import("../src/services/unclaimed-completion-sweeper.js");
  const fam = await seedFamily("free");

  // (a) finished, never claimed, older than the grace period.
  const stranded = await prepareFresh(fam);
  await walkToFinalVerdict(fam, stranded);
  await ageFinishedStamp(stranded, 60);
  // (b) finished moments ago — the device's own completion still owns it.
  const fresh = await prepareFresh(fam);
  await walkToFinalVerdict(fam, fresh);
  // (c) not finished at all — a resumable lesson, never claimed by anyone.
  const unfinished = await call(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true }, true);
  const unfinishedId = unfinished.body.sessionId as string;
  const steps = (await serverLesson(unfinishedId)).steps;
  await call(fam.learnerToken, "POST", `/api/learning/lesson-shell/${unfinishedId}/answer`, {
    stepId: steps[0]!.id, response: correctAnswerFor(steps[0]!), hintsUsed: 0, inputMode: "tap", clientEventId: `p04-u-${unfinishedId}`,
  }, true);

  const candidates = await findUnclaimedFinishedSessions(db, { tenantId: fam.tenantId });
  assert.deepEqual(candidates, [stranded], "only the finished, out-of-grace, unclaimed lesson is a candidate");

  // The sweeper and a late device completion race: ONE claim.
  const [stats, late] = await Promise.all([
    claimUnclaimedFinishedSessionsOnce(app, db, quietLog, { tenantId: fam.tenantId }),
    complete(fam, stranded),
  ]);
  assert.equal(late.status, 200);
  // Both requests are the SAME completion: whichever claims first, the
  // other answers the committed summary — the sweeper's own request must be
  // one of the two 200s, never a refusal (a 401 here once hid a dead sweeper).
  assert.deepEqual(stats, { scanned: 1, claimed: 1, failed: 0, refused: 0, unauthorized: 0 });
  const c = await effectCounts(fam, stranded);
  assert.deepEqual(
    [c.status, c.summaries, c.policyOutcomes, c.milestones, c.completedEvents, c.outboxRows === c.outboxKeys],
    ["COMPLETED", 1, 1, 1, 1, true],
  );
  assert.equal(c.usageCommits, 1, "the Free usage session is committed exactly once by the two racing claims");
  const parentView = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/summaries/${fam.learnerId}`);
  assert.ok((parentView.body as Array<{ sessionId: string }>).some((r) => r.sessionId === stranded), "the parent now sees the swept lesson");

  // Nothing else was touched.
  const [freshRow] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, fresh));
  const [unfinishedRow] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, unfinishedId));
  assert.equal(freshRow.status, "IN_PROGRESS", "a lesson inside the grace period is the device's to claim");
  assert.equal(unfinishedRow.status, "IN_PROGRESS", "an unfinished lesson is never claimed");
  const again = await claimUnclaimedFinishedSessionsOnce(app, db, quietLog, { tenantId: fam.tenantId });
  assert.equal(again.scanned, 0, "a claimed lesson is never swept again");
  await complete(fam, fresh);
});

/**
 * A learner shaped like the staging fixture learner.alpha: brain / profile
 * rows EXACTLY as the fixture routes write them (POST /api/__test__/
 * brain-state, /baseline-profile — minimal rows, column defaults), prior
 * completed lessons, a streak and earned badges, a tutor-agent session with
 * decision traces naming the lesson run, and a holiday reference on the
 * session — with AIVO_MASTERY_MODEL_ENABLED=true as values-staging.yaml sets
 * it. A NEGATIVE reproduction of nightly 35815707186 (it completes), kept as
 * regression coverage of every branch staging exercises.
 */
test("staging-shaped learner (fixture rows, history, agent traces, mastery model on): several same-day lanes complete durably", { skip: SKIP }, async () => {
  const prevFlag = process.env.AIVO_MASTERY_MODEL_ENABLED;
  process.env.AIVO_MASTERY_MODEL_ENABLED = "true";
  try {
    const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbm;
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tenants).values({ name: `p04-stg-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Stg Parent", email: `p04-sp-${stamp}@test.local`, role: "PARENT" } as any).returning();
    const [child] = await db.insert(users).values({ tenantId: t.id, name: "Alpha", email: `p04-sl-${stamp}@test.local`, role: "LEARNER" } as any).returning();
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Alpha", gradeLevel: "3" } as any).returning();
    await db.insert(brainStates).values({ tenantId: t.id, learnerId: learner.id, approvalStatus: "approved", version: 1, parentNotes: "E2E fixture" } as any);
    await db.insert(learnerProfiles).values({ tenantId: t.id, learnerId: learner.id } as any);
    await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
    await db.execute(orm.sql.raw(
      `insert into learner_streaks (learner_id, current_streak, longest_streak, last_active_date) values ('${learner.id}', 6, 9, (now() - interval '1 day')::date)`,
    ));
    for (const key of ["first_lesson", "lessons_10", "streak_3"]) {
      await db.execute(orm.sql.raw(`insert into learner_badges (learner_id, badge_key) values ('${learner.id}', '${key}')`));
    }
    const fam: Family = {
      tenantId: t.id,
      learnerId: learner.id,
      parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
      learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" }),
    };

    for (let lane = 0; lane < 3; lane++) {
      const sessionId = await prepareFresh(fam);
      // The tutor agent served this lesson run (tutor-svc writes these rows
      // to the shared database in this topology).
      const [agent] = (await db.execute(orm.sql.raw(
        `insert into tutor_sessions (tenant_id, learner_id, tutor_sku, tutor_name, session_type, agent_state)
         values ('${t.id}', '${learner.id}', 'nova', 'Nova', 'agent_lesson', '{"lessonRunId":"${sessionId}"}'::jsonb) returning id`,
      )) as any).rows ?? [];
      const agentId = agent?.id ?? ((await db.execute(orm.sql.raw(`select id from tutor_sessions where agent_state->>'lessonRunId' = '${sessionId}'`))) as any)[0]?.id;
      await db.execute(orm.sql.raw(
        `insert into tutor_decision_traces (tenant_id, session_id, learner_id, tutor_key, seq, observation_digest, decision, rung, serving_mode, profile_version)
         values ('${t.id}', '${agentId}', '${learner.id}', 'nova', 1, 'p04digest', 'continue', 'full', 'hosted', 'v1')`,
      ));
      // A holiday reference whose item does not exist: the post-claim item
      // write must fail softly (committed:false), never the completion.
      await db.execute(orm.sql.raw(
        `update lesson_sessions set curriculum_provenance = coalesce(curriculum_provenance, '{}'::jsonb) || '{"holiday":{"planId":"00000000-0000-4000-8000-000000000001","itemId":"00000000-0000-4000-8000-000000000002"}}'::jsonb where id = '${sessionId}'`,
      ));
      await walkToFinalVerdict(fam, sessionId);
      const done = await complete(fam, sessionId);
      assert.equal(done.status, 200, `lane ${lane}: ${done.raw.slice(0, 300)}`);
      assert.equal(done.body.summary.agentActionCount, 1, "the agent provenance fold ran");
      const receipt = await call(fam.parentToken, "GET", `/api/learning/lesson-shell/${sessionId}/completion-receipt`);
      assert.equal(receipt.body.complete, true, `lane ${lane}: ${JSON.stringify(receipt.body)}`);
      assert.ok(receipt.body.outbox.expected >= 3, "mastery-observation rows are expected with the model flag on");
    }
  } finally {
    if (prevFlag === undefined) delete process.env.AIVO_MASTERY_MODEL_ENABLED;
    else process.env.AIVO_MASTERY_MODEL_ENABLED = prevFlag;
  }
});
