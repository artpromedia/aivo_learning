/**
 * What a learner is served on each side of a generated-lesson promotion
 * decision, and through both rollback controls (C20).
 *
 * The lesson-serving environment of every phase is the one the promotion
 * tool states (scripts/release/generated-lesson-promotion.mjs,
 * `pins.<env>.servingEnv`), not one typed in here:
 *
 *   1. INELIGIBLE — the committed evidence moves neither pin. The authored
 *      baseline in both environments serves an authored lesson whose receipt
 *      says pending certification, and makes no model call. The baseline
 *      fixture supplies the authored values during temporary bridge windows.
 *   2. ELIGIBLE — TEST SCENARIO only. The promoted environment serves a
 *      lesson with generated provenance under `llm_required`.
 *   3. ROLLBACK BY PAUSE — the kill switch the tool names. The session
 *      served in (2) resumes on the same script and versions and is still
 *      graded; a fresh start is refused, never answered with an authored
 *      lesson.
 *   4. ROLLBACK BY RETURNING THE PIN — the environment is back on the
 *      incumbent `authored_only` settings. The session served in (2) still
 *      resumes on the generated script it was served, with the same content
 *      hash and versions; a fresh learner gets the incumbent authored lesson.
 *
 * STUB GENERATION: a local HTTP server stands in for ai-svc. No live model is
 * called, and nothing here is evidence about a real model's lessons. The
 * eligible scenario is built from unit-test journeys and a hand-written
 * scorecard result (scripts/release/__tests__/generated-lesson-promotion.fixture.mjs);
 * it is not evidence that any pin may move. The process runs with
 * NODE_ENV=test, so the certification boot gate (covered by
 * tests/lesson-promotion-rendered-helm.test.ts) is not what is under test.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import { signJWT } from "@aivo/security";
import {
  decideCommittedEvidence,
  decideTestScenario,
} from "../../../scripts/release/__tests__/generated-lesson-promotion.fixture.mjs";
import {
  GENERATED_LESSONS_FLAG_ENV,
  GENERATED_LESSONS_KILL_ENV,
  LESSON_SCRIPT_MODE_ENV,
} from "../src/services/lesson-script-mode.js";
import { LESSON_PROMPT_VERSION, MODEL_POLICY_VERSION } from "../src/services/lesson-script-versions.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

/**
 * What the stub "model" returns: a stub generation of the request's own
 * activity plan (C9: a generated lesson must realize the plan it was asked
 * for). Invented fixture content, not model output.
 */
const STUB_GENERATED_TITLE = "Stub Promoted Lesson";

/** A grade no other generation suite uses, so parallel files never share a cache cell. */
const SUITE_GRADE = "11";
const SERVING_KEYS = [LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV];

let app: any;
let db: any;
let closeDb: any;
let dbmod: any;
let stubModel: Server | null = null;
let stubCalls = 0;
const SAVED_ENV: Record<string, string | undefined> = {};

/** Give the process exactly the lesson-serving settings the promotion decision states. */
function useServingEnv(stated: Record<string, string | null>, over: Record<string, string> = {}) {
  assert.deepEqual(Object.keys(stated).sort(), [...SERVING_KEYS].sort(), "the decision states every lesson-serving variable");
  for (const key of SERVING_KEYS) {
    const value = over[key] ?? stated[key];
    if (value === null || value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

async function clearSuiteCells() {
  const { and, eq } = await import("drizzle-orm");
  await db
    .delete(dbmod.generatedLessonScripts)
    .where(and(eq(dbmod.generatedLessonScripts.tutorSlug, "nova"), eq(dbmod.generatedLessonScripts.gradeTarget, SUITE_GRADE)));
}

interface Seeded {
  tenantId: string;
  learnerId: string;
  token: string;
}

async function seedLearner(gradeLevel = SUITE_GRADE): Promise<Seeded> {
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const [t] = await db.insert(dbmod.tenants).values({ name: `c20-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db
    .insert(dbmod.users)
    .values({ tenantId: t.id, name: "C20 Parent", email: `c20-p-${stamp}@test.local`, role: "PARENT" })
    .returning();
  const [child] = await db
    .insert(dbmod.users)
    .values({ tenantId: t.id, name: "C20 Learner", email: `c20-l-${stamp}@test.local`, role: "LEARNER" })
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C20 Learner", gradeLevel })
    .returning();
  await db.insert(dbmod.brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.6 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: gradeLevel, delivery_level: gradeLevel },
    approvalStatus: "approved",
    version: 1,
  });
  await db.insert(dbmod.learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
  });
  await db.insert(dbmod.subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
  });
  const token = await signJWT({ sub: child.id, learnerId: learner.id, tenantId: t.id, role: "LEARNER" });
  return { tenantId: t.id, learnerId: learner.id, token };
}

async function prepare(who: Seeded, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${who.token}` },
    payload: { learnerId: who.learnerId, tutorSlug: "nova", ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function answer(who: Seeded, sessionId: string, stepId: string, response: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${who.token}` },
    payload: { stepId, response, clientEventId: `c20-${stepId}-${randomUUID().slice(0, 8)}` },
  });
  return { status: res.statusCode, body: res.json() };
}

async function sessionsOf(learnerId: string) {
  const { eq } = await import("drizzle-orm");
  return db.select().from(dbmod.lessonSessions).where(eq(dbmod.lessonSessions.learnerId, learnerId));
}

before(async () => {
  if (SKIP) return;
  for (const key of SERVING_KEYS) SAVED_ENV[key] = process.env[key];
  process.env.NODE_ENV = "test";
  // The stub "model": AI_SVC_URL is read at module load, so it is up first.
  stubModel = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      stubCalls += 1;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          content: JSON.stringify({ ...stubLessonForWireBody(JSON.parse(raw || "{}"), { pack: GENERAL_PACK }), title: STUB_GENERATED_TITLE }),
          model: "stub-model-not-a-real-model",
          prompt_tokens: 10,
          completion_tokens: 200,
          quality_score: 0.9,
          quality_gate_passed: true,
          quality_gate_log: { safety: { pass: true }, readability: { fk_grade: 3.0 } },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => stubModel!.listen(0, "127.0.0.1", () => resolve()));
  process.env.AI_SVC_URL = `http://127.0.0.1:${(stubModel.address() as { port: number }).port}`;

  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = (await import("@aivo/db")) as any;
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  await clearSuiteCells();
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  if (SKIP) return;
  for (const key of SERVING_KEYS) {
    if (SAVED_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED_ENV[key];
  }
  if (app) await app.close();
  if (db) {
    try {
      await clearSuiteCells();
      if (closeDb) await closeDb(db);
    } catch {
      /* ignore */
    }
  }
  await new Promise<void>((resolve) => (stubModel ? stubModel.close(() => resolve()) : resolve()));
});

test("ineligible: committed evidence moves neither pin, and the authored baseline serves pending certification", { skip: SKIP }, async () => {
  const decision = decideCommittedEvidence();
  const authoredBaseline = decideTestScenario({ scorecard: null });
  assert.equal(decision.scope.counts.eligible, 0);
  for (const environment of ["staging", "production"] as const) {
    const pin = decision.pins[environment];
    assert.equal(pin.mayMove, false);
    assert.equal(pin.servingEnv.afterPromotion, null, "there is no promoted environment to serve from");
    const authoredEnv = authoredBaseline.pins[environment].servingEnv.source;
    assert.equal(authoredEnv[LESSON_SCRIPT_MODE_ENV], "authored_only", environment);
    useServingEnv(authoredEnv);
    const callsBefore = stubCalls;
    // Grade 3: nova has an authored lesson there.
    const learner = await seedLearner("3");
    const { status, body } = await prepare(learner);
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.status, "ready");
    assert.equal(stubCalls, callsBefore, `${environment}: the incumbent mode never calls the model`);
    const [row] = await sessionsOf(learner.learnerId);
    assert.equal(row.contentSource, "authored", environment);
    assert.equal(row.generationMode, "authored_only", environment);
    assert.equal(row.generatedScriptId, null);
    const receipt = row.qualityGateResult.lessonServingDecision;
    assert.equal(receipt.serving.state, "authored_only");
    assert.equal(receipt.serving.pendingCertification, true);
    assert.equal(receipt.serving.targetMode, "llm_required");
  }
});

test("[TEST SCENARIO, stub generation] eligible: the promoted environment serves generated provenance; the session then resumes on its own version through a pause and through the pin being returned", { skip: SKIP }, async () => {
  const eligible = decideTestScenario();
  const pin = eligible.pins.staging;
  assert.equal(pin.mayMove, true);
  await clearSuiteCells();

  // --- Promoted: generated provenance ------------------------------------
  useServingEnv(pin.servingEnv.afterPromotion!);
  const learner = await seedLearner();
  const first = await prepare(learner);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.status, "ready");
  assert.equal(first.body.lesson.title, "Stub Promoted Lesson");
  const sessionId = first.body.sessionId;
  const [served] = await sessionsOf(learner.learnerId);
  assert.equal(served.contentSource, "generated");
  assert.equal(served.generationMode, "llm_required");
  assert.equal(served.promptVersion, LESSON_PROMPT_VERSION);
  assert.equal(served.modelPolicyVersion, MODEL_POLICY_VERSION);
  assert.ok(served.generatedScriptId);
  const servedReceipt = served.qualityGateResult.lessonServingDecision;
  assert.equal(servedReceipt.source, "generated");
  assert.equal(servedReceipt.serving.state, "llm_required");
  assert.equal(servedReceipt.serving.decidedBy, "configured_mode");
  assert.equal(servedReceipt.serving.pendingCertification, false);
  assert.equal(servedReceipt.scope.selection, "environment", "the mode was selected by the environment, not by a cohort");
  assert.equal((await answer(learner, sessionId, "s1", { acknowledged: true })).status, 200);

  const assertPinned = async (label: string) => {
    const rows = await sessionsOf(learner.learnerId);
    assert.equal(rows.length, 1, `${label}: no second session`);
    const [row] = rows;
    assert.equal(row.contentSource, "generated", label);
    assert.equal(row.generationMode, "llm_required", label);
    assert.equal(row.contentHash, served.contentHash, label);
    assert.equal(row.promptVersion, served.promptVersion, label);
    assert.equal(row.modelPolicyVersion, served.modelPolicyVersion, label);
    assert.equal(row.generatedScriptId, served.generatedScriptId, label);
    assert.deepEqual(row.qualityGateResult.lessonServingDecision, servedReceipt, label);
  };

  // --- Rollback 1: the pause the decision names ---------------------------
  assert.equal(pin.rollback.pause.control, GENERATED_LESSONS_KILL_ENV);
  useServingEnv(pin.servingEnv.afterPromotion!, { [pin.rollback.pause.control]: pin.rollback.pause.set });
  const callsAtPause = stubCalls;
  const resumedPaused = await prepare(learner, { resumeSessionId: sessionId });
  assert.equal(resumedPaused.status, 200, JSON.stringify(resumedPaused.body));
  assert.equal(resumedPaused.body.status, "ready");
  assert.equal(resumedPaused.body.sessionId, sessionId);
  assert.equal(resumedPaused.body.lesson.title, "Stub Promoted Lesson");
  assert.equal(resumedPaused.body.stepIndex, 1);
  await assertPinned("paused");
  // A fresh start is refused; it is not answered with an authored lesson.
  const freshPaused = await prepare(await seedLearner("3"));
  assert.equal(freshPaused.status, 503, JSON.stringify(freshPaused.body));
  assert.equal(freshPaused.body.code, "lesson_generation_paused");
  assert.ok(!freshPaused.body.lesson);
  assert.equal(stubCalls, callsAtPause, "nothing during the pause called the model");

  // --- Rollback 2: the pin returned to the incumbent settings -------------
  const incumbent = pin.servingEnv.source; // what the same file gives the pod without the promotion edit
  assert.equal(incumbent[LESSON_SCRIPT_MODE_ENV], "authored_only");
  useServingEnv(incumbent);
  const callsAtReturn = stubCalls;
  const offered = await prepare(learner);
  assert.equal(offered.status, 200, JSON.stringify(offered.body));
  assert.equal(offered.body.status, "resume", "the saved generated session is still offered");
  assert.equal(offered.body.resume.sessionId, sessionId);
  const resumedReturned = await prepare(learner, { resumeSessionId: sessionId });
  assert.equal(resumedReturned.status, 200, JSON.stringify(resumedReturned.body));
  assert.equal(resumedReturned.body.status, "ready");
  assert.equal(resumedReturned.body.sessionId, sessionId);
  assert.equal(resumedReturned.body.lesson.title, "Stub Promoted Lesson", "the generated script it was served, not an authored template");
  assert.equal(resumedReturned.body.stepIndex, 1);
  // Still graded against the script it was served.
  // Which verdict s2 can get depends on the activity plan the script was
  // generated for (C9): a keyed step is marked, an unscored one is accepted.
  const servedS2 = (resumedReturned.body.lesson.steps as Array<{ id: string; kind: string }>).find((st) => st.id === "s2");
  assert.ok(servedS2, "the served script still has its second step");
  const graded = await answer(learner, sessionId, "s2", { choiceIndex: 0 });
  assert.equal(graded.status, 200, JSON.stringify(graded.body));
  const keyedKinds = new Set(["mcq", "guided", "order", "manipulate"]);
  if (keyedKinds.has(servedS2.kind)) assert.ok(["correct", "incorrect"].includes(graded.body.result), `a keyed step is marked, got ${graded.body.result}`);
  else assert.equal(graded.body.result, "accepted");
  await assertPinned("pin returned");
  assert.equal(stubCalls, callsAtReturn, "resuming under the returned pin calls no model");

  // A fresh learner under the returned pin gets the incumbent authored lesson.
  const afterReturn = await seedLearner("3");
  const returned = await prepare(afterReturn);
  assert.equal(returned.status, 200, JSON.stringify(returned.body));
  const [returnedRow] = await sessionsOf(afterReturn.learnerId);
  assert.equal(returnedRow.contentSource, "authored");
  assert.equal(returnedRow.qualityGateResult.lessonServingDecision.serving.pendingCertification, true);
});

test("[TEST SCENARIO] an ineligible decision gives the process nothing to serve generated lessons from", { skip: SKIP }, async () => {
  // Every journey passed, and there is still no verified scorecard: the pin stays.
  const decision = decideTestScenario({ scorecard: null });
  assert.equal(decision.pins.staging.mayMove, false);
  assert.equal(decision.pins.staging.servingEnv.afterPromotion, null);
  useServingEnv(decision.pins.staging.servingEnv.source);
  const callsBefore = stubCalls;
  const learner = await seedLearner("3");
  const { status, body } = await prepare(learner);
  assert.equal(status, 200, JSON.stringify(body));
  const [row] = await sessionsOf(learner.learnerId);
  assert.equal(row.contentSource, "authored");
  assert.equal(row.generationMode, "authored_only");
  assert.equal(stubCalls, callsBefore);
});
