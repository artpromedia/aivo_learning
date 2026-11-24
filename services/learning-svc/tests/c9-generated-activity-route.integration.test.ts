/**
 * C9 — the prepare and answer routes over Postgres, with a generated lesson.
 *
 * What only the route can show:
 *   1. the learner's profile and IEP reach generation through the governed
 *      reads the prepare route already performs: a learner with no IEP is
 *      generated for from the profile alone; a learner with an approved
 *      profile, an IEP-required accommodation and an active IEP goal gets a
 *      request that says so by LINK (the goal's domain), never by text; the
 *      two learners are different cache cells; and a withdrawn consent stops
 *      prepare before any IEP read or generation request;
 *   2. IEP goal text, learner ids and profile details reach no log line, no
 *      stored script, no session row and no cache key;
 *   3. an unscored generated activity (a drawing, an explanation) may be
 *      passed and is recorded as skipped with no mastery; a keyed activity
 *      may not be passed.
 *
 * ai-svc is a fetch stub that returns a STUB GENERATION (canned content, no
 * model) of the plan each request carries. Skipped when DATABASE_URL is
 * unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { activityAllowsSkip, correctAnswerFor, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

process.env.NODE_ENV = "test";

// Early band (the plan always holds exactly one unscored production step),
// in a grade/delivery cell this suite owns.
const GRADE = "3";
const DELIVERY = "3";
const GOAL_TEXT_CANARY = "CANARY-IEP-GOAL Given a ten frame, Riley will add within 20 with 80 percent accuracy";

let app: any;
let db: any;
let closeDb: any;
let dbm: any;
let orm: any;
const aiRequests: any[] = [];
const logLines: string[] = [];
const realFetch = globalThis.fetch;

before(async () => {
  if (SKIP) return;
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "true";
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbm.closeDb;
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  const { learningRouteLog } = await import("../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      aiRequests.push(body);
      return new Response(
        JSON.stringify({
          content: JSON.stringify(stubLessonForWireBody(body, { pack: GENERAL_PACK })),
          model: "stub-generation", prompt_tokens: 10, completion_tokens: 200,
          quality_score: 0.95, quality_gate_passed: true, quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    // brain-svc, tutor-svc's interest engine and every other downstream refuse → fallbacks.
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
  await db
    .delete(dbm.generatedLessonScripts)
    .where(orm.and(orm.eq(dbm.generatedLessonScripts.gradeTarget, GRADE), orm.eq(dbm.generatedLessonScripts.deliveryLevel, DELIVERY)));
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
  token: string;
}

async function seedLearner(opts: { iep?: boolean; consent?: "withdrawn" } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerAdaptiveProfiles, iepGoals, consents } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = { grade_band: GRADE, delivery_level: DELIVERY, delivery_levels: { math: DELIVERY } };
  const [t] = await db.insert(tenants).values({ name: `c9-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "C9 Parent", email: `c9-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Riley Nine", email: `c9-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({
    tenantId: t.id, userId: child.id, parentId: parent.id, name: "Riley Nine", gradeLevel: GRADE, curriculumAlignment: alignment,
  } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5 }, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 }, baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  if (opts.iep) {
    // An approved governing revision whose one required accommodation was set by the IEP...
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId: t.id, learnerId: learner.id, profileVersion: 1, enrolledGrade: GRADE, targetCurriculumGrade: GRADE,
      accommodations: [{ source: "iep", accommodation: "extended_time", required: true, confidence: 1 }],
      reviewStatus: "approved", guardianReviewStatus: "acknowledged",
    } as any);
    // ...and an active IEP goal in this subject (legacy plane: no cut-over flag on the tenant).
    await db.insert(iepGoals).values({ learnerId: learner.id, goalText: GOAL_TEXT_CANARY, domain: "Math", baseline: GOAL_TEXT_CANARY.slice(0, 200), targetCriteria: GOAL_TEXT_CANARY.slice(0, 200), status: "active" } as any);
    // An inactive goal in another domain is not a goal in force.
    await db.insert(iepGoals).values({ learnerId: learner.id, goalText: GOAL_TEXT_CANARY, domain: "Speech", status: "archived" } as any);
  }
  if (opts.consent === "withdrawn") {
    await db.insert(consents).values({ tenantId: t.id, subjectId: learner.id, consentType: "child_data_collection", granted: false } as any);
  }
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(fam: Family, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.token}` }, payload });
  return { status: res.statusCode, body: res.json(), raw: res.body as string };
}

const prepare = (fam: Family) => call(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true });

async function sessionRow(sessionId: string) {
  const [row] = await db.select().from(dbm.lessonSessions).where(orm.eq(dbm.lessonSessions.id, sessionId));
  return row;
}

test("profile and IEP reach generation through the governed reads only; no goal text, id or profile detail is stored, keyed or logged", { skip: SKIP }, async () => {
  logLines.length = 0;
  aiRequests.length = 0;

  // (a) No IEP, no governing profile on file: generated from the profile alone.
  const plain = await seedLearner();
  const a = await prepare(plain);
  assert.equal(a.status, 200, a.raw);
  assert.equal(a.body.status, "ready", a.raw);
  assert.equal(a.body.contentSource, "generated");
  assert.equal(a.body.serveState, "fresh");
  assert.equal(aiRequests.length, 1);
  const requestA = aiRequests[0];
  assert.equal(requestA.learner_context.profileStatus, "none_on_file");
  assert.deepEqual(requestA.learner_context.iep, { state: "not_read" });
  assert.deepEqual(requestA.learner_context.accommodations, { required: [], requiredByIep: [], active: [] });
  assert.equal(requestA.activity_plan.profile.supportLadder, "standard");

  // (b) An approved profile, an IEP-required accommodation, an active IEP goal in this subject.
  const withIep = await seedLearner({ iep: true });
  const b = await prepare(withIep);
  assert.equal(b.status, 200, b.raw);
  assert.equal(b.body.status, "ready", b.raw);
  assert.equal(b.body.serveState, "fresh", "a learner with an IEP is not served the no-IEP learner's cached script");
  assert.equal(aiRequests.length, 2);
  const requestB = aiRequests[1];
  assert.equal(requestB.learner_context.profileStatus, "approved");
  // The goal reaches generation as a link: that a plan is in force, its domain, and that it is about this subject.
  assert.deepEqual(requestB.learner_context.iep, { state: "in_force", goalDomains: ["math"], alignedGoals: 1, alignedBy: ["domain"] });
  assert.deepEqual(requestB.learner_context.accommodations.requiredByIep, ["extended_time"]);
  assert.ok(requestB.learner_context.accommodations.active.includes("extended_time"));
  // It asks for the fuller ladder on the same task: same grade target, same band, same first practice slot.
  assert.equal(requestB.activity_plan.profile.supportLadder, "full");
  assert.equal(requestB.grade_target, requestA.grade_target);
  assert.equal(requestB.activity_plan.band, requestA.activity_plan.band);
  assert.deepEqual(requestB.activity_plan.slots[4].template, requestA.activity_plan.slots[4].template);
  assert.deepEqual(requestB.curriculum_context?.objectives ?? null, requestA.curriculum_context?.objectives ?? null);

  // Two different cache cells; each stores the context's digest only.
  const rowA = await sessionRow(a.body.sessionId);
  const rowB = await sessionRow(b.body.sessionId);
  assert.notEqual(rowA.generatedScriptId, rowB.generatedScriptId);
  const scripts = await db
    .select()
    .from(dbm.generatedLessonScripts)
    .where(orm.inArray(dbm.generatedLessonScripts.id, [rowA.generatedScriptId, rowB.generatedScriptId]));
  assert.equal(scripts.length, 2);
  assert.notEqual(scripts[0].groundingKey, scripts[1].groundingKey);
  for (const script of scripts) {
    assert.match(script.groundingKey, /^sha256:[0-9a-f]{64}$/);
    assert.match(script.generationInputs.learnerContextFingerprint, /^sha256:[0-9a-f]{64}$/);
    assert.equal("learnerContext" in script.generationInputs, false);
  }

  // A third learner with learner (a)'s profile shares (a)'s script: nothing is generated again.
  const twin = await seedLearner();
  const c = await prepare(twin);
  assert.equal(c.body.serveState, "cached", c.raw);
  assert.equal(aiRequests.length, 2);
  assert.equal((await sessionRow(c.body.sessionId)).generatedScriptId, rowA.generatedScriptId);

  // PRIVACY. Goal text: nowhere. Not in a request, a stored script, a session row, a response or a log line.
  const everything = {
    requests: JSON.stringify(aiRequests),
    scripts: JSON.stringify(scripts),
    sessions: JSON.stringify([rowA, rowB]),
    responses: `${a.raw}${b.raw}${c.raw}`,
    logs: logLines.join("\n"),
  };
  for (const [where, text] of Object.entries(everything)) assert.doesNotMatch(text, /CANARY-IEP-GOAL|ten frame|80 percent/, where);
  // Learner and tenant ids: never in the learner context or in a stored script.
  const idPattern = new RegExp([plain, withIep, twin].flatMap((f) => [f.learnerId, f.tenantId]).join("|"));
  assert.doesNotMatch(JSON.stringify(aiRequests.map((r) => r.learner_context)), idPattern);
  assert.doesNotMatch(everything.scripts, idPattern);
  // IEP links and accommodations: in the request to ai-svc only. Not stored with the script, not on the response, not logged.
  for (const where of ["scripts", "responses", "logs"] as const) assert.doesNotMatch(everything[where], /goalDomains|alignedGoals|requiredByIep|learner_context|learnerContext"/, where);
  assert.ok(logLines.some((line) => line.includes("lesson_gen.generated")), "generation was logged, so the log scan is not vacuous");
});

test("a withdrawn consent stops prepare before any IEP read or generation request", { skip: SKIP }, async () => {
  aiRequests.length = 0;
  const withdrawn = await seedLearner({ iep: true, consent: "withdrawn" });
  const res = await prepare(withdrawn);
  assert.equal(res.status, 200, res.raw);
  assert.notEqual(res.body.status, "ready", "no lesson is prepared under withdrawn consent");
  assert.equal(aiRequests.length, 0, "nothing about this learner was sent to generation");
  assert.doesNotMatch(res.raw, /CANARY-IEP-GOAL/);
});

test("an unscored generated activity may be passed and is recorded as skipped with no mastery; a keyed one may not", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", prep.raw);
  const sessionId = prep.body.sessionId as string;
  const serverSteps = (await sessionRow(sessionId)).sessionData.lessonShell.lesson.steps as Step[];
  const answer = (step: Step, response: unknown, extra: Record<string, unknown> = {}) =>
    call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed: 0, inputMode: "tap", clientEventId: `c9-${step.id}-${Math.random().toString(16).slice(2, 10)}`, ...extra });
  const skip = { work: { binding: { planVersion: 0 }, baseRevision: 0, value: { contractVersion: "learner-work/v1", disposition: "skipped", parts: [] } } };

  let skippedUnscored = 0;
  let refusedKeyed = 0;
  for (const step of serverSteps) {
    const production = step.kind === "ink" || step.kind === "speak";
    if (production) {
      assert.equal(activityAllowsSkip(step), true);
      // The wire step says so too, and holds no rubric.
      const wire = prep.body.lesson.steps.find((s: any) => s.id === step.id);
      assert.deepEqual([wire.activity.responseBinding.scoring, wire.activity.responseBinding.skip, "rubric" in wire.activity], ["unscored", true, false]);
      const passed = await answer(step, step.kind === "ink" ? { sceneResponse: {} } : { saidAloud: false }, skip);
      assert.equal(passed.status, 200, passed.raw);
      assert.equal(passed.body.masteryDelta, 0);
      assert.equal(passed.body.workReceipt.status, "skipped");
      assert.equal(passed.body.workReceipt.countsTowardMastery, false);
      skippedUnscored += 1;
      continue;
    }
    if (step.activity && step.activity.responseBinding.scoring === "keyed" && refusedKeyed === 0) {
      // A keyed activity cannot be passed: the attempt is refused and nothing is recorded.
      const refused = await answer(step, correctAnswerFor(step), skip);
      assert.equal(refused.status, 409, refused.raw);
      assert.equal(refused.body.error, "work_skip_not_available");
      refusedKeyed += 1;
    }
    const res = await answer(step, correctAnswerFor(step));
    assert.equal(res.status, 200, `answer ${step.id}: ${res.raw}`);
  }
  assert.deepEqual([skippedUnscored, refusedKeyed], [1, 1]);
});
