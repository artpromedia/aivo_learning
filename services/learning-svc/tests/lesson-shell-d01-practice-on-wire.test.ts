/**
 * D01 §1 (fix round 1, verify-0 F3) — the server's practice classification
 * travels on the answer wire, through the REAL routes against a real
 * Postgres (same harness as lesson-shell-worked-example-practice.test.ts).
 *
 * C03 stamps the durable outcome of the narrated worked-example step
 * `practice: "guided"` ("scaffolded work: counted, never credited") while
 * the verdict itself keeps `result: "correct"` and `masteryDelta > 0`. A
 * client that derived mastery credit from those two fields would present
 * guided practice as "Verified · counts toward mastery". So:
 *   1. the narrated step's ORIGINAL answer response carries
 *      `practice: "guided"`, while every independent step's response
 *      carries no guided classification (`null`);
 *   2. the lost-response REPLAY of the same attempt key carries the same
 *      `practice: "guided"` verbatim (snapshotted on the verdict receipt
 *      row), with `replayed: true` and the SAME receipt.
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
  const [t] = await db.insert(tenants).values({ name: `d01wire-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Wire Parent", email: `d01wire-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Wren Wire", email: `d01wire-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Wren Wire", gradeLevel: "3" } as any)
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

test("the narrated step's verdict carries practice='guided' on the wire — on the original AND on the same-key replay — while independent steps carry none", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  assert.ok(ex?.script, "explainer attached (flag on)");
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson)!;
  assert.ok(narrated, "the served lesson has a narrated worked-example step");

  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_completed",
    explainerId: ex.explainerId,
    payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
    clientEventId: "d01w-done",
  });
  assert.equal(done.status, 200, JSON.stringify(done.body));

  // Play through to the narrated step; every independent verdict on the way
  // carries NO guided classification, the narrated one carries it.
  let narratedVerdict: Record<string, any> | null = null;
  let independentVerdicts = 0;
  for (const step of lesson.steps) {
    const key = `d01w-${step.id}`;
    const r = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, key);
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.replayed, false, `${step.id}: a fresh commit`);
    assert.ok(r.body.receipt?.receiptId, `${step.id}: the receipt landed`);
    if (step.id === narrated.id) {
      narratedVerdict = r.body;
      break;
    }
    assert.ok(r.body.practice == null, `${step.id} is independent on the wire: ${JSON.stringify(r.body.practice)}`);
    independentVerdicts += 1;
  }
  assert.ok(narratedVerdict, "the narrated step was reached");
  assert.ok(independentVerdicts > 0, "at least one independent step answered on the way");

  // 1. The original: correct, credited by the score, classified guided on the wire.
  assert.equal(narratedVerdict!.result, "correct");
  assert.ok(narratedVerdict!.masteryDelta > 0, "the score itself is untouched (C03)");
  assert.equal(narratedVerdict!.receipt.eventType, "answer_correct");
  assert.equal(narratedVerdict!.practice, "guided", `F3: the wire must say guided: ${JSON.stringify(narratedVerdict)}`);
  const { outcomes } = await storedShell(sessionId);
  assert.equal(outcomes.find((o) => o.stepId === narrated.id)!.practice, "guided", "the durable outcome agrees");

  // 2. The lost-response replay of the SAME key: verbatim, same receipt, still guided.
  const replay = await answer(fam, sessionId, narrated, correctAnswerFor(narrated) as Record<string, unknown>, `d01w-${narrated.id}`);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.receipt.receiptId, narratedVerdict!.receipt.receiptId, "the ORIGINAL receipt");
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.masteryDelta, narratedVerdict!.masteryDelta);
  assert.equal(replay.body.practice, "guided", `F3: the replay must carry the classification verbatim: ${JSON.stringify(replay.body)}`);
  const after = await storedShell(sessionId);
  assert.equal(after.outcomes.filter((o) => o.stepId === narrated.id).length, 1, "one attempt, never a second");
});

test("without a served explainer (flag off) the wire carries no guided classification", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  try {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
    const sessionId = prep.body.sessionId as string;
    assert.ok(!prep.body.explainer, "no explainer served");
    const { lesson } = await storedShell(sessionId);
    const first = lesson.steps[0]!;
    const r = await answer(fam, sessionId, first, correctAnswerFor(first) as Record<string, unknown>, `d01w-off-${first.id}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.practice == null, `independent on the wire: ${JSON.stringify(r.body.practice)}`);
  } finally {
    process.env[FLAG] = "true";
  }
});
