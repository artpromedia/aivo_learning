/**
 * Generated Lessons Resilience & Kill-Switch Contract:
 *   1. `AIVO_KILL_GENERATED_LESSONS` (`isKilled("generatedLessons")`) closes
 *      the generation gate (`lessonScriptMode()` = `authored_only`: nothing
 *      may be generated) immediately even when `AIVO_LESSON_SCRIPT_MODE` is
 *      set to `llm_preferred` or `llm_required`. What the learner gets then
 *      is the `paused` serving state, never an authored lesson (item 4).
 *   2. `AbortSignal.timeout(...)` in `content-generator.ts` aborts hung model
 *      calls cleanly and falls back to certified authored content under
 *      `llm_preferred` (`authored_fallback` + `ai_unreachable`).
 *   3. Answer keys (`choices[].correct`, `answerKey`) are withheld from the
 *      client wire payload before learner submission on `prepare`, `GET`, and
 *      `resume`, while server-side `/answer` grades accurately.
 *   4. Flipping `AIVO_KILL_GENERATED_LESSONS=true` mid-session PAUSES new
 *      prepares in a deployment configured for an llm mode (typed 503
 *      `lesson_generation_paused`, no model call, no session, no authored
 *      substitute — C10) while preserving versioned resume & answer grading
 *      of an already-started generated session.
 *
 * The model here is a local stub HTTP server, not a live model.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import {
  GENERATED_LESSONS_FLAG_ENV,
  GENERATED_LESSONS_KILL_ENV,
  LESSON_SCRIPT_MODE_ENV,
  assertLessonScriptModeBoot,
  generatedLessonsKillSwitchEngaged,
  lessonScriptMode,
} from "../src/services/lesson-script-mode.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";

const SKIP = dbSuiteSkip();

// ---------------------------------------------------------------------------
// 1. Unit tests — AIVO_KILL_GENERATED_LESSONS & AbortSignal.timeout
// ---------------------------------------------------------------------------

test("AIVO_KILL_GENERATED_LESSONS closes the generation gate regardless of AIVO_LESSON_SCRIPT_MODE or AIVO_FEATURE_GENERATED_LESSONS", () => {
  assert.equal(GENERATED_LESSONS_KILL_ENV, "AIVO_KILL_GENERATED_LESSONS");
  assert.equal(
    generatedLessonsKillSwitchEngaged({
      [LESSON_SCRIPT_MODE_ENV]: "llm_required",
      [GENERATED_LESSONS_FLAG_ENV]: "true",
      [GENERATED_LESSONS_KILL_ENV]: "true",
    }),
    true,
  );
  assert.equal(
    lessonScriptMode({
      [LESSON_SCRIPT_MODE_ENV]: "llm_required",
      [GENERATED_LESSONS_FLAG_ENV]: "true",
      [GENERATED_LESSONS_KILL_ENV]: "true",
    }),
    "authored_only",
  );
  assert.equal(
    lessonScriptMode({
      [LESSON_SCRIPT_MODE_ENV]: "llm_preferred",
      [GENERATED_LESSONS_KILL_ENV]: "1",
    }),
    "authored_only",
  );
  const logs: string[] = [];
  assert.equal(
    assertLessonScriptModeBoot(
      {
        [LESSON_SCRIPT_MODE_ENV]: "llm_preferred",
        [GENERATED_LESSONS_KILL_ENV]: "true",
      },
      (msg) => logs.push(msg),
    ),
    "authored_only",
  );
  assert.equal(logs.length, 1);
});

// ---------------------------------------------------------------------------
// 2. DB-backed E2E tests — timeout fallback, answer-key withholding, mid-session kill
// ---------------------------------------------------------------------------

// C9: the ai-svc double returns a STUB GENERATION (canned, concept-neutral
// content, no model) of the activity plan each request carries. Its steps
// are the plan's slots: s1 is the welcome and s2 the keyed warm-up question,
// whose first written choice is the keyed one.
const GENERATED_LESSON_TITLE = "Resilient Fractions";

let app: any;
let db: any;
let closeDb: any;
let dbmod: any;
let aiServer: Server | null = null;
let aiBehavior: "ok" | "hang" = "ok";
let aiCalls = 0;
/** How long each hung model call stayed open before the client closed it. */
const hungCallHeldOpenMs: number[] = [];

// Dedicated grade cell ("8") so parallel suites never collide on generated_lesson_scripts cache.
const SUITE_GRADE = "8";

async function clearSuiteGeneratedCells() {
  const { and, eq } = await import("drizzle-orm");
  await db
    .delete(dbmod.generatedLessonScripts)
    .where(
      and(
        eq(dbmod.generatedLessonScripts.tutorSlug, "nova"),
        eq(dbmod.generatedLessonScripts.gradeTarget, SUITE_GRADE),
      ),
    );
}

interface SeededLearner {
  tenantId: string;
  learnerId: string;
  learnerToken: string;
}

async function seedLearner(gradeLevel = SUITE_GRADE): Promise<SeededLearner> {
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const [t] = await db
    .insert(dbmod.tenants)
    .values({ name: `gen-res-${stamp}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await db
    .insert(dbmod.users)
    .values({
      tenantId: t.id,
      name: "GenRes Parent",
      email: `genres-p-${stamp}@test.local`,
      role: "PARENT",
    })
    .returning();
  const [child] = await db
    .insert(dbmod.users)
    .values({
      tenantId: t.id,
      name: "GenRes Learner",
      email: `genres-l-${stamp}@test.local`,
      role: "LEARNER",
    })
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({
      tenantId: t.id,
      userId: child.id,
      parentId: parent.id,
      name: "GenRes Learner",
      gradeLevel,
    })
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
  const learnerToken = await signJWT({
    sub: child.id,
    learnerId: learner.id,
    tenantId: t.id,
    role: "LEARNER",
  });
  return { tenantId: t.id, learnerId: learner.id, learnerToken };
}

function assertNoAnswerKeysOnWire(lessonPayload: { steps?: Array<Record<string, unknown>> }, label: string): void {
  const steps = Array.isArray(lessonPayload?.steps) ? lessonPayload.steps : [];
  assert.ok(steps.length > 0, `expected non-empty steps (${label})`);
  for (const step of steps) {
    assert.equal("answerKey" in step, false, `step ${step.id} leaked answerKey (${label})`);
    assert.equal("correctAnswer" in step, false, `step ${step.id} leaked correctAnswer (${label})`);
    assert.equal("gradingKey" in step, false, `step ${step.id} leaked gradingKey (${label})`);
    if (Array.isArray(step.choices)) {
      for (const choice of step.choices as Array<Record<string, unknown>>) {
        assert.equal("correct" in choice, false, `step ${step.id} choice leaked correct flag (${label})`);
      }
    }
  }
}

before(async () => {
  if (SKIP) return;
  process.env.NODE_ENV = "test";
  aiServer = createServer((req, res) => {
    if (aiBehavior === "hang") {
      // Deliberately never write headers/end until the client aborts via
      // AbortSignal.timeout. The RESPONSE's close is the signal: since Node
      // 16 a request's own "close" fires as soon as its body has been read,
      // so listening on `req` destroyed the socket at once and the client
      // saw a socket error after a few milliseconds, never a timeout. The
      // listener is attached on arrival, not after the body is read, so an
      // abort that lands while the body is still being read is observed too.
      const arrivedAt = Date.now();
      res.on("close", () => {
        hungCallHeldOpenMs.push(Date.now() - arrivedAt);
      });
    }
    let raw = "";
    req.on("data", (chunk) => {
      raw += String(chunk);
    });
    req.on("end", () => {
      aiCalls += 1;
      if (aiBehavior === "hang") return;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          content: JSON.stringify({ ...stubLessonForWireBody(JSON.parse(raw || "{}"), { pack: GENERAL_PACK }), title: GENERATED_LESSON_TITLE }),
          model: "eval-fake-model",
          prompt_tokens: 16,
          completion_tokens: 220,
          quality_score: 0.94,
          quality_gate_passed: true,
          quality_gate_log: { safety: { pass: true }, readability: { fk_grade: 3.1 } },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => aiServer!.listen(0, "127.0.0.1", () => resolve()));
  const addr = aiServer.address() as { port: number };
  process.env.AI_SVC_URL = `http://127.0.0.1:${addr.port}`;

  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = (await import("@aivo/db")) as any;
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  await clearSuiteGeneratedCells();

  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  delete process.env[LESSON_SCRIPT_MODE_ENV];
  delete process.env[GENERATED_LESSONS_KILL_ENV];
  delete process.env.AI_SVC_GENERATE_TIMEOUT_MS;
  if (app) await app.close();
  if (db) {
    try {
      await clearSuiteGeneratedCells();
      if (closeDb) await closeDb(db);
    } catch {
      /* ignore */
    }
  }
  await new Promise<void>((resolve) => (aiServer ? aiServer.close(() => resolve()) : resolve()));
});

test("hung model call aborts via AbortSignal.timeout and falls back cleanly to certified authored content", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_preferred";
  delete process.env[GENERATED_LESSONS_KILL_ENV];
  process.env.AI_SVC_GENERATE_TIMEOUT_MS = "80";
  aiBehavior = "hang";
  await clearSuiteGeneratedCells();

  const learner = await seedLearner();
  const heldBefore = hungCallHeldOpenMs.length;
  // How each model call to the stub ended, seen by the client. A call the
  // stub dropped at once rejects with a socket error ("TypeError: fetch
  // failed"); only the client's timeout rejects with signal.reason, a
  // DOMException named "TimeoutError".
  const modelCallRejections: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(process.env.AI_SVC_URL!)) return realFetch(input, init);
    try {
      return await realFetch(input, init);
    } catch (err) {
      modelCallRejections.push((err as Error)?.name ?? String(err));
      throw err;
    }
  }) as typeof fetch;
  const startedAt = Date.now();
  let res: Awaited<ReturnType<typeof app.inject>>;
  try {
    res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${learner.learnerToken}` },
      payload: { learnerId: learner.learnerId, tutorSlug: "nova" },
    });
  } finally {
    globalThis.fetch = realFetch;
  }
  const elapsedMs = Date.now() - startedAt;

  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.status, "ready");

  // The abort itself: the stub never answers, so the only thing that can
  // close the call is the client's 80 ms timeout. This is asserted by how the
  // call ended, not by a wall-clock floor. A floor (it was `>= 50 ms` from the
  // stub's view) fails on a loaded runner even when the timeout works: the
  // stub shares the event loop with prepare, and a Node timer counts from the
  // loop's cached clock, which runs behind during synchronous work. CI saw the
  // stub hold a correctly timed-out call for 6 ms. The upper bound is about
  // half the 15 s default (DEFAULT_AI_GENERATE_TIMEOUT_MS): the call stays
  // open 330-450 ms on an idle 4-CPU host and several times that on a loaded
  // CI runner.
  for (let i = 0; i < 50 && hungCallHeldOpenMs.length === heldBefore; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const held = hungCallHeldOpenMs.slice(heldBefore);
  assert.ok(held.length >= 1, "the hung model call was closed by the client");
  for (const ms of held) {
    assert.ok(ms < 8_000, `expected the 80 ms timeout to close the hung call, it stayed open ${ms}ms`);
  }
  assert.ok(modelCallRejections.length >= 1, "the hung model call rejected on the client");
  assert.deepEqual(
    modelCallRejections.filter((name) => name !== "TimeoutError"),
    [],
    `every hung model call must end by AbortSignal.timeout, saw: ${modelCallRejections.join(", ")}`,
  );
  // The whole prepare did not wait out the default timeout. This bound used to
  // be 5 s, which also timed the lesson composition that follows the abort and
  // failed on a loaded CI runner (5099 ms, 6007 ms) although the abort was
  // prompt; the abort is now asserted directly above.
  assert.ok(elapsedMs < 15_000, `prepare waited out the default model timeout: ${elapsedMs}ms`);
  assertNoAnswerKeysOnWire(body.lesson, "authored fallback prepare");

  const { eq } = await import("drizzle-orm");
  const [sessionRow] = await db
    .select()
    .from(dbmod.lessonSessions)
    .where(eq(dbmod.lessonSessions.id, body.sessionId));
  assert.equal(sessionRow.contentSource, "authored_fallback");
  assert.equal(sessionRow.fallbackReason, "ai_unreachable");
  assert.equal(sessionRow.generatedScriptId, null);
});

test("answer keys are withheld before submission AND mid-session AIVO_KILL_GENERATED_LESSONS preserves versioned resume while pausing new sessions (no authored substitute)", { skip: SKIP }, async () => {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_preferred";
  delete process.env[GENERATED_LESSONS_KILL_ENV];
  delete process.env.AI_SVC_GENERATE_TIMEOUT_MS;
  aiBehavior = "ok";
  await clearSuiteGeneratedCells();

  const learner1 = await seedLearner();
  const prepRes = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
    payload: { learnerId: learner1.learnerId, tutorSlug: "nova" },
  });
  assert.equal(prepRes.statusCode, 200);
  const prepBody = prepRes.json();
  assert.equal(prepBody.status, "ready");
  assert.equal(prepBody.lesson.title, "Resilient Fractions");

  // 1. Answer keys MUST be withheld on prepare AND on GET /lesson-shell/:sessionId
  assertNoAnswerKeysOnWire(prepBody.lesson, "generated prepare");
  // The first keyed choice step of the plan (the warm-up, or the guided
  // step when the plan opens with an unscored prediction).
  const keyedIndex = prepBody.lesson.steps.findIndex((s: any) => s.kind === "mcq" || s.kind === "guided");
  const mcqStep = prepBody.lesson.steps[keyedIndex];
  assert.ok(mcqStep, "expected a generated keyed choice step");
  assert.ok(mcqStep.choices.length >= 2);
  assert.equal("correct" in mcqStep.choices[0], false);
  assert.equal("correct" in mcqStep.choices[1], false);
  // C9: the served step carries its work contract and its studio task, and
  // neither carries anything the server holds back.
  assert.ok(["choose-answer", "work-it-together"].includes(mcqStep.activity.template.id));
  assert.equal("rubric" in mcqStep.activity, false);
  assert.equal("content" in mcqStep.activity, false);
  assert.equal(mcqStep.studioTask.contract, "aivo.studio-task.v1");
  assert.equal(mcqStep.studioTask.hints, undefined, "hints of a scored task stay on the charged ladder");
  assert.doesNotMatch(JSON.stringify(prepBody.lesson), /"rubric"|"lookFor"|"masteryDelta"|"feedbackRight"/);
  // C9: a model wrote this lesson for this request.
  assert.equal(prepBody.serveState, "fresh");

  const getBeforeRes = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/${prepBody.sessionId}`,
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
  });
  assert.equal(getBeforeRes.statusCode, 200);
  const getBeforeBody = getBeforeRes.json();
  assertNoAnswerKeysOnWire(getBeforeBody.lesson, "GET before submission");
  const initialPlanVersion = getBeforeBody.planVersion;
  assert.equal(typeof initialPlanVersion, "number", "expected numeric persisted planVersion");

  // Advance step 0 (welcome) so the session is actively mid-lesson at stepIndex 1
  const ackRes = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${prepBody.sessionId}/answer`,
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
    payload: {
      stepId: "s1",
      response: { acknowledged: true },
      clientEventId: `evt-welcome-${randomUUID().slice(0, 8)}`,
    },
  });
  assert.equal(ackRes.statusCode, 200);

  // 2. Flip AIVO_KILL_GENERATED_LESSONS=true mid-session!
  process.env[GENERATED_LESSONS_KILL_ENV] = "true";
  const callsAtKill = aiCalls;

  // 3. In-progress generated session MUST resume cleanly with its versioned script intact
  const resumeRes = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
    payload: {
      learnerId: learner1.learnerId,
      tutorSlug: "nova",
      resumeSessionId: prepBody.sessionId,
    },
  });
  assert.equal(resumeRes.statusCode, 200);
  const resumeBody = resumeRes.json();
  assert.equal(resumeBody.status, "ready");
  assert.equal(resumeBody.sessionId, prepBody.sessionId, "must resume existing session, not start a new one");
  assert.equal(resumeBody.resumeOutcome, undefined, "must not report resume miss");
  assert.equal(resumeBody.planVersion, initialPlanVersion, "versioned planVersion preserved on resume");
  assert.equal(resumeBody.lesson.title, "Resilient Fractions");
  assert.equal(resumeBody.stepIndex, 1);
  assertNoAnswerKeysOnWire(resumeBody.lesson, "resumed generated session after kill switch");

  const getAfterKillRes = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/${prepBody.sessionId}`,
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
  });
  assert.equal(getAfterKillRes.statusCode, 200);
  assert.equal(getAfterKillRes.json().planVersion, initialPlanVersion, "versioned planVersion preserved across kill");

  // Walk the unscored steps between the welcome and the first keyed step
  // (a prediction is answered with a choice, the teach step acknowledged).
  for (const step of prepBody.lesson.steps.slice(1, keyedIndex)) {
    const walked = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${prepBody.sessionId}/answer`,
      headers: { authorization: `Bearer ${learner1.learnerToken}` },
      payload: {
        stepId: step.id,
        response: step.kind === "teach" ? { acknowledged: true } : { choiceIndex: 0 },
        clientEventId: `evt-walk-${step.id}-${randomUUID().slice(0, 8)}`,
      },
    });
    assert.equal(walked.statusCode, 200, `walk ${step.id}`);
    assert.equal(walked.json().result, "accepted", `an unscored step is accepted, never marked: ${step.id}`);
  }

  // Submitting wrong choice (index 1) then right choice (index 0) grades accurately server-side
  const wrongAnsRes = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${prepBody.sessionId}/answer`,
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
    payload: {
      stepId: mcqStep.id,
      response: { choiceIndex: 1 },
      clientEventId: `evt-wrong-${randomUUID().slice(0, 8)}`,
    },
  });
  assert.equal(wrongAnsRes.statusCode, 200);
  assert.notEqual(wrongAnsRes.json().result, "correct");

  const rightAnsRes = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${prepBody.sessionId}/answer`,
    headers: { authorization: `Bearer ${learner1.learnerToken}` },
    payload: {
      stepId: mcqStep.id,
      response: { choiceIndex: 0 },
      clientEventId: `evt-right-${randomUUID().slice(0, 8)}`,
    },
  });
  assert.equal(rightAnsRes.statusCode, 200);
  assert.equal(rightAnsRes.json().result, "correct");

  // 4. Meanwhile, a NEW session prepared while AIVO_KILL_GENERATED_LESSONS=true
  // is PAUSED (C10). This used to assert a 200 authored lesson: the kill
  // switch over an llm mode no longer switches the learner to an authored
  // template — the deployment is configured to generate, so the honest
  // answer is the typed paused state.
  const learner2 = await seedLearner();
  const newPrepRes = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${learner2.learnerToken}` },
    payload: { learnerId: learner2.learnerId, tutorSlug: "nova" },
  });
  assert.equal(newPrepRes.statusCode, 503);
  const newPrepBody = newPrepRes.json();
  assert.equal(newPrepBody.code, "lesson_generation_paused");
  assert.equal(newPrepBody.state, "paused");
  assert.ok(!newPrepBody.lesson, "no authored lesson may be served while paused");
  assert.equal(aiCalls, callsAtKill, "kill switch must prevent any new model call");

  const { eq } = await import("drizzle-orm");
  const newRows = await db
    .select()
    .from(dbmod.lessonSessions)
    .where(eq(dbmod.lessonSessions.learnerId, learner2.learnerId));
  assert.equal(newRows.length, 0, "a paused prepare creates no session");
});
