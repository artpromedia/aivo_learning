/**
 * Adaptive Lesson Shell runtime — DB-backed integration tests.
 *
 * Proves against a real Postgres (same harness as usage-ledger.test.ts):
 *   1. prepare returns a composed six-stage lesson (never a chat prompt) for
 *      an entitled learner with an approved brain + completed baseline;
 *   2. the explicit setup states fire server-side: missing_brain (no row and
 *      pending approval), baseline_required, subscription_needed (Free plan ×
 *      non-core tutor), weekly_limit_reached (exhausted pool);
 *   3. the scoring ladder is server-authoritative: full credit first try,
 *      hint reveal + retry on wrong #1, solve-together with partial credit on
 *      wrong #2, idempotent replay by (stepId, clientEventId);
 *   4. completion persists the one-payload SessionSummary, marks the session
 *      COMPLETED, and a duplicate complete does not double-fold;
 *   5. pause → prepare offers resume → resume lands on the saved step.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT, initKeys } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys: init } = await import("@aivo/security");
  await init();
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

/** Seed a family with an approved brain, completed baseline and (optionally) a premium subscription. */
async function seedFamily(
  opts: { brain?: "approved" | "pending" | "none"; baseline?: boolean; plan?: "premium" | "free" } = {},
): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const brain = opts.brain ?? "approved";
  const baseline = opts.baseline ?? true;
  const plan = opts.plan ?? "premium";
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  const [t] = await db.insert(tenants).values({ name: `shell-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Shell Parent", email: `shell-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Maya Shell", email: `shell-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Maya Shell", gradeLevel: "3" } as any)
    .returning();

  if (brain !== "none") {
    await db.insert(brainStates).values({
      tenantId: t.id,
      learnerId: learner.id,
      masteryLevels: { math: 0.62 },
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: { grade_band: "3" },
      approvalStatus: brain === "approved" ? "approved" : "pending_parent_review",
      version: 1,
    } as any);
  }
  if (baseline) {
    await db.insert(learnerProfiles).values({
      learnerId: learner.id,
      tenantId: t.id,
      thetaPlacement: 0.1,
      subjectThetas: { math: 0.1 },
    } as any);
  }
  if (plan === "premium") {
    await db.insert(subscriptions).values({
      tenantId: t.id,
      userId: parent.id,
      plan: "premium",
      stripeStatus: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    } as any);
  }

  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function prepare(fam: Family, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

/**
 * The STORED (keyed) lesson. The wire lesson a client receives is projected
 * through `projectLessonForClient` (A06): no `choices[].correct`, no
 * `answer`, so a correct response can only be derived from the row.
 */
async function storedLesson(sessionId: string): Promise<any> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.lesson;
}

/** Answer every remaining step correctly until the lesson completes. */
async function playThrough(fam: Family, sessionId: string, fromIndex: number) {
  const lesson = await storedLesson(sessionId);
  for (let i = fromIndex; i < lesson.steps.length; i++) {
    const step = lesson.steps[i];
    const payload = responseFor(step);
    const { status, body } = await answer(fam, sessionId, {
      stepId: step.id,
      response: payload,
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `play-${sessionId}-${step.id}`,
    });
    assert.equal(status, 200, `answer ${step.id} -> ${JSON.stringify(body)}`);
    if (body.completed) return body;
  }
  assert.fail("lesson never completed");
}

/**
 * A correct answer, from the shell's OWN inverse of its scoring rules, for a
 * STORED step (on a projected wire step it degrades to a guess).
 *
 * This used to be a local approximation that knew nothing about
 * scene-backed steps or `move`: a scene step fell through to
 * `{ acknowledged: true }`, which the answer route rejects, surfacing as an
 * unexplained 409 step_out_of_order several steps later. Deriving it from
 * `@aivo/lesson-shell` means a new step kind cannot silently degrade this
 * suite into submitting empty responses.
 */
function responseFor(step: any): Record<string, unknown> {
  return correctAnswerFor(step as Step) as Record<string, unknown>;
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("prepare composes a six-stage lesson for an entitled learner (never a chat prompt)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { status, body } = await prepare(fam);
  assert.equal(status, 200);
  assert.equal(body.status, "ready", JSON.stringify(body));
  assert.ok(body.sessionId);
  assert.equal(body.tutor.name, "Nova");
  const stages = new Set(body.lesson.steps.map((s: any) => s.stage));
  for (const stage of ["ready", "learn", "guided", "practice", "show", "reflect"]) {
    assert.ok(stages.has(stage), `missing stage ${stage}`);
  }
  assert.equal(body.lesson.steps[0].kind, "welcome");
  assert.ok(body.lesson.objective.length > 0);
  assert.ok(body.renderProfile, "render profile present");
  assert.ok(!JSON.stringify(body.renderProfile).match(/diagnos|iep|functioning/i), "no clinical labels in render profile");
});

test("prepare fires explicit setup states server-side", { skip: SKIP }, async () => {
  const noBrain = await seedFamily({ brain: "none" });
  assert.equal((await prepare(noBrain)).body.status, "missing_brain");

  const pending = await seedFamily({ brain: "pending" });
  const pendingRes = await prepare(pending);
  assert.equal(pendingRes.body.status, "missing_brain");
  assert.equal(pendingRes.body.stateContext?.reason, "pending_parent_approval");

  const noBaseline = await seedFamily({ baseline: false });
  assert.equal((await prepare(noBaseline)).body.status, "baseline_required");

  // Free plan: Nova (core math) is allowed; Cadence (music) is not in plan.
  const free = await seedFamily({ plan: "free" });
  const cadence = await prepare(free, { tutorSlug: "cadence" });
  assert.equal(cadence.body.status, "subscription_needed");
  assert.ok(cadence.body.stateContext?.reason, "denial reason carried");
  const nova = await prepare(free, { tutorSlug: "nova" });
  assert.equal(nova.body.status, "ready");
  assert.equal(nova.body.usage?.usageLimited, true, "Free plan sessions are metered");
});

test("unknown tutor is a 404, not a fallback chat", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { status } = await prepare(fam, { tutorSlug: "not-a-tutor" });
  assert.equal(status, 404);
});

test("scoring ladder: full credit, hint retry, solve-together, idempotent replay", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const lesson = prep.body.lesson;

  // welcome + checkin accepted
  let r = await answer(fam, sessionId, { stepId: lesson.steps[0].id, response: { acknowledged: true }, hintsUsed: 0, inputMode: "tap", clientEventId: "e-w" });
  assert.equal(r.body.result, "accepted");
  r = await answer(fam, sessionId, { stepId: lesson.steps[1].id, response: { choiceIndex: 1 }, hintsUsed: 0, inputMode: "tap", clientEventId: "e-c" });
  assert.equal(r.body.result, "accepted");

  // n3 warm-up mcq: the keyed choice (served position from the row) → full credit + star.
  const warmup = lesson.steps[2];
  const warmupKey = (await storedLesson(sessionId)).steps[2].choices.findIndex((c: any) => c.correct);
  r = await answer(fam, sessionId, { stepId: warmup.id, response: { choiceIndex: warmupKey }, hintsUsed: 0, inputMode: "tap", clientEventId: "e-1" });
  assert.equal(r.body.result, "correct");
  assert.equal(r.body.stars, 1);
  assert.equal(r.body.advance, true);

  // Idempotent replay: same clientEventId returns a verdict without re-scoring.
  const replay = await answer(fam, sessionId, { stepId: warmup.id, response: { choiceIndex: warmupKey }, hintsUsed: 0, inputMode: "tap", clientEventId: "e-1" });
  assert.equal(replay.body.stars, 1, "replay must not double-award stars");

  // teach step accepted
  r = await answer(fam, sessionId, { stepId: lesson.steps[3].id, response: { acknowledged: true }, hintsUsed: 0, inputMode: "tap", clientEventId: "e-t" });
  assert.equal(r.body.result, "accepted");

  // n5 guided: wrong #1 → hint reveal, no advance; wrong #2 → support + advance.
  // The wire step carries no key, so "a wrong choice" comes from the row.
  const guided = (await storedLesson(sessionId)).steps[4];
  assert.equal(guided.id, lesson.steps[4].id);
  const wrongIdx = guided.choices.findIndex((c: any) => !c.correct);
  r = await answer(fam, sessionId, { stepId: guided.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "e-2" });
  assert.equal(r.body.result, "incorrect");
  assert.equal(r.body.advance, false);
  assert.ok(r.body.revealHint, "wrong #1 auto-reveals hint 1");
  assert.ok(!/wrong|fail|incorrect/i.test(r.body.feedback), "soft language only");

  r = await answer(fam, sessionId, { stepId: guided.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "e-3" });
  assert.equal(r.body.result, "support");
  assert.equal(r.body.advance, true);
  assert.ok(r.body.revealAnotherWay, "solve-together opens another way");
  assert.ok(r.body.masteryDelta > 0, "quarter credit still moves mastery");
});

test("completion persists the SessionSummary once and marks the session COMPLETED", { skip: SKIP }, async () => {
  const { lessonSessions, lessonSessionSummaries, adaptiveEventOutbox } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;

  const final = await playThrough(fam, sessionId, 0);
  assert.equal(final.completed, true);

  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/complete`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 200);
  const summary = res.json().summary;
  assert.equal(summary.tutorName, "Nova");
  assert.equal(summary.lesson, "Comparing fractions");
  assert.equal(summary.completed, true);
  assert.ok(summary.masteryTo >= summary.masteryFrom);
  assert.ok(Array.isArray(summary.flagsUsed) && summary.flagsUsed.length > 0);

  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  assert.equal(row.status, "COMPLETED");

  // F05: the durable learning effects committed WITH the claim — the
  // outbox rows exist under their deterministic idempotency keys.
  const effectKeys = [
    `mastery-signals:${sessionId}`,
    `brain-cmd:mastery-fold:${sessionId}:math`,
    `brain-cmd:scaffold:${sessionId}`,
  ];
  const outboxRows = await db
    .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, effectKeys));
  assert.deepEqual(
    outboxRows.map((r: { idempotencyKey: string }) => r.idempotencyKey).sort(),
    [...effectKeys].sort(),
    "completion enqueued every durable evidence hop atomically",
  );

  // Duplicate complete: no second summary row, no error.
  const again = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/complete`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(again.statusCode, 200);
  const summaries = await db
    .select()
    .from(lessonSessionSummaries)
    .where(eq(lessonSessionSummaries.lessonSessionId, sessionId));
  assert.equal(summaries.length, 1, "exactly one summary row per session");

  // …and no duplicated outbox row either (claim semantics + idempotency keys).
  const outboxAgain = await db
    .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, effectKeys));
  assert.equal(outboxAgain.length, effectKeys.length, "exactly one outbox row per effect key");

  // The summary read endpoints serve the dashboards.
  const read = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/summaries/${fam.learnerId}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(read.statusCode, 200);
  assert.equal(read.json().length, 1);
});

test("pause → resume offer → resume lands on the saved step (7-day window)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const lesson = await storedLesson(sessionId);

  // Answer the first three steps, then exit-and-save.
  for (let i = 0; i < 3; i++) {
    await answer(fam, sessionId, {
      stepId: lesson.steps[i].id, response: responseFor(lesson.steps[i]),
      hintsUsed: 0, inputMode: "tap", clientEventId: `res-${i}`,
    });
  }
  const pause = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/pause`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(pause.statusCode, 200);

  const offer = await prepare(fam);
  assert.equal(offer.body.status, "resume");
  assert.equal(offer.body.resume.sessionId, sessionId);
  assert.equal(offer.body.resume.stepIndex, 3);

  const resumed = await prepare(fam, { resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready");
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.stepIndex, 3);

  // startFresh archives the old attempt and prepares a new session.
  const fresh = await prepare(fam, { startFresh: true });
  assert.equal(fresh.body.status, "ready");
  assert.notEqual(fresh.body.sessionId, sessionId);
});

test("an exhausted Free weekly pool prepares as weekly_limit_reached", { skip: SKIP }, async () => {
  const { resolveSessionAccess, reserve, completeUsage } = await import("@aivo/entitlement-runtime");
  const { usageWeekKey } = await import("@aivo/billing-entitlements");
  const fam = await seedFamily({ plan: "free" });

  // Burn the whole 3600s pool through the real ledger (reserve → complete).
  const { access } = await resolveSessionAccess(db, {
    learnerId: fam.learnerId, tenantId: fam.tenantId, tutorKey: "nova", subjectId: "math" as any, requestedAt: new Date(),
  });
  assert.equal(access.allowed, true);
  const reservation = await reserve(db, {
    learnerId: fam.learnerId, tenantId: fam.tenantId,
    planId: access.planId, planVersion: access.planVersion,
    subjectId: "math" as any, tutorKey: "nova",
    week: usageWeekKey(new Date()), requestedSeconds: 3600, sourcePlatform: "learner_app",
  });
  await completeUsage(db, { sessionId: reservation.sessionId, finalActiveSeconds: 3600 });

  const blocked = await prepare(fam, { tutorSlug: "nova" });
  assert.equal(blocked.body.status, "weekly_limit_reached", JSON.stringify(blocked.body));
  assert.ok(blocked.body.stateContext?.resetsAt, "reset day is surfaced for the celebration copy");
});

test("homework intake routes to the subject tutor and homework mode uses the guided template", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const intake = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/homework/intake",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, text: "Circle the bigger fraction: 1/3 or 1/4" },
  });
  assert.equal(intake.statusCode, 200);
  assert.equal(intake.json().tutorSlug, "nova");

  const prep = await prepare(fam, { mode: "homework" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  assert.equal(prep.body.lesson.steps[0].kind, "intake");
  assert.match(prep.body.lesson.why, /won.t do it for you/i);
});

test("tutor registry endpoint exposes all 14 shells + homework mode", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const res = await app.inject({
    method: "GET",
    url: "/api/learning/lesson-shell/tutors",
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.tutors.length, 14);
  assert.equal(body.homework.slug, "homework");
});
