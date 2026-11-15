/**
 * A learner takes a quiz from any teacher who holds an ACCEPTED link to them,
 * whatever tenant the teacher's account is in (owner decision 2026-11-15,
 * "Yes, through the accepted link"). Real Postgres.
 *
 * The shape this pins is the one the product creates and staging runs on: a
 * teacher who registered themself owns a B2B_SCHOOL tenant, a family parent
 * invites them, the learner_teachers link carries the LEARNER's (family)
 * tenant, and the quiz builder stamps the AUTHOR's tenant on the quiz. Before
 * the decision every learner quiz route required the quiz to be in the
 * caller's tenant, so such a quiz answered the one 404.
 *
 * The rule, on the owner role and on the non-bypassing app_runtime role
 * family-svc deploys on:
 *
 *   - AUTHORIZATION is the accepted relationship and nothing else: the author
 *     holds an ACCEPTED link to this learner. A quiz of a teacher with no
 *     link, or with a PENDING, REVOKED, DECLINED, EXPIRED or SUSPENDED link,
 *     is not listed and answers the one 404 of an unknown quiz, byte for
 *     byte, on take, submit and the own-submission read; nothing is written.
 *     A classroom of another tenant is not a relationship either;
 *   - the quiz and its questions are found under the QUIZ's tenant; the
 *     learner's rows (submission, responses, retry receipt, audit event) are
 *     stored under the LEARNER's (family) tenant;
 *   - the author reads a learner's submission to their own quiz only while
 *     they hold a live link to that learner: after a revoke the review is
 *     refused, and the rows stay where they were, under the family's tenant;
 *   - nobody else gains anything: a learner of a third tenant, a second
 *     linked teacher, a teacher acting for the learner on another teacher's
 *     quiz of another tenant.
 *
 * Skipped without DATABASE_URL (repo pattern); FAILS instead of skipping
 * under AIVO_REQUIRE_DB_CERTIFICATION=1. The runtime-role case uses
 * AIVO_RLS_RUNTIME_DATABASE_URL (else DATABASE_URL as a passwordless
 * `app_runtime`, for local trust-auth clusters) and skips loudly when that
 * role is unavailable or not production-equivalent; under the certification
 * env that skip is a failure too.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DB_CERTIFICATION_REQUIRED, dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const NOT_AVAILABLE_BODY = JSON.stringify({ error: "Quiz not available" });
/** Link states that are not ACCEPTED: none of them assigns the author's quiz. */
const DEAD_LINK_STATES = ["PENDING", "REVOKED", "DECLINED", "EXPIRED", "SUSPENDED"] as const;

let app: any;
let db: any;
const seededTenantIds: string[] = [];

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

type Person = { id: string; email: string; name: string; tenantId: string };
type Kid = { id: string; tenantId: string; name: string; user: Person };
type Quiz = { id: string; tenantId: string; questionIds: string[]; correct: Array<{ questionId: string; response: string }> };
type World = Awaited<ReturnType<typeof seedWorld>>;

async function token(claims: Record<string, unknown>): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims as any, "10m");
}
/** identity-svc pin-login: sub is the learner's users.id, plus the signed learners-row claim. */
const pinToken = (kid: Kid) => token({ sub: kid.user.id, role: "LEARNER", tenantId: kid.tenantId, learnerId: kid.id, token_use: "access" });
/** A web PIN session: sub is the learners-row id, no learnerId claim. */
const webToken = (kid: Kid) => token({ sub: kid.id, role: "LEARNER", tenantId: kid.tenantId, token_use: "access" });
const adultToken = (u: Person, role: string) => token({ sub: u.id, role, tenantId: u.tenantId, email: u.email });

/**
 * One family, the teachers around it, and a second family in a third tenant.
 * Every teacher is in a tenant that is NOT the family's, except `teacherHome`.
 */
async function seedWorld() {
  const { tenants, users, learners, learnerTeachers, schools, classrooms, classroomEnrollments, teacherQuizzes, quizQuestions } = await import("@aivo/db");

  const mkTenant = async (label: string, type: string) => {
    const [t] = await db.insert(tenants).values({ name: uniq(label), type } as any).returning();
    seededTenantIds.push(t.id as string);
    return t.id as string;
  };
  const mkUser = async (tenantId: string, role: string, name: string): Promise<Person> => {
    const [u] = await db.insert(users).values({ tenantId, name, role, email: `${uniq(name)}@quiz-link.test`, emailVerified: true } as any).returning();
    return u as Person;
  };
  const mkKid = async (tenantId: string, parent: Person, name: string): Promise<Kid> => {
    const user = await mkUser(tenantId, "LEARNER", name);
    const [l] = await db.insert(learners).values({ tenantId, userId: user.id, parentId: parent.id, name } as any).returning();
    return { id: l.id as string, tenantId, name, user };
  };
  /** The link as the product writes it: in the LEARNER's tenant. */
  const link = async (kid: Kid, teacher: Person, invitedBy: Person, status: string) => {
    const [row] = await db.insert(learnerTeachers).values({
      tenantId: kid.tenantId, learnerId: kid.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: invitedBy.id, status,
      ...(status === "ACCEPTED" ? { acceptedAt: new Date() } : {}),
      ...(status === "REVOKED" ? { revokedAt: new Date() } : {}),
    } as any).returning();
    return row.id as string;
  };
  /** The quiz as the builder writes it: quiz and questions in the AUTHOR's tenant. */
  const mkQuiz = async (teacher: Person, title: string, status = "published"): Promise<Quiz> => {
    const tenantId = teacher.tenantId;
    const [quiz] = await db.insert(teacherQuizzes).values({ tenantId, teacherUserId: teacher.id, title, status } as any).returning();
    const authored = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows = await db.insert(quizQuestions).values([
      { tenantId, quizId: quiz.id, sortOrder: 0, type: "multiple_choice", prompt: "What is 2 + 2?", options: ["3", "4", "5"], correctAnswer: "4", points: 2, createdAt: authored },
      { tenantId, quizId: quiz.id, sortOrder: 1, type: "true_false", prompt: "10 is greater than 5.", options: [], correctAnswer: "true", points: 1, createdAt: authored },
      { tenantId, quizId: quiz.id, sortOrder: 2, type: "short_answer", prompt: "Name the colour of the sky.", options: [], correctAnswer: "blue|azure", points: 1, createdAt: authored },
    ] as any).returning();
    const answers = ["4", "true", "Blue"];
    return {
      id: quiz.id as string, tenantId, questionIds: rows.map((q: any) => q.id as string),
      correct: rows.map((q: any, i: number) => ({ questionId: q.id as string, response: answers[i] })),
    };
  };

  // The family (identity-svc gives a self-registered PARENT a B2C_FAMILY tenant).
  const familyTenantId = await mkTenant("ql-family", "B2C_FAMILY");
  const parent = await mkUser(familyTenantId, "PARENT", "ql-parent");
  const alpha = await mkKid(familyTenantId, parent, "ql-alpha");
  const sibling = await mkKid(familyTenantId, parent, "ql-sibling"); // no link to anyone

  // Two teachers who registered themselves: each owns a B2B_SCHOOL tenant.
  const school1 = await mkTenant("ql-school-1", "B2B_SCHOOL");
  const school2 = await mkTenant("ql-school-2", "B2B_SCHOOL");
  const teacher1 = await mkUser(school1, "TEACHER", "ql-teacher-1");
  const teacher2 = await mkUser(school2, "TEACHER", "ql-teacher-2");
  const link1 = await link(alpha, teacher1, parent, "ACCEPTED");
  await link(alpha, teacher2, parent, "ACCEPTED");
  const quiz1 = await mkQuiz(teacher1, "Teacher 1 quiz");
  const quiz1Draft = await mkQuiz(teacher1, "Teacher 1 draft", "draft");
  const quiz2 = await mkQuiz(teacher2, "Teacher 2 quiz");

  // A teacher whose account is in the family's own tenant, linked to alpha.
  const teacherHome = await mkUser(familyTenantId, "TEACHER", "ql-teacher-home");
  await link(alpha, teacherHome, parent, "ACCEPTED");
  const quizHome = await mkQuiz(teacherHome, "Home-tenant quiz");

  // Teachers of other tenants WITHOUT a live link to alpha: none at all, and
  // one per link state that is not ACCEPTED.
  const school3 = await mkTenant("ql-school-3", "B2B_SCHOOL");
  const teacherNone = await mkUser(school3, "TEACHER", "ql-teacher-no-link");
  const dead: Record<string, Quiz> = { "no link": await mkQuiz(teacherNone, "No-link quiz") };
  const deadTeachers: Record<string, Person> = { "no link": teacherNone };
  for (const state of DEAD_LINK_STATES) {
    const t = await mkUser(school3, "TEACHER", `ql-teacher-${state.toLowerCase()}`);
    await link(alpha, t, parent, state);
    dead[`${state} link`] = await mkQuiz(t, `${state} link quiz`);
    deadTeachers[`${state} link`] = t;
  }
  // A classroom of ANOTHER tenant that carries an enrollment row for alpha.
  // Row-level security hides it from the learner's tenant on app_runtime; the
  // owner role must answer the same.
  const school4 = await mkTenant("ql-school-4", "B2B_SCHOOL");
  const teacherRoom = await mkUser(school4, "TEACHER", "ql-teacher-foreign-classroom");
  const [foreignSchool] = await db.insert(schools).values({ tenantId: school4, name: uniq("ql-foreign-school") } as any).returning();
  const [room] = await db.insert(classrooms).values({ schoolId: foreignSchool.id, tenantId: school4, name: "Foreign room", teacherId: teacherRoom.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: alpha.id } as any);
  dead["classroom of another tenant"] = await mkQuiz(teacherRoom, "Foreign classroom quiz");
  deadTeachers["classroom of another tenant"] = teacherRoom;

  // A second family in a third tenant: nothing to do with teacher 1.
  const family2TenantId = await mkTenant("ql-family-2", "B2C_FAMILY");
  const parent2 = await mkUser(family2TenantId, "PARENT", "ql-parent-2");
  const gamma = await mkKid(family2TenantId, parent2, "ql-gamma");

  return {
    familyTenantId, family2TenantId, school1, school2,
    parent, parent2, alpha, sibling, gamma, teacher1, teacher2, teacherHome, deadTeachers,
    link1, quiz1, quiz1Draft, quiz2, quizHome, dead,
  };
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  db = createDb(process.env.DATABASE_URL!);
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  // Children first, across every seeded tenant: a submission lives in the
  // learner's tenant and points at a quiz of the teacher's.
  for (const tenantId of seededTenantIds) {
    await db.execute(sql`DELETE FROM quiz_responses WHERE submission_id IN (SELECT s.id FROM quiz_submissions s JOIN teacher_quizzes q ON q.id = s.quiz_id WHERE q.tenant_id = ${tenantId} OR s.tenant_id = ${tenantId})`).catch(() => {});
    await db.execute(sql`DELETE FROM quiz_submissions WHERE tenant_id = ${tenantId} OR quiz_id IN (SELECT id FROM teacher_quizzes WHERE tenant_id = ${tenantId})`).catch(() => {});
    await db.execute(sql`DELETE FROM classroom_enrollments WHERE learner_id IN (SELECT id FROM learners WHERE tenant_id = ${tenantId})`).catch(() => {});
  }
  for (const table of ["idempotency_keys", "quiz_questions", "teacher_quizzes", "learner_teachers", "classrooms", "learners", "schools", "users"]) {
    for (const tenantId of seededTenantIds) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE tenant_id = '${tenantId}'`)).catch(() => {});
    }
  }
  for (const tenantId of seededTenantIds) {
    await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`).catch(() => {});
  }
  await app?.close();
  await db?.$client?.end?.({ timeout: 2 });
});

// ── Calls ────────────────────────────────────────────────────────────────

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const learnerQuery = (learnerId?: string) => (learnerId ? `?learnerId=${learnerId}` : "");

async function listed(target: any, t: string): Promise<Map<string, any>> {
  const res = await target.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: bearer(t) });
  assert.equal(res.statusCode, 200, `list: ${res.body}`);
  return new Map((res.json().quizzes as any[]).map((q) => [q.id as string, q]));
}
const take = (target: any, t: string, quizId: string, learnerId?: string) =>
  target.inject({ method: "GET", url: `/api/family/quizzes/${quizId}${learnerQuery(learnerId)}`, headers: bearer(t) });
const submit = (target: any, t: string, quiz: { id: string; correct: Quiz["correct"] }, body: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  target.inject({ method: "POST", url: `/api/family/quizzes/${quiz.id}/submit`, headers: { ...bearer(t), "content-type": "application/json", ...headers }, payload: { answers: quiz.correct, ...body } });
const ownRead = (target: any, t: string, quizId: string, submissionId: string, learnerId?: string) =>
  target.inject({ method: "GET", url: `/api/family/quizzes/${quizId}/submissions/${submissionId}${learnerQuery(learnerId)}`, headers: bearer(t) });
const teacherResults = (target: any, t: string, quizId: string) =>
  target.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}/results`, headers: bearer(t) });
const teacherRead = (target: any, t: string, quizId: string, submissionId: string) =>
  target.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}/submissions/${submissionId}`, headers: bearer(t) });
const teacherReview = (target: any, t: string, quizId: string, submissionId: string, version: string, scores: unknown[], key: string = randomUUID()) =>
  target.inject({
    method: "POST", url: `/api/family/teacher/quizzes/${quizId}/submissions/${submissionId}/review`,
    headers: { ...bearer(t), "content-type": "application/json", "if-match": `"${version}"`, "idempotency-key": key },
    payload: { scores },
  });

// ── What is stored ───────────────────────────────────────────────────────

async function submissionsOf(quizIds: string[]) {
  const { quizSubmissions } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  return (await db.select().from(quizSubmissions).where(inArray(quizSubmissions.quizId, quizIds))) as any[];
}
async function responsesOf(submissionId: string) {
  const { quizResponses } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return (await db.select().from(quizResponses).where(eq(quizResponses.submissionId, submissionId))) as any[];
}
async function submitAudits(learnerId: string) {
  const { auditEvents } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  return (await db.select().from(auditEvents).where(and(eq(auditEvents.eventType, "QUIZ_SUBMITTED"), sql`${auditEvents.details}->>'learnerId' = ${learnerId}`))) as any[];
}
/** Everything a learner-facing call could have written for these quizzes and learners. */
async function writes(W: World, quizIds: string[]) {
  const subs = await submissionsOf(quizIds);
  let responses = 0;
  for (const s of subs) responses += (await responsesOf(s.id)).length;
  const audits = (await submitAudits(W.alpha.id)).length + (await submitAudits(W.sibling.id)).length + (await submitAudits(W.gamma.id)).length;
  return { submissions: subs.length, responses, audits };
}

function assertNotAvailable(res: any, label: string) {
  assert.equal(res.statusCode, 404, `${label}: ${res.body}`);
  assert.equal(res.body, NOT_AVAILABLE_BODY, `${label}: the refusal is byte-identical to an unknown quiz`);
}
function assertSame(a: any, b: any, label: string) {
  assert.equal(a.statusCode, b.statusCode, `${label}: status ${a.statusCode} vs ${b.statusCode} (${a.body} | ${b.body})`);
  assert.equal(a.headers["content-type"], b.headers["content-type"], `${label}: content-type`);
  assert.equal(a.body, b.body, `${label}: body`);
}
async function setLink(linkId: string, status: string) {
  const { learnerTeachers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(learnerTeachers).set({ status, ...(status === "REVOKED" ? { revokedAt: new Date() } : { revokedAt: null }), updatedAt: new Date() } as any).where(eq(learnerTeachers.id, linkId));
}

// ── The rule, one scenario at a time (each runs against one app) ─────────

/** Linked teacher of another tenant: list, take, submit, own read, teacher read. */
async function linkedTeacherOfAnotherTenant(target: any, W: World, role: string) {
  const { idempotencyKeys, auditEvents } = await import("@aivo/db");
  const { and, eq, like } = await import("drizzle-orm");
  const pin = await pinToken(W.alpha);
  const web = await webToken(W.alpha);
  const available = [W.quiz1.id, W.quiz2.id, W.quizHome.id].sort();

  for (const [shape, t] of [["pin-login token", pin], ["web PIN session token", web]] as const) {
    const who = `${role}, ${shape}`;
    const list = await listed(target, t);
    assert.deepEqual([...list.keys()].sort(), available, `${who}: exactly the quizzes of teachers holding an ACCEPTED link are listed, whatever their tenant`);
    assert.equal(list.get(W.quiz1.id).questionCount, 3, `${who}: the question count of another tenant's quiz is read`);
    for (const quiz of [W.quiz1, W.quiz2, W.quizHome]) {
      const res = await take(target, t, quiz.id);
      assert.equal(res.statusCode, 200, `${who}: a listed quiz opens: ${res.body}`);
      const body = res.json();
      assert.deepEqual(body.questions.map((q: any) => q.id), quiz.questionIds, `${who}: every question, in order, read under the quiz's own tenant`);
      assert.ok(body.questions.every((q: any) => !("correctAnswer" in q)), `${who}: no answer key`);
      assert.ok(!res.body.includes("azure"), `${who}: no answer-key text anywhere in the payload`);
      assert.match(body.quizVersion, /^quiz-take-v1:/);
      assert.equal(res.headers["cache-control"], "private, no-store");
    }
  }

  // Submit: graded on the server, stored under the LEARNER's tenant.
  const key = `ql-${randomUUID()}`;
  const version = (await take(target, pin, W.quiz1.id)).json().quizVersion as string;
  const first = await submit(target, pin, W.quiz1, { quizVersion: version }, { "idempotency-key": key });
  assert.equal(first.statusCode, 201, `${role}: submit: ${first.body}`);
  const receipt = first.json();
  assert.equal(receipt.score, 4, `${role}: graded against the author's answer key`);
  assert.equal(receipt.maxScore, 4);
  assert.equal(receipt.pctCorrect, 100);
  assert.ok(!first.body.includes("correctAnswer"), `${role}: the receipt carries no answer key`);

  const stored = (await submissionsOf([W.quiz1.id])).filter((s) => s.id === receipt.submissionId);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].tenantId, W.familyTenantId, `${role}: the submission is stored under the learner's (family) tenant, not the quiz's`);
  assert.notEqual(stored[0].tenantId, W.quiz1.tenantId);
  assert.equal(stored[0].learnerId, W.alpha.id);
  const responses = await responsesOf(receipt.submissionId);
  assert.equal(responses.length, 3);
  assert.ok(responses.every((r) => r.tenantId === W.familyTenantId), `${role}: every response row is stored under the learner's tenant`);
  const audits = (await db.select().from(auditEvents).where(and(eq(auditEvents.eventType, "QUIZ_SUBMITTED"), eq(auditEvents.resourceId, receipt.submissionId)))) as any[];
  assert.equal(audits.length, 1, `${role}: one audit event for the submission`);
  assert.equal(audits[0].tenantId, W.familyTenantId, `${role}: the audit event is in the learner's tenant`);
  const receipts = (await db.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.idempotencyKey, key), like(idempotencyKeys.route, "quiz-submit:%")))) as any[];
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].tenantId, W.familyTenantId, `${role}: the retry receipt is in the learner's tenant`);

  // A second submit follows the existing rules: the same key replays the
  // receipt, the same key with other answers conflicts, a stale version is
  // refused, and a new attempt without a key is a new graded submission.
  const replay = await submit(target, pin, W.quiz1, { quizVersion: version }, { "idempotency-key": key });
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().deduped, true);
  assert.equal(replay.json().submissionId, receipt.submissionId);
  const conflict = await submit(target, pin, { id: W.quiz1.id, correct: [{ questionId: W.quiz1.questionIds[0], response: "3" }] }, {}, { "idempotency-key": key });
  assert.equal(conflict.statusCode, 409, conflict.body);
  assert.equal(conflict.json().error, "idempotency_key_conflict");
  const stale = await submit(target, pin, W.quiz1, { quizVersion: "quiz-take-v1:stale" });
  assert.equal(stale.statusCode, 409, stale.body);
  assert.equal(stale.json().error, "quiz_version_changed");
  const again = await submit(target, web, { id: W.quiz1.id, correct: [{ questionId: W.quiz1.questionIds[0], response: "3" }] });
  assert.equal(again.statusCode, 201, again.body);
  assert.equal(again.json().score, 0);
  const all = (await submissionsOf([W.quiz1.id])).filter((s) => s.learnerId === W.alpha.id);
  assert.equal(all.length, 2, `${role}: the replay, the conflict and the stale submit wrote nothing`);
  assert.ok(all.every((s) => s.tenantId === W.familyTenantId));

  // The learner's own submission read, and the list's submitted state.
  for (const t of [pin, web]) {
    const own = await ownRead(target, t, W.quiz1.id, receipt.submissionId);
    assert.equal(own.statusCode, 200, `${role}: own submission read: ${own.body}`);
    assert.equal(own.json().submission.id, receipt.submissionId);
    assert.equal(own.json().submission.learnerId, W.alpha.id);
    assert.equal(own.json().results.length, 3);
    assert.ok(!own.body.includes("correctAnswer"));
  }
  const row = (await listed(target, pin)).get(W.quiz1.id);
  assert.equal(row.submitted, true, `${role}: the list shows the learner's own submission`);

  // The owning parent keeps the learner's reads; a parent of another family does not.
  const parent = await adultToken(W.parent, "PARENT");
  assert.equal((await take(target, parent, W.quiz1.id, W.alpha.id)).statusCode, 200, `${role}: the owning parent reads the quiz for their child`);
  assert.equal((await ownRead(target, parent, W.quiz1.id, receipt.submissionId, W.alpha.id)).statusCode, 200, `${role}: the owning parent reads their child's result`);
  const stranger = await take(target, await adultToken(W.parent2, "PARENT"), W.quiz1.id, W.alpha.id);
  assert.equal(stranger.statusCode, 403, stranger.body);

  // The author reads the result through the link, across tenants.
  const t1 = await adultToken(W.teacher1, "TEACHER");
  const results = await teacherResults(target, t1, W.quiz1.id);
  assert.equal(results.statusCode, 200, results.body);
  const resultRows = results.json().submissions as any[];
  assert.deepEqual(resultRows.map((s) => s.id).sort(), all.map((s) => s.id).sort(), `${role}: the author's results list the linked learner's submissions`);
  assert.ok(resultRows.every((s) => s.learnerId === W.alpha.id && s.name === W.alpha.name), `${role}: with the learner's name: ${results.body}`);
  const detail = await teacherRead(target, t1, W.quiz1.id, receipt.submissionId);
  assert.equal(detail.statusCode, 200, `${role}: the author reads the submission: ${detail.body}`);
  assert.equal(detail.json().learner.id, W.alpha.id);
  assert.equal(detail.json().submission.id, receipt.submissionId);
  assert.equal(detail.json().submission.tenantId, W.familyTenantId);
  assert.equal(detail.json().responses.length, 3);
  assert.equal(detail.json().questions.length, 3);
  assert.equal(detail.json().canReview, false, "an auto-graded submission is not pending");
  return { submissionId: receipt.submissionId as string, submissionIds: all.map((s) => s.id as string) };
}

/** No link, or a link that is not ACCEPTED: hidden, the one 404, nothing written. */
async function teacherWithoutAnAcceptedLink(target: any, W: World, role: string) {
  const unknownId = randomUUID();
  const someSubmission = randomUUID();
  const refused: Record<string, Quiz> = { ...W.dead, "draft of the linked teacher": W.quiz1Draft };
  const quizIds = Object.values(refused).map((q) => q.id);
  const before = await writes(W, quizIds);

  for (const [shape, t] of [["pin-login token", await pinToken(W.alpha)], ["web PIN session token", await webToken(W.alpha)]] as const) {
    const list = await listed(target, t);
    const unknown = [
      await take(target, t, unknownId),
      await submit(target, t, { id: unknownId, correct: W.quiz1.correct }),
      await ownRead(target, t, unknownId, someSubmission),
    ];
    unknown.forEach((r, i) => assertNotAvailable(r, `${role}, ${shape}, unknown quiz, call ${i}`));
    for (const [label, quiz] of Object.entries(refused)) {
      const who = `${role}, ${shape}, ${label}`;
      assert.equal(list.has(quiz.id), false, `${who}: not listed`);
      const calls = [
        await take(target, t, quiz.id),
        await submit(target, t, quiz),
        await ownRead(target, t, quiz.id, someSubmission),
      ];
      calls.forEach((r, i) => {
        assertNotAvailable(r, `${who}, ${["take", "submit", "own submission read"][i]}`);
        assertSame(r, unknown[i], `${who} vs an unknown quiz, ${["take", "submit", "own submission read"][i]}`);
      });
    }
  }
  // The owning parent is refused the same quizzes the learner is.
  const parent = await adultToken(W.parent, "PARENT");
  for (const [label, quiz] of Object.entries(refused)) {
    assertNotAvailable(await take(target, parent, quiz.id, W.alpha.id), `${role}, owning parent, ${label}, take`);
    assertNotAvailable(await submit(target, parent, quiz, { learnerId: W.alpha.id }), `${role}, owning parent, ${label}, submit`);
  }
  assert.deepEqual(await writes(W, quizIds), before, `${role}: no refused call wrote a submission, a response or an audit event`);
  assert.equal((await submissionsOf(quizIds)).length, 0, `${role}: nothing is stored for a quiz without an ACCEPTED link`);

  // Those teachers read nothing of the learner either.
  for (const [label, teacher] of Object.entries(W.deadTeachers)) {
    const t = await adultToken(teacher, "TEACHER");
    const res = await teacherResults(target, t, W.dead[label].id);
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().submissions, [], `${role}, ${label}: the teacher's own results are empty`);
    assert.equal((await teacherResults(target, t, W.quiz1.id)).statusCode, 404, `${role}, ${label}: another teacher's results`);
  }
}

/** A learner of a third tenant, and a sibling with no link: nothing of this quiz. */
async function learnersWithoutTheLink(target: any, W: World, role: string, alphaSubmissionId: string) {
  const quizIds = [W.quiz1.id];
  const before = await writes(W, quizIds);
  const unknownId = randomUUID();
  for (const [label, kid] of [["a learner of a third tenant", W.gamma], ["a sibling with no link", W.sibling]] as const) {
    for (const t of [await pinToken(kid), await webToken(kid)]) {
      const who = `${role}, ${label}`;
      assert.deepEqual([...(await listed(target, t)).keys()], [], `${who}: nothing is listed`);
      const calls = [await take(target, t, W.quiz1.id), await submit(target, t, W.quiz1), await ownRead(target, t, W.quiz1.id, alphaSubmissionId)];
      const unknown = [await take(target, t, unknownId), await submit(target, t, { id: unknownId, correct: W.quiz1.correct }), await ownRead(target, t, unknownId, alphaSubmissionId)];
      calls.forEach((r, i) => {
        assertNotAvailable(r, `${who}, call ${i}`);
        assertSame(r, unknown[i], `${who} vs an unknown quiz, call ${i}`);
      });
      // Naming the linked learner is an identity mismatch, decided before the quiz is read.
      const spoofTake = await take(target, t, W.quiz1.id, W.alpha.id);
      assert.equal(spoofTake.statusCode, 403, spoofTake.body);
      assert.equal(spoofTake.json().error, "learner_identity_mismatch");
      assertSame(spoofTake, await take(target, t, unknownId, W.alpha.id), `${who}: spoofed take, existing vs unknown quiz`);
      const spoofSubmit = await submit(target, t, W.quiz1, { learnerId: W.alpha.id });
      assert.equal(spoofSubmit.statusCode, 403, spoofSubmit.body);
      const spoofRead = await ownRead(target, t, W.quiz1.id, alphaSubmissionId, W.alpha.id);
      assert.equal(spoofRead.statusCode, 403, spoofRead.body);
    }
  }
  // A parent of the third tenant naming their own child, or the linked learner.
  const parent2 = await adultToken(W.parent2, "PARENT");
  assertNotAvailable(await take(target, parent2, W.quiz1.id, W.gamma.id), `${role}: third-tenant parent, own child`);
  assertNotAvailable(await submit(target, parent2, W.quiz1, { learnerId: W.gamma.id }), `${role}: third-tenant parent submits for own child`);
  assert.equal((await submit(target, parent2, W.quiz1, { learnerId: W.alpha.id })).statusCode, 403, `${role}: third-tenant parent naming the linked learner`);
  assert.deepEqual(await writes(W, quizIds), before, `${role}: nothing was written`);
}

/** Two linked teachers in different tenants do not see each other's quiz or its results. */
async function twoLinkedTeachers(target: any, W: World, role: string, alphaSubmissionId: string) {
  const pin = await pinToken(W.alpha);
  const onQuiz2 = await submit(target, pin, W.quiz2);
  assert.equal(onQuiz2.statusCode, 201, onQuiz2.body);
  const quiz2SubmissionId = onQuiz2.json().submissionId as string;
  const before = await writes(W, [W.quiz1.id, W.quiz2.id]);

  const t1 = await adultToken(W.teacher1, "TEACHER");
  const t2 = await adultToken(W.teacher2, "TEACHER");
  const home = await adultToken(W.teacherHome, "TEACHER");
  const cases: Array<[string, string, Quiz, string, Quiz]> = [
    ["teacher 2 on teacher 1's quiz", t2, W.quiz1, alphaSubmissionId, W.quiz2],
    ["teacher 1 on teacher 2's quiz", t1, W.quiz2, quiz2SubmissionId, W.quiz1],
  ];
  for (const [label, t, theirs, theirSubmission, own] of cases) {
    const who = `${role}, ${label}`;
    // Teacher routes are scoped to the author.
    assert.equal((await teacherResults(target, t, theirs.id)).statusCode, 404, `${who}: results`);
    assert.equal((await teacherRead(target, t, theirs.id, theirSubmission)).statusCode, 404, `${who}: submission read`);
    assert.equal((await teacherReview(target, t, theirs.id, theirSubmission, "quiz-review-v1:x", [])).statusCode, 404, `${who}: review`);
    // Their own quiz id does not open the other quiz's submission either.
    assert.equal((await teacherRead(target, t, own.id, theirSubmission)).statusCode, 404, `${who}: the other quiz's submission under the own quiz id`);
    // Acting for the learner: a teacher of another tenant is refused before the quiz is read.
    for (const res of [await take(target, t, theirs.id, W.alpha.id), await submit(target, t, theirs, { learnerId: W.alpha.id }), await ownRead(target, t, theirs.id, theirSubmission, W.alpha.id)]) {
      assertNotAvailable(res, `${who}: acting for the learner`);
    }
    // Each teacher's own results carry only their own quiz's submissions.
    const mine = await teacherResults(target, t, own.id);
    assert.equal(mine.statusCode, 200, mine.body);
    assert.ok((mine.json().submissions as any[]).length >= 1, `${who}: own results are not empty`);
    assert.ok((mine.json().submissions as any[]).every((s) => s.id !== theirSubmission), `${who}: own results never carry the other quiz's submission`);
  }
  // A linked teacher whose account is in the learner's own tenant acts for
  // the learner on quizzes of that tenant, as before, and gains nothing on a
  // quiz of another tenant.
  assert.equal((await take(target, home, W.quizHome.id, W.alpha.id)).statusCode, 200, `${role}: home-tenant teacher, own quiz, for the learner`);
  for (const [quiz, submissionId] of [[W.quiz1, alphaSubmissionId], [W.quiz2, quiz2SubmissionId]] as const) {
    assertNotAvailable(await take(target, home, quiz.id, W.alpha.id), `${role}: home-tenant teacher takes another tenant's quiz for the learner`);
    assertNotAvailable(await submit(target, home, quiz, { learnerId: W.alpha.id }), `${role}: home-tenant teacher submits another tenant's quiz for the learner`);
    assertNotAvailable(await ownRead(target, home, quiz.id, submissionId, W.alpha.id), `${role}: home-tenant teacher reads the learner's result on another tenant's quiz`);
    assert.equal((await teacherResults(target, home, quiz.id)).statusCode, 404, `${role}: home-tenant teacher, another teacher's results`);
  }
  assert.deepEqual(await writes(W, [W.quiz1.id, W.quiz2.id]), before, `${role}: no refused call wrote anything`);
}

/** A pending (ungraded) submission of a linked learner of another tenant: the author reviews it; the rows stay in the family's tenant. */
async function authorReviewsAcrossTenants(target: any, W: World, role: string) {
  const { quizSubmissions, quizResponses, auditEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [pending] = await db.insert(quizSubmissions).values({
    tenantId: W.familyTenantId, quizId: W.quiz1.id, learnerId: W.alpha.id, status: "submitted", maxScore: 4, submittedAt: new Date(Date.now() - 60 * 60 * 1000),
  } as any).returning();
  const responses = await db.insert(quizResponses).values(W.quiz1.questionIds.map((questionId) => ({ tenantId: W.familyTenantId, submissionId: pending.id, questionId, response: "recorded" } as any))).returning();
  const t1 = await adultToken(W.teacher1, "TEACHER");

  const detail = await teacherRead(target, t1, W.quiz1.id, pending.id);
  assert.equal(detail.statusCode, 200, `${role}: ${detail.body}`);
  assert.equal(detail.json().canReview, true, detail.body);
  const scores = responses.map((r: any) => ({ responseId: r.id, pointsEarned: 1 }));
  const key = randomUUID();
  const saved = await teacherReview(target, t1, W.quiz1.id, pending.id, detail.json().version, scores, key);
  assert.equal(saved.statusCode, 200, `${role}: review: ${saved.body}`);
  assert.equal(saved.json().submission.score, 3);
  assert.equal(saved.json().submission.status, "graded");
  const replay = await teacherReview(target, t1, W.quiz1.id, pending.id, detail.json().version, scores, key);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().deduped, true);

  const [row] = await db.select().from(quizSubmissions).where(eq(quizSubmissions.id, pending.id));
  assert.equal(row.tenantId, W.familyTenantId, `${role}: the graded submission is still under the family's tenant`);
  assert.equal(row.status, "graded");
  assert.ok((await responsesOf(pending.id)).every((r) => r.tenantId === W.familyTenantId && r.pointsEarned === 1));
  const audits = (await db.select().from(auditEvents).where(and(eq(auditEvents.eventType, "GRADE_RECORDED"), eq(auditEvents.resourceId, pending.id)))) as any[];
  assert.equal(audits.length, 1, `${role}: one grade audit event`);
  assert.equal(audits[0].tenantId, W.familyTenantId, `${role}: the grade audit event is in the learner's tenant`);
  assert.equal(audits[0].userId, W.teacher1.id);

  // Another pending row, for the revoke scenario.
  const [second] = await db.insert(quizSubmissions).values({
    tenantId: W.familyTenantId, quizId: W.quiz1.id, learnerId: W.alpha.id, status: "submitted", maxScore: 4, submittedAt: new Date(Date.now() - 30 * 60 * 1000),
  } as any).returning();
  const secondResponses = await db.insert(quizResponses).values(W.quiz1.questionIds.map((questionId) => ({ tenantId: W.familyTenantId, submissionId: second.id, questionId, response: "recorded" } as any))).returning();
  const secondDetail = await teacherRead(target, t1, W.quiz1.id, second.id);
  assert.equal(secondDetail.statusCode, 200, secondDetail.body);
  return { pendingId: second.id as string, version: secondDetail.json().version as string, scores: secondResponses.map((r: any) => ({ responseId: r.id, pointsEarned: 1 })) };
}

/** The parent revokes the link after submissions exist. */
async function revokeAfterSubmission(target: any, W: World, role: string, alphaSubmissionId: string, pending: { pendingId: string; version: string; scores: unknown[] }) {
  const { quizSubmissions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const t1 = await adultToken(W.teacher1, "TEACHER");
  const pin = await pinToken(W.alpha);
  const snapshot = async () => JSON.stringify([
    (await submissionsOf([W.quiz1.id])).sort((a, b) => a.id.localeCompare(b.id)),
    (await responsesOf(alphaSubmissionId)).sort((a, b) => a.id.localeCompare(b.id)),
    (await responsesOf(pending.pendingId)).sort((a, b) => a.id.localeCompare(b.id)),
  ]);
  const before = await snapshot();
  const unknownRead = await teacherRead(target, t1, W.quiz1.id, randomUUID());
  assert.equal(unknownRead.statusCode, 404, unknownRead.body);

  await setLink(W.link1, "REVOKED");
  try {
    // The author no longer reads that learner's submissions: the refusal is
    // the one an unknown submission id gets.
    for (const id of [alphaSubmissionId, pending.pendingId]) {
      assertSame(await teacherRead(target, t1, W.quiz1.id, id), unknownRead, `${role}: review read after the revoke`);
    }
    const review = await teacherReview(target, t1, W.quiz1.id, pending.pendingId, pending.version, pending.scores);
    assert.equal(review.statusCode, 404, `${role}: review write after the revoke: ${review.body}`);
    assert.equal(review.body, unknownRead.body);
    const results = await teacherResults(target, t1, W.quiz1.id);
    assert.equal(results.statusCode, 200, results.body);
    assert.deepEqual(results.json().submissions, [], `${role}: the author's results no longer list the learner`);

    // The learner no longer has the quiz either: the one 404, nothing listed.
    assert.equal((await listed(target, pin)).has(W.quiz1.id), false, `${role}: not listed after the revoke`);
    assertNotAvailable(await take(target, pin, W.quiz1.id), `${role}: take after the revoke`);
    assertNotAvailable(await submit(target, pin, W.quiz1), `${role}: submit after the revoke`);
    assertNotAvailable(await ownRead(target, pin, W.quiz1.id, alphaSubmissionId), `${role}: own submission read after the revoke`);

    // The learner's data did not move and was not touched.
    assert.equal(await snapshot(), before, `${role}: the revoke and the refused calls changed no stored row`);
    const rows = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, W.quiz1.id))) as any[];
    assert.ok(rows.length >= 3 && rows.every((r) => r.tenantId === W.familyTenantId), `${role}: every submission stays under the family's tenant`);
    const [stillPending] = rows.filter((r) => r.id === pending.pendingId);
    assert.equal(stillPending.status, "submitted", `${role}: the refused review graded nothing`);
  } finally {
    await setLink(W.link1, "ACCEPTED");
  }
  // Re-accepting restores exactly the previous reads.
  assert.equal((await teacherRead(target, t1, W.quiz1.id, alphaSubmissionId)).statusCode, 200, `${role}: read after re-accept`);
  assert.equal((await take(target, pin, W.quiz1.id)).statusCode, 200, `${role}: take after re-accept`);
}

async function wholeRule(target: any, W: World, role: string) {
  const { submissionId } = await linkedTeacherOfAnotherTenant(target, W, role);
  await teacherWithoutAnAcceptedLink(target, W, role);
  await learnersWithoutTheLink(target, W, role, submissionId);
  await twoLinkedTeachers(target, W, role, submissionId);
  const pending = await authorReviewsAcrossTenants(target, W, role);
  await revokeAfterSubmission(target, W, role, submissionId, pending);
}

// ── Owner role: one case per scenario, on one world ──────────────────────

let W: World;
let alphaSubmissionId: string;
let pendingReview: { pendingId: string; version: string; scores: unknown[] };

test("a linked teacher of another tenant: the learner is listed the quiz, takes it without the answer key, submits, and both read the result; the rows are stored under the learner's tenant", { skip: SKIP }, async () => {
  W = await seedWorld();
  ({ submissionId: alphaSubmissionId } = await linkedTeacherOfAnotherTenant(app, W, "owner role"));
});

test("a teacher of another tenant with no link, or a pending, revoked, declined, expired or suspended one: not listed, the one 404 on take, submit and the submission read, nothing written", { skip: SKIP }, async () => {
  await teacherWithoutAnAcceptedLink(app, W, "owner role");
});

test("a learner of a third tenant and a sibling without the link read and write nothing of the quiz", { skip: SKIP }, async () => {
  await learnersWithoutTheLink(app, W, "owner role", alphaSubmissionId);
});

test("two teachers in different tenants linked to the same learner do not see each other's quiz or its results", { skip: SKIP }, async () => {
  await twoLinkedTeachers(app, W, "owner role", alphaSubmissionId);
});

test("the author reviews a pending submission of a linked learner of another tenant; the graded rows and the audit event stay in the learner's tenant", { skip: SKIP }, async () => {
  pendingReview = await authorReviewsAcrossTenants(app, W, "owner role");
});

test("revoking the link after a submission refuses the author's review and the learner's take; the learner's data stays under the family's tenant", { skip: SKIP }, async () => {
  await revokeAfterSubmission(app, W, "owner role", alphaSubmissionId, pendingReview);
});

// ── The non-bypassing runtime role: the whole rule again, on a fresh world ─

function runtimeUrl(): string {
  if (process.env.AIVO_RLS_RUNTIME_DATABASE_URL) return process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 requires an explicitly provisioned AIVO_RLS_RUNTIME_DATABASE_URL (a disposable app_runtime login); " +
        "the passwordless app_runtime fallback is for local trust-auth clusters only",
    );
  }
  const u = new URL(process.env.DATABASE_URL!);
  u.username = "app_runtime";
  u.password = "";
  return u.toString();
}

test("on the non-bypassing app_runtime role the whole rule holds: linked, unlinked, third tenant, two teachers, review and revoke", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");

  let runtimeDb: any = null;
  let skipReason: string | null = null;
  try {
    runtimeDb = createDb(runtimeUrl());
    const rows = (await runtimeDb.execute(
      sql`select current_user as u, r.rolsuper as s, r.rolbypassrls as b,
                 (select tableowner from pg_tables where schemaname = 'public' and tablename = 'learners') as owner
            from pg_roles r where r.rolname = current_user`,
    )) as any;
    const row = (rows.rows ?? rows)[0] as { u: string; s: boolean; b: boolean; owner: string | null };
    if (row.s || row.b) skipReason = `runtime role ${row.u} is superuser/bypassrls — RLS would not be enforced`;
    else if (row.u !== "app_runtime") skipReason = `runtime role is ${row.u}, not the production-equivalent app_runtime role`;
    else if (row.owner === row.u) skipReason = `runtime role ${row.u} owns learners — RLS without FORCE does not bind the owner`;
  } catch (err) {
    // First line only: a driver error's message can carry the failed statement.
    skipReason = `cannot connect as the RLS runtime role: ${String((err as Error).message).split("\n")[0]}`;
  }
  if (skipReason) {
    if (runtimeDb) await closeDb(runtimeDb);
    prerequisiteSkipOrFail(skipReason); // throws under the certification env: this case never skips there
    return t.skip(skipReason);
  }

  const runtimeApp = Fastify({ logger: false });
  (runtimeApp as any).db = runtimeDb;
  await registerTeacherQuizRoutes(runtimeApp);
  await runtimeApp.ready();
  try {
    const R = await seedWorld();
    // The two connections really differ: outside a tenant context the runtime
    // role sees none of the learner rows the owner connection seeded.
    const unscoped = (await runtimeDb.execute(sql`select count(*)::int as n from learners where id = ${R.alpha.id}`)) as any;
    assert.equal(Number((unscoped.rows ?? unscoped)[0].n), 0, "RLS hides learners outside a tenant context");
    await wholeRule(runtimeApp, R, "app_runtime role");
  } finally {
    await runtimeApp.close();
    await closeDb(runtimeDb);
  }
});
