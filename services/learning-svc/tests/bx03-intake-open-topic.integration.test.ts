/**
 * BX03 items 3, 4 and 7 — against the real routes:
 *
 *   - topic intake resolves "fractions on a number line" onto the REAL math
 *     graph (nova / ccss-math.3.NF.A.2a / grade 3 — since the 2026-11-06
 *     promotion the Wave-1 math graph holds the real number-line node, so the
 *     resolver lands the standard that IS the topic instead of the
 *     unit-fractions neighbour), and "my cat" is the typed unresolved state;
 *   - prepare accepts `objectiveGraphSkillId` as an explicit objective, and
 *     the BX03 selection order means the BOUND authored template serves
 *     under llm_preferred without consulting generation;
 *   - the open-topic path: kill-switched (403 off), capped (429), and when
 *     on it serves a GENERATED "A lesson on {topic}" through the real
 *     generator path (a local stub stands in for ai-svc over HTTP), labelled
 *     servedRole "open_topic" / lessonGoal.kind "practice", whose completion
 *     stores mastery under `open:<slug>` keys only.
 *
 * Pure resolver cases run without a database.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  openTopicSkillCode,
  openTopicSlug,
  resolveTopicToSkill,
} from "../src/services/topic-intake.js";
import { makeFakeGenerator } from "../evals/fake-generator.js";

const SKIP = dbSuiteSkip();

test("resolver: a real topic lands the real graph node near the learner's grade", () => {
  const r = resolveTopicToSkill("Math", "fractions on a number line", "3");
  assert.equal(r?.graphSkillId, "ccss-math.3.NF.A.2a");
  assert.equal(r?.gradeBand, "3");
});

test("resolver: an explicit standard-code mention is decisive", () => {
  const r = resolveTopicToSkill("Math", "practice 3.NF.A.1 please", "5");
  assert.equal(r?.graphSkillId, "ccss-math.3.NF.A.1");
  assert.equal(r?.confidence, "high");
});

test("resolver: a topic with no distinctive match resolves nothing", () => {
  assert.equal(resolveTopicToSkill("Math", "my cat", "3"), null);
  assert.equal(resolveTopicToSkill("Executive Function & Life Skills", "my cat", "3"), null);
});

test("open-topic slug/key are never graph ids", () => {
  assert.equal(openTopicSlug("The Water Cycle on Mars!"), "the-water-cycle-on-mars");
  assert.equal(openTopicSkillCode("The Water Cycle on Mars!"), "open:the-water-cycle-on-mars");
});

// ---------------------------------------------------------------------------
// Route loop (DB-backed)
// ---------------------------------------------------------------------------

let app: any;
let db: any;
let closeDb: any;
let aiStub: Server | null = null;
const ENV_KEYS = [
  "AIVO_LESSON_SCRIPT_MODE",
  "AIVO_OPEN_TOPIC_LESSONS",
  "AIVO_OPEN_TOPIC_DAILY_CAP",
  "AI_SVC_URL",
] as const;
const envWas: Record<string, string | undefined> = {};

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

/** A local HTTP double of ai-svc /api/ai/generate serving the eval fixture
 * lesson under an aivo-* model id — the SAME wire contract the production
 * client speaks; nothing hosted anywhere near this test. */
function startAiStub(): Promise<{ server: Server; url: string }> {
  const generate = makeFakeGenerator();
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      const parsed = JSON.parse(body || "{}");
      const result = await generate({
        subject: parsed.subject,
        topic: parsed.topic,
        gradeTarget: parsed.grade_target,
        deliveryLevel: parsed.delivery_level,
        functioningLevel: parsed.functioning_level,
        brainContext: parsed.brain_context ?? {},
        contentType: parsed.content_type,
        // C9: the fixture is a stub generation of the plan the request carries.
        activityPlan: parsed.activity_plan,
      } as never);
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          content: result.content,
          model: "aivo-educore",
          prompt_tokens: result.promptTokens,
          completion_tokens: result.completionTokens,
          quality_score: result.qualityScore,
          quality_gate_passed: result.qualityGatePassed,
          quality_gate_log: result.qualityGateLog,
        }),
      );
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

before(async () => {
  if (SKIP) return;
  for (const k of ENV_KEYS) envWas[k] = process.env[k];
  // content-generator.ts reads AI_SVC_URL at module load — the double must
  // exist (and the env point at it) BEFORE the app boots.
  const stub = await startAiStub();
  aiStub = stub.server;
  process.env.AI_SVC_URL = stub.url;
  await boot();
});
after(async () => {
  if (SKIP) return;
  for (const k of ENV_KEYS) {
    if (envWas[k] === undefined) delete process.env[k];
    else process.env[k] = envWas[k];
  }
  aiStub?.close();
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(
  grade = "3",
  placement: { levels: Record<string, string>; statuses: Record<string, string> } = {
    levels: { math: grade },
    statuses: { math: "placed" },
  },
) {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = {
    grade_band: grade,
    delivery_level: grade,
    delivery_levels: placement.levels,
    delivery_levels_status: placement.statuses,
  };
  const [t] = await db.insert(tenants).values({ name: `bx03-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "BX03 Parent", email: `bx03-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "BX03 Learner", email: `bx03-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "BX03 Learner", gradeLevel: grade, curriculumAlignment: alignment } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learner, token };
}

test("intake: real topic → resolved nova graph skill; 'my cat' → typed unresolved", { skip: SKIP }, async () => {
  delete process.env.AIVO_OPEN_TOPIC_LESSONS;
  const { learner, token } = await seedLearner("3");
  const resolved = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/intake",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, text: "fractions on a number line" },
  });
  assert.equal(resolved.statusCode, 200, resolved.body);
  const r = resolved.json();
  assert.equal(r.state, "resolved");
  assert.equal(r.tutorSlug, "nova");
  assert.equal(r.graphSkillId, "ccss-math.3.NF.A.2a");
  assert.equal(r.gradeTarget, "3");

  const unresolved = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/intake",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, text: "my cat" },
  });
  assert.equal(unresolved.statusCode, 200, unresolved.body);
  const u = unresolved.json();
  assert.equal(u.state, "unresolved");
  assert.equal(u.reason, "no_graph_skill_match");
  assert.equal(u.openTopicAvailable, false);

  // With the kill switch on, the same unresolved text routes to open_topic.
  process.env.AIVO_OPEN_TOPIC_LESSONS = "true";
  const open = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/intake",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, text: "my cat" },
  });
  delete process.env.AIVO_OPEN_TOPIC_LESSONS;
  assert.equal(open.json().state, "open_topic");
  assert.equal(open.json().openTopic.subjectText, "my cat");
});

test("prepare + objectiveGraphSkillId: the bound authored template serves; generation is not consulted (BX03 order)", { skip: SKIP }, async () => {
  const { learner, token } = await seedLearner("3");
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  // The ai-svc double is up and WOULD serve a generated lesson: under
  // llm_preferred, contentSource "authored" below is therefore only
  // possible through the BX03 bound-authored short circuit.
  const prep = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      learnerId: learner.id,
      tutorSlug: "nova",
      mode: "lesson",
      startFresh: true,
      objectiveGraphSkillId: "ccss-math.3.NF.A.1",
    },
  });
  delete process.env.AIVO_LESSON_SCRIPT_MODE;
  assert.equal(prep.statusCode, 200, prep.body);
  const body = prep.json();
  assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 300));
  assert.equal(body.lessonGoal?.kind, "objective", "explicit objective binds");
  assert.ok(["target", "bridge"].includes(body.lessonGoal?.role), body.lessonGoal?.role);

  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
  assert.equal(row.contentSource, "authored", "bound authored wins under llm_preferred — no fallback label, no generation");

  // An id outside the tutor's graphs is a typed 422, never a silent walk.
  const bad = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, tutorSlug: "nova", mode: "lesson", startFresh: true, objectiveGraphSkillId: "not-a-skill" },
  });
  assert.equal(bad.statusCode, 422, bad.body);
  assert.equal(bad.json().code, "unknown_graph_skill");
});

test("open topic: kill switch 403; on → generated serve labelled open_topic; completion keys open:<slug>; daily cap 429", { skip: SKIP }, async () => {
  const { learner, token } = await seedLearner("4");

  // Kill switch off → typed refusal, nothing generated.
  delete process.env.AIVO_OPEN_TOPIC_LESSONS;
  const refused = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId: learner.id, tutorSlug: "sage", mode: "lesson", startFresh: true, openTopic: { subjectText: "the water cycle on mars" } },
  });
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().code, "open_topic_disabled");

  // On, with the ai-svc double (started before boot): the lesson generates
  // and serves honestly.
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  process.env.AIVO_OPEN_TOPIC_LESSONS = "true";
  process.env.AIVO_OPEN_TOPIC_DAILY_CAP = "1";
  try {
    const prep = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: learner.id, tutorSlug: "sage", mode: "lesson", startFresh: true, openTopic: { subjectText: "the water cycle on mars" } },
    });
    assert.equal(prep.statusCode, 200, prep.body);
    const body = prep.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
    assert.equal(body.lessonGoal?.kind, "practice");
    assert.equal(body.lessonGoal?.role, "open_topic");
    assert.equal(body.lessonGoal?.goal, "A lesson on the water cycle on mars");
    const sessionId = body.sessionId as string;

    const { lessonSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    assert.equal(row.contentSource, "generated");
    const shellData = (row.sessionData as any).lessonShell;
    assert.equal(shellData.servedRole, "open_topic");
    assert.deepEqual(shellData.openTopic, { subjectText: "the water cycle on mars", slug: "the-water-cycle-on-mars" });
    const qgr = (row.qualityGateResult ?? {}) as Record<string, unknown>;
    assert.equal(qgr.curriculum_adherence, "not_applicable: open_topic", "recorded, never silently skipped");

    // Complete it: answer every step; mastery keys land under open:<slug>.
    const { correctAnswerFor } = await import("@aivo/lesson-shell");
    const lesson = shellData.lesson;
    for (const step of lesson.steps) {
      const r = await app.inject({
        method: "POST",
        url: `/api/learning/lesson-shell/${sessionId}/answer`,
        headers: { authorization: `Bearer ${token}` },
        payload: { stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `ot-${sessionId}-${step.id}` },
      });
      assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
    }
    const done = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/complete`,
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    assert.equal(done.statusCode, 200, done.body);
    const [after] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    const masteryAfter = (after.masteryAfter ?? {}) as Record<string, unknown>;
    const keys = Object.keys(masteryAfter);
    assert.ok(keys.includes("open:the-water-cycle-on-mars"), JSON.stringify(keys));
    assert.ok(keys.every((k) => k.startsWith("open:")), `no graph key may receive open-topic evidence: ${JSON.stringify(keys)}`);

    // Daily cap (1) → the second open-topic ask today is a typed 429.
    const capped = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: learner.id, tutorSlug: "sage", mode: "lesson", startFresh: true, openTopic: { subjectText: "trains of the world" } },
    });
    assert.equal(capped.statusCode, 429, capped.body);
    assert.equal(capped.json().code, "open_topic_daily_cap");
  } finally {
    delete process.env.AIVO_OPEN_TOPIC_LESSONS;
    delete process.env.AIVO_OPEN_TOPIC_DAILY_CAP;
    delete process.env.AIVO_LESSON_SCRIPT_MODE;
  }
});

test("IX02: a GENERATED placement probe still writes the subject's starting band (status placed, source placement_probe)", { skip: SKIP }, async () => {
  // The learning-loop lane's Pixel step: coding has no bank items (the
  // BX02 finalizer backfills the enrolled grade, status not_measured) and
  // under llm_preferred the probe lesson is GENERATED through the ai-svc
  // double. The probe band derived from the served template's registry
  // span, which a generated template does not have — so the probe walked,
  // completed, and wrote nothing (status stayed not_measured). The prepare
  // now records the band the probe was served at and completion falls back
  // to it.
  const grade = "3";
  const { learner, token } = await seedLearner(grade, {
    levels: { math: grade, coding: grade },
    statuses: { math: "sufficient", coding: "not_measured" },
  });
  const headers = { authorization: `Bearer ${token}` };
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  try {
    const prep = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers,
      payload: { learnerId: learner.id, tutorSlug: "pixel", mode: "lesson", startFresh: true },
    });
    assert.equal(prep.statusCode, 200, prep.body);
    const body = prep.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
    assert.deepEqual(body.placementProbe, { subjectKey: "coding", reason: "not_measured", tutorSlug: "pixel" });
    const sessionId = body.sessionId as string;

    const { lessonSessions, learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    const shell = (row.sessionData as any).lessonShell;
    assert.equal(row.contentSource, "generated", "the probe lesson is the generated one (no registry span)");
    assert.equal(typeof shell.placementProbe?.deliveryLevel, "string", `the prepare recorded the probed band: ${JSON.stringify(shell.placementProbe)}`);

    const { correctAnswerFor } = await import("@aivo/lesson-shell");
    for (const step of shell.lesson.steps) {
      const r = await app.inject({
        method: "POST",
        url: `/api/learning/lesson-shell/${sessionId}/answer`,
        headers,
        payload: { stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `probe-${sessionId}-${step.id}` },
      });
      assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
    }
    const done = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/complete`, headers, payload: {} });
    assert.equal(done.statusCode, 200, done.body);

    const [after] = await db.select({ curriculumAlignment: learners.curriculumAlignment }).from(learners).where(eq(learners.id, learner.id));
    const alignment = (after.curriculumAlignment ?? {}) as any;
    assert.equal(alignment.delivery_levels_status?.coding, "provisional", JSON.stringify(alignment));
    assert.equal(alignment.delivery_levels_reason?.coding, "placement_probe");
    assert.equal(alignment.delivery_levels_source_by_subject?.coding, "placement_probe");
    assert.equal(typeof alignment.delivery_levels?.coding, "string");
    assert.equal(alignment.delivery_levels_status?.math, "sufficient", "a θ-measured band is never touched by a probe");
  } finally {
    delete process.env.AIVO_LESSON_SCRIPT_MODE;
  }
});
