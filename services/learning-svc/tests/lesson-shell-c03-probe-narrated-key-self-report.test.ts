/**
 * C03 verifier probe (round 1) — the narrated worked-example key is ON THE
 * WIRE at prepare, and "independent" must not rest on the client's word.
 *
 * The pre-lesson explainer script is part of the prepare response, and its
 * `worked_example` scene narrates "The answer: <correct choice>" for the
 * first keyed guided step. C03's classification tags a later pass on that
 * step `practice: "guided"` ONLY when the playback ledger says the narration
 * was reached — and the ledger is written exclusively from client-posted
 * events (`explainer_played` / `explainer_paused` / `explainer_completed` /
 * `explainer_skipped`). So the same wire payload + no events (or the web
 * client's own honest "watched, then skipped the rest" sequence, which posts
 * `explainer_skipped` with `positionBucket: 0`) yields a hint-free SOLO
 * independent mastery record for the very item the learner was just told
 * the answer to.
 *
 * The assertion is remedy-agnostic: whichever fix lands (classify from the
 * server-side fact that the narrating script was served; grade the narrated
 * step as an ungraded demonstration; or narrate a transfer item instead of a
 * graded one), the narrated step's hint-free pass must never count as solo
 * independent mastery when the server has no evidence the narration was
 * NOT delivered.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";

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
  const [t] = await db.insert(tenants).values({ name: `c03probe-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Probe Parent", email: `c03p-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Pia Probe", email: `c03p-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Pia Probe", gradeLevel: "3" } as any)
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

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; outcomes: Array<Record<string, any>> }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return { lesson: shell.lesson as Lesson, outcomes: shell.state.outcomes };
}

/** Answer every step with the stored key (hint-free) up to and including `target`. */
async function playThrough(fam: Family, sessionId: string, target: Step, tag: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id,
      response: correctAnswerFor(step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `${tag}-${step.id}`,
    });
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true);
    if (step.id === target.id) return r.body;
  }
  assert.fail("target step not reached");
}

/**
 * The narrated graded step for a prepared session, or null when the served
 * script narrates no graded lesson step (a transfer-item remedy).
 */
async function narratedGradedStep(prep: { body: any }): Promise<{ step: Step; answerText: string } | null> {
  const worked = prep.body.explainer?.script?.scenes?.find((s: any) => s.kind === "worked_example");
  if (!worked?.narratedStepId) return null;
  const { lesson } = await storedShell(prep.body.sessionId);
  const step = lesson.steps.find((s) => s.id === worked.narratedStepId);
  const correct = step?.choices?.find((c) => c.correct);
  if (!step || !correct) return null;
  return { step, answerText: correct.t };
}

function assertNotSoloIndependent(outcome: Record<string, any>, summary: Record<string, any>, gradedOthers: number, label: string) {
  const countedAsIndependent =
    outcome.result === "correct" && outcome.hintsUsed === 0 && outcome.practice !== "guided" && (outcome.masteryDelta ?? 0) > 0;
  assert.equal(
    countedAsIndependent,
    false,
    `${label}: the narrated step's hint-free pass is recorded as INDEPENDENT solo mastery (practice=${outcome.practice}, result=${outcome.result}, masteryDelta=${outcome.masteryDelta})`,
  );
  assert.equal(summary.independent?.solo, gradedOthers, `${label}: summary.independent.solo must exclude the narrated step (${JSON.stringify(summary.independent)})`);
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

test("C03 probe: the narrated step's key travels in the prepare payload (explainer script), while the lesson step itself is keyless", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const narrated = await narratedGradedStep(prep);
  if (!narrated) return; // transfer-item remedy: nothing graded is narrated — nothing to leak
  const wireStep = (prep.body.lesson as Lesson).steps.find((s) => s.id === narrated.step.id)!;
  assert.equal((wireStep.choices ?? []).some((c) => "correct" in c), false, "A06: the wire step carries no key");
  // …but the SAME prepare payload spells the answer out in the script text.
  const payloadText = JSON.stringify(prep.body.explainer);
  assert.ok(payloadText.includes(`The answer: ${narrated.answerText}`), "the explainer script in the prepare response narrates the graded step's key");
});

test("C03 probe: no playback event at all → the narrated step's hint-free pass must not be solo independent mastery", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const narrated = await narratedGradedStep(prep);
  if (!narrated) return;

  // The client posts nothing: the server cannot know whether the narration
  // (already delivered in the prepare payload) was heard.
  const verdict = await playThrough(fam, sessionId, narrated.step, "c03p-none");
  assert.ok(verdict.result === "correct" || verdict.result === "accepted");
  const { outcomes } = await storedShell(sessionId);
  const outcome = outcomes.find((o) => o.stepId === narrated.step.id)!;
  const gradedOthers = outcomes.filter((o) => o.result === "correct" && o.hintsUsed === 0 && o.stepId !== narrated.step.id).length;
  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assertNotSoloIndependent(outcome, done.body.summary, gradedOthers, "no events");
});

test("C03 probe: the web client's honest 'played, watched, skipped the rest' sequence (skip posts positionBucket 0) → still not solo independent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const narrated = await narratedGradedStep(prep);
  if (!narrated) return;
  const explainerId = prep.body.explainer.explainerId as string;

  // Exactly what apps/web posts: beginExplainer → explainer_played @0; the
  // learner watches through the worked example, then taps skip →
  // skipExplainer("playing") posts explainer_skipped with positionBucket 0.
  for (const [eventType, payload, id] of [
    ["explainer_played", { positionBucket: 0, variant: "standard", surface: "web" }, "c03p-play"],
    ["explainer_skipped", { fromState: "playing", positionBucket: 0, surface: "web" }, "c03p-skip"],
  ] as const) {
    const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
      eventType,
      explainerId,
      payload,
      clientEventId: id,
    });
    assert.equal(r.status, 200, `${eventType}: ${JSON.stringify(r.body)}`);
  }

  const verdict = await playThrough(fam, sessionId, narrated.step, "c03p-skip");
  assert.ok(verdict.result === "correct" || verdict.result === "accepted");
  const { outcomes } = await storedShell(sessionId);
  const outcome = outcomes.find((o) => o.stepId === narrated.step.id)!;
  const gradedOthers = outcomes.filter((o) => o.result === "correct" && o.hintsUsed === 0 && o.stepId !== narrated.step.id).length;
  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assertNotSoloIndependent(outcome, done.body.summary, gradedOthers, "played+skipped@0");
});
