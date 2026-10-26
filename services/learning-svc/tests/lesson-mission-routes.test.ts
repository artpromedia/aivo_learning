/**
 * D1 + D2 + requirement 9, end to end against a real Postgres (same harness as
 * lesson-shell.test.ts):
 *
 *   1. GET /api/learning/learners/:learnerId/mission derives every field from
 *      rows that exist, and returns null for every field no row supports,
 *      including the case where the underlying evidence is present but
 *      unusable (an unparseable due date is not a due date);
 *   2. the homeworkFirst rung, unreachable until the server knew about due
 *      dates, fires for an imminent teacher assignment;
 *   3. POST /api/learning/lesson-shell/:sessionId/response-method persists the
 *      learner's chosen method into durable shell state and refuses anything
 *      outside RESPONSE_METHODS;
 *   4. prepare with an explicit resumeSessionId resumes THAT session (a deep
 *      link needs no offer round-trip) and a stale id prepares a fresh lesson
 *      rather than erroring or resuming something else;
 *   5. every prepare response states the language it served, so an English
 *      serve to a Spanish learner is visible rather than silent.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, RESPONSE_METHODS, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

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
  parentId: string;
  parentToken: string;
}

/** Seed a family with an approved brain, completed baseline and a premium plan. */
async function seedFamily(opts: { baseline?: boolean } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const baseline = opts.baseline ?? true;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  const [t] = await db.insert(tenants).values({ name: `mission-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Mission Parent", email: `mission-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ada Mission", email: `mission-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Ada Mission", gradeLevel: "3" } as any)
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
  if (baseline) {
    await db.insert(learnerProfiles).values({
      learnerId: learner.id,
      tenantId: t.id,
      thetaPlacement: 0.1,
      subjectThetas: { math: 0.1 },
    } as any);
  }
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);

  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentId: parent.id, parentToken };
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

async function mission(fam: Family) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${fam.learnerId}/mission`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, step: Step, tag: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {
      stepId: step.id,
      response: correctAnswerFor(step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `${tag}-${step.id}`,
    },
  });
  return { status: res.statusCode, body: res.json() };
}

/** The durable shell blob straight from the row, for persistence assertions. */
async function shellStateOf(sessionId: string): Promise<Record<string, any>> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row?.sessionData as any)?.lessonShell?.state ?? {};
}

/** The STORED (keyed) steps: the wire lesson is projected keyless (A06), so
 *  `correctAnswerFor` only means "correct" against the row. */
async function storedSteps(sessionId: string): Promise<Step[]> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.lesson.steps as Step[];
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

test("a learner with no history gets an honest chooseTutor mission", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { status, body } = await mission(fam);
  assert.equal(status, 200);
  const m = body.mission;
  assert.equal(m.kind, "chooseTutor");
  assert.equal(m.nextExpectedAction, "choose_tutor");
  assert.equal(m.resumeSessionId, null);
  assert.equal(m.currentStepIndex, null);
  assert.equal(m.totalSteps, null);
  assert.equal(m.dueAt, null);
  assert.equal(m.dueSource, null);
  assert.equal(m.estimatedMinutesRemaining, null);
  assert.equal(m.recommendationReasonCode, null);
});

test("the mission carries the real step cursor of a resumable run", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const lesson = prep.body.lesson;

  // A session parked on the welcome step is not resumable (isResumable
  // requires a cursor past step 0), so the mission must not offer a resume.
  const beforeAnswers = (await mission(fam)).body.mission;
  assert.equal(beforeAnswers.kind, "start");
  assert.equal(beforeAnswers.resumeSessionId, null);
  assert.equal(beforeAnswers.currentStepIndex, null);
  assert.equal(beforeAnswers.tutorSlug, "nova");

  const steps = await storedSteps(sessionId);
  for (let i = 0; i < 2; i++) {
    const res = await answer(fam, sessionId, steps[i], "mission");
    assert.equal(res.status, 200, JSON.stringify(res.body));
  }

  const m = (await mission(fam)).body.mission;
  assert.equal(m.kind, "continue");
  assert.equal(m.nextExpectedAction, "resume_step");
  assert.equal(m.resumeSessionId, sessionId);
  assert.equal(m.currentStepIndex, 2);
  assert.equal(m.totalSteps, lesson.steps.length);
  assert.equal(m.title, lesson.title);
  assert.ok(m.lastActivityAt, "lastActivityAt comes from the durable activity clock");
  // The lesson script carries no timing, so no estimate is invented.
  assert.equal(m.estimatedMinutesRemaining, null);
  assert.equal(m.whyKey, "resumeSaved");
  assert.deepEqual(m.whyParams, { step: "3", total: String(lesson.steps.length) });
  // The prepare path recorded a next-action decision, so the reason is real.
  assert.ok(
    m.recommendationReasonCode === null || typeof m.recommendationReasonCode === "string",
    "reason code is either a closed code or an honest null",
  );
});

test("an imminent teacher due date reaches the homeworkFirst rung; an unparseable one does not", { skip: SKIP }, async () => {
  const { teacherLessonAssignments, users } = await import("@aivo/db");
  const fam = await seedFamily();
  const [teacher] = await db
    .insert(users)
    .values({
      tenantId: fam.tenantId,
      name: "Mission Teacher",
      email: `mission-t-${randomUUID()}@test.local`,
      role: "TEACHER",
    } as any)
    .returning();

  // Junk in the varchar column must not become a due date.
  await db.insert(teacherLessonAssignments).values({
    tenantId: fam.tenantId,
    teacherId: teacher.id,
    title: "Unparseable",
    subject: "Mathematics",
    status: "active",
    dueDate: "sometime next week",
    learnerIds: [fam.learnerId],
  } as any);
  const junkOnly = (await mission(fam)).body.mission;
  assert.equal(junkOnly.dueAt, null);
  assert.equal(junkOnly.dueSource, null);
  assert.notEqual(junkOnly.kind, "homeworkFirst");

  await db.insert(teacherLessonAssignments).values({
    tenantId: fam.tenantId,
    teacherId: teacher.id,
    title: "Fractions practice",
    subject: "Mathematics",
    status: "active",
    dueDate: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
    learnerIds: [fam.learnerId],
  } as any);

  const m = (await mission(fam)).body.mission;
  assert.equal(m.kind, "homeworkFirst");
  assert.equal(m.nextExpectedAction, "open_homework");
  assert.equal(m.dueSource, "teacher_assignment");
  assert.ok(m.dueAt, "the parsed due instant travels with the mission");
  assert.equal(m.whyKey, "dueSoon");
});

test("the response method persists into durable shell state and refuses unknown methods", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId as string;

  const before = await shellStateOf(sessionId);
  assert.equal(before.responseMethod, undefined, "no method is assumed for the learner");

  for (const method of RESPONSE_METHODS) {
    const res = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/response-method`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { method },
    });
    assert.equal(res.statusCode, 200, `${method} -> ${res.body}`);
    assert.deepEqual(res.json(), { accepted: true, method });
    assert.equal((await shellStateOf(sessionId)).responseMethod, method);
  }

  const bad = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/response-method`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { method: "telepathy" },
  });
  assert.equal(bad.statusCode, 400);
  // The refusal leaves the learner's last real choice in place.
  assert.equal((await shellStateOf(sessionId)).responseMethod, RESPONSE_METHODS[RESPONSE_METHODS.length - 1]);

  // The change is logged like every other support event.
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, asc, eq } = await import("drizzle-orm");
  // Ordered explicitly: physical row order is not insertion order on a
  // reused cluster, and "the last change wins" is the assertion.
  const events = await db
    .select()
    .from(lessonShellEvents)
    .where(and(
      eq(lessonShellEvents.lessonSessionId, sessionId),
      eq(lessonShellEvents.eventType, "response_method_changed"),
    ))
    .orderBy(asc(lessonShellEvents.createdAt));
  assert.equal(events.length, RESPONSE_METHODS.length);
  assert.deepEqual(
    events.map((e) => e.payload?.to),
    [...RESPONSE_METHODS],
  );
});

test("a deep link resumes the EXACT session; a stale link prepares fresh", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId as string;
  const lesson = prep.body.lesson;
  const steps = await storedSteps(sessionId);
  for (let i = 0; i < 3; i++) {
    const res = await answer(fam, sessionId, steps[i], "deep");
    assert.equal(res.status, 200, JSON.stringify(res.body));
  }

  // No offer round-trip: the resume target is enough.
  const resumed = await prepare(fam, { resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready");
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.stepIndex, 3);
  assert.equal(resumed.body.lesson.title, lesson.title);

  // A link to a session that no longer exists prepares a new lesson rather
  // than erroring, and never silently opens a different saved session.
  const stale = await prepare(fam, { resumeSessionId: randomUUID() });
  assert.equal(stale.status, 200);
  assert.equal(stale.body.status, "ready");
  assert.notEqual(stale.body.sessionId, sessionId);
  assert.equal(stale.body.stepIndex, 0);
});

test("every prepare response states the language it served", { skip: SKIP }, async () => {
  const { languageProfiles } = await import("@aivo/db");

  const english = await seedFamily();
  const plain = await prepare(english);
  assert.equal(plain.body.status, "ready");
  assert.deepEqual(
    {
      requestedLocale: plain.body.languageState.requestedLocale,
      servedLocale: plain.body.languageState.servedLocale,
      fallbackApplied: plain.body.languageState.fallbackApplied,
    },
    { requestedLocale: "en", servedLocale: "en", fallbackApplied: false },
  );

  // A client hint is recorded but never becomes the instructional answer.
  const hinted = await prepare(english, { locale: "es", startFresh: true });
  assert.equal(hinted.body.languageState.clientLocale, "es");
  assert.equal(hinted.body.languageState.requestedLocale, "en");
  assert.equal(hinted.body.languageState.fallbackApplied, false);

  // A learner whose stored instructional axis is Spanish is served English,
  // and the response says so instead of implying a Spanish lesson.
  const spanish = await seedFamily();
  await db.insert(languageProfiles).values({
    learnerId: spanish.learnerId,
    primaryLanguage: "es",
    preferredInstructionLanguage: "es",
    followFamilyDefault: false,
  } as any);
  const served = await prepare(spanish);
  assert.equal(served.body.status, "ready");
  assert.equal(served.body.languageState.requestedLocale, "es");
  assert.equal(served.body.languageState.servedLocale, "en");
  assert.equal(served.body.languageState.fallbackApplied, true);
  assert.equal(served.body.languageState.source, "learnerOverride");

  // The state is on setup outcomes too: there is no prepare response shape
  // without it, which is what makes a silent fallback impossible.
  const noBaseline = await seedFamily({ baseline: false });
  const gated = await prepare(noBaseline);
  assert.equal(gated.body.status, "baseline_required");
  assert.equal(gated.body.languageState.servedLocale, "en");
  assert.equal(gated.body.languageState.fallbackApplied, false);
});

test("copy rule: the start rung says 'your class' only when the decision's own session binds the class objective", { skip: SKIP }, async () => {
  // The sequencer writes canonical-target-focus for ANY focus set, so the
  // reason code alone is not the class's goal: the decision's lesson session
  // (persisted provenance, tenant-scoped) must carry a class-claiming binding.
  const { lessonSessions, adaptiveNextActionDecisions } = await import("@aivo/db");
  const cases: Array<{ label: string; source: string; prov: Record<string, unknown>; whyKey: string; code: string }> = [
    {
      // BX08: a break-day skill-graph preview — the planner refused the class claim.
      label: "break-day preview",
      source: "teacher_uploaded_plan",
      prov: {
        unit: "Multi-digit addition",
        breakTarget: { mode: "holiday_prep", previewBand: "4", nextTermSource: "skill_graph" },
        breakPreview: { mode: "holiday_prep", previewBand: "4", classClaimAllowed: false },
        objectiveBinding: { state: "bound", classClaimAllowed: false },
      },
      whyKey: "nextSkill",
      code: "next_in_sequence",
    },
    {
      // BX10: the state's next standard set the focus on the ZIP tier.
      label: "state-standard focus",
      source: "jurisdictional_curriculum",
      prov: { stateStandard: { code: "3.NF.A.1", crosswalkCodes: ["3.NF.A.1"] }, objectiveBinding: { state: "bound", classClaimAllowed: true } },
      whyKey: "nextSkill",
      code: "next_in_sequence",
    },
    { label: "no binding", source: "teacher_uploaded_plan", prov: { unit: "Fractions" }, whyKey: "nextSkill", code: "next_in_sequence" },
    {
      label: "bound to the class objective",
      source: "teacher_uploaded_plan",
      prov: { unit: "Fractions", objectiveBinding: { state: "bound", classClaimAllowed: true } },
      whyKey: "classGoal",
      code: "class_goal_focus",
    },
  ];
  for (const c of cases) {
    const fam = await seedFamily();
    const [session] = await db
      .insert(lessonSessions)
      .values({
        tenantId: fam.tenantId,
        learnerId: fam.learnerId,
        tutorSku: "math-tutor",
        subject: "math",
        status: "COMPLETED",
        curriculumSource: c.source,
        curriculumProvenance: c.prov,
        sessionData: { lessonShell: { tutorSlug: "nova" } },
      } as any)
      .returning();
    await db.insert(adaptiveNextActionDecisions).values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      lessonSessionId: session.id,
      subjectId: "math",
      tutorKey: "nova",
      sequencerVersion: "test",
      plannerVersion: "test",
      selectionReasonCodes: ["canonical-target-focus", "topological-order-first-eligible"],
      deliveryLevel: "3",
      gradeTarget: "3",
    } as any);
    const m = (await mission(fam)).body.mission;
    assert.equal(m.kind, "start", c.label);
    assert.equal(m.whyKey, c.whyKey, c.label);
    assert.equal(m.recommendationReasonCode, c.code, c.label);
  }
});
