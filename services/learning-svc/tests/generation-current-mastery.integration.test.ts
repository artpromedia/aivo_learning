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
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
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
      return new Response(
        JSON.stringify({
          // C9: a STUB GENERATION (canned content, no model) of the activity
          // plan the request carries, with concept-neutral content.
          content: JSON.stringify(stubLessonForWireBody(body, { pack: GENERAL_PACK })),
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

// Lesson-video CC14 (997c9beae) sends the learner's mastery to generation as
// the coarse band in curriculum_context.learner_history (D5: only coarse
// teaching choices split a shared cell); the exact estimate is sent only
// when there is no history. The subject aggregate is still what feeds it:
// read under the wrong key it is missing, and no history is sent at all.
test("generation receives the learner's subject mastery as its mastery band (masteryBySkill is family-keyed)", { skip: SKIP }, async () => {
  const fam = await seedLearner(0.55);
  const prep = await prepare(fam);
  assert.ok(aiRequests.length >= 1, "generation must be requested");
  const gen = aiRequests[0];
  assert.ok(String(prep.lesson?.skillCode ?? "").startsWith("ccss-math."), `graph skill expected, got ${prep.lesson?.skillCode}`);
  const history = gen.curriculum_context?.learner_history;
  assert.equal(history?.mastery_band, "mid", `mastery band forwarded for ${prep.lesson?.skillCode}: ${JSON.stringify(history)}`);
  assert.equal(gen.current_mastery, undefined, "the band carries the estimate; the exact value stays out of the request");
});
