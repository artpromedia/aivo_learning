/**
 * GL-F08 regression suite: the role task feed produces REAL tasks, and
 * reports honestly about the kinds it cannot.
 *
 * Each home's priority resolver was fed fixed false/zero inputs because
 * nothing produced the tasks behind them:
 *
 *   teacher    reviewQueueCount / classStartingSoon — undefined/false (web),
 *              0/false (mobile);
 *   therapist  accessException, sessionWithinHour, goalAtReviewThreshold,
 *              iepInputRequested — all hardcoded `false`;
 *   caregiver  observationRequested — hardcoded `false`.
 *
 * So those rungs were unreachable, AND a home that could not read its tasks
 * looked identical to one with no tasks. These pin the real producers and the
 * coverage verdicts that keep the distinction.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const DAY = 86_400_000;
const HOUR = 3_600_000;

interface Harness {
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  teacherId: string;
  therapistId: string;
  caregiverId: string;
  learnerId: string;
  therapistLinkId: string;
  quizId: string;
}

async function seed(): Promise<Harness> {
  const { provisionTestDatabase } = await import("@aivo/db");
  const { tenants, users, learners, learnerTeachers, learnerTherapists, teacherQuizzes } =
    await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  const { db, teardown } = await provisionTestDatabase();
  const tenantId = randomUUID();
  const teacherId = randomUUID();
  const therapistId = randomUUID();
  const caregiverId = randomUUID();
  const parentId = randomUUID();
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();

  await db.insert(tenants).values({ id: tenantId, name: "Tasks Tenant", slug: `tt-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: teacherId, tenantId, email: `te-${teacherId.slice(0, 8)}@example.test`, name: "T. Teacher", role: "TEACHER" },
    { id: therapistId, tenantId, email: `th-${therapistId.slice(0, 8)}@example.test`, name: "T. Therapist", role: "THERAPIST" },
    { id: caregiverId, tenantId, email: `cg-${caregiverId.slice(0, 8)}@example.test`, name: "C. Giver", role: "CAREGIVER" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
    { id: learnerUserId, tenantId, email: null, name: "A. Learner", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "A. Learner", parentId });

  // Teacher and caregiver are both care-team links on this learner.
  await db.insert(learnerTeachers).values([
    {
      id: randomUUID(), tenantId, learnerId, teacherUserId: teacherId, invitedBy: parentId,
      teacherEmail: `te-${teacherId.slice(0, 8)}@example.test`, status: "ACCEPTED",
    },
    {
      id: randomUUID(), tenantId, learnerId, teacherUserId: caregiverId, invitedBy: parentId,
      teacherEmail: `cg-${caregiverId.slice(0, 8)}@example.test`, status: "ACCEPTED",
    },
  ]);
  const therapistLinkId = randomUUID();
  await db.insert(learnerTherapists).values({
    id: therapistLinkId, tenantId, learnerId, therapistUserId: therapistId, invitedBy: parentId,
    therapistEmail: `th-${therapistId.slice(0, 8)}@example.test`,
    specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED",
  });

  const quizId = randomUUID();
  await db.insert(teacherQuizzes).values({
    id: quizId, tenantId, teacherUserId: teacherId, title: "Fractions check", subject: "math", status: "published",
  });

  return { db, teardown, tenantId, teacherId, therapistId, caregiverId, learnerId, therapistLinkId, quizId };
}

async function build(
  h: Harness,
  role: "teacher" | "therapist" | "caregiver",
  now?: Date,
  timeZone?: string,
) {
  const { buildRoleTaskFeed } = await import("../src/lib/role-tasks.js");
  const { dayRangeInZone } = await import("../src/lib/therapy.js");
  const viewerUserId =
    role === "teacher" ? h.teacherId : role === "therapist" ? h.therapistId : h.caregiverId;
  return buildRoleTaskFeed({
    db: h.db,
    role,
    viewerUserId,
    tenantId: h.tenantId,
    now,
    day: timeZone ? dayRangeInZone(now ?? new Date(), timeZone, "user_profile") : undefined,
  });
}

/**
 * A homework row as the schema actually requires it: `homework_mode` is NOT
 * NULL with no default, and `status` is the `homework_status` enum, whose
 * members are UPPERCASE.
 */
function assignment(learnerId: string, over: Record<string, unknown> = {}) {
  return {
    learnerId,
    subject: "math",
    homeworkMode: "STANDARD" as const,
    status: "READY" as const,
    createdAt: new Date(),
    ...over,
  };
}

const verdict = (feed: any, kind: string) =>
  feed.coverage.find((c: any) => c.kind === kind)?.verdict;
const ofKind = (feed: any, kind: string) => feed.tasks.filter((t: any) => t.kind === kind);

// ── teacher grading queue ─────────────────────────────────────────────────

test("an ungraded submission becomes a REAL grading task", { skip: SKIP }, async () => {
  const h = await seed();
  const { quizSubmissions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const submissionId = randomUUID();
  await h.db.insert(quizSubmissions).values({
    id: submissionId, tenantId: h.tenantId, quizId: h.quizId, learnerId: h.learnerId,
    status: "submitted", submittedAt: new Date(Date.now() - HOUR), gradedAt: null,
  });

  const feed = await build(h, "teacher");
  assert.equal(verdict(feed, "grading_due"), "available");
  const tasks = ofKind(feed, "grading_due");
  // Pre-fix: reviewQueueCount was undefined (web) / 0 (mobile).
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].subjectId, submissionId);
  assert.equal(tasks[0].learnerName, "A. Learner");
  // The EXACT submission, not the grading landing page.
  const action = tasks[0].actions.find((a: any) => a.primary);
  assert.match(action.href, new RegExp(submissionId));
  assert.equal(action.native, undefined, "a missing native submission screen must not be advertised");
  assert.match(action.href, new RegExp(h.learnerId), "exact learner context travels with the submission");
  // A grading DEADLINE is not recorded anywhere, so dueAt stays null.
  assert.equal(tasks[0].dueAt, null);
  await h.teardown();
});

test("a linked learner of ANOTHER tenant: their pending submission, stored under the learner's tenant, is a grading task until the link is revoked", { skip: SKIP }, async () => {
  // Owner decision 2026-11-15: a learner takes the quiz of any teacher who
  // holds an ACCEPTED link to them, whatever tenant the teacher is in, and
  // the submission is stored under the LEARNER's tenant. The grading queue
  // used to require the submission to be in the teacher's tenant.
  const h = await seed();
  const { tenants, users, learners, learnerTeachers, quizSubmissions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const familyTenantId = randomUUID(), familyParentId = randomUUID(), kidId = randomUUID(), kidUserId = randomUUID();
  const strangerId = randomUUID(), strangerUserId = randomUUID();
  const linkId = randomUUID(), linkedSubmission = randomUUID(), strangerSubmission = randomUUID();
  await h.db.insert(tenants).values({ id: familyTenantId, name: "Family Tenant", slug: `fam-${familyTenantId.slice(0, 8)}` });
  await h.db.insert(users).values([
    { id: familyParentId, tenantId: familyTenantId, email: `fp-${familyParentId.slice(0, 8)}@example.test`, name: "F. Parent", role: "PARENT" },
    { id: kidUserId, tenantId: familyTenantId, email: null, name: "F. Kid", role: "LEARNER" },
    { id: strangerUserId, tenantId: familyTenantId, email: null, name: "F. Stranger", role: "LEARNER" },
  ]);
  await h.db.insert(learners).values([
    { id: kidId, tenantId: familyTenantId, userId: kidUserId, name: "F. Kid", parentId: familyParentId },
    { id: strangerId, tenantId: familyTenantId, userId: strangerUserId, name: "F. Stranger", parentId: familyParentId },
  ]);
  // The link as the product writes it: in the LEARNER's tenant.
  await h.db.insert(learnerTeachers).values({
    id: linkId, tenantId: familyTenantId, learnerId: kidId, teacherUserId: h.teacherId, invitedBy: familyParentId,
    teacherEmail: `te-${h.teacherId.slice(0, 8)}@example.test`, status: "ACCEPTED",
  });
  await h.db.insert(quizSubmissions).values([
    { id: linkedSubmission, tenantId: familyTenantId, quizId: h.quizId, learnerId: kidId, status: "submitted", submittedAt: new Date(Date.now() - HOUR), gradedAt: null },
    // Same family tenant, same quiz, but NO link to this teacher.
    { id: strangerSubmission, tenantId: familyTenantId, quizId: h.quizId, learnerId: strangerId, status: "submitted", submittedAt: new Date(Date.now() - HOUR), gradedAt: null },
  ]);

  const feed = await build(h, "teacher");
  const tasks = ofKind(feed, "grading_due");
  assert.deepEqual(tasks.map((t: any) => t.subjectId), [linkedSubmission], "exactly the linked learner's submission, never the unlinked learner's");
  assert.equal(tasks[0].learnerId, kidId);

  await h.db.update(learnerTeachers).set({ status: "REVOKED", revokedAt: new Date() } as any).where(eq(learnerTeachers.id, linkId));
  const after = await build(h, "teacher");
  assert.equal(ofKind(after, "grading_due").length, 0, "a revoked link removes the learner's submission from the queue");
  const [row] = await h.db.select().from(quizSubmissions).where(eq(quizSubmissions.id, linkedSubmission));
  assert.equal(row.tenantId, familyTenantId, "the submission stays under the learner's tenant");
  await h.teardown();
});

test("a GRADED submission is not a task, and neither is an unsubmitted one", { skip: SKIP }, async () => {
  const h = await seed();
  const { quizSubmissions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(quizSubmissions).values([
    { id: randomUUID(), tenantId: h.tenantId, quizId: h.quizId, learnerId: h.learnerId, status: "graded", submittedAt: new Date(), gradedAt: new Date() },
    { id: randomUUID(), tenantId: h.tenantId, quizId: h.quizId, learnerId: h.learnerId, status: "in_progress", submittedAt: null, gradedAt: null },
  ]);
  const feed = await build(h, "teacher");
  assert.equal(ofKind(feed, "grading_due").length, 0);
  // Zero here is a REAL zero — the kind is available.
  assert.equal(verdict(feed, "grading_due"), "available");
  await h.teardown();
});

test("another teacher's submissions never appear in this teacher's queue", { skip: SKIP }, async () => {
  const h = await seed();
  const { users, teacherQuizzes, quizSubmissions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const otherTeacher = randomUUID();
  const otherQuiz = randomUUID();
  await h.db.insert(users).values({ id: otherTeacher, tenantId: h.tenantId, email: `o-${otherTeacher.slice(0, 8)}@example.test`, name: "O. Ther", role: "TEACHER" });
  await h.db.insert(teacherQuizzes).values({ id: otherQuiz, tenantId: h.tenantId, teacherUserId: otherTeacher, title: "Other", subject: "ela", status: "published" });
  await h.db.insert(quizSubmissions).values({
    id: randomUUID(), tenantId: h.tenantId, quizId: otherQuiz, learnerId: h.learnerId,
    status: "submitted", submittedAt: new Date(), gradedAt: null,
  });
  const feed = await build(h, "teacher");
  assert.equal(ofKind(feed, "grading_due").length, 0);
  await h.teardown();
});

// ── declared gaps ─────────────────────────────────────────────────────────

test("class_starting_soon is declared NO_PRODUCER, not reported as false", { skip: SKIP }, async () => {
  const h = await seed();
  const feed = await build(h, "teacher");
  // The pre-fix homes passed `classStartingSoon: false`, asserting that no
  // class was starting. The honest answer is that nothing can tell.
  assert.equal(verdict(feed, "class_starting_soon"), "no_producer");
  const cov = feed.coverage.find((c: any) => c.kind === "class_starting_soon");
  assert.match(cov.reason, /start times/);
  await h.teardown();
});

test("observation_requested and iep_input_requested are PRODUCED now (R19)", { skip: SKIP }, async () => {
  const h = await seed();
  // The durable request table is their producer: an empty queue reads as
  // available-with-no-tasks, no longer as a declared gap.
  const caregiver = await build(h, "caregiver");
  assert.equal(verdict(caregiver, "observation_requested"), "available");
  const therapist = await build(h, "therapist");
  assert.equal(verdict(therapist, "iep_input_requested"), "available");
  await h.teardown();
});

// ── therapist tasks ───────────────────────────────────────────────────────

test("a session starting within the hour is a task; one later today is not", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const now = new Date("2026-09-15T12:00:00Z");
  const soonId = randomUUID();
  await h.db.insert(therapySessions).values([
    { id: soonId, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, sessionDate: new Date(now.getTime() + 30 * 60_000), duration: "45 min" },
    // 3 hours out — inside today, but NOT within the hour. The rung must be
    // bounded above, which the pre-fix hardcoded false hid entirely.
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, sessionDate: new Date(now.getTime() + 3 * HOUR), duration: "45 min" },
    // Already held.
    { id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, sessionDate: new Date(now.getTime() - HOUR), duration: "45 min" },
  ]);
  const feed = await build(h, "therapist", now);
  const tasks = ofKind(feed, "session_within_hour");
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].subjectId, soonId);
  // The session's own start IS the due time — a real fact.
  assert.equal(tasks[0].dueAt, new Date(now.getTime() + 30 * 60_000).toISOString());
  await h.teardown();
});

test("a suspended or revoked care-team link is an access exception", { skip: SKIP }, async () => {
  const h = await seed();
  const { learnerTherapists } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await h.db
    .update(learnerTherapists)
    .set({ suspendedAt: new Date() })
    .where(eq(learnerTherapists.id, h.therapistLinkId));

  const feed = await build(h, "therapist");
  assert.equal(verdict(feed, "access_exception"), "available");
  const tasks = ofKind(feed, "access_exception");
  // Pre-fix: accessException was a hardcoded false, so a practitioner who
  // had LOST access to a learner was never told.
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].labelKey, "tasks.accessSuspended");
  await h.teardown();
});

test("a healthy link is not an access exception", { skip: SKIP }, async () => {
  const h = await seed();
  const feed = await build(h, "therapist");
  assert.equal(ofKind(feed, "access_exception").length, 0);
  assert.equal(verdict(feed, "access_exception"), "available");
  await h.teardown();
});

test("a held session with no filed note is a note-due task; a filed one is not", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions, therapySessionNoteEntries } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const withNote = randomUUID();
  const withoutNote = randomUUID();
  await h.db.insert(therapySessions).values([
    { id: withNote, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, sessionDate: new Date(Date.now() - 2 * DAY), duration: "45 min" },
    { id: withoutNote, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, sessionDate: new Date(Date.now() - DAY), duration: "45 min" },
  ]);
  await h.db.insert(therapySessionNoteEntries).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, sessionId: withNote,
    authorUserId: h.therapistId, state: "final", visibility: "care_team", body: "filed", version: 1,
  });

  const feed = await build(h, "therapist");
  const tasks = ofKind(feed, "session_note_due");
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].subjectId, withoutNote);
  // Opens the composer ON that session.
  assert.match(tasks[0].actions[0].href, new RegExp(withoutNote));
  await h.teardown();
});

test("a DRAFT note does not discharge the note-due obligation", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions, therapySessionNoteEntries } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const sessionId = randomUUID();
  await h.db.insert(therapySessions).values({
    id: sessionId, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId,
    sessionDate: new Date(Date.now() - DAY), duration: "45 min",
  });
  await h.db.insert(therapySessionNoteEntries).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, sessionId,
    authorUserId: h.therapistId, state: "draft", visibility: "care_team", body: "half written", version: 1,
  });
  const feed = await build(h, "therapist");
  // Same rule the notes-due badge applies (GL-F06): saving is not filing.
  assert.equal(ofKind(feed, "session_note_due").length, 1);
  await h.teardown();
});

test("a FUTURE session cannot owe a note", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(therapySessions).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId,
    sessionDate: new Date(Date.now() + 2 * DAY), duration: "45 min",
  });
  const feed = await build(h, "therapist");
  assert.equal(ofKind(feed, "session_note_due").length, 0);
  await h.teardown();
});

test("a goal review task uses the SAME measurement rules as the goals endpoint", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapyGoals } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const stale = randomUUID();
  const belowFloor = randomUUID();
  const onTrack = randomUUID();
  const unmeasured = randomUUID();
  const old = new Date(Date.now() - 90 * DAY);
  await h.db.insert(therapyGoals).values([
    { id: stale, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, goalText: "Stale goal", domain: "Articulation", status: "active", currentProgress: "90%", updatedAt: old },
    { id: belowFloor, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, goalText: "Behind goal", domain: "Articulation", status: "active", currentProgress: "20%", updatedAt: new Date() },
    { id: onTrack, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, goalText: "Fine goal", domain: "Articulation", status: "active", currentProgress: "85%", updatedAt: new Date() },
    { id: unmeasured, tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId, goalText: "Unmeasured goal", domain: "Articulation", status: "active", currentProgress: null, updatedAt: new Date() },
  ]);

  const feed = await build(h, "therapist");
  const ids = ofKind(feed, "goal_review_due").map((t: any) => t.subjectId).sort();
  // Stale and below-floor are review_due; on-track is not.
  assert.ok(ids.includes(stale));
  assert.ok(ids.includes(belowFloor));
  assert.ok(!ids.includes(onTrack));
  // And an UNMEASURED goal is NOT a review task: "unknown" is not "off
  // track", which is the GL-F05 distinction carried through.
  assert.ok(!ids.includes(unmeasured), "an unmeasured goal must not become a review task");
  await h.teardown();
});

test("a COMPLETED goal is never a review task", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapyGoals } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(therapyGoals).values({
    id: randomUUID(), tenantId: h.tenantId, learnerId: h.learnerId, therapistId: h.therapistLinkId,
    goalText: "Done", domain: "Articulation", status: "completed", currentProgress: "10%",
    updatedAt: new Date(Date.now() - 200 * DAY),
  });
  const feed = await build(h, "therapist");
  assert.equal(ofKind(feed, "goal_review_due").length, 0);
  await h.teardown();
});

// ── caregiver tasks ───────────────────────────────────────────────────────

test("an open assignment shared today is a caregiver task", { skip: SKIP }, async () => {
  const h = await seed();
  const { homeworkAssignments } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const openId = randomUUID();
  await h.db.insert(homeworkAssignments).values(assignment(h.learnerId, { id: openId }));
  const feed = await build(h, "caregiver");
  assert.equal(verdict(feed, "shared_assignment_today"), "available");
  const tasks = ofKind(feed, "shared_assignment_today");
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].subjectId, openId);
  assert.equal(tasks[0].learnerName, "A. Learner");
  await h.teardown();
});

/**
 * The regression this suite actually caught: the producer excluded finished
 * assignments by comparing `status` to the LOWERCASE "completed"/"failed",
 * which the `homework_status` enum never emits — so every COMPLETED
 * assignment was still shown to the caregiver as work needing their support.
 * Asserted against the enum's own spellings.
 */
test("a COMPLETED or FAILED assignment is not a support task", { skip: SKIP }, async () => {
  const h = await seed();
  const { homeworkAssignments } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const openId = randomUUID();
  await h.db.insert(homeworkAssignments).values([
    assignment(h.learnerId, { id: openId, status: "IN_PROGRESS" }),
    assignment(h.learnerId, { id: randomUUID(), subject: "ela", status: "COMPLETED" }),
    assignment(h.learnerId, { id: randomUUID(), subject: "sci", status: "FAILED" }),
  ]);
  const feed = await build(h, "caregiver");
  const tasks = ofKind(feed, "shared_assignment_today");
  assert.deepEqual(
    tasks.map((t: any) => t.subjectId),
    [openId],
  );
  await h.teardown();
});

test("an assignment from yesterday is not 'today'", { skip: SKIP }, async () => {
  const h = await seed();
  const { homeworkAssignments } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(homeworkAssignments).values(
    assignment(h.learnerId, { id: randomUUID(), createdAt: new Date(Date.now() - 2 * DAY) }),
  );
  const feed = await build(h, "caregiver");
  assert.equal(ofKind(feed, "shared_assignment_today").length, 0);
  await h.teardown();
});

/**
 * "Today" is the VIEWER's civil day, not the server's UTC day. At 03:00 UTC
 * on 16 September it is still 20:00 on the 15th in Los Angeles, so an
 * assignment shared at 23:00 UTC on the 15th was shared TODAY for that
 * caregiver — a UTC boundary would have called it yesterday's.
 */
test("'today' is resolved in the VIEWER's timezone, not UTC", { skip: SKIP }, async () => {
  const h = await seed();
  const { homeworkAssignments } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const now = new Date("2026-09-16T03:00:00.000Z");
  const sharedId = randomUUID();
  await h.db.insert(homeworkAssignments).values(
    assignment(h.learnerId, { id: sharedId, createdAt: new Date("2026-09-15T23:00:00.000Z") }),
  );

  const la = await build(h, "caregiver", now, "America/Los_Angeles");
  assert.deepEqual(
    ofKind(la, "shared_assignment_today").map((t: any) => t.subjectId),
    [sharedId],
    "20:00 on the 15th in LA — shared three hours ago, today",
  );

  // The same instant in UTC is already the 16th, so the 15th's row is not today's.
  const utc = await build(h, "caregiver", now, "UTC");
  assert.equal(ofKind(utc, "shared_assignment_today").length, 0);
  await h.teardown();
});

/**
 * The upper bound is the day's exclusive END, not `now`. An assignment
 * created later today (a clock skew between the writer and this reader is
 * enough) still belongs to today rather than disappearing until tomorrow.
 */
test("an assignment created later today still counts as today's", { skip: SKIP }, async () => {
  const h = await seed();
  const { homeworkAssignments } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const now = new Date("2026-09-15T12:00:00.000Z");
  const laterId = randomUUID();
  await h.db.insert(homeworkAssignments).values(
    assignment(h.learnerId, { id: laterId, createdAt: new Date("2026-09-15T18:30:00.000Z") }),
  );
  const feed = await build(h, "caregiver", now, "UTC");
  assert.deepEqual(
    ofKind(feed, "shared_assignment_today").map((t: any) => t.subjectId),
    [laterId],
  );
  await h.teardown();
});

// ── coverage and provenance ───────────────────────────────────────────────

test("every kind the role's resolver consumes appears in coverage", { skip: SKIP }, async () => {
  const h = await seed();
  const { KINDS_BY_ROLE } = await import("@aivo/role-tasks");
  for (const role of ["teacher", "therapist", "caregiver"] as const) {
    const feed = await build(h, role);
    assert.deepEqual(
      feed.coverage.map((c: any) => c.kind).sort(),
      [...KINDS_BY_ROLE[role]].sort(),
      role,
    );
  }
  await h.teardown();
});

test("a producer failure yields UNAVAILABLE for its kind, not an empty list", { skip: SKIP }, async () => {
  const h = await seed();
  const { buildRoleTaskFeed } = await import("../src/lib/role-tasks.js");
  // A db whose SELECT throws stands in for the read failing.
  const brokenDb = {
    select() {
      return {
        from() {
          throw new Error("connection reset");
        },
      };
    },
  };
  const feed = await buildRoleTaskFeed({
    db: brokenDb,
    role: "teacher",
    viewerUserId: h.teacherId,
    tenantId: h.tenantId,
  });
  // This is the whole point: a failed read must NOT look like "no work".
  assert.equal(verdict(feed, "grading_due"), "unavailable");
  assert.equal(feed.tasks.length, 0);
  const cov = feed.coverage.find((c: any) => c.kind === "grading_due");
  assert.match(cov.reason, /authorization_unavailable|connection reset/);
  await h.teardown();
});

test("every task records its source and when it was observed", { skip: SKIP }, async () => {
  const h = await seed();
  const { quizSubmissions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  await h.db.insert(quizSubmissions).values({
    id: randomUUID(), tenantId: h.tenantId, quizId: h.quizId, learnerId: h.learnerId,
    status: "submitted", submittedAt: new Date(), gradedAt: null,
  });
  const feed = await build(h, "teacher");
  for (const task of feed.tasks) {
    assert.ok(task.source, `${task.kind} must name its source`);
    assert.ok(!Number.isNaN(Date.parse(task.observedAt)));
    assert.ok(task.id.startsWith(`${task.kind}:`), "ids are stable and kind-prefixed");
    assert.ok(task.actions.length > 0, "a task a viewer cannot act on is not a task");
  }
  await h.teardown();
});
