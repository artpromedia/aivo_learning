/**
 * D-B — the mastery the prepare route forwards to lesson generation.
 *
 * `TutorAdaptationProfile.masteryBySkill` is keyed by the SUBJECT FAMILY key
 * (`math`, `ela`, …) by both producers — the deterministic fallback
 * (packages/lesson-shell/src/adaptation.ts) and brain-svc's model
 * (adaptation_profile.py). The generation cells looked it up by the planned
 * SKILL id (`ccss-math.…`), a key no producer writes, so `currentMastery`
 * was always undefined and ai-svc never received `current_mastery`.
 *
 * Contract after the fix: the generation request carries the learner's
 * current mastery for the planned skill on ai-svc's 0–1 scale — the skill's
 * own durable (independent) evidence when it has any, else the subject
 * aggregate read under the family key — the same precedence as the
 * session's mastery start (IX02).
 *
 * The skill-evidence precedence is pinned as a pure unit in
 * tests/generation-current-mastery.test.ts. ai-svc and every other
 * downstream are stubbed at the fetch seam.
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

process.env.NODE_ENV = "test";

// This suite owns the generated-script cache cells it serves (enrolled
// grade 6, math delivered at 4 — a cell no authored template binds, so
// llm_preferred generates) so a warm cache never skips generation.
const GRADE = "6";
const DELIVERY = "4";

let app: any;
let db: any;
let closeDb: any;
let dbm: any;
let orm: any;
const aiRequests: any[] = [];
const realFetch = globalThis.fetch;

function generatedLessonFor(skillCode: string, topic: string) {
  return {
    title: `Lesson: ${topic}`.slice(0, 60),
    objective: `Grade-${GRADE} objective for ${skillCode}.`,
    why: "This helps you every day.",
    already: ["You know how to count.", "You know bigger and smaller."],
    byEnd: "By the end you'll get it.",
    skillCode,
    steps: [
      { id: "g1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "g2", stage: "guided", kind: "guided", prompt: "Try one with me.", simplePrompt: "Try with me.",
        choices: [{ t: "Right", correct: true }, { t: "Not this" }], hints: ["Look again."], masteryDelta: 12,
      },
      {
        id: "g3", stage: "practice", kind: "mcq", prompt: "Pick the answer.", simplePrompt: "Pick one.",
        choices: [{ t: "Yes", correct: true }, { t: "No" }], hints: ["Think about it."], difficultyTier: "core", masteryDelta: 12,
      },
      {
        id: "g4", stage: "show", kind: "mcq", prompt: "Show what you know.", simplePrompt: "Show me.",
        choices: [{ t: "This one", correct: true }, { t: "Other" }], hints: ["You know this."], isCheck: true, masteryDelta: 12,
      },
      { id: "g5", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
    ],
    nextUp: "More next time.",
    homeworkTie: null,
  };
}

before(async () => {
  if (SKIP) return;
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "true";
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbm.closeDb;
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      aiRequests.push(body);
      const skill = /\(skill ([^)]+)\)/.exec(body.topic ?? "")?.[1] ?? "unknown-skill";
      return new Response(
        JSON.stringify({
          content: JSON.stringify(generatedLessonFor(skill, body.topic ?? "topic")),
          model: "stub-model", prompt_tokens: 10, completion_tokens: 200,
          quality_score: 0.95, quality_gate_passed: true, quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    // brain-svc adaptation and every other downstream refuse → fallbacks.
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(mathMastery: number) {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = { grade_band: GRADE, delivery_level: DELIVERY, delivery_levels: { math: DELIVERY } };
  const [t] = await db.insert(tenants).values({ name: `db-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Gen Parent", email: `db-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Gail Gen", email: `db-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({
    tenantId: t.id, userId: child.id, parentId: parent.id, name: "Gail Gen", gradeLevel: GRADE, curriculumAlignment: alignment,
  } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id,
    masteryLevels: { math: mathMastery },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: alignment,
    approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id, tenantId: t.id, thetaPlacement: -0.4, subjectThetas: { math: -0.4 }, baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  return {
    learnerId: learner.id as string,
    token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
  };
}

async function prepare(fam: { learnerId: string; token: string }) {
  await db
    .delete(dbm.generatedLessonScripts)
    .where(orm.and(
      orm.eq(dbm.generatedLessonScripts.gradeTarget, GRADE),
      orm.eq(dbm.generatedLessonScripts.deliveryLevel, DELIVERY),
    ));
  aiRequests.length = 0;
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
  });
  const body = res.json();
  assert.equal(res.statusCode, 200, JSON.stringify(body));
  assert.equal(body.status, "ready", JSON.stringify(body));
  return body;
}

test("generation receives the learner's subject mastery as current_mastery (masteryBySkill is family-keyed)", { skip: SKIP }, async () => {
  const fam = await seedLearner(0.55);
  const prep = await prepare(fam);
  assert.ok(aiRequests.length >= 1, "generation must be requested");
  const gen = aiRequests[0];
  assert.ok(String(prep.lesson?.skillCode ?? "").startsWith("ccss-math."), `graph skill expected, got ${prep.lesson?.skillCode}`);
  assert.equal(gen.current_mastery, 0.55, `current_mastery forwarded for ${prep.lesson?.skillCode}: ${JSON.stringify(gen.current_mastery)}`);
});
