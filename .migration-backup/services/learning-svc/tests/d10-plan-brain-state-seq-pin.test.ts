/**
 * D10 — a lesson plan's brain pin must show apply lag.
 *
 * brain-svc's command inbox (scaffold/mastery folds, approved effects,
 * enrolled-grade changes) bumps brain_states.state_seq on every applied
 * command and deliberately leaves `version` (the reviewed revision, paired
 * with a snapshot) alone. A plan that pins only `version` therefore cannot
 * tell whether the commands that shaped the brain had landed. The plan's
 * decision row now pins `brain_state_seq` too, and a lesson planned with
 * no approved governing profile records profile_version NULL — not a
 * fabricated 1.
 *
 * DB-gated like golden-path-adaptive.test.ts; ai-svc is stubbed at the
 * fetch seam.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;

function generatedLessonFor(skillCode: string, topic: string) {
  return {
    title: `Lesson: ${topic}`.slice(0, 60),
    objective: `Grade-4 objective for ${skillCode}.`,
    why: "This helps you every day.",
    already: ["You know how to count.", "You know bigger and smaller."],
    byEnd: "By the end you'll get it.",
    skillCode,
    steps: [
      { id: "g1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "g2", stage: "guided", kind: "guided", prompt: "Try one with me.",
        simplePrompt: "Try with me.",
        choices: [{ t: "Right", correct: true }, { t: "Not this" }],
        hints: ["Look again."], masteryDelta: 12,
      },
      {
        id: "g3", stage: "practice", kind: "mcq", prompt: "Pick the answer.",
        simplePrompt: "Pick one.",
        choices: [{ t: "Yes", correct: true }, { t: "No" }],
        hints: ["Think about it."], difficultyTier: "core", masteryDelta: 12,
      },
      {
        id: "g4", stage: "show", kind: "mcq", prompt: "Show what you know.",
        simplePrompt: "Show me.",
        choices: [{ t: "This one", correct: true }, { t: "Other" }],
        hints: ["You know this."], isCheck: true, masteryDelta: 12,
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
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      const skill = /\(skill ([^)]+)\)/.exec(body.topic ?? "")?.[1] ?? "unknown-skill";
      return new Response(
        JSON.stringify({
          content: JSON.stringify(generatedLessonFor(skill, body.topic ?? "topic")),
          model: "stub-model",
          prompt_tokens: 10,
          completion_tokens: 200,
          quality_score: 0.95,
          quality_gate_passed: true,
          quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(stateSeq: number) {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `d10-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "D10 Parent", email: `d10-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "D10 Child", email: `d10-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const alignment = { grade_band: "4", delivery_level: "2", delivery_levels: { math: "2" } };
  const [learner] = await db.insert(learners).values({
    tenantId: t.id, userId: child.id, parentId: parent.id, name: "D10 Child", gradeLevel: "4",
    curriculumAlignment: alignment,
  } as any).returning();
  // A brain whose reviewed revision is 1 but which brain-svc's inbox has
  // already applied `stateSeq` commands to (test fixture — not a product write).
  const [brain] = await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id,
    masteryLevels: { math: 0.55 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: alignment,
    approvalStatus: "approved", version: 1, stateSeq,
  } as any).returning();
  await db.insert(learnerProfiles).values({
    learnerId: learner.id, tenantId: t.id,
    thetaPlacement: -0.6, subjectThetas: { math: -0.6 },
    baselineCompletedAt: new Date(),
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any).returning();
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learnerId: learner.id, brainId: brain.id, token };
}

async function prepare(fam: { learnerId: string; token: string }) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.status, "ready", JSON.stringify(body));
  return body.sessionId as string;
}

async function pinsFor(sessionId: string) {
  const dbmod = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [decision] = await db
    .select()
    .from(dbmod.adaptiveNextActionDecisions)
    .where(eq(dbmod.adaptiveNextActionDecisions.lessonSessionId, sessionId));
  const [plan] = await db
    .select()
    .from(dbmod.adaptiveLessonPlans)
    .where(eq(dbmod.adaptiveLessonPlans.lessonSessionId, sessionId));
  assert.ok(decision, "the plan's decision row was persisted");
  assert.ok(plan, "the plan row was persisted");
  return { decision, plan };
}

test("the plan pins brain state_seq, which moves with an applied inbox command while version does not", { skip: SKIP }, async () => {
  const fam = await seedLearner(3);
  const first = await pinsFor(await prepare(fam));
  assert.equal(first.decision.brainVersion, 1);
  assert.equal(Number(first.decision.brainStateSeq), 3, "the plan pins the brain's applied-command horizon");

  // brain-svc applies one more inbox command (e.g. the session's scaffold
  // fold or an enrolled-grade change): state_seq moves, version does not.
  const { brainStates } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(brainStates).set({ stateSeq: 4 } as any).where(eq(brainStates.id, fam.brainId));

  const second = await pinsFor(await prepare(fam));
  assert.equal(second.decision.brainVersion, first.decision.brainVersion, "the reviewed revision is unchanged");
  assert.equal(Number(second.decision.brainStateSeq), 4, "the next plan shows the newly applied command");
});

test("a lesson planned with no approved governing profile pins profile_version NULL, not 1", { skip: SKIP }, async () => {
  const fam = await seedLearner(0);
  const { plan, decision } = await pinsFor(await prepare(fam));
  assert.equal(plan.profileRevisionId, null);
  assert.equal(plan.profileVersion, null, "no approved revision → NULL, never the fabricated 1");
  assert.equal(decision.profileVersion, null);
  assert.equal(Number(decision.brainStateSeq), 0);
});
