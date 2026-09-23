/**
 * P04 — durable learner completion, proven at the mounted route against a
 * REAL migrated Postgres (no fake db, no mocked transaction semantics).
 *
 * Evidence this answers: nightly 35815707186 — android shard 1
 * (job 107041748628, learner-lesson-complete, commands 248→250) and the
 * tablet lane (job 107051867848) both tapped Next on the final, server-
 * verified exit-ticket step and landed on lesson-root-error-recoverable
 * ("We couldn't save your lesson") within 2.5 s; the same terminal state
 * appears in nightlies 35558795932 (Sept 21) and 35684413862 (Sept 22) and
 * NOT in 35304423184 (Sept 18, flow passed). The completion path change in
 * that window is the atomic claim (F05, b085d1ab): every effect now shares
 * one transaction, so any effect failure aborts the claim. What these tests
 * pin:
 *
 *   1. A failing BEST-EFFORT shell event inside the claim (scaffold_adjusted,
 *      lesson_completed) no longer poisons the transaction: before the fix
 *      the swallowed error left PostgreSQL's transaction aborted, the next
 *      statement failed (25P02) or COMMIT rethrew, the route 500'd and the
 *      finished lesson was stranded IN_PROGRESS forever (never resumable —
 *      its shell state is already completed). Now the claim commits with
 *      every durable effect; only the observability row is missing.
 *   2. A FATAL effect failure answers a typed, retryable body carrying the
 *      SQLSTATE and a correlation id — never the raw driver message (which
 *      embeds SQL and parameter values) — commits NOTHING, and the client's
 *      retry lands every effect exactly once.
 *   3. Double submit / network-retry storm: concurrent and repeated
 *      completes return the same summary and write every effect (summary,
 *      policy outcome, engagement milestone, lesson_completed event,
 *      outbox commands/observations/signals, mastery evidence, usage
 *      commit) exactly once. Lesson completion feeds IEP only through these
 *      keyed outbox rows (iep-svc has no lesson-completion consumer), so
 *      exactly-once here is exactly-once downstream.
 *   4. The exact mobile request sequence (learner bearer, x-aivo-surface:
 *      mobile, resume offer → start fresh, wrong-then-right answers, speak
 *      attestation) completes durably and the parent sees the lesson.
 *
 * Fault injection is a REAL database failure: a NOT VALID check constraint
 * scoped to the test's own session id (a statement PostgreSQL rejects), added
 * and dropped around the one request — never a production code seam.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

const SKIP = !process.env.DATABASE_URL;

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

test("an aborted claim answers a typed retryable failure, commits nothing, and the retry lands every effect once", { skip: SKIP }, async () => {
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
    { error: failed.body.error, retryable: failed.body.retryable, sessionId: failed.body.sessionId, sqlstate: failed.body.sqlstate },
    { error: "completion_not_saved", retryable: true, sessionId, sqlstate: "23514" },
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
});
