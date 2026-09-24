/**
 * C03 — the remediation ledger's worked-example slice, through the REAL
 * routes against a real Postgres (same harness as lesson-explainer.test.ts).
 *
 * The pre-lesson explainer narrates "The answer: …" for the first keyed
 * guided step. A later pass on that SAME step is guided practice, never a
 * fresh independent assessment of the item the learner was just told:
 *   1. the served explainer names the narrated step (`narratedStepId`) and
 *      it is exactly the step the runtime treats as the candidate;
 *   2. explainer completed → the learner's correct, hint-free answer on
 *      that step is recorded `practice: "guided"` and the completion
 *      summary counts it under `independent.supported` (every OTHER graded
 *      step, e.g. the keyed warm-up, stays solo) with `worked_example`
 *      listed among the scaffolds;
 *   3. explainer skipped at the offer (the client's word is all the server
 *      has) → the same answer is STILL guided: the narrating script travelled
 *      in the prepare payload, so the key was on the device. The reason
 *      records that delivery is unconfirmed (`worked_example_served`), the
 *      summary still counts it supported with the scaffold listed;
 *   4. flag off (no explainer served at all) → independent, no ledger read.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, workedExampleCandidate, type Lesson, type Step } from "@aivo/lesson-shell";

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
  const [t] = await db.insert(tenants).values({ name: `worked-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Worked Parent", email: `worked-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Wren Worked", email: `worked-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Wren Worked", gradeLevel: "3" } as any)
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

async function prepare(fam: Family) {
  return inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
}

async function answer(fam: Family, sessionId: string, step: Pick<Step, "id">, response: Record<string, unknown>, clientEventId: string) {
  return inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed: 0, inputMode: "tap", clientEventId });
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; outcomes: Array<Record<string, unknown>> }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return { lesson: shell.lesson as Lesson, outcomes: shell.state.outcomes };
}

/** Answer every step before `target` with the stored key, then `target` itself (hint-free). */
async function playThrough(fam: Family, sessionId: string, target: Step, tag: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    const r = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, `${tag}-${step.id}`);
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true);
    if (step.id === target.id) return r.body;
  }
  assert.fail("target step not reached");
}

async function complete(fam: Family, sessionId: string) {
  const res = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.summary as Record<string, any>;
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

test("the served explainer names the narrated step, and it is the runtime's worked-example candidate", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const ex = prep.body.explainer;
  assert.ok(ex?.script, "explainer attached (flag on)");
  const worked = ex.script.scenes.find((s: any) => s.kind === "worked_example");
  assert.ok(worked, "storyboard has a worked example");
  const { lesson } = await storedShell(prep.body.sessionId);
  const candidate = workedExampleCandidate(lesson);
  assert.ok(candidate, "the served lesson has a keyed guided/mcq step");
  assert.equal(worked.narratedStepId, candidate!.id, "the narrated step IS the candidate the answer route classifies");
  assert.ok(worked.cues.some((c: any) => String(c.text).startsWith("The answer:")), "the key really is narrated");
  // The wire step itself still carries no key (A06 holds for the narrated step too).
  const wire = (prep.body.lesson as Lesson).steps.find((s) => s.id === candidate!.id)!;
  assert.equal((wire.choices ?? []).some((c) => "correct" in c), false);
});

test("explainer completed → the narrated step's correct answer is guided practice: tagged on the outcome, supported in the summary", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson)!;

  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_completed",
    explainerId: ex.explainerId,
    payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
    clientEventId: "we-done",
  });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.playback.state, "completed");

  const verdict = await playThrough(fam, sessionId, narrated, "we-g");
  // The score is untouched: a hint-free correct answer earns full credit…
  assert.equal(verdict.result, "correct");
  assert.ok(verdict.masteryDelta > 0);
  // …but the durable outcome is classified as guided practice.
  const { outcomes } = await storedShell(sessionId);
  const outcome = outcomes.find((o) => o.stepId === narrated.id);
  assert.ok(outcome, "outcome recorded");
  assert.equal(outcome!.practice, "guided");
  assert.equal(outcome!.practiceReason, "worked_example_narrated");
  assert.equal(outcome!.hintsUsed, 0, "no hint was used — the classification is about the narration, not the ladder");
  for (const o of outcomes) if (o.stepId !== narrated.id) assert.equal(o.practice, undefined, `${o.stepId} stays independent`);

  // Adult surfaces: the narrated step is supported, never solo; every other
  // graded step answered on the way (the earlier keyed warm-up) is solo, so
  // the split is exactly "all graded but the narrated one".
  const gradedOthers = outcomes.filter((o) => o.result === "correct" && o.stepId !== narrated.id).length;
  const summary = await complete(fam, sessionId);
  assert.equal(summary.scored, true);
  assert.deepEqual(summary.independent, { solo: gradedOthers, supported: 1 });
  assert.ok((summary.scaffoldsUsed ?? []).some((s: any) => s.name === "worked_example" && s.count === 1), JSON.stringify(summary.scaffoldsUsed));
  assert.equal(summary.explainerOutcome, "watched");
});

test("explainer skipped at the offer → the narrated step is STILL guided (served, delivery unconfirmed), never solo", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson)!;

  const skipped = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_skipped",
    explainerId: ex.explainerId,
    payload: { fromState: "offer", positionBucket: 0, surface: "web" },
    clientEventId: "we-skip",
  });
  assert.equal(skipped.status, 200, JSON.stringify(skipped.body));

  const verdict = await playThrough(fam, sessionId, narrated, "we-i");
  assert.equal(verdict.result, "correct");
  const { outcomes } = await storedShell(sessionId);
  const outcome = outcomes.find((o) => o.stepId === narrated.id)!;
  // The client said "skipped at the offer"; the server only knows the script
  // narrating this step was served. That is not fresh independent evidence.
  assert.equal(outcome.practice, "guided", "served narration → guided whatever the client reported");
  assert.equal(outcome.practiceReason, "worked_example_served");
  for (const o of outcomes) if (o.stepId !== narrated.id) assert.equal(o.practice, undefined, `${o.stepId} stays independent`);

  const gradedOthers = outcomes.filter((o) => o.result === "correct" && o.stepId !== narrated.id).length;
  const summary = await complete(fam, sessionId);
  assert.deepEqual(summary.independent, { solo: gradedOthers, supported: 1 });
  assert.ok((summary.scaffoldsUsed ?? []).some((s: any) => s.name === "worked_example" && s.count === 1), JSON.stringify(summary.scaffoldsUsed));
  assert.equal(summary.explainerOutcome, "skipped");
});

test("a skip posted with the REAL playhead past the worked example → ledger progress recorded, reason upgraded to narrated", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson)!;

  // The worked example's timeline offset, from the SERVED script.
  let fromMs = 0;
  for (const sc of ex.script.scenes as Array<{ kind: string; durationMs: number }>) {
    if (sc.kind === "worked_example") break;
    fromMs += sc.durationMs;
  }
  const bucket = Math.ceil(fromMs / 5000) * 5; // what the player posts (5 s buckets) once past the scene start

  // Exactly what the fixed clients post: play from 0, watch through the
  // worked example, then skip — the skip now carries the real playhead.
  for (const [eventType, payload, id] of [
    ["explainer_played", { positionBucket: 0, variant: "standard", surface: "web" }, "we-pos-play"],
    ["explainer_skipped", { fromState: "playing", positionBucket: bucket, surface: "web" }, "we-pos-skip"],
  ] as const) {
    const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, { eventType, explainerId: ex.explainerId, payload, clientEventId: id });
    assert.equal(r.status, 200, `${eventType}: ${JSON.stringify(r.body)}`);
  }
  const fetched = await inject(fam, "GET", `/api/learning/lesson-shell/${sessionId}/explainer`);
  assert.equal(fetched.status, 200, JSON.stringify(fetched.body));
  assert.equal(fetched.body.explainer.playback.state, "skipped");
  assert.equal(fetched.body.explainer.playback.progressMs, bucket * 1000, "the skip position is recorded as progress");

  await playThrough(fam, sessionId, narrated, "we-pos");
  const { outcomes } = await storedShell(sessionId);
  const outcome = outcomes.find((o) => o.stepId === narrated.id)!;
  assert.equal(outcome.practice, "guided");
  assert.equal(outcome.practiceReason, "worked_example_narrated", "the ledger now proves the narration was reached");
});

test("flag off (no explainer at all): the candidate step is independent and the answer route needs no ledger", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  try {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
    assert.equal(prep.body.explainer, undefined);
    const sessionId = prep.body.sessionId as string;
    const { lesson } = await storedShell(sessionId);
    const narrated = workedExampleCandidate(lesson)!;
    const verdict = await playThrough(fam, sessionId, narrated, "we-off");
    assert.equal(verdict.result, "correct");
    const { outcomes } = await storedShell(sessionId);
    assert.equal(outcomes.find((o) => o.stepId === narrated.id)!.practice, undefined);
    const graded = outcomes.filter((o) => o.result === "correct").length;
    const summary = await complete(fam, sessionId);
    assert.deepEqual(summary.independent, { solo: graded, supported: 0 });
  } finally {
    process.env[FLAG] = "true";
  }
});
