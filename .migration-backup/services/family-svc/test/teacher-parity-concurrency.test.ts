/**
 * Web teacher parity (WS5, boards 1b/1c/1d) — impact read, If-Match optimistic
 * concurrency (412), publish-block on delete (409), closed-assignment score
 * gate (403), CRUD audit trail, and the AC-12 invariant (assignment edits
 * never touch existing scores). Runs vs Postgres (skips when DATABASE_URL is
 * unset — CI provides one; locally `pnpm test` in this package does too).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  const { registerTeacherGradebookRoutes } = await import("../src/routes/teacher-gradebook.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await registerTeacherGradebookRoutes(app);
  await app.ready();
  return { app, db };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("quiz parity: impact read → gated delete (409/412/404) → audited 200", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { tenants, users, learners, learnerTeachers, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses, auditEvents } = await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `qpi-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Impact", role: "TEACHER", email: `qpi-teacher-${stamp}@test.local` } as any).returning();
  const [teacherB] = await db.insert(users).values({ tenantId: t.id, name: "Mr. Other", role: "TEACHER", email: `qpi-other-${stamp}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `qpi-parent-${stamp}@test.local` } as any).returning();
  const [luser] = await db.insert(users).values({ tenantId: t.id, name: "Impact Learner", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: luser.id, parentId: parent.id, name: "Impact Learner" } as any).returning();
  await db.insert(learnerTeachers).values({ tenantId: t.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date() } as any);

  try {
    const auth = { authorization: `Bearer ${await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email })}` };
    const authB = { authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: t.id, email: teacherB.email })}` };

    // Build a quiz with one question, publish it, record one submission.
    const created = await app.inject({ method: "POST", url: "/api/family/teacher/quizzes", headers: auth, payload: { title: "Impact quiz", subject: "Science" } });
    assert.equal(created.statusCode, 201, created.body);
    const quizId = (created.json() as any).quiz.id;
    const q = await app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions`, headers: auth, payload: { type: "true_false", prompt: "Water is wet.", correctAnswer: "true" } });
    assert.equal(q.statusCode, 201, q.body);
    const questionId = (q.json() as any).question.id;
    assert.equal((await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: auth, payload: { status: "published" } })).statusCode, 200);
    const sub = await app.inject({ method: "POST", url: `/api/family/quizzes/${quizId}/submit`, headers: auth, payload: { learnerId: learner.id, answers: [{ questionId, response: "true" }] } });
    assert.equal(sub.statusCode, 201, sub.body);

    // 1. Impact read on a published quiz: canDelete=false, real counts, no
    // fabricated fields (reportCount / linkedAssignmentCount are honestly
    // OMITTED — nothing in the schema backs them).
    const impRes = await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}/impact`, headers: auth });
    assert.equal(impRes.statusCode, 200, impRes.body);
    const imp = impRes.json() as any;
    assert.equal(imp.canDelete, false);
    assert.equal(imp.reason, "published");
    assert.equal(imp.shareLinkActive, true);
    assert.equal(imp.questionCount, 1);
    assert.equal(imp.submissionCount, 1);
    assert.equal(imp.learnerCount, 1);
    assert.ok(!("reportCount" in imp), "no reports concept exists for quizzes — the field must be omitted, not zero-faked");
    assert.ok(!("linkedAssignmentCount" in imp), "grade_assignments carry no quiz link — the field must be omitted");
    assert.equal(typeof imp.version, "string");
    assert.equal(imp.version, imp.updatedAt);

    // 2. DELETE of a published quiz is refused server-side (F1) even with the
    // fresh version — 409 state_changed.
    const del409 = await app.inject({ method: "DELETE", url: `/api/family/teacher/quizzes/${quizId}`, headers: { ...auth, "if-match": imp.version } });
    assert.equal(del409.statusCode, 409, del409.body);
    assert.deepEqual(del409.json(), { error: "state_changed", status: "published" });

    // 3. Unpublish (bumps updatedAt) → the OLD version is now stale → 412
    // with the server record + serverUpdatedAt.
    assert.equal((await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: auth, payload: { status: "archived" } })).statusCode, 200);
    const del412 = await app.inject({ method: "DELETE", url: `/api/family/teacher/quizzes/${quizId}`, headers: { ...auth, "if-match": imp.version } });
    assert.equal(del412.statusCode, 412, del412.body);
    const conflict = del412.json() as any;
    assert.equal(conflict.error, "version_conflict");
    assert.equal(conflict.serverRecord.quiz.id, quizId);
    assert.equal(conflict.serverRecord.quiz.status, "archived");
    assert.equal(conflict.serverUpdatedAt, new Date(conflict.serverRecord.quiz.updatedAt).toISOString());

    // 4. PATCH with a stale If-Match is refused the same way; with the fresh
    // token it lands and is audited by field NAME only (no title text).
    const patch412 = await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: { ...auth, "if-match": imp.version }, payload: { title: "New title" } });
    assert.equal(patch412.statusCode, 412, patch412.body);
    const fresh = (patch412.json() as any).serverUpdatedAt as string;
    const patchOk = await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: { ...auth, "if-match": fresh }, payload: { title: "Renamed impact quiz" } });
    assert.equal(patchOk.statusCode, 200, patchOk.body);
    assert.equal((patchOk.json() as any).quiz.title, "Renamed impact quiz");
    const updAudits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "QUIZ_UPDATED")));
    assert.ok(updAudits.length >= 1, "quiz PATCH is audited");
    const updDetails = JSON.stringify(updAudits.map((a) => a.details));
    assert.ok(updDetails.includes('"title"'), "changed field name recorded");
    assert.ok(!updDetails.includes("Renamed impact quiz"), "title CONTENT never lands in the audit trail");

    // 5. Cross-teacher denial: impact read, PATCH and DELETE are all 404 for
    // a teacher who does not own the quiz.
    for (const [method, url] of [["GET", `/api/family/teacher/quizzes/${quizId}/impact`], ["PATCH", `/api/family/teacher/quizzes/${quizId}`], ["DELETE", `/api/family/teacher/quizzes/${quizId}`]] as const) {
      const res = await app.inject({ method, url, headers: authB, ...(method === "PATCH" ? { payload: { title: "hijack" } } : {}) });
      assert.equal(res.statusCode, 404, `${method} ${url} must be 404 for a non-owner, got ${res.statusCode}`);
    }

    // 6. Delete with the CURRENT version succeeds, cascades, and is audited
    // with the real counts. (Header-absent legacy deletes stay allowed — see
    // the draft-quiz test below.)
    const impNow = (await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}/impact`, headers: auth })).json() as any;
    assert.equal(impNow.canDelete, true);
    const delOk = await app.inject({ method: "DELETE", url: `/api/family/teacher/quizzes/${quizId}`, headers: { ...auth, "if-match": impNow.version } });
    assert.equal(delOk.statusCode, 200, delOk.body);
    assert.deepEqual(delOk.json(), { deleted: true });
    const gone = await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}`, headers: auth });
    assert.equal(gone.statusCode, 404);
    const delAudits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "QUIZ_DELETED")));
    assert.equal(delAudits.length, 1, "quiz delete is audited exactly once");
    assert.equal((delAudits[0].details as any).submissionCount, 1);
    assert.equal((delAudits[0].details as any).questionCount, 1);

    // 7. Legacy path: a DRAFT quiz deletes fine with NO If-Match header
    // (mobile keeps its current flow this wave).
    const draft = await app.inject({ method: "POST", url: "/api/family/teacher/quizzes", headers: auth, payload: { title: "Draft to delete" } });
    const draftId = (draft.json() as any).quiz.id;
    const draftImpact = (await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${draftId}/impact`, headers: auth })).json() as any;
    assert.equal(draftImpact.canDelete, true);
    assert.equal(draftImpact.submissionCount, 0);
    const legacyDel = await app.inject({ method: "DELETE", url: `/api/family/teacher/quizzes/${draftId}`, headers: auth });
    assert.equal(legacyDel.statusCode, 200, "header-absent delete must stay backward compatible");
  } finally {
    const subs = await db.select({ id: quizSubmissions.id }).from(quizSubmissions).where(eq(quizSubmissions.tenantId, t.id));
    if (subs.length) await db.delete(quizResponses).where(eq(quizResponses.tenantId, t.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, t.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, t.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, t.id));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, t.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});

test("gradebook parity: policy read, category/assignment If-Match, closed-score gate, AC-12", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, gradeCategories, gradeAssignments, gradeScores, auditEvents } = await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `gpc-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Version", role: "TEACHER", email: `gpc-teacher-${stamp}@test.local` } as any).returning();
  const [teacherB] = await db.insert(users).values({ tenantId: t.id, name: "Mr. Other", role: "TEACHER", email: `gpc-other-${stamp}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Parent", role: "PARENT", email: `gpc-parent-${stamp}@test.local` } as any).returning();
  const [luser] = await db.insert(users).values({ tenantId: t.id, name: "Vera Version", role: "LEARNER" } as any).returning();
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `gpc-school-${stamp}` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: luser.id, parentId: parent.id, name: "Vera Version", schoolId: school.id } as any).returning();
  const [classroom] = await db
    .insert(classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Room V", teacherId: teacher.id })
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id } as any);

  try {
    const auth = { authorization: `Bearer ${await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email })}` };
    const authB = { authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: t.id, email: teacherB.email })}` };

    // 0. Grade policy: the engine normalises relative weights at compute
    // time, so the endpoint reports exactly that — no percent_100 invention.
    const policy = await app.inject({ method: "GET", url: "/api/family/teacher/grade-policy", headers: auth });
    assert.equal(policy.statusCode, 200, policy.body);
    assert.deepEqual(policy.json(), { weightMode: "relative", source: "default" });

    // 1. Category create stamps updatedAt (0190) → it IS the version token.
    const catRes = await app.inject({ method: "POST", url: "/api/family/teacher/grade-categories", headers: auth, payload: { name: "Labs", weight: 30 } });
    assert.equal(catRes.statusCode, 201, catRes.body);
    const cat = (catRes.json() as any).category;
    assert.ok(cat.updatedAt, "created category carries updatedAt");
    const catVersion = new Date(cat.updatedAt).toISOString();

    // 2. PATCH with the fresh version lands, bumps updatedAt, audits.
    const catOk = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-categories/${cat.id}`, headers: { ...auth, "if-match": catVersion }, payload: { weight: 40 } });
    assert.equal(catOk.statusCode, 200, catOk.body);
    const catAfter = (catOk.json() as any).category;
    assert.equal(catAfter.weight, 40);
    assert.notEqual(new Date(catAfter.updatedAt).toISOString(), catVersion, "PATCH must bump the version");

    // 3. Replaying the OLD version → 412 with serverRecord.category (incl.
    // updatedAt) + serverUpdatedAt.
    const cat412 = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-categories/${cat.id}`, headers: { ...auth, "if-match": catVersion }, payload: { weight: 55 } });
    assert.equal(cat412.statusCode, 412, cat412.body);
    const catConflict = cat412.json() as any;
    assert.equal(catConflict.error, "version_conflict");
    assert.equal(catConflict.serverRecord.category.weight, 40);
    assert.equal(catConflict.serverUpdatedAt, new Date(catConflict.serverRecord.category.updatedAt).toISOString());
    const catAudits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "GRADE_CATEGORY_UPDATED")));
    assert.equal(catAudits.length, 1, "only the successful category PATCH is audited");

    // 4. Assignment in the category, with a recorded score.
    const aRes = await app.inject({ method: "POST", url: "/api/family/teacher/grade-assignments", headers: auth, payload: { title: "Lab report", categoryId: cat.id, maxPoints: 20 } });
    assert.equal(aRes.statusCode, 201, aRes.body);
    const assignment = (aRes.json() as any).assignment;
    const aVersion = new Date(assignment.updatedAt).toISOString();
    const put = await app.inject({ method: "PUT", url: `/api/family/teacher/grade-assignments/${assignment.id}/scores`, headers: auth, payload: { scores: [{ learnerId: learner.id, pointsEarned: 18, notes: "Solid" }] } });
    assert.equal(put.statusCode, 200, put.body);
    assert.equal((put.json() as any).saved, 1);

    // 5. AC-12: PATCH maxPoints 20 → 40 with If-Match. The entered points are
    // NEVER re-scaled — the score row is byte-identical afterwards.
    const before = await db.select().from(gradeScores).where(eq(gradeScores.assignmentId, assignment.id));
    const aPatch = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-assignments/${assignment.id}`, headers: { ...auth, "if-match": aVersion }, payload: { maxPoints: 40, title: "Lab report (v2)" } });
    assert.equal(aPatch.statusCode, 200, aPatch.body);
    assert.equal((aPatch.json() as any).assignment.maxPoints, 40);
    const after = await db.select().from(gradeScores).where(eq(gradeScores.assignmentId, assignment.id));
    assert.deepEqual(
      after.map((s) => ({ learnerId: s.learnerId, pointsEarned: s.pointsEarned, notes: s.notes, gradedAt: new Date(s.gradedAt).toISOString() })),
      before.map((s) => ({ learnerId: s.learnerId, pointsEarned: s.pointsEarned, notes: s.notes, gradedAt: new Date(s.gradedAt).toISOString() })),
      "assignment edits must leave existing scores untouched (AC-12)",
    );
    const aAudits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "GRADE_ASSIGNMENT_UPDATED")));
    assert.ok(aAudits.length >= 1, "assignment PATCH is audited");
    assert.equal((aAudits[0].details as any).maxPointsFrom, 20);
    assert.equal((aAudits[0].details as any).maxPointsTo, 40);

    // 6. Stale assignment version → 412; invalid fields → loud 400s.
    const a412 = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-assignments/${assignment.id}`, headers: { ...auth, "if-match": aVersion }, payload: { title: "stale write" } });
    assert.equal(a412.statusCode, 412, a412.body);
    assert.equal((a412.json() as any).error, "version_conflict");
    for (const bad of [{ maxPoints: 0 }, { maxPoints: Number.NaN }, { title: "  " }, { status: "open" }, { dueDate: "not-a-date" }, { categoryId: "not-a-uuid" }]) {
      const res = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-assignments/${assignment.id}`, headers: auth, payload: bad });
      assert.equal(res.statusCode, 400, `expected 400 for ${JSON.stringify(bad)}, got ${res.statusCode}: ${res.body}`);
    }

    // 7. Close the assignment (existing status column, vocabulary
    // published|closed) → score saving is 403 assignment_closed; reopening
    // restores it.
    const close = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-assignments/${assignment.id}`, headers: auth, payload: { status: "closed" } });
    assert.equal(close.statusCode, 200, close.body);
    const putClosed = await app.inject({ method: "PUT", url: `/api/family/teacher/grade-assignments/${assignment.id}/scores`, headers: auth, payload: { scores: [{ learnerId: learner.id, pointsEarned: 5 }] } });
    assert.equal(putClosed.statusCode, 403, putClosed.body);
    assert.deepEqual(putClosed.json(), { error: "assignment_closed" });
    const stillEighteen = await db.select().from(gradeScores).where(eq(gradeScores.assignmentId, assignment.id));
    assert.equal(stillEighteen[0].pointsEarned, 18, "the refused write changed nothing");
    const reopen = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-assignments/${assignment.id}`, headers: auth, payload: { status: "published" } });
    assert.equal(reopen.statusCode, 200);
    const putReopened = await app.inject({ method: "PUT", url: `/api/family/teacher/grade-assignments/${assignment.id}/scores`, headers: auth, payload: { scores: [{ learnerId: learner.id, pointsEarned: 19 }] } });
    assert.equal(putReopened.statusCode, 200, putReopened.body);

    // 8. Cross-teacher denial on both PATCH endpoints.
    const catIso = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-categories/${cat.id}`, headers: authB, payload: { weight: 1 } });
    assert.equal(catIso.statusCode, 404, "non-owner category PATCH must be 404");
    const aIso = await app.inject({ method: "PATCH", url: `/api/family/teacher/grade-assignments/${assignment.id}`, headers: authB, payload: { title: "hijack" } });
    assert.equal(aIso.statusCode, 404, "non-owner assignment PATCH must be 404");

    // 9. Category delete detaches (scores intact) and is audited with the
    // reassignment count.
    const delCat = await app.inject({ method: "DELETE", url: `/api/family/teacher/grade-categories/${cat.id}`, headers: auth });
    assert.equal(delCat.statusCode, 200, delCat.body);
    const [detached] = await db.select().from(gradeAssignments).where(eq(gradeAssignments.id, assignment.id));
    assert.equal(detached.categoryId, null, "assignment detached, not deleted");
    const scoresKept = await db.select().from(gradeScores).where(eq(gradeScores.assignmentId, assignment.id));
    assert.equal(scoresKept.length, 1, "scores survive the category delete");
    const delAudits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "GRADE_CATEGORY_DELETED")));
    assert.equal(delAudits.length, 1);
    assert.equal((delAudits[0].details as any).detachedAssignments, 1);
  } finally {
    await db.delete(gradeScores).where(eq(gradeScores.tenantId, t.id));
    await db.delete(gradeAssignments).where(eq(gradeAssignments.tenantId, t.id));
    await db.delete(gradeCategories).where(eq(gradeCategories.tenantId, t.id));
    await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, classroom.id));
    await db.delete(classrooms).where(eq(classrooms.id, classroom.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(schools).where(eq(schools.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
