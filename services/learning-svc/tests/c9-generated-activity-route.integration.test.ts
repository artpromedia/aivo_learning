/**
 * C9 — the prepare and answer routes over Postgres, with a generated lesson.
 *
 * What only the route can show:
 *   1. the learner's profile and IEP reach generation through the governed
 *      reads the prepare route already performs: a learner with no IEP is
 *      generated for from the profile alone; a learner with an approved
 *      profile, an IEP-required accommodation and an active IEP goal gets a
 *      request that says so by link (the goal's domain) and, since order
 *      CR-E, by the de-identified STATEMENT of the goals relevant to the
 *      lesson; the two learners are different cache cells; and a withdrawn
 *      consent stops prepare before any IEP read or generation request;
 *   2. the goal statement reaches the model request and NOTHING else: no log
 *      line, no stored script, no session row, no response and no cache key.
 *      Baselines, target criteria, a draft plan's goals, an inactive goal,
 *      the learner's name and every id reach nothing at all. Both planes
 *      (legacy `iep_goals`, canonical `sped_goals`) are read from Postgres;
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
const GOAL_TEXT_CANARY = "CANARY-GOAL-STATEMENT Given a ten frame, Riley will add within 20 with 80 percent accuracy";
/** What the generator is told: the statement with the learner's name removed. */
const GOAL_TEXT_SENT = "CANARY-GOAL-STATEMENT Given a ten frame, the learner will add within 20 with 80 percent accuracy";
/** Text that must reach NOTHING: not the model request either. */
const WITHHELD = /CANARY-BASELINE|CANARY-TARGET|CANARY-DRAFT-GOAL|CANARY-INACTIVE-GOAL|CANARY-UNLINKED-GOAL|CANARY-PRESENT-LEVEL|CANARY-SERVICE-NOTE|Riley|Nine\b/;
const GOAL_ANYWHERE = /CANARY-GOAL-STATEMENT|ten frame|80 percent/;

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

async function seedLearner(opts: { iep?: boolean | "goals_without_approved_profile" | "canonical"; consent?: "withdrawn" } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerAdaptiveProfiles, iepGoals, iepProfiles, iepPresentLevels, iepServices, consents } = dbm;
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
  if (opts.iep && opts.iep !== "goals_without_approved_profile") {
    // An approved governing revision whose one required accommodation was set by the IEP.
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId: t.id, learnerId: learner.id, profileVersion: 1, enrolledGrade: GRADE, targetCurriculumGrade: GRADE,
      accommodations: [{ source: "iep", accommodation: "extended_time", required: true, confidence: 1 }],
      reviewStatus: "approved", guardianReviewStatus: "acknowledged",
    } as any);
  }
  if (opts.iep === true || opts.iep === "goals_without_approved_profile") {
    // Legacy plane (no cut-over flag on the tenant): a FINALISED IEP with an active goal in this subject...
    const [finalised] = await db.insert(iepProfiles).values({ learnerId: learner.id, lifecycleState: "finalised", source: "authored", disabilityCategories: ["CANARY-PRESENT-LEVEL category"] } as any).returning();
    await db.insert(iepGoals).values({ learnerId: learner.id, iepProfileId: finalised.id, goalText: GOAL_TEXT_CANARY, domain: "Math", baseline: "CANARY-BASELINE 4 of 10 sums", targetCriteria: "CANARY-TARGET 8 of 10 sums", status: "active" } as any);
    await db.insert(iepPresentLevels).values({ iepProfileId: finalised.id, area: "academic", narrative: "CANARY-PRESENT-LEVEL Riley counts on fingers" } as any);
    await db.insert(iepServices).values({ iepProfileId: finalised.id, serviceType: "specialized_instruction", notes: "CANARY-SERVICE-NOTE 30 minutes with Ms. Okafor" } as any);
    // ...an inactive goal of the same plan, which is not a goal in force...
    await db.insert(iepGoals).values({ learnerId: learner.id, iepProfileId: finalised.id, goalText: "CANARY-INACTIVE-GOAL Riley will subtract within 20 with care", domain: "Math", status: "archived" } as any);
    // ...an active goal on a DRAFT nobody has finalised (the authoring route inserts these with status active)...
    const [draft] = await db.insert(iepProfiles).values({ learnerId: learner.id, lifecycleState: "draft", source: "authored" } as any).returning();
    await db.insert(iepGoals).values({ learnerId: learner.id, iepProfileId: draft.id, goalText: "CANARY-DRAFT-GOAL Riley will multiply within 100 using arrays", domain: "Math", status: "active" } as any);
    // ...and an active goal linked to no plan at all.
    await db.insert(iepGoals).values({ learnerId: learner.id, goalText: "CANARY-UNLINKED-GOAL Riley will divide within 100 using arrays", domain: "Math", status: "active" } as any);
  }
  if (opts.iep === "canonical") {
    // Canonical plane: the tenant is cut over, and the learner has one plan whose version 1 is in force.
    const { districtSettings, spedIepPlans, spedIepVersions, spedGoals } = dbm;
    await db.insert(districtSettings).values({ tenantId: t.id, featureOverrides: { iepCanonicalCutover: true } } as any);
    const scope = { tenantId: t.id, districtId: t.id, schoolId: t.id, learnerId: learner.id };
    const [plan] = await db.insert(spedIepPlans).values({ ...scope, lifecycleState: "active" } as any).returning();
    const [inForce] = await db.insert(spedIepVersions).values({ ...scope, planId: plan.id, versionNumber: 1, state: "active", contentHash: "sha256:" + "a".repeat(64), reason: "initial", effectiveStart: "2020-01-01", effectiveEnd: "2099-12-31", activatedAt: new Date("2020-01-01T00:00:00Z") } as any).returning();
    await db.update(spedIepPlans).set({ activeVersionId: inForce.id } as any).where(orm.eq(spedIepPlans.id, plan.id));
    const goalOf = (versionId: string, statement: string, over: Record<string, unknown> = {}) => ({
      ...scope, planId: plan.id, versionId, statement, domain: "Math", baselineStatement: "CANARY-BASELINE 4 of 10 sums", targetStatement: "CANARY-TARGET 8 of 10 sums", ...over,
    });
    await db.insert(spedGoals).values(goalOf(inForce.id, GOAL_TEXT_CANARY) as any);
    // A goal of the plan in force that is about another subject is not relevant to a math lesson.
    await db.insert(spedGoals).values(goalOf(inForce.id, "CANARY-INACTIVE-GOAL Riley will greet a peer by name each morning", { domain: "Social skills" }) as any);
    // A newer DRAFT version of the same plan: its goals are not in force.
    const [draft] = await db.insert(spedIepVersions).values({ ...scope, planId: plan.id, versionNumber: 2, state: "draft", contentHash: "sha256:" + "b".repeat(64), reason: "amendment" } as any).returning();
    await db.insert(spedGoals).values(goalOf(draft.id, "CANARY-DRAFT-GOAL Riley will multiply within 100 using arrays") as any);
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
  assert.equal(requestB.learner_context.version, "generation-learner-context/3");
  // The goal reaches generation as a link (a plan is in force, its domain, that it is about this subject) and as the
  // de-identified statement of the ONE goal that may be read: the active goal of the finalised plan. The draft plan's
  // goal and the goal linked to no plan are active, so they count as links; their text is not read.
  assert.deepEqual(requestB.learner_context.iep, {
    state: "in_force", goalDomains: ["math"], alignedGoals: 3, alignedBy: ["domain"],
    goalSummary: { version: "iep-goal-summary/1", statements: [GOAL_TEXT_SENT], basis: "subject_domain" },
  });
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

  // PRIVACY. The goal statement is in ONE place: the learner context of learner (b)'s request to the generator.
  assert.equal(JSON.stringify(requestB).split("CANARY-GOAL-STATEMENT").length - 1, 1, "once, in the goal summary");
  const { goalSummary: _sent, ...iepWithoutSummary } = requestB.learner_context.iep;
  const requestBWithoutSummary = { ...requestB, learner_context: { ...requestB.learner_context, iep: iepWithoutSummary } };
  // Everywhere else: nothing. Not another request, a stored script, a session row, its plan row, its event rows,
  // a response or a log line.
  const sessionIds = [a.body.sessionId, b.body.sessionId];
  const planRows = await db.select().from(dbm.adaptiveLessonPlans).where(orm.inArray(dbm.adaptiveLessonPlans.lessonSessionId, sessionIds));
  const eventRows = await db.select().from(dbm.lessonShellEvents).where(orm.inArray(dbm.lessonShellEvents.lessonSessionId, sessionIds));
  assert.ok(planRows.length === 2 && eventRows.length > 0, "the plan and event rows exist, so their scan is not vacuous");
  const everything = {
    "other requests": JSON.stringify([requestA, requestBWithoutSummary]),
    scripts: JSON.stringify(scripts),
    sessions: JSON.stringify([rowA, rowB]),
    "plan rows": JSON.stringify(planRows),
    "event rows": JSON.stringify(eventRows),
    responses: `${a.raw}${b.raw}${c.raw}`,
    logs: logLines.join("\n"),
    "cache keys": scripts.map((script: any) => `${script.groundingKey} ${script.generationInputs.learnerContextFingerprint}`).join(" "),
  };
  for (const [where, text] of Object.entries(everything)) assert.doesNotMatch(text, GOAL_ANYWHERE, where);
  // Serving receipts and the grounding receipt on the session rows carry versions and verdicts, never the statement.
  for (const row of [rowA, rowB]) {
    assert.ok(row.qualityGateResult.lessonServingDecision && row.qualityGateResult.groundingReceipt, "the receipts exist, so the scan is not vacuous");
    assert.doesNotMatch(JSON.stringify(row.qualityGateResult), /CANARY|goalSummary|goalDomains/);
  }
  // What must reach NOTHING, the model request included: baselines, target criteria, present levels, service notes,
  // a draft plan's goal, an inactive goal, a goal linked to no plan, and the learner's own name.
  for (const [where, text] of Object.entries({ ...everything, "every request": JSON.stringify(aiRequests.map((r) => ({ ...r, brain_context: undefined }))) })) assert.doesNotMatch(text, WITHHELD, where);
  assert.doesNotMatch(JSON.stringify(aiRequests.map((r) => r.learner_context)), WITHHELD);
  // Learner and tenant ids: never in the learner context or in a stored script.
  const idPattern = new RegExp([plain, withIep, twin].flatMap((f) => [f.learnerId, f.tenantId]).join("|"));
  assert.doesNotMatch(JSON.stringify(aiRequests.map((r) => r.learner_context)), idPattern);
  assert.doesNotMatch(everything.scripts, idPattern);
  // IEP links and accommodations: in the request to ai-svc only. Not stored with the script, not on the response, not logged.
  for (const where of ["scripts", "responses", "logs"] as const) assert.doesNotMatch(everything[where], /goalDomains|alignedGoals|requiredByIep|goalSummary|learner_context|learnerContext"/, where);
  assert.ok(logLines.some((line) => line.includes("lesson_gen.generated")), "generation was logged, so the log scan is not vacuous");

  // A changed goal statement is a different cell: the script written for the old goal is not served for the new one.
  await db.update(dbm.iepGoals).set({ goalText: GOAL_TEXT_CANARY.replace("within 20", "within 50") }).where(orm.and(orm.eq(dbm.iepGoals.learnerId, withIep.learnerId), orm.eq(dbm.iepGoals.goalText, GOAL_TEXT_CANARY)));
  const b2 = await prepare(withIep);
  assert.equal(b2.body.status, "ready", b2.raw);
  assert.equal(b2.body.serveState, "fresh", b2.raw);
  assert.equal(aiRequests.length, 3);
  assert.deepEqual(aiRequests[2].learner_context.iep.goalSummary.statements, [GOAL_TEXT_SENT.replace("within 20", "within 50")]);
  assert.notEqual((await sessionRow(b2.body.sessionId)).generatedScriptId, rowB.generatedScriptId);
  assert.doesNotMatch(b2.raw, GOAL_ANYWHERE);
});

test("canonical plane: only the statement of a goal of the version in force reaches the model request, and the shared projection still carries none", { skip: SKIP }, async () => {
  logLines.length = 0;
  aiRequests.length = 0;
  const fam = await seedLearner({ iep: "canonical" });
  const res = await prepare(fam);
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.status, "ready", res.raw);
  assert.equal(res.body.contentSource, "generated");
  assert.equal(aiRequests.length, 1);
  const request = aiRequests[0];
  // Two goals in force (math, social skills); the math goal is the one relevant to this lesson, and only it is sent.
  assert.deepEqual(request.learner_context.iep, {
    state: "in_force", goalDomains: ["math", "social skills"], alignedGoals: 1, alignedBy: ["domain"],
    goalSummary: { version: "iep-goal-summary/1", statements: [GOAL_TEXT_SENT], basis: "subject_domain" },
  });
  const row = await sessionRow(res.body.sessionId);
  const [script] = await db.select().from(dbm.generatedLessonScripts).where(orm.eq(dbm.generatedLessonScripts.id, row.generatedScriptId));
  const { goalSummary: _sent, ...iepWithoutSummary } = request.learner_context.iep;
  const elsewhere = {
    "request outside the goal summary": JSON.stringify({ ...request, learner_context: { ...request.learner_context, iep: iepWithoutSummary } }),
    script: JSON.stringify(script), session: JSON.stringify(row), response: res.raw, logs: logLines.join("\n"),
  };
  for (const [where, text] of Object.entries(elsewhere)) assert.doesNotMatch(text, GOAL_ANYWHERE, where);
  for (const [where, text] of Object.entries({ ...elsewhere, "learner context": JSON.stringify(request.learner_context) })) assert.doesNotMatch(text, WITHHELD, where);
  // No plan, version or goal id reaches the learner context.
  const { spedIepPlans, spedIepVersions, spedGoals } = dbm;
  const ids = [
    ...(await db.select({ id: spedIepPlans.id }).from(spedIepPlans).where(orm.eq(spedIepPlans.learnerId, fam.learnerId))),
    ...(await db.select({ id: spedIepVersions.id }).from(spedIepVersions).where(orm.eq(spedIepVersions.learnerId, fam.learnerId))),
    ...(await db.select({ id: spedGoals.id }).from(spedGoals).where(orm.eq(spedGoals.learnerId, fam.learnerId))),
  ].map((r: any) => r.id);
  assert.equal(ids.length, 6);
  assert.doesNotMatch(JSON.stringify(request.learner_context), new RegExp(ids.join("|")));

  // The projection every other consumer uses is unchanged: goal links, no statement, for the same learner.
  const supports = await dbm.readEffectiveCanonicalIepSupports(db, { tenantId: fam.tenantId, learnerId: fam.learnerId });
  assert.equal(supports.goals.length, 2);
  for (const goal of supports.goals) assert.deepEqual(Object.keys(goal).sort(), ["continuesGoalId", "domain", "goalId", "skillRefs", "standardRefs"]);
  assert.doesNotMatch(JSON.stringify(supports), /CANARY|ten frame/);
  // The generation reader returns statements and no identifier of any kind.
  const forGeneration = await dbm.readEffectiveCanonicalIepGoalStatementsForLessonGeneration(db, { tenantId: fam.tenantId, learnerId: fam.learnerId });
  assert.equal(forGeneration.inForce, true);
  assert.deepEqual(forGeneration.goals.map((g: any) => Object.keys(g).sort()), [["domain", "skillRefs", "standardRefs", "statement"], ["domain", "skillRefs", "standardRefs", "statement"]]);
  assert.doesNotMatch(JSON.stringify(forGeneration), new RegExp(`${ids.join("|")}|CANARY-BASELINE|CANARY-TARGET|CANARY-DRAFT-GOAL`));
  // A lapsed version reads nothing: end the version's effective window, and the same call returns no goal.
  await db.update(spedIepVersions).set({ effectiveEnd: "2020-12-31" } as any).where(orm.and(orm.eq(spedIepVersions.learnerId, fam.learnerId), orm.eq(spedIepVersions.state, "active")));
  assert.deepEqual(await dbm.readEffectiveCanonicalIepGoalStatementsForLessonGeneration(db, { tenantId: fam.tenantId, learnerId: fam.learnerId }), { inForce: false, goals: [] });
});

test("IEP goals on file with no approved governing profile: no goal is read and no goal text is sent", { skip: SKIP }, async () => {
  aiRequests.length = 0;
  logLines.length = 0;
  const fam = await seedLearner({ iep: "goals_without_approved_profile" });
  const res = await prepare(fam);
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.status, "ready", res.raw);
  // Same context as the learner with no IEP at all, so the same shared cell: nothing new is generated when one exists.
  const sent = aiRequests[0];
  if (sent) {
    assert.deepEqual(sent.learner_context.iep, { state: "not_read" });
    assert.doesNotMatch(JSON.stringify(sent), GOAL_ANYWHERE);
  } else {
    assert.equal(res.body.serveState, "cached");
  }
  assert.doesNotMatch(`${res.raw}${logLines.join("\n")}`, GOAL_ANYWHERE);
});

test("a withdrawn consent stops prepare before any IEP read or generation request", { skip: SKIP }, async () => {
  aiRequests.length = 0;
  const withdrawn = await seedLearner({ iep: true, consent: "withdrawn" });
  const res = await prepare(withdrawn);
  assert.equal(res.status, 200, res.raw);
  assert.notEqual(res.body.status, "ready", "no lesson is prepared under withdrawn consent");
  assert.equal(aiRequests.length, 0, "nothing about this learner was sent to generation");
  assert.doesNotMatch(res.raw, /CANARY-GOAL-STATEMENT/);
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
