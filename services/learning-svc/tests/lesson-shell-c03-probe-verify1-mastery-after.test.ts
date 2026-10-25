/**
 * C03 verifier probe (verify-1, re-run cycle) — through the REAL learning-svc
 * routes: the durable `lesson_sessions.masteryAfter` progress evidence (the
 * sequencer's snapshot-peer input) written at completion is the INDEPENDENT
 * mastery estimate — the guided (narrated worked-example) pass earns the
 * learner-facing `state.masteryEst` its live credit but must not travel as
 * durable independent progress evidence. fix-1 claims this
 * (`independentMasteryEstimate` at the completion claim) with no route test.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, independentMasteryEstimate, masteryScale, workedExampleCandidate, type Lesson, type LessonShellState, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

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

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `c03ma-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Mastery Parent", email: `c03ma-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Mo Mastery", email: `c03ma-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Mo Mastery", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function inject(fam: Family, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, ...(payload ? { payload } : {}) });
  return { status: res.statusCode, body: res.json() };
}

async function storedRow(sessionId: string): Promise<{ lesson: Lesson; state: LessonShellState; masteryAfter: Record<string, number> | null; evidenceKey: string }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return {
    lesson: shell.lesson as Lesson,
    state: shell.state as LessonShellState,
    masteryAfter: (row.masteryAfter as Record<string, number> | null) ?? null,
    // BX01: the durable evidence is keyed on the lesson's GRAPH skill when
    // the served template declares one; the display skillCode is the legacy
    // fallback.
    evidenceKey: (shell.graphSkillIds?.[0] ?? shell.lesson.skillCode) as string,
  };
}

before(async () => {
  if (SKIP) return;
  await boot();
  process.env[FLAG] = "true";
});
after(async () => {
  if (SKIP) return;
  delete process.env[FLAG];
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("C03 probe: the durable masteryAfter written at completion is the independent estimate — the guided pass credits the live masteryEst only", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  assert.ok(ex?.script, "explainer attached (flag on)");
  const { lesson } = await storedRow(sessionId);
  const narrated = workedExampleCandidate(lesson);
  assert.ok(narrated, "the served lesson has a narrated candidate");
  const worked = ex.script.scenes.find((s: any) => s.kind === "worked_example");
  assert.equal(worked?.narratedStepId, narrated!.id, "the served script narrates the candidate");

  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_completed",
    explainerId: ex.explainerId,
    payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
    clientEventId: "c03ma-done",
  });
  assert.equal(done.status, 200, JSON.stringify(done.body));

  // Every step correct, hint-free (no reteach branch: the lesson stays as authored).
  for (const step of lesson.steps) {
    const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `c03ma-${step.id}`,
    });
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true, `${step.id} advances`);
    if (r.body.completed) break;
  }
  const before = await storedRow(sessionId);
  const guided = before.state.outcomes.find((o) => o.stepId === narrated!.id)!;
  assert.equal(guided.practice, "guided", "precondition: the narrated step's pass is stamped guided");
  assert.ok(guided.masteryDelta > 0, "the guided pass earned live credit (the verdict is untouched)");

  const completed = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(completed.status, 200, JSON.stringify(completed.body));

  const after = await storedRow(sessionId);
  assert.ok(after.masteryAfter, "masteryAfter written at completion");
  const skill = after.evidenceKey;
  const written = after.masteryAfter![skill];
  assert.equal(typeof written, "number", `masteryAfter carries the lesson skill ${skill}: ${JSON.stringify(after.masteryAfter)}`);
  const independent = independentMasteryEstimate(after.lesson, after.state);
  assert.equal(written, independent, `masteryAfter (${written}) must be the independent estimate (${independent}); live masteryEst=${after.state.masteryEst}`);
  assert.ok(written <= after.state.masteryEst, "never above the live estimate the guided pass credited");
  // Whenever the guided pass moved the live estimate by a whole point, the
  // durable evidence must sit strictly below it.
  const guidedScaled = guided.masteryDelta * masteryScale(after.lesson);
  if (guidedScaled >= 0.5) assert.ok(written < after.state.masteryEst, `the guided pass (+${guidedScaled.toFixed(2)}) must not be durable independent progress`);
  // And the learner-facing live estimate is untouched by the split.
  assert.equal(after.state.masteryEst, before.state.masteryEst);
});
