/**
 * Generated-only lesson serving and the reversible pilot controls (C10).
 *
 * Product direction: every lesson is generated for the learner, so the
 * target mode is `llm_required` — a generated lesson or an honest typed
 * unavailable state, never an authored substitute.
 *
 *   Unit (always run):
 *     1. the serving decision: a configured llm mode + kill switch is
 *        `paused` (never authored serving); an explicit `authored_only` is
 *        unchanged by the switch and is labelled pending certification;
 *     2. boot: `llm_preferred` is refused for staging and production, with
 *        or without the kill switch; dev may still use it; a paused
 *        `llm_required` deployment boots without a scorecard because it
 *        generates and serves nothing fresh, and the certification gate
 *        still refuses the moment the switch is released;
 *     3. the serving-decision receipt carries scope, precedence, source,
 *        versions and refusal reason, and no learner content.
 *   DB-backed (STUB GENERATION — a local HTTP server stands in for ai-svc;
 *   no live model is called and nothing here is evidence about a real
 *   model's lessons):
 *     4. kill switch over `llm_required` → typed 503 `lesson_generation_paused`,
 *        no session, no source event, no model call, no authored lesson;
 *     5. `llm_required` generation failure → the typed "preparing" 503, a
 *        different code from the pause, and no authored lesson;
 *     6. explicit `authored_only` (kill switch engaged or not) serves as
 *        before, with a receipt that says pending certification;
 *     7. an in-flight generated session stays pinned across a pause: same
 *        script, same versions, still graded; a `startFresh` under the pause
 *        does not abandon it;
 *     8. restoring the previous state: releasing the switch serves generated
 *        again; returning the pin to `authored_only` serves authored again;
 *     9. `llm_preferred` (dev/test only) labels its authored fallback with
 *        the typed reason on the receipt.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import { signJWT } from "@aivo/security";
import {
  DEPLOYABLE_LESSON_SCRIPT_MODES,
  GENERATED_LESSONS_FLAG_ENV,
  GENERATED_LESSONS_KILL_ENV,
  HOMEWORK_STAGE_KIND,
  LESSON_CANDIDATE_ID_ENV,
  LESSON_GENERATION_PAUSED_CODE,
  LESSON_SCRIPT_MODE_ENV,
  LESSON_SERVING_PRECEDENCE,
  LessonScriptModeBootError,
  assertLessonScriptModeBoot,
  describeLessonServing,
  generationOwnsLessonStart,
  lessonScriptMode,
  lessonServingDecision,
} from "../src/services/lesson-script-mode.js";
import {
  LessonCertificationBootError,
  verifyLessonScorecardBoot,
} from "../src/certification/verify-lesson-scorecard.js";
import {
  HOMEWORK_STAGE_NOTE,
  LESSON_SERVING_DECISION_SCHEMA,
  buildLessonServingDecisionReceipt,
  tenantRefOf,
} from "../src/services/lesson-serving-receipt.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "../src/services/lesson-script-versions.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

// ---------------------------------------------------------------------------
// 1. Serving decision (pure unit)
// ---------------------------------------------------------------------------

test("a configured llm mode with the kill switch engaged is PAUSED, never authored serving", () => {
  for (const mode of ["llm_required", "llm_preferred"] as const) {
    for (const [kill, source] of [
      [{ [GENERATED_LESSONS_KILL_ENV]: "true" }, GENERATED_LESSONS_KILL_ENV],
      [{ [GENERATED_LESSONS_FLAG_ENV]: "false" }, GENERATED_LESSONS_FLAG_ENV],
      [{ [GENERATED_LESSONS_FLAG_ENV]: "0" }, GENERATED_LESSONS_FLAG_ENV],
    ] as const) {
      const env = { [LESSON_SCRIPT_MODE_ENV]: mode, ...kill };
      const decision = lessonServingDecision(env);
      assert.equal(decision.state, "paused", `${mode} + ${source}`);
      assert.equal(decision.configuredMode, mode);
      assert.equal(decision.killSwitch, source);
      assert.equal(decision.decidedBy, "kill_switch");
      assert.equal(decision.pendingCertification, false, "a pause is not the pending-certification state");
      // The generation gate is closed, so no code path can reach the model.
      assert.equal(decision.generationMode, "authored_only");
      assert.equal(lessonScriptMode(env), "authored_only");
    }
  }
});

test("the standard incident switch outranks the back-compat flag, and the precedence is a fixed recorded order", () => {
  const decision = lessonServingDecision({
    [LESSON_SCRIPT_MODE_ENV]: "llm_required",
    [GENERATED_LESSONS_KILL_ENV]: "1",
    [GENERATED_LESSONS_FLAG_ENV]: "false",
  });
  assert.equal(decision.killSwitch, GENERATED_LESSONS_KILL_ENV);
  assert.deepEqual(LESSON_SERVING_PRECEDENCE, [
    "kill_switch:AIVO_KILL_GENERATED_LESSONS",
    "kill_switch:AIVO_FEATURE_GENERATED_LESSONS=false",
    "configured_mode:AIVO_LESSON_SCRIPT_MODE",
    "default_mode:authored_only",
  ]);
  // A truthy flag pauses nothing and enables nothing.
  assert.equal(lessonServingDecision({ [GENERATED_LESSONS_FLAG_ENV]: "true" }).state, "authored_only");
  assert.equal(
    lessonServingDecision({ [LESSON_SCRIPT_MODE_ENV]: "llm_required", [GENERATED_LESSONS_FLAG_ENV]: "true" }).state,
    "llm_required",
  );
});

test("explicit authored_only is unchanged by the kill switch and is labelled pending certification, target llm_required", () => {
  const pinned = lessonServingDecision({ [LESSON_SCRIPT_MODE_ENV]: "authored_only" });
  assert.equal(pinned.state, "authored_only");
  assert.equal(pinned.decidedBy, "configured_mode");
  assert.equal(pinned.pendingCertification, true);
  assert.equal(pinned.targetMode, "llm_required");

  // Production today: the pin plus the ConfigMap's explicit "false".
  const killed = lessonServingDecision({
    [LESSON_SCRIPT_MODE_ENV]: "authored_only",
    [GENERATED_LESSONS_FLAG_ENV]: "false",
  });
  assert.equal(killed.state, "authored_only", "the switch has no generation to stop; authored serving is unchanged");
  assert.equal(killed.killSwitch, GENERATED_LESSONS_FLAG_ENV, "but it is still recorded");
  assert.equal(killed.pendingCertification, true);

  const unset = lessonServingDecision({});
  assert.equal(unset.state, "authored_only");
  assert.equal(unset.decidedBy, "default_mode");

  for (const decision of [pinned, killed, unset]) {
    const line = describeLessonServing(decision);
    assert.match(line, /PENDING CERTIFICATION/);
    assert.match(line, /target llm_required/);
    assert.match(line, /not a steady state/);
  }
  assert.match(
    describeLessonServing(lessonServingDecision({ [LESSON_SCRIPT_MODE_ENV]: "llm_required", [GENERATED_LESSONS_KILL_ENV]: "1" })),
    /PAUSED.*lesson_generation_paused.*no authored substitute/,
  );
});

test("a pause refuses exactly the starts generation writes", () => {
  assert.equal(generationOwnsLessonStart({ mode: "lesson", reviewedConceptLesson: false }), true);
  // Homework mode is the dedicated Socratic stage, not a lesson: not generated in any mode, so a pause does not change it.
  for (const configuredMode of ["llm_required", "llm_preferred", "authored_only"] as const) {
    assert.equal(generationOwnsLessonStart({ mode: "homework", reviewedConceptLesson: false, configuredMode }), false, configuredMode);
  }
  // CR-E: under llm_required a concept bundle's lesson is generated (the bundle is grounding), so a pause stops it.
  // The assertion this replaces read `false`: C10 served the bundle's authored lesson in every mode.
  assert.equal(generationOwnsLessonStart({ mode: "lesson", reviewedConceptLesson: true }), true);
  assert.equal(generationOwnsLessonStart({ mode: "lesson", reviewedConceptLesson: true, configuredMode: "llm_required" }), true);
  // llm_preferred (development and tests only) keeps the bundle's bound authored lesson, as before.
  assert.equal(generationOwnsLessonStart({ mode: "lesson", reviewedConceptLesson: true, configuredMode: "llm_preferred" }), false);
});

// ---------------------------------------------------------------------------
// 2. Boot (pure unit)
// ---------------------------------------------------------------------------

test("llm_preferred is rejected at boot for staging and production, with or without the kill switch", () => {
  assert.deepEqual([...DEPLOYABLE_LESSON_SCRIPT_MODES], ["llm_required", "llm_test_bridge", "authored_only"]);
  for (const prodLike of [{ NODE_ENV: "staging" }, { NODE_ENV: "production" }, { ENV: "staging" }, { ENV: "production" }]) {
    for (const kill of [{}, { [GENERATED_LESSONS_KILL_ENV]: "true" }, { [GENERATED_LESSONS_FLAG_ENV]: "false" }]) {
      const env = { ...prodLike, ...kill, [LESSON_SCRIPT_MODE_ENV]: "llm_preferred" };
      assert.throws(
        () => assertLessonScriptModeBoot({ ...env }, () => {}),
        (err: unknown) =>
          err instanceof LessonScriptModeBootError && /not a deployable learner mode/.test((err as Error).message),
        JSON.stringify(env),
      );
      // The one boot entry point refuses it too, before any scorecard is read.
      assert.throws(() => verifyLessonScorecardBoot({ ...env }, () => "{}", () => {}), LessonScriptModeBootError);
    }
  }
  // Local development and tests may still select it.
  assert.equal(assertLessonScriptModeBoot({ [LESSON_SCRIPT_MODE_ENV]: "llm_preferred" }, () => {}), "llm_preferred");
  assert.equal(
    assertLessonScriptModeBoot({ NODE_ENV: "test", [LESSON_SCRIPT_MODE_ENV]: "llm_preferred" }, () => {}),
    "llm_preferred",
  );
});

test("the certification gate is unchanged: llm_required refuses to boot uncertified, a pause generates nothing, and releasing the pause meets the gate again", () => {
  // Not paused, no scorecard: refuses (unchanged).
  assert.throws(
    () => verifyLessonScorecardBoot({ NODE_ENV: "production", [LESSON_SCRIPT_MODE_ENV]: "llm_required" }, undefined, () => {}),
    LessonCertificationBootError,
  );
  // Paused: boots, generation gate closed, serving state paused (not authored).
  const logs: string[] = [];
  const pausedEnv = {
    NODE_ENV: "production",
    [LESSON_SCRIPT_MODE_ENV]: "llm_required",
    [GENERATED_LESSONS_KILL_ENV]: "true",
  };
  const paused = verifyLessonScorecardBoot({ ...pausedEnv }, undefined, (m) => logs.push(m));
  assert.deepEqual(paused, { mode: "authored_only", certification: "not-required", errors: [] });
  assert.equal(lessonServingDecision(pausedEnv).state, "paused");
  assert.equal(logs.length, 1);
  assert.match(logs[0]!, /PAUSED/);
  assert.match(logs[0]!, /no authored substitute/);
  // Releasing the switch is an env change + restart: the same boot refuses
  // again without a sealed scorecard. A pause is never a way around the gate.
  const { [GENERATED_LESSONS_KILL_ENV]: _released, ...releasedEnv } = pausedEnv;
  assert.throws(() => verifyLessonScorecardBoot({ ...releasedEnv }, undefined, () => {}), LessonCertificationBootError);
});

// ---------------------------------------------------------------------------
// 3. Receipt (pure unit)
// ---------------------------------------------------------------------------

const PRIVATE_KEYS = new Set([
  "response", "responses", "answer", "answers", "transcript", "text", "content", "work", "audio", "image",
  "name", "email", "learnerid", "userid", "tenantid", "parentid", "prompt", "title", "steps", "lesson",
]);
function assertNoPrivateKeys(value: unknown, path = "receipt"): void {
  if (Array.isArray(value)) return value.forEach((v, i) => assertNoPrivateKeys(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      assert.equal(PRIVATE_KEYS.has(key.toLowerCase()), false, `${path}.${key} would carry learner content or identity`);
      assertNoPrivateKeys(v, `${path}.${key}`);
    }
  }
}

test("the serving-decision receipt records scope, precedence, source, versions and the refusal reason, without learner content", () => {
  const tenantId = "11111111-2222-4333-8444-555555555555";
  const env = {
    ENV: "staging",
    [LESSON_SCRIPT_MODE_ENV]: "llm_required",
    [GENERATED_LESSONS_KILL_ENV]: "true",
    [LESSON_CANDIDATE_ID_ENV]: "glp-candidate-1",
  };
  const refused = buildLessonServingDecisionReceipt({
    decision: lessonServingDecision(env),
    tenantId,
    start: { mode: "lesson", tutorSlug: "nova" },
    refusal: { code: LESSON_GENERATION_PAUSED_CODE, reason: "generation_paused" },
    env,
  });
  assert.equal(refused.schema, LESSON_SERVING_DECISION_SCHEMA);
  assert.equal(refused.outcome, "refused");
  assert.equal(refused.source, null);
  assert.deepEqual(refused.refusal, { code: "lesson_generation_paused", reason: "generation_paused" });
  assert.equal(refused.serving.state, "paused");
  assert.equal(refused.serving.decidedBy, "kill_switch");
  assert.deepEqual(refused.serving.precedence, LESSON_SERVING_PRECEDENCE);
  assert.deepEqual(refused.scope, {
    selection: "environment",
    environment: "staging",
    candidateId: "glp-candidate-1",
    // C12: this env names no build commit, so none is recorded.
    buildCommit: null,
    tenantRef: createHash("sha256").update(tenantId).digest("hex"),
    start: { mode: "lesson", tutorSlug: "nova" },
  });
  assert.equal(tenantRefOf(tenantId), refused.scope.tenantRef);
  assert.equal(refused.versions.buildPromptVersion, LESSON_PROMPT_VERSION);
  assert.equal(refused.versions.buildModelPolicyVersion, MODEL_POLICY_VERSION);
  assert.equal(refused.versions.lessonSchemaVersion, LESSON_SCHEMA_VERSION);
  assert.match(refused.versions.scorerVersion, /^domain-scorer@/);
  assert.equal(JSON.stringify(refused).includes(tenantId), false, "the raw tenant id never enters a receipt");
  assertNoPrivateKeys(refused);
  // CR-E: every receipt says what kind of start it is. A refused lesson served no authored lesson.
  assert.deepEqual(refused.stage, { kind: "lesson", lessonServingMode: "governs", authoredLesson: false, note: null });

  const servedEnv = { [LESSON_SCRIPT_MODE_ENV]: "llm_required", [LESSON_CANDIDATE_ID_ENV]: "not a token!" };
  const served = buildLessonServingDecisionReceipt({
    decision: lessonServingDecision(servedEnv),
    tenantId,
    start: { mode: "lesson", tutorSlug: "nova" },
    served: {
      contentSource: "generated",
      fallbackReason: null,
      promptVersion: LESSON_PROMPT_VERSION,
      modelPolicyVersion: MODEL_POLICY_VERSION,
      generatedScriptId: "script-1",
      template: { id: "gen:nova:skill", version: 1 },
    },
    env: servedEnv,
  });
  assert.equal(served.outcome, "served");
  assert.equal(served.source, "generated");
  assert.equal(served.refusal, null);
  assert.equal(served.scope.candidateId, null, "a malformed candidate label is dropped, not recorded");
  assert.equal(served.scope.buildCommit, null);

  // C12: the build commit is the image's GIT_SHA (the value /health reports), kept only when it is a full sha.
  const receiptFor = (extra: Record<string, string>) =>
    buildLessonServingDecisionReceipt({ decision: lessonServingDecision(servedEnv), tenantId, start: { mode: "lesson", tutorSlug: "nova" }, env: { ...servedEnv, ...extra } });
  assert.equal(receiptFor({ GIT_SHA: "A1".repeat(20) }).scope.buildCommit, "a1".repeat(20));
  assert.equal(receiptFor({ AGENT_BUILD_SHA: "b2".repeat(20) }).scope.buildCommit, "b2".repeat(20));
  assert.equal(receiptFor({ GIT_SHA: "c3".repeat(20), AGENT_BUILD_SHA: "b2".repeat(20) }).scope.buildCommit, "c3".repeat(20));
  assert.equal(receiptFor({ GIT_SHA: "abc1234" }).scope.buildCommit, null, "a short or malformed sha is not recorded as a build");
  assert.deepEqual(served.versions.template, { id: "gen:nova:skill", version: 1 });
  assertNoPrivateKeys(served);
  assert.deepEqual(served.stage, { kind: "lesson", lessonServingMode: "governs", authoredLesson: false, note: null });

  // CR-E: the homework stage is named as such. Its persisted source is `authored`; the receipt says it is not an
  // authored LESSON and that the lesson serving mode does not apply to it, in every configured mode.
  for (const mode of ["llm_required", "authored_only"]) {
    const homeworkEnv = { [LESSON_SCRIPT_MODE_ENV]: mode };
    const homework = buildLessonServingDecisionReceipt({
      decision: lessonServingDecision(homeworkEnv),
      tenantId,
      start: { mode: "homework", tutorSlug: "nova" },
      served: { contentSource: "authored", fallbackReason: null, promptVersion: null, modelPolicyVersion: null, generatedScriptId: null, template: { id: "homework-typed", version: 2 } },
      env: homeworkEnv,
    });
    assert.equal(homework.source, "authored");
    assert.deepEqual(homework.stage, { kind: HOMEWORK_STAGE_KIND, lessonServingMode: "not_applicable", authoredLesson: false, note: HOMEWORK_STAGE_NOTE });
    assert.equal(homework.stage.kind, "homework_socratic_stage");
    assertNoPrivateKeys(homework);
  }
  // An authored LESSON is marked as one (authored_only, pending certification; or the development fallback).
  const authoredEnv = { [LESSON_SCRIPT_MODE_ENV]: "authored_only" };
  for (const contentSource of ["authored", "authored_variant", "authored_fallback"]) {
    const authored = buildLessonServingDecisionReceipt({
      decision: lessonServingDecision(authoredEnv),
      tenantId,
      start: { mode: "lesson", tutorSlug: "nova" },
      served: { contentSource, fallbackReason: null, promptVersion: null, modelPolicyVersion: null, generatedScriptId: null, template: { id: "nova-1", version: 1 } },
      env: authoredEnv,
    });
    assert.deepEqual(authored.stage, { kind: "lesson", lessonServingMode: "governs", authoredLesson: true, note: null }, contentSource);
  }
});

// ---------------------------------------------------------------------------
// DB-backed serving behaviour — STUB GENERATION (local HTTP server, no model)
// ---------------------------------------------------------------------------

/**
 * What the stub "model" returns: a stub generation of the request's own
 * activity plan (C9: a generated lesson must realize the plan it was asked
 * for). Invented fixture content, not model output.
 */
const STUB_GENERATED_TITLE = "Stub Generated Lesson";

/** A grade no other generation suite uses, so parallel files never share a cache cell. */
const SUITE_GRADE = "10";

let app: any;
let db: any;
let closeDb: any;
let dbmod: any;
let stubModel: Server | null = null;
let stubBehavior: "ok" | "fail" = "ok";
let stubCalls = 0;

const SAVED_ENV: Record<string, string | undefined> = {};
const TOUCHED_ENV = [LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_KILL_ENV, GENERATED_LESSONS_FLAG_ENV, LESSON_CANDIDATE_ID_ENV];

function configure(env: { mode: string; kill?: boolean; flag?: string }) {
  process.env[LESSON_SCRIPT_MODE_ENV] = env.mode;
  if (env.kill) process.env[GENERATED_LESSONS_KILL_ENV] = "true";
  else delete process.env[GENERATED_LESSONS_KILL_ENV];
  if (env.flag === undefined) delete process.env[GENERATED_LESSONS_FLAG_ENV];
  else process.env[GENERATED_LESSONS_FLAG_ENV] = env.flag;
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
  const [t] = await db.insert(dbmod.tenants).values({ name: `c10-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db
    .insert(dbmod.users)
    .values({ tenantId: t.id, name: "C10 Parent", email: `c10-p-${stamp}@test.local`, role: "PARENT" })
    .returning();
  const [child] = await db
    .insert(dbmod.users)
    .values({ tenantId: t.id, name: "C10 Learner", email: `c10-l-${stamp}@test.local`, role: "LEARNER" })
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C10 Learner", gradeLevel })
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

async function sessionsOf(learnerId: string) {
  const { eq } = await import("drizzle-orm");
  return db.select().from(dbmod.lessonSessions).where(eq(dbmod.lessonSessions.learnerId, learnerId));
}

async function sourceEventsOf(learnerId: string) {
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(dbmod.adaptiveEventOutbox)
    .where(and(eq(dbmod.adaptiveEventOutbox.learnerId, learnerId), eq(dbmod.adaptiveEventOutbox.eventType, "lesson.source_served")));
}

before(async () => {
  if (SKIP) return;
  for (const key of TOUCHED_ENV) SAVED_ENV[key] = process.env[key];
  process.env.NODE_ENV = "test";
  // The stub "model": AI_SVC_URL is read at module load, so it is up first.
  stubModel = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      stubCalls += 1;
      if (stubBehavior === "fail") {
        res.statusCode = 503;
        res.end("stub ai-svc unavailable");
        return;
      }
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
  for (const key of TOUCHED_ENV) {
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

test("[stub generation] kill switch over llm_required → typed 503 paused: no session, no source event, no model call, no authored lesson", { skip: SKIP }, async () => {
  stubBehavior = "ok";
  for (const pause of [{ kill: true }, { flag: "false" }]) {
    configure({ mode: "llm_required", ...pause });
    const callsBefore = stubCalls;
    const learner = await seedLearner();
    const { status, body } = await prepare(learner);
    assert.equal(status, 503, JSON.stringify(body));
    assert.equal(body.error, "lesson_generation_paused");
    assert.equal(body.code, "lesson_generation_paused");
    assert.equal(body.state, "paused");
    assert.equal(body.reason, "generation_paused");
    assert.equal(body.retryable, true);
    assert.notEqual(body.code, "lesson_generation_unavailable", "the pause has its own code, distinct from preparing");
    assert.ok(!body.lesson, "no authored lesson may be served in place of a generated one");
    assert.ok(!body.sessionId);
    assert.ok(!body.resume, "nothing saved, so nothing to point at");
    assert.ok(body.languageState, "the refusal still carries the honest language state");

    assert.equal(stubCalls, callsBefore, "a paused prepare makes no model call");
    assert.equal((await sessionsOf(learner.learnerId)).length, 0, "a paused prepare creates no session (nothing charged or scored)");
    assert.equal((await sourceEventsOf(learner.learnerId)).length, 0);

    // The hub projection says the same thing instead of offering the lesson.
    const tutors = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-shell/tutors?learnerId=${learner.learnerId}`,
      headers: { authorization: `Bearer ${learner.token}` },
    });
    assert.equal(tutors.statusCode, 200);
    assert.deepEqual(tutors.json().lessonServing, { state: "paused", code: "lesson_generation_paused", retryable: true });
  }
});

test("[stub generation] llm_required generation failure → typed 503 preparing (a different code from the pause), no authored lesson", { skip: SKIP }, async () => {
  configure({ mode: "llm_required" });
  stubBehavior = "fail";
  await clearSuiteCells();
  const learner = await seedLearner();
  const { status, body } = await prepare(learner);
  assert.equal(status, 503, JSON.stringify(body));
  assert.equal(body.code, "lesson_generation_unavailable");
  assert.equal(body.state, "preparing");
  assert.equal(body.reason, "ai_unreachable");
  assert.equal(body.retryable, true);
  assert.ok(!body.lesson, "no authored lesson may leak through a required-mode failure");
  assert.equal((await sessionsOf(learner.learnerId)).length, 0);
  assert.equal((await sourceEventsOf(learner.learnerId)).length, 0);

  // Not paused: the hub carries no pause notice.
  const tutors = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/tutors?learnerId=${learner.learnerId}`,
    headers: { authorization: `Bearer ${learner.token}` },
  });
  assert.equal(tutors.json().lessonServing, undefined);
});

test("explicit authored_only is unchanged, kill switch engaged or not, and its receipt says pending certification", { skip: SKIP }, async () => {
  stubBehavior = "ok";
  // Grade 3: nova has an authored lesson there (the default family of the
  // provenance suite). `flag: "false"` is production's configuration today.
  for (const flags of [{}, { flag: "false" }, { kill: true }]) {
    configure({ mode: "authored_only", ...flags });
    const callsBefore = stubCalls;
    const learner = await seedLearner("3");
    const { status, body } = await prepare(learner);
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.status, "ready");
    assert.ok(body.lesson?.steps?.length > 0);
    assert.equal(stubCalls, callsBefore, "authored_only never calls the model");

    const [row] = await sessionsOf(learner.learnerId);
    assert.equal(row.contentSource, "authored");
    assert.equal(row.generationMode, "authored_only");
    assert.equal(row.generatedScriptId, null);
    const receipt = row.qualityGateResult.lessonServingDecision;
    assert.equal(receipt.schema, LESSON_SERVING_DECISION_SCHEMA);
    assert.equal(receipt.outcome, "served");
    assert.equal(receipt.source, "authored");
    assert.equal(receipt.serving.state, "authored_only");
    assert.equal(receipt.serving.pendingCertification, true);
    assert.equal(receipt.serving.targetMode, "llm_required");
    assert.equal(receipt.serving.killSwitch, flags.kill ? GENERATED_LESSONS_KILL_ENV : flags.flag ? GENERATED_LESSONS_FLAG_ENV : null);
    assert.equal(receipt.scope.tenantRef, tenantRefOf(learner.tenantId));
    assertNoPrivateKeys(receipt);
  }
});

test("[stub generation] an in-flight generated session stays pinned across a pause; startFresh under the pause does not abandon it; releasing the pause and returning the pin both restore serving", { skip: SKIP }, async () => {
  configure({ mode: "llm_required" });
  process.env[LESSON_CANDIDATE_ID_ENV] = "c10-test-candidate";
  stubBehavior = "ok";
  await clearSuiteCells();

  // --- Served generated, before the pause -------------------------------
  const learner = await seedLearner();
  const first = await prepare(learner);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.status, "ready");
  assert.equal(first.body.lesson.title, "Stub Generated Lesson");
  const sessionId = first.body.sessionId;
  const [servedRow] = await sessionsOf(learner.learnerId);
  assert.equal(servedRow.contentSource, "generated");
  assert.equal(servedRow.generationMode, "llm_required");
  assert.equal(servedRow.promptVersion, LESSON_PROMPT_VERSION);
  const servedReceipt = servedRow.qualityGateResult.lessonServingDecision;
  assert.equal(servedReceipt.outcome, "served");
  assert.equal(servedReceipt.source, "generated");
  assert.equal(servedReceipt.serving.state, "llm_required");
  assert.equal(servedReceipt.serving.decidedBy, "configured_mode");
  assert.equal(servedReceipt.scope.candidateId, "c10-test-candidate");
  assert.equal(servedReceipt.scope.selection, "environment");
  assert.equal(servedReceipt.versions.servedPromptVersion, LESSON_PROMPT_VERSION);
  assert.equal(servedReceipt.versions.servedModelPolicyVersion, MODEL_POLICY_VERSION);
  assert.equal(servedReceipt.versions.generatedScriptId, servedRow.generatedScriptId);
  assert.ok(servedReceipt.versions.template?.id, "the served template id and version are recorded");
  assertNoPrivateKeys(servedReceipt);

  const ack = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${learner.token}` },
    payload: { stepId: "s1", response: { acknowledged: true }, clientEventId: `c10-ack-${randomUUID().slice(0, 8)}` },
  });
  assert.equal(ack.statusCode, 200);

  // --- Pause ------------------------------------------------------------
  configure({ mode: "llm_required", kill: true });
  const callsAtPause = stubCalls;

  // A fresh start is refused, and startFresh must NOT abandon saved work.
  const fresh = await prepare(learner, { startFresh: true });
  assert.equal(fresh.status, 503, JSON.stringify(fresh.body));
  assert.equal(fresh.body.code, "lesson_generation_paused");
  assert.equal(fresh.body.resume?.sessionId, sessionId, "the paused refusal points at the saved session");
  assert.equal(fresh.body.resume?.stepIndex, 1);
  const [afterFresh] = await sessionsOf(learner.learnerId);
  assert.notEqual(afterFresh.status, "ABANDONED", "a paused startFresh keeps the saved session");

  // Without startFresh the saved session is offered, exactly as when serving.
  const offer = await prepare(learner);
  assert.equal(offer.status, 200);
  assert.equal(offer.body.status, "resume");
  assert.equal(offer.body.resume.sessionId, sessionId);

  // Resume returns the SAME generated script at the same position.
  const resumed = await prepare(learner, { resumeSessionId: sessionId });
  assert.equal(resumed.status, 200, JSON.stringify(resumed.body));
  assert.equal(resumed.body.status, "ready");
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.lesson.title, "Stub Generated Lesson");
  assert.equal(resumed.body.stepIndex, 1);

  // It is still graded against the script it was served (the keyed choice at its served position).
  const [servedSession] = await sessionsOf(learner.learnerId);
  const s2Key = (servedSession.sessionData as any).lessonShell.lesson.steps.find((s: any) => s.id === "s2").choices.findIndex((c: any) => c.correct);
  const answer = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${learner.token}` },
    payload: { stepId: "s2", response: { choiceIndex: s2Key }, clientEventId: `c10-ans-${randomUUID().slice(0, 8)}` },
  });
  assert.equal(answer.statusCode, 200);
  assert.equal(answer.json().result, "correct");

  // The pin: provenance, versions and the receipt are what was served.
  const rowsAfterPause = await sessionsOf(learner.learnerId);
  assert.equal(rowsAfterPause.length, 1, "the pause created no second session");
  const pinned = rowsAfterPause[0];
  assert.equal(pinned.contentSource, "generated");
  assert.equal(pinned.generationMode, "llm_required");
  assert.equal(pinned.contentHash, servedRow.contentHash);
  assert.equal(pinned.promptVersion, servedRow.promptVersion);
  assert.equal(pinned.modelPolicyVersion, servedRow.modelPolicyVersion);
  assert.equal(pinned.generatedScriptId, servedRow.generatedScriptId);
  assert.deepEqual(pinned.qualityGateResult.lessonServingDecision, servedReceipt);
  assert.equal(stubCalls, callsAtPause, "nothing during the pause called the model");

  // --- Restore 1: release the switch → generated again -------------------
  configure({ mode: "llm_required" });
  const afterRelease = await seedLearner();
  const released = await prepare(afterRelease);
  assert.equal(released.status, 200, JSON.stringify(released.body));
  const [releasedRow] = await sessionsOf(afterRelease.learnerId);
  assert.equal(releasedRow.contentSource, "generated");
  assert.equal(releasedRow.qualityGateResult.lessonServingDecision.serving.state, "llm_required");

  // --- Restore 2: return the pin to the previous state (authored_only) ---
  configure({ mode: "authored_only", flag: "false" });
  const afterReturn = await seedLearner("3");
  const returned = await prepare(afterReturn);
  assert.equal(returned.status, 200, JSON.stringify(returned.body));
  assert.equal(returned.body.status, "ready");
  const [returnedRow] = await sessionsOf(afterReturn.learnerId);
  assert.equal(returnedRow.contentSource, "authored");
  assert.equal(returnedRow.qualityGateResult.lessonServingDecision.serving.pendingCertification, true);
  // ...and the session served generated before the return is still its own version.
  const [stillPinned] = await sessionsOf(learner.learnerId);
  assert.equal(stillPinned.contentHash, servedRow.contentHash);
  delete process.env[LESSON_CANDIDATE_ID_ENV];
});

test("[stub generation] llm_preferred (development/test only) labels its authored fallback with the typed reason on the receipt", { skip: SKIP }, async () => {
  configure({ mode: "llm_preferred" });
  stubBehavior = "fail";
  await clearSuiteCells();
  const learner = await seedLearner();
  const { status, body } = await prepare(learner);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.status, "ready");
  const [row] = await sessionsOf(learner.learnerId);
  assert.equal(row.contentSource, "authored_fallback", "never labelled generated when it was not");
  assert.equal(row.generationMode, "llm_preferred");
  assert.equal(row.fallbackReason, "ai_unreachable");
  const receipt = row.qualityGateResult.lessonServingDecision;
  assert.equal(receipt.serving.state, "llm_preferred");
  assert.equal(receipt.source, "authored_fallback");
  assert.equal(receipt.fallbackReason, "ai_unreachable");
  assertNoPrivateKeys(receipt);
  stubBehavior = "ok";
});
