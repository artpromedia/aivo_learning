/**
 * C03 verifier probe (round 2) — through the REAL routes: when the served
 * explainer narrates the lesson's CHECK, the reteach branch's `~recheck` of
 * that same item must not be recorded as fresh independent mastery.
 *
 * `echo.the-s-sound.v1` (the first on-grade Echo template, served to a fresh
 * learner) has no keyed guided step, so the composer narrates the first keyed
 * mcq — the check `e6` ("The answer: Sock."). The check's own pass is tagged
 * guided (fix-2). But two misses on it resolve `support`, the reteach branch
 * inserts `e6~reteach-guided` + `e6~recheck` (a verbatim copy of e6 under a
 * fresh id), and the recheck's hint-free pass lands as `practice: undefined`,
 * full masteryDelta, solo in the summary, `supported: false` to the mastery
 * model, and "retaught, then passed independently" in the reteach ledger —
 * for the item whose answer the learner was told before the lesson.
 *
 * Remedy-agnostic: the recheck's pass must be classified guided (or the
 * narrated item must not be graded / re-asked as an independent check).
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";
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
  const [t] = await db.insert(tenants).values({ name: `c03rc-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Recheck Parent", email: `c03rc-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Rae Recheck", email: `c03rc-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Rae Recheck", gradeLevel: "2" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { speech: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "2" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { speech: 0.1 } } as any);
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

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: { stepIndex: number; outcomes: Array<Record<string, any>>; reteach?: { entries: Array<Record<string, any>> } } }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return { lesson: shell.lesson as Lesson, state: shell.state };
}

async function answer(fam: Family, sessionId: string, step: Pick<Step, "id">, response: unknown, clientEventId: string, hintsUsed = 0) {
  return inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId });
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

test("C03 probe: Echo's served explainer narrates the CHECK; after a failed check the ~recheck's hint-free pass must not be independent mastery", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "echo" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  assert.ok(ex?.script, "explainer attached (flag on)");
  const worked = ex.script.scenes.find((s: any) => s.kind === "worked_example");
  assert.ok(worked?.narratedStepId, "the served script names the narrated step");
  const { lesson } = await storedShell(sessionId);
  const check = lesson.steps.find((s) => s.id === worked.narratedStepId)!;
  assert.ok(check, "narrated step is a lesson step");
  assert.equal(check.isCheck, true, `${check.id}: the served Echo template narrates its CHECK step (${prep.body.templateId ?? "template"})`);
  const key = check.choices!.find((c) => c.correct)!;
  assert.ok(worked.cues.some((c: any) => c.text === `The answer: ${key.t}.`), "the check's key is narrated");
  const wrongIndex = check.choices!.findIndex((c) => !c.correct);
  assert.ok(wrongIndex >= 0);

  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_completed",
    explainerId: ex.explainerId,
    payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
    clientEventId: "c03rc-done",
  });
  assert.equal(done.status, 200, JSON.stringify(done.body));

  // Up to the check: correct.
  for (const step of lesson.steps) {
    if (step.id === check.id) break;
    const r = await answer(fam, sessionId, step, correctAnswerFor(step), `c03rc-${step.id}`);
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true);
  }
  // The narrated check: two misses → solve-together → reteach branch.
  const miss1 = await answer(fam, sessionId, check, { choiceIndex: wrongIndex }, "c03rc-miss1");
  assert.equal(miss1.status, 200, JSON.stringify(miss1.body));
  assert.equal(miss1.body.result, "incorrect");
  const miss2 = await answer(fam, sessionId, check, { choiceIndex: wrongIndex }, "c03rc-miss2", miss1.body.revealHint ? 1 : 0);
  assert.equal(miss2.status, 200, JSON.stringify(miss2.body));
  assert.equal(miss2.body.result, "support");
  assert.ok(Array.isArray(miss2.body.replacementSteps) && miss2.body.replacementSteps.length > 0, "reteach branch taken");
  const recheckId = `${check.id}~recheck`;
  assert.ok(miss2.body.replacementSteps.some((s: Step) => s.id === recheckId), "the branch re-asks the narrated check");

  // The reteach sequence: re-model, guided rep, then the recheck — hint-free, correct.
  const { lesson: branched } = await storedShell(sessionId);
  const recheck = branched.steps.find((s) => s.id === recheckId)!;
  // choice-shuffle/v1 may serve the recheck's options in another order: the item is the same set.
  const optionSet = (choices: unknown) => ((choices as unknown[]) ?? []).map((c) => JSON.stringify(c)).sort();
  assert.deepEqual(optionSet(recheck.choices), optionSet(check.choices), "the recheck is the same keyed item");
  for (const step of branched.steps.slice(branched.steps.indexOf(check) + 1)) {
    const r = await answer(fam, sessionId, step, correctAnswerFor(step), `c03rc-${step.id}`);
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true, `${step.id} advances`);
    if (step.id === recheckId) break;
  }

  const { state } = await storedShell(sessionId);
  const recheckOutcome = state.outcomes.find((o) => o.stepId === recheckId)!;
  assert.ok(recheckOutcome, "recheck outcome recorded");
  assert.equal(recheckOutcome.result, "correct");
  assert.equal(recheckOutcome.hintsUsed, 0);
  const ledger = state.reteach?.entries.find((e) => e.recheckStepId === recheckId);
  assert.equal(ledger?.passed, true, "the reteach ledger records the recheck as passed");
  // The item whose answer the explainer read out, re-asked and passed
  // hint-free: guided practice, never fresh independent mastery.
  assert.equal(
    recheckOutcome.practice,
    "guided",
    `the recheck of the narrated check is recorded as independent (practice=${recheckOutcome.practice}, masteryDelta=${recheckOutcome.masteryDelta}); the reteach ledger says "passed independently"`,
  );
});
