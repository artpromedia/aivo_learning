/**
 * B23 — honest grade serving, against the real prepare route + Postgres
 * (same harness as adaptive-teaching-prepare.integration.test.ts).
 *
 *   C1  an unbound serve's goal card names the SERVED lesson's own
 *       objective (kind "practice"), never the planner objective; a bound
 *       serve keeps the planner objective (kind "objective").
 *   C2  band selection never leaves the learner's band group: a grade-12
 *       Sage learner gets the typed empty_curriculum/no_lesson_for_grade
 *       state (no session row), never a grade-3 lesson.
 *   C5  a learner stored with the platform's own "PRE_K" value gets a plan
 *       and a contract (previously: no contract at all).
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family { tenantId: string; learnerId: string; parentToken: string; parentId: string }

async function seedFamily(grade: string): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b23-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `b23-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `b23-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: grade, delivery_level: grade },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function prepare(fam: Family, body: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function sessionCount(fam: Family): Promise<number> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return (await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId))).length;
}

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

test("C1: an unbound serve's goal card names the served lesson's own objective, kind practice", { skip: SKIP }, async () => {
  // BX01 made grade-3 Nova a BOUND serve (comparing-fractions declares
  // ccss-math.3.NF.A.1), and skill-sequencer/4's authored-lesson preference
  // (owner decision 2026-11-06) now also binds grade 4 (right-angles,
  // 4.MD.C.5). The unbound fixture moves to grade 2, where no Nova authored
  // lesson teaches an eligible skill or its prerequisite, so the band guard
  // serves in-band content as honest practice.
  const fam = await seedFamily("2");
  const res = await prepare(fam, { tutorSlug: "nova", startFresh: true });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  assert.equal(res.body.lessonGoal?.kind, "practice");
  assert.equal(res.body.lessonGoal?.role, "unbound");
  // The goal is the SERVED lesson's own objective — never the planner's.
  assert.equal(res.body.lessonGoal?.goal, res.body.lesson.objective);
  const qg = res.body.servingQualification;
  assert.equal(qg?.status, "unqualified_practice");
});

test("BX01→2026-11-06: a grade-3 Nova first serve stays HONEST — the promoted Wave-1 walk's first target has no authored lesson, so the card says practice", { skip: SKIP }, async () => {
  // Before the 2026-11-06 graph promotion the grade-3 walk's first target was
  // ccss-math.3.NF.A.1, which comparing-fractions declares, so the serve
  // BOUND (kind objective). The promoted k12w1-math-k-8 graph enriches the
  // grade-3 walk, its first target now precedes any authored lesson, and the
  // band guard serves in-band content as honest practice — never an
  // objective claim the lesson doesn't teach. (The bound path itself stays
  // pinned by the K stage-handoff binding test below.)
  const fam = await seedFamily("3");
  const res = await prepare(fam, { tutorSlug: "nova", startFresh: true });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  const goal = res.body.lessonGoal;
  if (goal?.kind === "objective") {
    // If a future authored lesson teaches the new first target, binding is
    // the right outcome — but it must be a real target/bridge binding.
    assert.ok(goal.role === "target" || goal.role === "bridge", JSON.stringify(goal));
  } else {
    assert.equal(goal?.kind, "practice", JSON.stringify(goal));
    assert.equal(goal?.role, "unbound");
    // The card claims only the SERVED lesson's own objective.
    assert.equal(goal?.goal, res.body.lesson.objective);
    assert.equal(res.body.servingQualification?.status, "unqualified_practice");
  }
});

test("C2: a grade-12 Sage learner gets the honest no_lesson_for_grade state, never a grade-3 lesson", { skip: SKIP }, async () => {
  const fam = await seedFamily("12");
  const res = await prepare(fam, { tutorSlug: "sage", startFresh: true });
  assert.equal(res.body.status, "empty_curriculum", JSON.stringify(res.body).slice(0, 400));
  assert.equal(res.body.stateContext?.reason, "no_lesson_for_grade");
  assert.equal(await sessionCount(fam), 0);
});

test("C2: a grade-12 Nova learner gets Nova's HS lesson bound to the objective — not Comparing fractions", { skip: SKIP }, async () => {
  const fam = await seedFamily("12");
  const res = await prepare(fam, { tutorSlug: "nova", startFresh: true });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  assert.notEqual(res.body.lesson.title, "Comparing fractions");
  // BX01: linear-functions declares ccss-math.HSF.BF.A.1, which the grade-12
  // walk deterministically binds as a BRIDGE toward HSF.BF.B.4 — the goal
  // card may then claim the planner objective instead of the old unbound
  // "practice" label, but ONLY together with the learner-visible warm-up
  // trace (launch red-team review: the either-role pin with no goal-text
  // assertion let an objective the lesson doesn't teach headline the card
  // with no trace at all).
  assert.equal(res.body.lessonGoal?.kind, "objective");
  assert.equal(res.body.lessonGoal?.role, "bridge");
  assert.equal(res.body.lessonGoal?.goal, "Find and verify inverse functions");
  assert.ok(
    typeof res.body.lessonGoal?.warmUp === "string" && res.body.lessonGoal.warmUp.length > 0,
    `a bridge card always names its warm-up; got ${JSON.stringify(res.body.lessonGoal)}`,
  );
  // The served lesson's own objective stays visible to adult surfaces via
  // the contract (quality_gate_result); the card never claims it was taught.
  assert.notEqual(res.body.lessonGoal?.goal, res.body.lesson.objective);
});

test("C1: a bound serve keeps the planner objective, kind objective (the K stage-handoff binding)", { skip: SKIP }, async () => {
  const { lessonSessions } = await import("@aivo/db");
  const { TUTOR_KEY_TO_SKU } = await import("@aivo/billing-entitlements");
  const { graphsForSubject } = await import("../src/services/skill-sequencer.js");
  const fam = await seedFamily("K");
  // Master every math skill EXCEPT K.OA.A.5, so the planner's next target is
  // the one skill nova's stage-handoff template actually teaches.
  const masteryAfter = Object.fromEntries(
    graphsForSubject("Mathematics")
      .flatMap((g) => g.skills)
      .filter((s) => s.id !== "ccss-math.K.OA.A.5")
      .map((s) => [s.id, 95]),
  );
  for (let i = 0; i < 2; i++) {
    await db.insert(lessonSessions).values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      tutorSku: TUTOR_KEY_TO_SKU.nova,
      subject: "Mathematics",
      status: "COMPLETED",
      masteryAfter,
      completedAt: new Date(Date.now() - (i + 1) * 3600_000),
      sessionData: {},
    } as any);
  }
  const res = await prepare(fam, { tutorSlug: "nova", startFresh: true });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  assert.equal(res.body.lesson.title, "Make 5", "the stage-handoff template teaches the bound K.OA.A.5 target");
  assert.equal(res.body.lessonGoal?.kind, "objective");
  assert.equal(res.body.lessonGoal?.role, "target");
  // The goal names the planner objective, which a bound serve may claim.
  assert.notEqual(res.body.lessonGoal?.goal, undefined);
});

test("C5: a learner stored as PRE_K gets a plan and a contract (previously none)", { skip: SKIP }, async () => {
  const fam = await seedFamily("PRE_K");
  const res = await prepare(fam, { tutorSlug: "nova", startFresh: true });
  assert.equal(res.body.status, "ready", JSON.stringify(res.body).slice(0, 400));
  // A contract exists: the serve is checked, and the goal card has a kind.
  assert.ok(res.body.lessonGoal, "PRE_K learner must get a lessonGoal (plan + contract)");
  assert.ok(res.body.lessonGoal.kind === "practice" || res.body.lessonGoal.kind === "objective");
  assert.ok(res.body.servingQualification, "PRE_K learner's serve must be qualified/checked, not uncontracted");
});
