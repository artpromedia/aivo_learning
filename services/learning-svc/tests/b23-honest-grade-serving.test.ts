/**
 * B23 route-level regressions (coverage-reality gaps 1, 2, 4), on the real
 * prepare route in the production lesson configuration (authored_only,
 * generated lessons off, record-mode enforcement, peer services down):
 *
 *   1. A grade-12 Nova learner gets the in-group HS lesson under its OWN
 *      goal with kind "practice" — never a grade-3 lesson under a grade-12
 *      goal (C1 + C2).
 *   2. A grade-12 Sage learner (nothing authored in the 9-12 group) gets the
 *      typed empty state `no_lesson_for_grade` — never an off-grade lesson.
 *   3. A grade-1 learner is served K-2 entry content, never the grade-3
 *      deep script.
 *   4. A learner stored with the platform's literal "PRE_K" grade gets a
 *      plan AND an instruction contract (C5) instead of an unchecked serve.
 *   5. Homework keeps its objective framing (the goal IS the learner's own
 *      task), kind "objective".
 *
 * DB tests follow the d05/hw01 convention and skip without DATABASE_URL.
 */
process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
process.env.AIVO_FEATURE_GENERATED_LESSONS = "false";
process.env.AIVO_DRAFT_CONCEPT_CONTENT ??= "deny";
// Entitlement is commerce, not content: these tests measure serving honesty.
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let dbmod: any;
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  // Peer services honestly unreachable (brain-svc adaptation, curriculum
  // pins, tutor-svc availability) — the production-shaped measurement setup.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(grade: string) {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b23-${grade}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "B23 Parent", email: `b23-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "B23 Kid", email: `b23-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const align = { grade_band: grade };
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B23 Kid", gradeLevel: grade, curriculumAlignment: align } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: align, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {}, baselineCompletedAt: new Date() } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function prepare(fam: { learnerId: string; token: string }, tutorSlug: string, mode = "lesson") {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { learnerId: fam.learnerId, tutorSlug, mode, startFresh: true },
  });
  return { status: res.statusCode, body: res.json() };
}

async function sessionRow(sessionId: string) {
  const { lessonSessions } = dbmod;
  const { eq } = await import("drizzle-orm");
  const [s] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return s;
}

test("grade-12 Nova: in-group HS lesson under its OWN goal, kind practice — never grade-3 under a grade-12 goal", { skip: SKIP }, async () => {
  const fam = await seedLearner("12");
  const r = await prepare(fam, "nova");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "ready");
  const s = await sessionRow(r.body.sessionId);
  const shell = (s?.sessionData as any)?.lessonShell ?? {};
  assert.equal(shell.templateId, "nova.linear-functions.v1");
  // C1: the goal card carries the SERVED lesson's own objective, labelled.
  assert.ok(r.body.lessonGoal, "lessonGoal missing");
  assert.equal(r.body.lessonGoal.kind, "practice");
  assert.equal(r.body.lessonGoal.goal, r.body.lesson.objective);
  assert.equal(r.body.lessonGoal.role, "unbound");
});

test("grade-12 Sage: typed no_lesson_for_grade empty state, never an off-grade lesson", { skip: SKIP }, async () => {
  const fam = await seedLearner("12");
  const r = await prepare(fam, "sage");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "empty_curriculum");
  assert.equal(r.body.stateContext?.reason, "no_lesson_for_grade");
});

test("grade-1 Nova: served K-2 entry content, never the grade-3 deep script", { skip: SKIP }, async () => {
  const fam = await seedLearner("1");
  const r = await prepare(fam, "nova");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "ready");
  const s = await sessionRow(r.body.sessionId);
  const shell = (s?.sessionData as any)?.lessonShell ?? {};
  assert.ok(
    ["nova.stage-handoff.v1", "nova.all-tutors.v1"].includes(shell.templateId),
    `expected a K-2 entry lesson, got ${shell.templateId}`,
  );
});

test("a literal PRE_K learner now gets a plan and an instruction contract (C5)", { skip: SKIP }, async () => {
  const fam = await seedLearner("PRE_K");
  const r = await prepare(fam, "nova");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "ready");
  assert.ok(r.body.lessonGoal, "PRE_K learner got no goal card (no plan was built)");
  const s = await sessionRow(r.body.sessionId);
  const q = (s as any)?.qualityGateResult ?? ((s?.sessionData as any)?.qualityGateResult ?? {});
  assert.ok(q?.instructionContract, "PRE_K learner served without an instruction contract");
  // And the served template is K-2 group content.
  const shell = (s?.sessionData as any)?.lessonShell ?? {};
  assert.ok(
    ["nova.stage-handoff.v1", "nova.all-tutors.v1"].includes(shell.templateId),
    `expected a K-2 entry lesson, got ${shell.templateId}`,
  );
});

test("Harmony's contract now carries a planner target (C3): objective binding is checked, not unresolved", { skip: SKIP }, async () => {
  const fam = await seedLearner("4");
  const r = await prepare(fam, "harmony");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "ready");
  const s = await sessionRow(r.body.sessionId);
  const q = (s as any)?.qualityGateResult ?? ((s?.sessionData as any)?.qualityGateResult ?? {});
  const binding = (q?.contractConformance?.checks ?? []).find((c: any) => c.check === "objective_binding");
  assert.ok(binding, "no objective_binding check recorded");
  assert.notEqual(binding.verdict, "unresolved");
});

test("homework keeps its objective framing: the goal IS the learner's own task", { skip: SKIP }, async () => {
  const fam = await seedLearner("4");
  const r = await prepare(fam, "nova", "homework");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "ready");
  if (r.body.lessonGoal) {
    assert.equal(r.body.lessonGoal.kind, "objective");
  }
});
