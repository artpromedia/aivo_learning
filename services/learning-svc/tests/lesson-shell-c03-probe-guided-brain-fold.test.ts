/**
 * C03 verifier probe (round 2) — the learning-svc completion rollup's
 * PROGRESS evidence must carry the guided/independent distinction, not only
 * the per-step mastery observation.
 *
 * Fix-2 made the web-local `foldShellMasteryIntoBrain` exclude guided passes
 * from the mastery ratio and publish the independence counts. On
 * learning-svc the completion route still computes
 * `correct = outcomes.filter(result === "correct")` and sends
 * `{ correct, attempted, ratio }` to brain-svc as the session's mastery
 * fold (`brain.mastery_projection.fold`, `proposeSessionMasteryToBrainState`)
 * and the same per-skill `correct` counts as the scaffold-fading evidence
 * (`brain.scaffold.apply_evidence`) — with the narrated step's guided pass
 * counted exactly like an independent one. Only the
 * `learning.mastery_observations` outbox (flag-gated) carries `supported`.
 *
 * Through the REAL routes against Postgres: prepare (explainer on), complete
 * the explainer, answer every step correctly (the narrated step is stamped
 * guided), complete — then read the brain command rows. The narrated step's
 * pass must not be counted as an independent correct in either command.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, workedExampleCandidate, type Lesson } from "@aivo/lesson-shell";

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
  const [t] = await db.insert(tenants).values({ name: `c03fold-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fold Parent", email: `c03f-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Finn Fold", email: `c03f-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Finn Fold", gradeLevel: "3" } as any)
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

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; outcomes: Array<Record<string, any>>; evidenceKey: string }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return {
    lesson: shell.lesson as Lesson,
    outcomes: shell.state.outcomes,
    // BX01: completion evidence is keyed on the lesson's primary GRAPH skill
    // when the served template declares one (display skillCode = fallback).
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

test("C03 probe: a guided (narrated) pass is not counted as an independent correct in the brain mastery fold or the scaffold evidence", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const ex = prep.body.explainer;
  assert.ok(ex?.script, "explainer attached (flag on)");
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson)!;
  assert.ok(narrated, "the served lesson has a narrated candidate");

  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/events`, {
    eventType: "explainer_completed",
    explainerId: ex.explainerId,
    payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
    clientEventId: "c03f-done",
  });
  assert.equal(done.status, 200, JSON.stringify(done.body));

  // Every step correct, hint-free — the whole lesson, so completion runs the rollup.
  for (const step of lesson.steps) {
    const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: step.id,
      response: correctAnswerFor(step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `c03f-${step.id}`,
    });
    assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
  }
  const { outcomes, evidenceKey } = await storedShell(sessionId);
  const narratedOutcome = outcomes.find((o) => o.stepId === narrated.id)!;
  assert.equal(narratedOutcome.practice, "guided", "precondition: the narrated step's pass is stamped guided");
  const graded = outcomes.filter((o) => o.result === "correct" || o.result === "incorrect" || o.result === "support");
  const independentCorrect = graded.filter((o) => o.result === "correct" && o.practice !== "guided").length;
  assert.ok(independentCorrect < graded.length, "the guided pass is one of the graded outcomes");

  const completed = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  assert.equal(completed.body.summary.independent.supported, 1, "the summary already preserves the distinction");

  // Owner commands ride the transactional outbox (`enqueueOwnerCommand` →
  // adaptive_event_outbox): aggregateType = command type, aggregateId = the
  // session, payload = the command envelope whose `payload` is the body.
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select({ commandType: adaptiveEventOutbox.aggregateType, envelope: adaptiveEventOutbox.payload })
    .from(adaptiveEventOutbox)
    .where(and(eq(adaptiveEventOutbox.learnerId, fam.learnerId), eq(adaptiveEventOutbox.aggregateId, sessionId)));
  const commands = rows.map((r: any) => ({ commandType: r.commandType, payload: (r.envelope as { payload?: unknown })?.payload ?? r.envelope }));
  const fold = commands.find((c: any) => c.commandType === "brain.mastery_projection.fold");
  assert.ok(fold, `brain.mastery_projection.fold enqueued for the session (${commands.map((c: any) => c.commandType).join(",")})`);
  const payload = fold.payload as { correct: number; attempted: number };
  // The narrated step was taught before it was asked: its pass is guided
  // practice and must not move subject mastery as an independent correct —
  // the rule the web-local fold applies (fix-2 F3) and the summary applies.
  assert.equal(
    payload.correct,
    independentCorrect,
    `brain fold counts the guided pass as an independent correct: correct=${payload.correct} attempted=${payload.attempted}, independent correct=${independentCorrect}, graded=${graded.length}`,
  );

  const scaffold = commands.find((c: any) => c.commandType === "brain.scaffold.apply_evidence");
  if (scaffold) {
    const evidence = (scaffold.payload as { evidence: Array<{ skillCode: string; attempted: number; correct: number; supports: number }> }).evidence;
    // BX01: scaffold evidence is keyed on the session's graph skill; the
    // narrated step has no constructId, so it lands on the primary key.
    const skill = evidence.find((e) => e.skillCode === evidenceKey);
    assert.ok(skill, "scaffold evidence carries the lesson's evidence key");
    const skillIndependentCorrect = graded.filter(
      (o) => o.result === "correct" && o.practice !== "guided",
    ).length;
    assert.equal(
      skill!.correct,
      skillIndependentCorrect,
      `scaffold-fading evidence counts the guided pass as an independent correct: ${JSON.stringify(skill)}`,
    );
  }
});
