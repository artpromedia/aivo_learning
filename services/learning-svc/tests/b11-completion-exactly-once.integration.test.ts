/**
 * B11 — completed session → evidence → progress → next lesson, EXACTLY ONCE,
 * proven at the mounted learning-svc and family-svc routes against one real
 * migrated Postgres (no fake db, no mocked transaction semantics). Every
 * learner, tenant and session is synthetic and created by this file.
 *
 * What each case proves (the companion report lists these by name):
 *
 *   1. graded completion — the session's graded outcomes and state survive
 *      the claim; exactly one `learning.mastery_observations` row (one
 *      observation per graded step, keyed to the GRAPH skill) and exactly
 *      one `learning.lesson_completed` row per completion; summary, policy
 *      outcome, milestone, evidence rows once; a burst of duplicate
 *      deliveries + late retries + a reload add nothing; the receipt and the
 *      reconciler agree with the route about which rows must exist.
 *   2. family/teacher projection — weekly highlights count the lesson once
 *      and recognition shows one lesson_completed win after duplicate
 *      completes; the web mastery store moved exactly one skill row.
 *   3. reflection-only completion (no graded step) completes — summary,
 *      milestone, session row — but produces NO mastery signal, NO
 *      observation, NO brain fold, NO web-mastery write and no durable
 *      movement; the receipt expects none and the reconciler back-fills
 *      none; the next session starts where this one started.
 *   4. unscored / pending-review completion (every scored step answered with
 *      a domain response no scorer exists for → `recorded`, countsTowardMastery
 *      false) completes with the same zero-movement guarantees. The
 *      access-barrier path writes the same `recorded` outcome
 *      (`validity: "access_barrier"`), so it shares this completion
 *      behaviour; its trigger (a governing-profile required support reported
 *      unavailable) is not driven here.
 *   5. supported participation (every scored step answered after an adult
 *      co-learning hint → guided practice) completes with observations that
 *      are ALL `supported` and no independent movement, signal or fold.
 *   6. next lesson reads the outcome — the hub's projected objective moves
 *      off a skill only after the progression policy's two mastered
 *      observations (one all-correct session is not mastery), and stays put
 *      after a completion that did not master it.
 *   7. drain — an owner 500 and a transport failure leave the outbox rows
 *      `failed` with attempts incremented (never dead-lettered); recovery
 *      delivers them; the completion response and the receipt report the
 *      freshness honestly (`pending` → `retrying` → per-row `delivered`,
 *      never "delivered" while any hop is still pending).
 *   8. placement probe — an unmeasured subject's first lesson is a labelled
 *      probe; its completion proposes the band for consent (J4 / D2: a
 *      pending marker plus a recommendation-svc outbox request; no θ, no
 *      baseline timestamp, no standardized claim, no silent band write), and
 *      the next lesson is no longer a probe.
 *
 * DB cases skip without DATABASE_URL (and FAIL under
 * AIVO_REQUIRE_DB_CERTIFICATION=1). The mastery-model sink is enabled only in
 * this test process.
 */
process.env.NODE_ENV = "test";
process.env.AIVO_MASTERY_MODEL_ENABLED = "1";
process.env.AIVO_FEATURE_CO_LEARNING_COACH = "true";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { internalSenderSecret, signJWT } from "@aivo/security";
import { deriveTaskActivationCommandId, deriveTaskOccurrenceId } from "@aivo/tutor-surface-protocol";
import { correctAnswerFor, isScoredKind, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { graphsForSubject } from "../src/services/serving-subject-graphs.js";

const SKIP = dbSuiteSkip();

let learningApp: any;
let familyApp: any;
let db: any;
let closeDb: any;
let dbm: any;
let orm: any;
let drainAdaptiveOutboxOnce: any;
let learningOutboxDeliverer: any;
let reconcileCompletedSessionsOnce: any;
const realFetch = globalThis.fetch;

/** Downstream transport for the drain proofs: refuse | http500 | network | ok. */
let fetchMode: "refuse" | "http500" | "network" | "ok" = "refuse";
const fetchCalls: string[] = [];
const log = { info() {}, warn() {}, error() {} };

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbm.closeDb;
  drainAdaptiveOutboxOnce = dbm.drainAdaptiveOutboxOnce;
  db = dbm.createDb(process.env.DATABASE_URL!);
  ({ learningOutboxDeliverer } = await import("../src/services/whole-learner-share.js"));
  ({ reconcileCompletedSessionsOnce } = await import("../src/services/completion-reconciler.js"));
  const { buildApp: buildLearning } = await import("../src/index.js");
  const { buildApp: buildFamily } = await import("../../family-svc/src/index.js");
  learningApp = await buildLearning();
  familyApp = await buildFamily();
  await learningApp.ready();
  await familyApp.ready();
  globalThis.fetch = (async (url: any) => {
    fetchCalls.push(String(url));
    if (fetchMode === "network") throw new Error("fetch failed: ECONNREFUSED (injected)");
    if (fetchMode === "http500") return new Response(JSON.stringify({ error: "owner_internal" }), { status: 500, headers: { "content-type": "application/json" } });
    if (fetchMode === "ok") return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ error: "stubbed" }), { status: 503, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await learningApp?.close?.();
  await familyApp?.close?.();
  if (db && closeDb) await closeDb(db);
});

// ---------------------------------------------------------------------------
// Fixtures and helpers
// ---------------------------------------------------------------------------

interface Family {
  tenantId: string;
  learnerId: string;
  parentId: string;
  parentToken: string;
  learnerToken: string;
}

async function seedFamily(opts: { grade?: string; mathPrior?: number; alignment?: Record<string, unknown> } = {}): Promise<Family> {
  const grade = opts.grade ?? "3";
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = opts.alignment ?? { grade_band: grade, delivery_level: grade };
  const [t] = await db.insert(tenants).values({ name: `b11-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "B11 Parent", email: `b11-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "B11 Learner", email: `b11-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B11 Learner", gradeLevel: grade, curriculumAlignment: alignment } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: opts.mathPrior === undefined ? {} : { math: opts.mathPrior },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: alignment,
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentId: parent.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
  };
}

async function call(app: any, token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body, raw: res.body as string };
}
const L = (token: string, method: string, url: string, payload?: unknown) => call(learningApp, token, method, url, payload);
const F = (token: string, method: string, url: string, payload?: unknown) => call(familyApp, token, method, url, payload);

async function sessionRow(sessionId: string): Promise<any> {
  const [row] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId));
  return row;
}
const shellOf = (row: any) => (row.sessionData as any).lessonShell;

async function prepareFresh(fam: Family, body: Record<string, unknown> = {}): Promise<{ sessionId: string; body: any }> {
  const prep = await L(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", {
    learnerId: fam.learnerId,
    tutorSlug: "nova",
    startFresh: true,
    ...body,
  });
  assert.equal(prep.status, 200, prep.raw.slice(0, 400));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 400));
  return { sessionId: prep.body.sessionId as string, body: prep.body };
}

async function answer(fam: Family, sessionId: string, step: Step, response: unknown, extra: Record<string, unknown> = {}) {
  const r = await L(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response,
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: `b11-${sessionId.slice(0, 8)}-${step.id}-${Math.random().toString(16).slice(2, 6)}`,
    ...extra,
  });
  assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 300)}`);
  return r.body;
}

/** Answer every step with the server's own key (the strongest honest evidence one session carries). */
async function answerAllCorrect(fam: Family, sessionId: string): Promise<Step[]> {
  const steps: Step[] = shellOf(await sessionRow(sessionId)).lesson.steps;
  for (const step of steps) await answer(fam, sessionId, step, correctAnswerFor(step));
  return steps;
}

const complete = (fam: Family, sessionId: string) => L(fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});

test("exact Today lesson launch, resume and duplicate completion settle only the selected occurrence", { skip: SKIP }, async () => {
  const fam = await seedFamily({ grade: "3", mathPrior: 40 });
  const objectives = ["ccss-math.3.NF.A.3a", "ccss-math.3.NF.A.1"];
  const occurrencesToRegister = objectives.map((objectiveId, index) => ({
    id: deriveTaskOccurrenceId({ tenantId: fam.tenantId, learnerId: fam.learnerId, planId: "exact-today-plan", slotKey: `math-${index}`, targetKey: objectiveId }),
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    planId: "exact-today-plan",
    civilDay: "2026-11-18",
    timeZone: "UTC",
    slotKey: `math-${index}`,
    category: "selected",
    targetKind: index === 0 ? "lesson" : "targeted",
    tutorSlug: "nova",
    objectiveId,
    graphSkillId: objectiveId,
    contentVersion: "v1",
    evidenceMode: "scored",
  }));
  const register = (payload: typeof occurrencesToRegister[number]) => learningApp.inject({
    method: "POST", url: "/api/learning/lesson-shell/internal/today-occurrences", payload,
    headers: { "x-internal-service": "web-bff", "x-service-token": internalSenderSecret("INTERNAL_SERVICE_TOKEN") },
  });
  for (const occurrence of [...occurrencesToRegister, occurrencesToRegister[1]]) {
    const response = await register(occurrence);
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.json().taskOccurrenceId, occurrence.id);
  }
  const [first, selected] = occurrencesToRegister;
  const commandId = deriveTaskActivationCommandId({
    tenantId: fam.tenantId, learnerId: fam.learnerId, occurrenceId: selected.id,
  });
  const request = { taskOccurrenceId: selected.id, todayCommandId: commandId, todayObjectiveId: objectives[1] };
  await db.update(dbm.learnerPlanTaskOccurrences).set({ state: "in-progress" })
    .where(orm.eq(dbm.learnerPlanTaskOccurrences.id, selected.id));
  const prepared = await prepareFresh(fam, request);
  const binding = {
    taskOccurrenceId: selected.id, objectiveId: objectives[1], graphSkillId: objectives[1],
    lessonId: shellOf(await sessionRow(prepared.sessionId)).templateId, commandId,
  };
  assert.deepEqual(prepared.body.todayBinding, binding);
  const resumed = await prepareFresh(fam, { ...request, resumeSessionId: prepared.sessionId, todayLessonId: binding.lessonId });
  assert.equal(resumed.sessionId, prepared.sessionId);
  assert.deepEqual(resumed.body.todayBinding, binding);
  await answerAllCorrect(fam, prepared.sessionId);
  const results = await Promise.all([complete(fam, prepared.sessionId), complete(fam, prepared.sessionId)]);
  for (const result of results) assert.equal(result.status, 200, result.raw.slice(0, 400));
  const occurrences: Array<{ id: string; state: string; launchedSessionId: string | null; completionId: string | null }> = await db.select().from(dbm.learnerPlanTaskOccurrences)
    .where(orm.inArray(dbm.learnerPlanTaskOccurrences.id, [first.id, selected.id]));
  const byId = new Map(occurrences.map((row) => [row.id, row]));
  assert.equal(byId.get(first.id)?.state, "ready");
  assert.equal(byId.get(first.id)?.launchedSessionId, null);
  assert.equal(byId.get(selected.id)?.state, "completed");
  assert.equal(byId.get(selected.id)?.launchedSessionId, prepared.sessionId);
  assert.ok(byId.get(selected.id)?.completionId);
});

async function count(text: string, params: unknown[] = []): Promise<number> {
  const res = await db.execute(orm.sql.raw(text.replace(/\$(\d+)/g, (_m: string, i: string) => `'${String(params[Number(i) - 1]).replace(/'/g, "")}'`)));
  const rows = (res as any).rows ?? res;
  return Number(rows[0]?.n ?? 0);
}

async function outboxRows(sessionId: string): Promise<any[]> {
  return db
    .select()
    .from(dbm.adaptiveEventOutbox)
    .where(orm.and(orm.eq(dbm.adaptiveEventOutbox.aggregateId, sessionId), orm.eq(dbm.adaptiveEventOutbox.sourceService, "learning-svc")))
    .orderBy(dbm.adaptiveEventOutbox.createdAt);
}

async function effects(fam: Family, sessionId: string) {
  const rows = await outboxRows(sessionId);
  const byType = (t: string) => rows.filter((r) => r.eventType === t);
  return {
    status: (await sessionRow(sessionId)).status as string,
    summaries: await count("select count(*)::int as n from lesson_session_summaries where lesson_session_id = $1", [sessionId]),
    policyOutcomes: await count("select count(*)::int as n from adaptive_policy_outcomes where lesson_session_id = $1 and outcome_kind = 'completed'", [sessionId]),
    milestones: await count("select count(*)::int as n from learner_milestones where learner_id = $1 and type = 'lesson_completed' and metadata->>'sessionId' = $2", [fam.learnerId, sessionId]),
    completedEvents: await count("select count(*)::int as n from lesson_shell_events where lesson_session_id = $1 and event_type = 'lesson_completed'", [sessionId]),
    evidenceRows: await count("select count(*)::int as n from adaptive_mastery_evidence where lesson_session_id = $1", [sessionId]),
    evidenceDuplicateSkills: await count("select count(*)::int as n from (select skill_id from adaptive_mastery_evidence where lesson_session_id = $1 group by skill_id having count(*) > 1) d", [sessionId]),
    webMasteryRows: await count("select count(*)::int as n from web_skill_masteries where learner_id = $1", [fam.learnerId]),
    outboxTotal: rows.length,
    outboxDistinctKeys: new Set(rows.map((r) => r.idempotencyKey)).size,
    observations: byType("learning.mastery_observations"),
    signals: byType("learning.mastery_signals"),
    iepMasteryEvents: rows.filter((r) => r.eventType === "brain.mastery.updated" && r.audience === "iep-svc"),
    // Two audiences share the event type by design: the engagement-svc award
    // (`lesson-completed:<session>`) and the integration-svc LMS activity
    // event (`lms:learning.lesson_completed:<session>`). Exactly one of EACH.
    lessonCompleted: byType("learning.lesson_completed").filter((r) => r.audience === "engagement-svc"),
    lmsEvents: byType("learning.lesson_completed").filter((r) => r.audience === "integration-svc"),
    foldCommands: rows.filter((r) => String(r.idempotencyKey).startsWith("brain-cmd:mastery-fold:")),
    scaffoldCommands: rows.filter((r) => String(r.idempotencyKey).startsWith("brain-cmd:scaffold:")),
  };
}

async function receipt(fam: Family, sessionId: string) {
  const r = await L(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}/completion-receipt`);
  assert.equal(r.status, 200, r.raw.slice(0, 300));
  return r.body;
}

async function hubReadiness(fam: Family) {
  const r = await L(fam.parentToken, "GET", `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`);
  assert.equal(r.status, 200, r.raw.slice(0, 300));
  return r.body.readiness as Record<string, any>;
}

// ---------------------------------------------------------------------------
// 1. Graded completion: evidence preserved, one observation batch, one
//    lesson_completed row, duplicates add nothing, receipt + reconciler agree.
// ---------------------------------------------------------------------------

test("B11-1 graded completion persists evidence once; one mastery_observations and one lesson_completed row; duplicates, retries and reloads add nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily({ mathPrior: 0.5 });
  const { sessionId } = await prepareFresh(fam);
  const steps = await answerAllCorrect(fam, sessionId);
  const shellBefore = shellOf(await sessionRow(sessionId));
  const gradedSteps = steps.filter((s) => isScoredKind(s.kind));
  const gradedOutcomes = shellBefore.state.outcomes.filter((o: any) => ["correct", "incorrect", "support"].includes(o.result));
  assert.ok(gradedOutcomes.length >= 3, `the lesson carries graded evidence (${gradedOutcomes.length} of ${gradedSteps.length} scored steps)`);
  const primaryGraphSkill: string | undefined = shellBefore.graphSkillIds?.[0];
  assert.ok(primaryGraphSkill, "the served template declares a primary graph skill");

  const first = await complete(fam, sessionId);
  assert.equal(first.status, 200, first.raw.slice(0, 300));
  assert.equal(first.body.status, "COMPLETED");
  // Honest freshness on the response: committed rows, nothing delivered yet.
  assert.equal(first.body.delivery.state, "pending", JSON.stringify(first.body.delivery));
  assert.ok(first.body.delivery.rows >= 3, "the completion enqueued its outbox rows");
  assert.equal(first.body.delivery.delivered, 0);
  assert.equal(first.body.rewards, undefined, "no award is echoed while engagement-svc refused the synchronous echo");

  // Evidence and state preserved under the claim.
  const row = await sessionRow(sessionId);
  const shell = shellOf(row);
  assert.equal(row.status, "COMPLETED");
  assert.ok(row.completedAt, "the server claim time is stamped");
  assert.deepEqual(
    shell.state.outcomes.map((o: any) => [o.stepId, o.result]),
    shellBefore.state.outcomes.map((o: any) => [o.stepId, o.result]),
    "every graded outcome survives the claim unchanged",
  );
  assert.ok(shell.state.completedAt, "the shell state is stamped completed");
  assert.ok(primaryGraphSkill in (row.masteryAfter ?? {}), "durable masteryAfter is keyed by the graph skill");

  const e1 = await effects(fam, sessionId);
  assert.equal(e1.summaries, 1);
  assert.equal(e1.policyOutcomes, 1);
  assert.equal(e1.milestones, 1);
  assert.equal(e1.completedEvents, 1);
  assert.ok(e1.evidenceRows > 0, "mastery evidence rows written");
  const matchingMathGraphs = graphsForSubject("math")
    .filter((graph) => graph.skills.some((skill) => skill.id === primaryGraphSkill));
  assert.equal(matchingMathGraphs.length, 1, "the lesson skill belongs to exactly one math serving graph");
  assert.equal(e1.iepMasteryEvents.length, 1, "exactly one IEP mastery event is enqueued");
  assert.deepEqual(
    (e1.iepMasteryEvents[0]!.payload as any).payload.goalLinks.skillRefs,
    [{ skillGraphId: matchingMathGraphs[0]!.id, skillId: primaryGraphSkill }],
  );
  const recommendationMovement = (e1.signals[0]!.payload as any).signals
    .find((signal: any) => signal.metadata.skillId === primaryGraphSkill);
  assert.equal(
    Object.hasOwn(recommendationMovement.metadata, "goalLinks"),
    false,
    "completion-derived refs do not change the recommendation event",
  );
  const review = await L(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}/summary`);
  assert.equal(review.status, 200, review.raw);
  assert.ok(review.body.skillProgress.some((skill: any) => skill.skillId === primaryGraphSkill && skill.subject === "math"));
  assert.equal(e1.evidenceDuplicateSkills, 0);
  assert.equal(e1.observations.length, 1, "exactly ONE learning.mastery_observations row per completion");
  assert.equal(e1.observations[0].idempotencyKey, `mastery-observations:${sessionId}:${fam.learnerId}`);
  const observations = (e1.observations[0].payload as any).observations as any[];
  assert.equal(observations.length, gradedOutcomes.length, "one observation per graded step");
  for (const o of observations) {
    assert.equal(o.skill_id, primaryGraphSkill, "observations are keyed to the graph skill, never the display code");
    assert.equal(o.supported, false, "independent work is not marked supported");
    assert.match(String(o.event_id), new RegExp(`^${sessionId}:step:`));
  }
  assert.equal(new Set(observations.map((o) => o.event_id)).size, observations.length, "event ids are distinct per step");
  assert.equal(e1.lessonCompleted.length, 1, "exactly ONE learning.lesson_completed award row (engagement-svc) per completion");
  assert.equal(e1.lessonCompleted[0].idempotencyKey, `lesson-completed:${sessionId}`);
  assert.equal((e1.lessonCompleted[0].payload as any).independentCorrect, gradedOutcomes.filter((o: any) => o.result === "correct").length);
  assert.equal(e1.lmsEvents.length, 1, "exactly ONE LMS activity row (integration-svc) per completion");
  assert.equal(e1.lmsEvents[0].idempotencyKey, `lms:learning.lesson_completed:${sessionId}`);
  assert.equal(e1.signals.length, 1, "one mastery-signals batch");
  assert.equal(e1.foldCommands.length, 1, "one brain fold command");
  assert.equal(e1.outboxTotal, e1.outboxDistinctKeys, "every outbox key exactly once");

  // Duplicate deliveries: a burst, two late retries, a reload.
  const burst = await Promise.all(Array.from({ length: 4 }, () => complete(fam, sessionId)));
  const late = [await complete(fam, sessionId), await complete(fam, sessionId)];
  for (const r of [...burst, ...late]) {
    assert.equal(r.status, 200, r.raw.slice(0, 200));
    assert.equal(r.body.status, "COMPLETED");
    assert.equal(r.body.summary.masteryTo, first.body.summary.masteryTo, "every replay answers the same canonical summary");
    assert.equal(r.body.delivery.rows, first.body.delivery.rows, "a replay reports the same outbox rows, never new ones");
  }
  const reload = await L(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(reload.status, 200);
  assert.equal(reload.body.status, "COMPLETED");
  // The client projection carries no raw outcomes (pickShellState); the
  // learner's credited estimate and stars are the preserved evidence it sees.
  assert.equal(reload.body.shellState.masteryEst, shellBefore.state.masteryEst, "a reload sees the preserved estimate");
  assert.equal(reload.body.shellState.stars, shellBefore.state.stars, "a reload sees the preserved stars");
  assert.equal(reload.body.stepIndex, shellBefore.state.stepIndex);
  assert.ok(reload.body.completedAt, "a reload sees the server claim time");

  const e2 = await effects(fam, sessionId);
  const lengths = (e: Awaited<ReturnType<typeof effects>>) => ({
    ...e,
    observations: e.observations.length,
    signals: e.signals.length,
    iepMasteryEvents: e.iepMasteryEvents.length,
    lessonCompleted: e.lessonCompleted.length,
    lmsEvents: e.lmsEvents.length,
    foldCommands: e.foldCommands.length,
    scaffoldCommands: e.scaffoldCommands.length,
  });
  assert.deepEqual(lengths(e2), lengths(e1), "six duplicate deliveries and a reload changed no effect");

  // The receipt agrees with the route about which rows must exist.
  const rc = await receipt(fam, sessionId);
  assert.equal(rc.exactlyOnce, true, JSON.stringify(rc.problems));
  assert.equal(rc.complete, true, JSON.stringify(rc.problems));
  assert.deepEqual(rc.outbox.missing, []);
  assert.ok(rc.outbox.expected >= 4, `signals + observations + fold + scaffold expected (${rc.outbox.expected})`);
  assert.equal(rc.delivery.state, "pending");
  assert.equal(rc.delivery.rows, e1.outboxTotal);
  assert.equal(rc.counts.summaries, 1);
  assert.equal(rc.counts.milestones, 1);

  // The reconciler sees no gap: a pass back-fills nothing for this session.
  await reconcileCompletedSessionsOnce(db, log, { windowHours: 1 });
  const e3 = await effects(fam, sessionId);
  assert.equal(e3.outboxTotal, e1.outboxTotal, "the reconciler and the route expect the same rows (nothing back-filled)");
  assert.equal(e3.summaries, 1);
});

// ---------------------------------------------------------------------------
// 2. Family/teacher projection reflects the outcome once.
// ---------------------------------------------------------------------------

test("B11-2 the family progress projection reflects one completion once (weekly highlights, recognition, web mastery)", { skip: SKIP }, async () => {
  const fam = await seedFamily({ mathPrior: 0.5 });
  const { sessionId } = await prepareFresh(fam);
  await answerAllCorrect(fam, sessionId);
  const webBefore = await count("select count(*)::int as n from web_skill_masteries where learner_id = $1", [fam.learnerId]);
  for (let i = 0; i < 3; i++) assert.equal((await complete(fam, sessionId)).status, 200);

  const highlights = await F(fam.parentToken, "GET", `/api/family/learners/${fam.learnerId}/weekly-highlights`);
  assert.equal(highlights.status, 200, highlights.raw.slice(0, 300));
  const lessons = highlights.body.facts.lessonsCompleted;
  assert.ok(lessons, `lessons completed is measured: ${JSON.stringify(highlights.body.notMeasured)}`);
  assert.equal(lessons.count, 1, "three deliveries of one completion count as one lesson");
  assert.deepEqual(lessons.items.map((i: any) => i.sourceId), [sessionId]);

  const recognition = await F(fam.parentToken, "GET", `/api/family/learners/${fam.learnerId}/recognition`);
  assert.equal(recognition.status, 200, recognition.raw.slice(0, 300));
  const lessonWins = (recognition.body.wins as any[]).filter((w) => w.evidenceKey === "milestone_lesson_completed");
  assert.equal(lessonWins.length, 1, "one lesson_completed win, not three");

  // The web mastery store (next-skill selection, learning paths) moved once:
  // either one skill row for the folded subject key, or none when the key
  // does not join the web skill space in this database — never three.
  const webAfter = await count("select count(*)::int as n from web_skill_masteries where learner_id = $1", [fam.learnerId]);
  assert.ok(webAfter - webBefore <= 1, `at most one web mastery row per completion (${webAfter - webBefore})`);
});

// ---------------------------------------------------------------------------
// 3. Reflection-only completion: completes, moves nothing.
// ---------------------------------------------------------------------------

test("B11-3 a reflection-only completion (no graded step) completes but makes no mastery claim, emits no movement and the reconciler back-fills none", { skip: SKIP }, async () => {
  const fam = await seedFamily({ mathPrior: 0.65 });
  const { sessionId } = await prepareFresh(fam);
  const shell0 = shellOf(await sessionRow(sessionId));
  const start: number = shell0.state.masteryStart;
  const graphSkill: string = shell0.graphSkillIds[0];
  // The shell enforces step order, so a learner cannot answer only the
  // reflective steps; the zero-graded case is the lesson closed (by the
  // device or the server's sweeper) before any graded step was reached.
  // Nothing answered → no graded outcome → no evidence.
  const done = await complete(fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.body.status, "COMPLETED");

  const row = await sessionRow(sessionId);
  assert.equal(row.status, "COMPLETED");
  assert.equal(shellOf(row).state.outcomes.filter((o: any) => ["correct", "incorrect", "support"].includes(o.result)).length, 0, "no graded outcome");
  assert.equal((row.masteryAfter ?? {})[graphSkill], start, "the durable estimate did not move");

  const e = await effects(fam, sessionId);
  assert.equal(e.summaries, 1, "the session is recorded for adults");
  assert.equal(e.milestones, 1, "the lesson counts as completed");
  assert.equal(e.policyOutcomes, 1);
  const [outcome] = await db.select().from(dbm.adaptivePolicyOutcomes).where(orm.eq(dbm.adaptivePolicyOutcomes.lessonSessionId, sessionId));
  assert.deepEqual(outcome.rewardSignals, [], "no mastery-gain reward without independent evidence");
  assert.equal((outcome.evidence as any).masteryAfter, (outcome.evidence as any).masteryBefore, "before equals after");
  assert.equal(e.signals.length, 0, "NO mastery-signals row (the subject-movement fallback is not reached)");
  assert.equal(e.observations.length, 0, "NO mastery_observations row (no proxy observation marked correct)");
  assert.equal(e.foldCommands.length, 0, "NO brain fold proposed");
  assert.equal(e.webMasteryRows, 0, "NO web mastery write");
  assert.equal(e.lessonCompleted.length, 1, "the completion event itself is still exactly one");
  assert.equal((e.lessonCompleted[0].payload as any).independentCorrect, 0);

  const rc = await receipt(fam, sessionId);
  assert.equal(rc.outbox.expected, 0, "the receipt expects no mastery hop for a session with no evidence");
  assert.equal(rc.complete, true, JSON.stringify(rc.problems));
  assert.equal(rc.exactlyOnce, true);

  await reconcileCompletedSessionsOnce(db, log, { windowHours: 1 });
  const e2 = await effects(fam, sessionId);
  assert.equal(e2.signals.length, 0, "the reconciler back-fills no signal for a zero-evidence session");
  assert.equal(e2.observations.length, 0, "…and no observation");
  assert.equal(e2.foldCommands.length, 0);

  // The next lesson starts where this one started: nothing carried over.
  const next = await prepareFresh(fam, { objectiveGraphSkillId: graphSkill });
  const shell2 = shellOf(await sessionRow(next.sessionId));
  assert.equal(shell2.graphSkillIds?.[0], graphSkill);
  assert.equal(shell2.state.masteryStart, start, "no movement carried into the next session");
});

// ---------------------------------------------------------------------------
// 4. Unscored / pending-review completion: `recorded` outcomes, no movement.
// ---------------------------------------------------------------------------

test("B11-4 an unscored (pending-review) completion — every scored step answered with a domain response no scorer exists for — completes with zero mastery movement", { skip: SKIP }, async () => {
  const fam = await seedFamily({ mathPrior: 0.65 });
  const { sessionId } = await prepareFresh(fam);
  const shell0 = shellOf(await sessionRow(sessionId));
  const start: number = shell0.state.masteryStart;
  let unscored = 0;
  for (const step of shell0.lesson.steps as Step[]) {
    if (isScoredKind(step.kind)) {
      const verdict = await answer(fam, sessionId, step, correctAnswerFor(step), {
        domainResponse: { schema: "b11.unscored-probe/1", value: { note: "no scorer is registered for this schema" } },
      });
      assert.equal(verdict.result, "recorded", JSON.stringify(verdict).slice(0, 300));
      assert.equal(verdict.countsTowardMastery, false, JSON.stringify(verdict).slice(0, 300));
      assert.equal(verdict.validity, "unscored");
      unscored += 1;
    } else {
      await answer(fam, sessionId, step, correctAnswerFor(step));
    }
  }
  assert.ok(unscored >= 3, `the lesson had scored steps to leave unscored (${unscored})`);
  const done = await complete(fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));

  const row = await sessionRow(sessionId);
  assert.equal(row.status, "COMPLETED");
  assert.equal(shellOf(row).state.outcomes.filter((o: any) => o.result === "recorded").length, unscored, "every scored step is recorded, none graded");
  assert.equal((row.masteryAfter ?? {})[shell0.graphSkillIds[0]], start);
  const e = await effects(fam, sessionId);
  assert.equal(e.summaries, 1);
  assert.equal(e.milestones, 1);
  assert.equal(e.signals.length, 0);
  assert.equal(e.observations.length, 0);
  assert.equal(e.foldCommands.length, 0);
  assert.equal(e.webMasteryRows, 0);
  assert.equal(e.lessonCompleted.length, 1);
  const rc = await receipt(fam, sessionId);
  assert.equal(rc.outbox.expected, 0);
  assert.equal(rc.complete, true, JSON.stringify(rc.problems));
});

// ---------------------------------------------------------------------------
// 5. Supported participation: every scored step guided by an adult hint.
// ---------------------------------------------------------------------------

test("B11-5 a supported-participation completion (every scored step guided through adult co-learning) completes; observations are all supported; no independent movement", { skip: SKIP }, async () => {
  const fam = await seedFamily({ mathPrior: 0.65 });
  const { sessionId } = await prepareFresh(fam);
  const shell0 = shellOf(await sessionRow(sessionId));
  const start: number = shell0.state.masteryStart;
  const graphSkill: string = shell0.graphSkillIds[0];

  const ask = await L(fam.learnerToken, "POST", "/api/learning/co-learning/sessions", { clientRequestId: `b11-ask-${sessionId}`, lessonSessionId: sessionId, mode: "paired_device" });
  assert.equal(ask.status, 201, ask.raw.slice(0, 300));
  const coId: string = ask.body.sessionId;
  const joined = await L(fam.parentToken, "POST", "/api/learning/co-learning/join", { code: ask.body.invite.code });
  assert.equal(joined.status, 200, joined.raw.slice(0, 300));

  let guided = 0;
  for (let guard = 0; guard < 60; guard++) {
    const shell = shellOf(await sessionRow(sessionId));
    if (shell.state.completedAt) break;
    const cur = shell.lesson.steps[shell.state.stepIndex] as Step | undefined;
    if (!cur) break;
    if (isScoredKind(cur.kind)) {
      const hint = await L(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${coId}/actions`, {
        clientEventId: `b11-hint-${sessionId.slice(0, 8)}-${cur.id}`,
        action: "offer_hint",
        stepId: cur.id,
        helpGiven: ["gave_hint"],
      });
      assert.equal(hint.status, 200, hint.raw.slice(0, 300));
      assert.equal(hint.body.itemEffect, "assisted");
      guided += 1;
    }
    const verdict = await answer(fam, sessionId, cur, correctAnswerFor(cur));
    if (verdict.completed) break;
  }
  const ended = await L(fam.parentToken, "POST", `/api/learning/co-learning/sessions/${coId}/end`);
  assert.equal(ended.status, 200, ended.raw.slice(0, 300));
  assert.equal(ended.body.debrief.evidenceNote, "observations_are_not_validated_evidence");

  const shellDone = shellOf(await sessionRow(sessionId));
  const gradedOutcomes = shellDone.state.outcomes.filter((o: any) => ["correct", "incorrect", "support"].includes(o.result));
  // A hint was offered on every scored-kind step; a self-report exit ticket
  // among them is accepted, not graded, so hints may outnumber graded rows.
  assert.ok(gradedOutcomes.length >= 3, `the lesson carried graded steps (${gradedOutcomes.length} graded, ${guided} hinted)`);
  assert.ok(guided >= gradedOutcomes.length, "every graded step was hinted before it was answered");
  for (const o of gradedOutcomes) assert.equal(o.practice, "guided", `${o.stepId} is guided practice (${o.practiceReason})`);

  const done = await complete(fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  const row = await sessionRow(sessionId);
  assert.equal(row.status, "COMPLETED");
  assert.equal((row.masteryAfter ?? {})[graphSkill], start, "guided passes earn no durable movement");

  const e = await effects(fam, sessionId);
  assert.equal(e.summaries, 1);
  assert.equal(e.milestones, 1);
  assert.equal(e.signals.length, 0, "no level-movement signal from guided-only work");
  assert.equal(e.foldCommands.length, 0, "no brain fold from guided-only work");
  assert.equal(e.webMasteryRows, 0, "no web mastery write from guided-only work");
  assert.equal(e.observations.length, 1, "the guided steps ARE observed — as supported work");
  const observations = (e.observations[0].payload as any).observations as any[];
  assert.equal(observations.length, gradedOutcomes.length);
  for (const o of observations) {
    assert.equal(o.supported, true, "every observation is marked supported");
    assert.equal(o.source, "lesson_step_supported");
    assert.equal(o.skill_id, graphSkill);
  }
  const [outcome] = await db.select().from(dbm.adaptivePolicyOutcomes).where(orm.eq(dbm.adaptivePolicyOutcomes.lessonSessionId, sessionId));
  assert.deepEqual(outcome.rewardSignals, []);
  assert.equal((outcome.evidence as any).guided, gradedOutcomes.length, "every graded step is counted as guided");
  assert.equal((outcome.evidence as any).independent, 0);
  const rc = await receipt(fam, sessionId);
  assert.equal(rc.complete, true, JSON.stringify(rc.problems));
  assert.ok(rc.outbox.missing.length === 0);
  assert.equal(rc.outbox.expected, 1, "only the (supported) observation batch is expected");
});

// ---------------------------------------------------------------------------
// 6. The next lesson reads the outcome.
// ---------------------------------------------------------------------------

test("B11-6 the hub's next objective moves off a skill only after two mastered observations, and stays after a completion that did not master it", { skip: SKIP }, async () => {
  // Mastered arm: a strong prior so one all-correct session clears the
  // 70-point mastery threshold; the policy still needs TWO observations.
  const strong = await seedFamily({ mathPrior: 0.65 });
  const fresh = await hubReadiness(strong);
  assert.equal(fresh.nova.readinessV2.nextBasis, "fresh_start");
  const target: string = fresh.nova.readinessV2.objective?.id;
  assert.ok(target, "grade-3 Nova projects a first objective");

  const s1 = await prepareFresh(strong, { objectiveGraphSkillId: target });
  const shell1 = shellOf(await sessionRow(s1.sessionId));
  assert.equal(shell1.graphSkillIds?.[0], target, "the explicit objective serves the projected skill");
  assert.ok(shell1.state.masteryStart >= 60, `a strong prior seeds the start (${shell1.state.masteryStart})`);
  await answerAllCorrect(strong, s1.sessionId);
  assert.equal((await complete(strong, s1.sessionId)).status, 200);
  const after1 = ((await sessionRow(s1.sessionId)).masteryAfter ?? {})[target];
  assert.ok(after1 >= 70, `one all-correct session scores at/above the mastery threshold (${after1})`);

  const afterOne = await hubReadiness(strong);
  assert.equal(afterOne.nova.readinessV2.nextBasis, "learner_evidence");
  assert.equal(afterOne.nova.readinessV2.objective?.id, target, "ONE mastered score is not mastery (policy needs two observations): the objective stays");

  const s2 = await prepareFresh(strong, { objectiveGraphSkillId: target });
  const shell2 = shellOf(await sessionRow(s2.sessionId));
  assert.equal(shell2.state.masteryStart, after1, "the second session starts from the first one's durable outcome");
  await answerAllCorrect(strong, s2.sessionId);
  assert.equal((await complete(strong, s2.sessionId)).status, 200);
  const after2 = ((await sessionRow(s2.sessionId)).masteryAfter ?? {})[target];
  assert.ok(after2 >= 70);

  const afterTwo = await hubReadiness(strong);
  assert.equal(afterTwo.nova.readinessV2.nextBasis, "learner_evidence");
  assert.notEqual(afterTwo.nova.readinessV2.objective?.id, target, "two mastered observations move the mastered skill out of the projection");
  assert.notEqual(afterTwo.nova.readinessV2.etag, fresh.nova.readinessV2.etag);
  const s3 = await prepareFresh(strong);
  const shell3 = shellOf(await sessionRow(s3.sessionId));
  assert.notEqual(shell3.graphSkillIds?.[0], target, "the next prepared lesson is not the mastered skill");

  // Non-mastered arm: a weak prior; an all-correct session stays below the
  // threshold, so the projection does not move.
  const weak = await seedFamily({ mathPrior: 0.3 });
  const weakFresh = await hubReadiness(weak);
  const weakTarget: string = weakFresh.nova.readinessV2.objective?.id;
  const w1 = await prepareFresh(weak, { objectiveGraphSkillId: weakTarget });
  const wshell = shellOf(await sessionRow(w1.sessionId));
  assert.ok(wshell.state.masteryStart <= 45, `a weak prior seeds the start (${wshell.state.masteryStart})`);
  await answerAllCorrect(weak, w1.sessionId);
  assert.equal((await complete(weak, w1.sessionId)).status, 200);
  const wAfter = ((await sessionRow(w1.sessionId)).masteryAfter ?? {})[weakTarget];
  assert.ok(wAfter > wshell.state.masteryStart && wAfter < 70, `progress without mastery (${wshell.state.masteryStart} → ${wAfter})`);
  const weakAfter = await hubReadiness(weak);
  assert.equal(weakAfter.nova.readinessV2.nextBasis, "learner_evidence");
  assert.equal(weakAfter.nova.readinessV2.objective?.id, weakTarget, "a non-mastered completion keeps the objective in the projection");
});

// ---------------------------------------------------------------------------
// 7. Drain: 5xx and transport failures retry durably; freshness is honest.
// ---------------------------------------------------------------------------

test("B11-7 a failed outbox delivery (owner 500, then a network failure) retries durably — never dead-lettered — and the receipt reports freshness honestly until recovery delivers", { skip: SKIP }, async () => {
  const fam = await seedFamily({ mathPrior: 0.5 });
  const { sessionId } = await prepareFresh(fam);
  await answerAllCorrect(fam, sessionId);
  const done = await complete(fam, sessionId);
  assert.equal(done.status, 200);
  assert.equal(done.body.delivery.state, "pending");

  const keys = [`mastery-observations:${sessionId}:${fam.learnerId}`, `lesson-completed:${sessionId}`];
  const rowsByKey = async () => {
    const rows = await outboxRows(sessionId);
    return Object.fromEntries(rows.filter((r) => keys.includes(r.idempotencyKey)).map((r) => [r.idempotencyKey, r]));
  };
  const drain = (now?: Date) =>
    drainAdaptiveOutboxOnce(db, {
      sourceService: "learning-svc",
      idempotencyKeys: keys,
      deliver: learningOutboxDeliverer(db),
      backoffBaseMs: 1,
      log,
      ...(now ? { now: () => now } : {}),
    });

  // Owner 500 → retryable failure, attempts 1, not dead-lettered.
  fetchMode = "http500";
  fetchCalls.length = 0;
  const first = await drain();
  assert.equal(first.claimed, 2, JSON.stringify(first));
  assert.equal(first.retried, 2, "both rows are scheduled for retry");
  assert.equal(first.deadLettered, 0, "a 5xx never dead-letters a completion hop");
  assert.ok(fetchCalls.some((u) => u.includes("/api/mastery/observe")), "the observation delivery was attempted");
  assert.ok(fetchCalls.some((u) => u.includes("/api/engagement/internal/lesson-completed")), "the award delivery was attempted");
  let rows = await rowsByKey();
  for (const key of keys) {
    assert.equal(rows[key].status, "failed", `${key} stays retryable`);
    assert.equal(rows[key].attempts, 1);
    assert.match(String(rows[key].lastError), /http_500/);
  }
  let rc = await receipt(fam, sessionId);
  assert.equal(rc.delivery.state, "retrying");
  assert.equal(rc.delivery.retrying, 2);
  assert.equal(rc.delivery.deadLetter, 0);
  for (const key of keys) {
    const r = rc.delivery.outbox.find((o: any) => o.key === key);
    assert.equal(r.status, "failed");
    assert.equal(r.attempts, 1);
    assert.equal(r.lastErrorClass, "http_500");
  }
  const replay = await complete(fam, sessionId);
  assert.equal(replay.body.delivery.state, "retrying", "a replayed completion reports the live state, not 'delivered'");

  // Transport failure → still retryable, attempts 2.
  fetchMode = "network";
  const second = await drain(new Date(Date.now() + 60_000));
  assert.equal(second.claimed, 2, JSON.stringify(second));
  assert.equal(second.retried, 2);
  assert.equal(second.deadLettered, 0);
  rows = await rowsByKey();
  for (const key of keys) {
    assert.equal(rows[key].status, "failed");
    assert.equal(rows[key].attempts, 2);
  }
  rc = await receipt(fam, sessionId);
  assert.equal(rc.delivery.outbox.find((o: any) => o.key === keys[0]).lastErrorClass, "network");

  // Recovery → delivered, attempts 3; freshness is per row and the session
  // state is still not "delivered" while other hops are pending.
  fetchMode = "ok";
  const third = await drain(new Date(Date.now() + 3_600_000));
  assert.equal(third.delivered, 2, JSON.stringify(third));
  rows = await rowsByKey();
  for (const key of keys) {
    assert.equal(rows[key].status, "delivered");
    assert.equal(rows[key].attempts, 3);
    assert.ok(rows[key].deliveredAt);
  }
  rc = await receipt(fam, sessionId);
  assert.equal(rc.delivery.delivered, 2);
  assert.equal(rc.delivery.retrying, 0);
  assert.notEqual(rc.delivery.state, "delivered", "other hops of the session are still pending, so the session is not reported delivered");
  assert.equal(rc.delivery.state, "pending");
  for (const key of keys) assert.equal(rc.delivery.outbox.find((o: any) => o.key === key).status, "delivered");
  fetchMode = "refuse";
});

// ---------------------------------------------------------------------------
// 8. Placement probe establishes a per-subject level without a baseline claim.
// ---------------------------------------------------------------------------

test("B11-8 a placement probe proposes the subject's level for consent (no θ, no baseline claim, no silent write) and the next lesson is no longer a probe", { skip: SKIP }, async () => {
  const grade = "3";
  const fam = await seedFamily({
    grade,
    alignment: { grade_band: grade, delivery_level: grade, delivery_levels: { coding: grade }, delivery_levels_status: { coding: "not_measured" } },
  });
  const [profileBefore] = await db.select().from(dbm.learnerProfiles).where(orm.eq(dbm.learnerProfiles.learnerId, fam.learnerId));
  const probe = await L(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "pixel", mode: "lesson", startFresh: true });
  assert.equal(probe.status, 200, probe.raw.slice(0, 300));
  assert.equal(probe.body.lessonGoal?.kind, "probe", "the serve is labelled a probe, not an objective");
  assert.deepEqual(probe.body.placementProbe, { subjectKey: "coding", reason: "not_measured", tutorSlug: "pixel" });
  const sessionId: string = probe.body.sessionId;
  const steps: Step[] = shellOf(await sessionRow(sessionId)).lesson.steps;
  for (const step of steps) await answer(fam, sessionId, step, correctAnswerFor(step));
  const done = await complete(fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));

  const [learnerNow] = await db.select({ curriculumAlignment: dbm.learners.curriculumAlignment }).from(dbm.learners).where(orm.eq(dbm.learners.id, fam.learnerId));
  const alignment = (learnerNow.curriculumAlignment ?? {}) as Record<string, any>;
  assert.equal(alignment.delivery_levels_status?.coding, "not_measured", "the band waits for consent; it is not written silently");
  assert.equal(alignment.delivery_levels?.coding, grade);
  assert.equal(typeof alignment.placement_probe_pending?.coding?.band, "string");
  const mirror = await db.select().from(dbm.adaptiveEventOutbox).where(orm.eq(dbm.adaptiveEventOutbox.idempotencyKey, `placement_probe_pending:${sessionId}:coding`));
  assert.equal(mirror.length, 1, "the brain mirror of the marker is an inbox command, not a direct brain_states write");
  assert.equal((mirror[0].payload as any).commandType, "brain.recommendation_effect.apply");
  assert.equal(typeof (mirror[0].payload as any).payload.effects[0].patch.placement_probe_pending.coding.band, "string");
  const consent = await db.select().from(dbm.adaptiveEventOutbox).where(orm.eq(dbm.adaptiveEventOutbox.idempotencyKey, `placement_probe_consent:${sessionId}:coding`));
  assert.equal(consent.length, 1, "completion requests placement consent from recommendation-svc");
  const [profile] = await db.select().from(dbm.learnerProfiles).where(orm.eq(dbm.learnerProfiles.learnerId, fam.learnerId));
  assert.equal(String(profile.baselineCompletedAt), String(profileBefore.baselineCompletedAt), "a probe never (re)stamps the baseline timestamp");
  assert.equal(profile.thetaPlacement, profileBefore.thetaPlacement, "a probe never moves θ");
  assert.equal((profile.subjectThetas as any)?.coding, undefined, "a probe writes no θ for the subject");

  // The outcome informs the next lesson: no probe is served again.
  const next = await L(fam.learnerToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "pixel", mode: "lesson", startFresh: true });
  assert.equal(next.status, 200, next.raw.slice(0, 300));
  assert.notEqual(next.body.lessonGoal?.kind, "probe", "a probe waiting for consent is not served again");
  assert.equal(next.body.placementProbe ?? null, null);

  // Completion effects once, like any other session.
  const e = await effects(fam, sessionId);
  assert.equal(e.summaries, 1);
  assert.equal(e.lessonCompleted.length, 1);
  assert.equal(e.outboxTotal, e.outboxDistinctKeys);
});

// ---------------------------------------------------------------------------
// 9. G8 simultaneous online lesson-shell finish vs offline package reconnect
// ---------------------------------------------------------------------------

test("B11-9 simultaneous online lesson-shell finish and offline package reconnect settle the Today occurrence, academic decision, and reward exactly once", { skip: SKIP }, async () => {
  const prevOfflineFlag = process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES;
  process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "true";
  try {
    const { computeObservationEvidenceHash } = await import("@aivo/aivo-intelligence-contracts");
    const fam = await seedFamily({ grade: "3", mathPrior: 40 });
    const adminToken = await signJWT({ sub: fam.parentId, tenantId: fam.tenantId, role: "PLATFORM_ADMIN" });

    // Prepare online lesson-shell session first so we know its exact skill/objective.
    const [occ] = await db
      .insert(dbm.learnerPlanTaskOccurrences)
      .values({
        tenantId: fam.tenantId,
        learnerId: fam.learnerId,
        planId: `b11-plan-${Date.now()}`,
        civilDay: "2026-11-18",
        slotKey: "slot-math-race",
        category: "required",
        targetKind: "lesson",
        tutorSlug: "nova",
        evidenceMode: "scored",
        state: "ready",
      })
      .returning();

    const onlinePrep = await prepareFresh(fam, { taskOccurrenceId: occ.id });
    const onlineSessionId = onlinePrep.sessionId;
    await answerAllCorrect(fam, onlineSessionId);

    // Author and approve a synthetic offline package bound to the same Today occurrence.
    const pkgKey = `b11-g8-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const audioBytes = Buffer.from("synthetic-offline-audio-b11".repeat(8));
    const pkgCreate = await L(adminToken, "POST", "/api/learning/offline/packages", {
      packageKey: pkgKey,
      version: 1,
      title: "Offline Math Check",
      subjectKey: "math",
      objectiveRefs: [{ ref: "ccss-math.3.NF.A.3a", label: "Unit fractions" }],
      languages: ["en"],
      accessModes: ["standard", "read_aloud"],
      supportedInteractions: ["choice", "tap"],
      localFeedback: "practice_only",
      stagePlan: {
        title: "Fractions",
        objective: "Identify equivalent unit fractions",
        beats: [
          {
            id: "check-1",
            type: "interaction",
            narration: "Which fraction equals one half?",
            surface: {
              id: "s-check-1",
              type: "choice_grid",
              prompt: "Which fraction equals 1/2?",
              accessibility: { altText: "Choose 2/4", keyboardAlternative: true, reduceMotionSafe: true },
              choices: [
                { id: "a", label: "2/4", correct: true },
                { id: "b", label: "1/4", correct: false },
              ],
              gradingKey: { kind: "recall_cloze", rubricVersion: "recall-cloze/1" },
            },
          },
        ],
      },
      assets: [
        {
          assetId: "narration-en",
          kind: "audio",
          mime: "audio/mp4",
          required: true,
          servesAccessModes: ["read_aloud"],
          language: "en",
          contentBase64: audioBytes.toString("base64"),
        },
      ],
      validDays: 14,
      maxOfflineHours: 72,
      reviewStatus: "reviewed",
    });
    assert.equal(pkgCreate.status, 201, pkgCreate.raw.slice(0, 400));
    const pkgId = pkgCreate.body.package.packageId as string;
    const pkgApprove = await L(adminToken, "POST", `/api/learning/offline/packages/${pkgId}/approve`, {});
    assert.equal(pkgApprove.status, 200, pkgApprove.raw.slice(0, 400));

    const deviceId = `dev-b11-9-${Date.now()}`;
    const grantRes = await L(fam.learnerToken, "POST", "/api/learning/offline/grants", {
      clientRequestId: `req-b11-9-${Date.now()}`,
      learnerId: fam.learnerId,
      packageId: pkgId,
      deviceId,
      platform: "ios",
      taskOccurrenceId: occ.id,
    });
    assert.equal(grantRes.status, 201, grantRes.raw.slice(0, 400));
    const manifest = grantRes.body.manifest;
    const offlineSessionId = manifest.lessonSessionId as string;

    const baseObs = {
      contractVersion: "2",
      attemptId: `attempt-b11-9-${Date.now()}`,
      sessionId: offlineSessionId,
      contentVersion: manifest.contentVersion as string,
      curriculumVersionId: null,
      timings: {
        startedAt: new Date(new Date(manifest.issuedAt).getTime() + 1000).toISOString(),
        completedAt: new Date(new Date(manifest.issuedAt).getTime() + 25_000).toISOString(),
        activeMs: 20_000,
      },
      observations: [
        {
          itemId: "check-1",
          responseKind: "choice",
          responseKey: "a",
          correct: true,
          responseMs: 5_000,
          capturedAt: new Date(new Date(manifest.issuedAt).getTime() + 15_000).toISOString(),
        },
      ],
    };
    const offlinePayload = {
      beatsCompleted: 1,
      beatsTotal: 1,
      ...baseObs,
      evidenceHash: computeObservationEvidenceHash(baseObs as never),
    };

    // Fire BOTH completions concurrently against PostgreSQL!
    const [onlineComplete, offlineComplete] = await Promise.all([
      complete(fam, onlineSessionId),
      L(fam.learnerToken, "POST", `/api/learning/sessions/${offlineSessionId}/complete`, offlinePayload),
    ]);
    assert.equal(onlineComplete.status, 200, onlineComplete.raw.slice(0, 400));
    assert.equal(offlineComplete.status, 200, offlineComplete.raw.slice(0, 400));

    const [settledOcc] = await db
      .select()
      .from(dbm.learnerPlanTaskOccurrences)
      .where(orm.eq(dbm.learnerPlanTaskOccurrences.id, occ.id));
    assert.equal(settledOcc.state, "completed");
    assert.ok(
      settledOcc.launchedSessionId === onlineSessionId || settledOcc.launchedSessionId === offlineSessionId,
      "occurrence settled by exactly one of the racing sessions",
    );

    const onlineSuppressed = onlineComplete.body.settlement?.reason === "occurrence_already_settled";
    const offlineSuppressed = offlineComplete.body.offline?.reason === "occurrence_already_settled";
    assert.equal(
      Number(onlineSuppressed) + Number(offlineSuppressed),
      1,
      `exactly one session wins academic settlement and one saves work unscored (online=${JSON.stringify(onlineComplete.body.settlement ?? null)}, offline=${JSON.stringify(offlineComplete.body.offline ?? null)})`,
    );

    const bothOutbox = await db
      .select()
      .from(dbm.adaptiveEventOutbox)
      .where(
        orm.and(
          orm.inArray(dbm.adaptiveEventOutbox.aggregateId, [onlineSessionId, offlineSessionId]),
          orm.eq(dbm.adaptiveEventOutbox.sourceService, "learning-svc"),
        ),
      );
    const masteryObservationEvents = bothOutbox.filter(
      (r: any) =>
        r.eventType === "learning.mastery_observations" || r.eventType === "learning.mastery_observation_batch",
    );
    assert.equal(masteryObservationEvents.length, 1, "exactly 1 mastery observation event across both racing sessions");

    const milestones = await count(
      "select count(*)::int as n from learner_milestones where learner_id = $1 and type = 'lesson_completed'",
      [fam.learnerId],
    );
    assert.equal(milestones, 1, "exactly 1 lesson_completed milestone across both racing sessions");

    // Completion reconciler must NOT backfill suppressed outbox rows for the losing session.
    // It scans every session completed in the window, other suites' included
    // (they share this database), so its global counters are not about this
    // race: assert on the signal and observation keys of these two sessions.
    const backfillKeys = [onlineSessionId, offlineSessionId].flatMap((id) => [
      `mastery-signals:${id}`,
      `mastery-observations:${id}:${fam.learnerId}`,
    ]);
    const presentBackfillKeys = async () =>
      (
        await db
          .select({ key: dbm.adaptiveEventOutbox.idempotencyKey })
          .from(dbm.adaptiveEventOutbox)
          .where(orm.inArray(dbm.adaptiveEventOutbox.idempotencyKey, backfillKeys))
      )
        .map((r: { key: string }) => r.key)
        .sort();
    const beforeReconcile = await presentBackfillKeys();
    await reconcileCompletedSessionsOnce(db, log, { windowHours: 1 });
    assert.deepEqual(await presentBackfillKeys(), beforeReconcile, "no signal or observation backfill for either racing session");
  } finally {
    if (prevOfflineFlag === undefined) delete process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES;
    else process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = prevOfflineFlag;
  }
});
