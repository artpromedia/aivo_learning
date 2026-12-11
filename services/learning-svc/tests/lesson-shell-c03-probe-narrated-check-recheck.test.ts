/**
 * Echo's explainer reads the key of the first check aloud. Current gentle
 * sessions advance on a valid miss. Older sessions may already contain a
 * reteach branch. Neither path may turn that key into independent evidence.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { applyAnswer, correctAnswerFor, planContinuation, type Lesson, type LessonShellState, type Step } from "@aivo/lesson-shell";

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

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: LessonShellState }> {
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

async function startNarratedCheck() {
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
  const { state } = await storedShell(sessionId);
  assert.equal(lesson.steps[state.stepIndex]!.id, check.id);
  return { fam, sessionId, lesson, state, check, wrongIndex };
}

test("C03: a miss on Echo's narrated check advances unscored without a recheck", { skip: SKIP }, async () => {
  const { fam, sessionId, lesson, state, check, wrongIndex } = await startNarratedCheck();
  const miss = await answer(fam, sessionId, check, { choiceIndex: wrongIndex }, "c03rc-miss");
  assert.equal(miss.status, 200, JSON.stringify(miss.body));
  assert.equal(miss.body.result, "accepted");
  assert.equal(miss.body.advance, true);
  assert.equal(miss.body.validity, "unscored");
  assert.equal(miss.body.reasonCode, "tried");
  assert.equal(miss.body.countsTowardMastery, false);
  assert.equal(miss.body.revealHint, null);
  assert.equal(miss.body.revealAnotherWay, null);
  const saved = await storedShell(sessionId);
  assert.equal(saved.state.stepIndex, state.stepIndex + 1);
  assert.deepEqual(saved.lesson.steps.map((s) => s.id), lesson.steps.map((s) => s.id));
  assert.deepEqual(saved.state.reteach, state.reteach);
  assert.equal(saved.state.masteryEst, state.masteryEst);
  assert.equal(saved.state.stars, state.stars);
  const attempts = saved.state.outcomes.filter((o) => o.stepId === check.id);
  assert.deepEqual(attempts.map((o) => [o.result, o.masteryDelta, o.starsDelta]), [["accepted", 0, 0]]);
});

test("C03: a hint-free pass on Echo's narrated check is guided practice", { skip: SKIP }, async () => {
  const { fam, sessionId, check } = await startNarratedCheck();
  const pass = await answer(fam, sessionId, check, correctAnswerFor(check), "c03rc-pass");
  assert.equal(pass.status, 200, JSON.stringify(pass.body));
  assert.equal(pass.body.result, "correct");
  const { state } = await storedShell(sessionId);
  const outcome = state.outcomes.find((o) => o.stepId === check.id);
  assert.equal(outcome?.hintsUsed, 0);
  assert.equal(outcome?.practice, "guided");
});

test("C03: a resumed Echo recheck of the narrated item remains guided even without hints", { skip: SKIP }, async () => {
  const { fam, sessionId, lesson, state: initial, check, wrongIndex } = await startNarratedCheck();
  // Reconstruct the saved state of a pre-gentle session. The current scorer
  // no longer produces the two misses that used to trigger this branch.
  const now = new Date();
  const input = { lesson, step: check, now, response: { choiceIndex: wrongIndex }, skillCode: lesson.skillCode };
  const first = applyAnswer({
    ...input, state: initial, clientEventId: "legacy-miss", hintsUsedThisStep: 0,
    outcome: { result: "incorrect", masteryDelta: 0, starsDelta: 0, advance: false },
  });
  const second = applyAnswer({
    ...input, state: first.state, clientEventId: "legacy-support", hintsUsedThisStep: 1,
    outcome: { result: "support", masteryDelta: Math.round((check.masteryDelta ?? 14) / 4), starsDelta: 0, advance: true },
  });
  const plan = planContinuation({ lesson, step: check, now, state: second.state, result: "support" });
  assert.ok(plan && plan.kind === "reteach");
  const steps = [...lesson.steps.slice(0, plan.state.stepIndex), ...plan.steps];
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const data = row.sessionData;
  await db.update(lessonSessions).set({
    sessionData: { ...data, lessonShell: { ...data.lessonShell, lesson: { ...lesson, steps }, state: plan.state } },
  }).where(eq(lessonSessions.id, sessionId));

  const recheckId = `${check.id}~recheck`;
  // The reteach sequence: re-model, guided rep, then the recheck — hint-free, correct.
  const { lesson: branched } = await storedShell(sessionId);
  const recheck = branched.steps.find((s) => s.id === recheckId);
  assert.ok(recheck, "the branch re-asks the narrated check");
  // choice-shuffle/v1 may serve the recheck's options in another order: the item is the same set.
  const optionSet = (choices: unknown) => ((choices as unknown[]) ?? []).map((c) => JSON.stringify(c)).sort();
  assert.deepEqual(optionSet(recheck.choices), optionSet(check.choices), "the recheck is the same keyed item");
  for (const step of branched.steps.slice(plan.state.stepIndex)) {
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
