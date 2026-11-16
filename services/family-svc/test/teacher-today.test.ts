/**
 * Redesign B3 — GET /api/family/teacher/today.
 *
 * Ranking (most urgent first): overdue IEP task > review past SLA > session
 * within 60 min > other; scope is the viewer's own caseload and assignee
 * rows; another teacher's work and a learner whose link was revoked never
 * appear; names are names (never ids); a failed source is 503, never an
 * empty "nothing to do".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("pure ranking: tier order, then in-tier time, then kind/id", async () => {
  const { rankTodayItems } = await import("../src/lib/teacher-today.js");
  const base = { title: { key: "k", params: {} }, dueAt: null, target: { route: "/x", params: {} } };
  const items = [
    { ...base, kind: "assignment_due", id: "a", tier: 3, sortAt: 10, reasonKey: "assignment_due_soon" },
    { ...base, kind: "session", id: "s", tier: 2, sortAt: 5, reasonKey: "session_starting_soon" },
    { ...base, kind: "review", id: "r-new", tier: 1, sortAt: 200, reasonKey: "review_past_sla" },
    { ...base, kind: "review", id: "r-old", tier: 1, sortAt: 100, reasonKey: "review_past_sla" },
    { ...base, kind: "iep_task", id: "i", tier: 0, sortAt: 999, reasonKey: "iep_task_overdue" },
    { ...base, kind: "iep_task", id: "i-open", tier: 3, sortAt: 10, reasonKey: "iep_task_open" },
  ] as any[];
  assert.deepEqual(rankTodayItems(items).map((i) => i.id), ["i", "r-old", "r-new", "s", "i-open", "a"]);
});

test("teacher/therapist today queue over real rows", { skip: dbSuiteSkip() }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const db_ = await import("@aivo/db");
  const {
    provisionTestDatabase, tenants, users, learners, learnerTeachers, learnerTherapists, teacherQuizzes,
    quizSubmissions, spedTasks, teacherLessonAssignments, therapySessions, domainItemResponses, domainResponseReviews,
  } = db_;
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherRoutes(app);
  await app.ready();

  const tenantId = randomUUID(), teacherId = randomUUID(), otherTeacherId = randomUUID(), therapistId = randomUUID();
  const parentId = randomUUID(), learnerId = randomUUID(), revokedLearnerId = randomUUID(), quizId = randomUUID();
  const learnerUserId = randomUUID(), revokedLearnerUserId = randomUUID();
  const now = Date.now();
  const H = 3_600_000;
  const ids = {
    overdueTask: randomUUID(), futureTask: randomUUID(), otherTeacherTask: randomUUID(), revokedTask: randomUUID(),
    oldSubmission: randomUUID(), assignment: randomUUID(), farAssignment: randomUUID(),
    response: randomUUID(), review: randomUUID(), session: randomUUID(), laterSession: randomUUID(), therapistTask: randomUUID(),
  };
  try {
    await db.insert(tenants).values({ id: tenantId, name: "Today", slug: `today-${tenantId}` });
    await db.insert(users).values([
      { id: teacherId, tenantId, name: "Teacher", email: `${teacherId}@example.test`, role: "TEACHER" },
      { id: otherTeacherId, tenantId, name: "Other", email: `${otherTeacherId}@example.test`, role: "TEACHER" },
      { id: therapistId, tenantId, name: "Therapist", email: `${therapistId}@example.test`, role: "THERAPIST" },
      { id: parentId, tenantId, name: "Parent", email: `${parentId}@example.test`, role: "PARENT" },
      { id: learnerUserId, tenantId, name: "Ada", role: "LEARNER" },
      { id: revokedLearnerUserId, tenantId, name: "Rev", role: "LEARNER" },
    ] as any);
    await db.insert(learners).values([
      { id: learnerId, tenantId, userId: learnerUserId, name: "Ada Learner", parentId },
      { id: revokedLearnerId, tenantId, userId: revokedLearnerUserId, name: "Revoked Learner", parentId },
    ] as any);
    await db.insert(learnerTeachers).values([
      { tenantId, learnerId, teacherUserId: teacherId, teacherEmail: `${teacherId}@example.test`, invitedBy: parentId, status: "ACCEPTED" },
      { tenantId, learnerId: revokedLearnerId, teacherUserId: teacherId, teacherEmail: `${teacherId}@example.test`, invitedBy: parentId, status: "REVOKED", revokedAt: new Date(now - H) },
    ] as any);
    const [link] = await db.insert(learnerTherapists).values({
      tenantId, learnerId, therapistUserId: therapistId, therapistEmail: `${therapistId}@example.test`, invitedBy: parentId, status: "ACCEPTED",
    } as any).returning({ id: learnerTherapists.id });

    await db.insert(spedTasks).values([
      { id: ids.overdueTask, tenantId, learnerId, kind: "progress_report", title: "Progress report", deepLink: "/iep/x", assigneeId: teacherId, dueAt: new Date(now - 2 * H), state: "open", dedupeKey: `a-${ids.overdueTask}` },
      { id: ids.futureTask, tenantId, learnerId, kind: "meeting_prep", title: "Meeting prep", deepLink: "/iep/y", assigneeId: teacherId, dueAt: new Date(now + 72 * H), state: "in_progress", dedupeKey: `b-${ids.futureTask}` },
      { id: ids.otherTeacherTask, tenantId, learnerId, kind: "x", title: "Not mine", deepLink: "/iep/z", assigneeId: otherTeacherId, dueAt: new Date(now - 5 * H), state: "open", dedupeKey: `c-${ids.otherTeacherTask}` },
      { id: ids.revokedTask, tenantId, learnerId: revokedLearnerId, kind: "x", title: "Revoked", deepLink: "/iep/r", assigneeId: teacherId, dueAt: new Date(now - 9 * H), state: "open", dedupeKey: `d-${ids.revokedTask}` },
      { id: ids.therapistTask, tenantId, learnerId, kind: "service_log", title: "Service log", deepLink: "/iep/s", assigneeId: therapistId, dueAt: new Date(now - 1 * H), state: "open", dedupeKey: `e-${ids.therapistTask}` },
    ] as any);
    await db.insert(teacherQuizzes).values({ id: quizId, tenantId, teacherUserId: teacherId, title: "Fractions", status: "published" } as any);
    await db.insert(quizSubmissions).values({ id: ids.oldSubmission, tenantId, quizId, learnerId, status: "submitted", submittedAt: new Date(now - 72 * H) } as any);
    await db.insert(domainItemResponses).values({
      id: ids.response, tenantId, learnerId, sessionId: randomUUID(), stepId: "s1", itemVersion: 1, result: "needs_review", idempotencyKey: ids.response,
    } as any);
    await db.insert(domainResponseReviews).values({ id: ids.review, responseId: ids.response, status: "pending", createdAt: new Date(now - 1 * H) } as any);
    await db.insert(teacherLessonAssignments).values([
      { id: ids.assignment, tenantId, teacherId, title: "Reading", subject: "ela", status: "active", dueAt: new Date(now + 2 * H) },
      { id: ids.farAssignment, tenantId, teacherId, title: "Later", subject: "ela", status: "active", dueAt: new Date(now + 96 * H) },
    ] as any);
    await db.insert(therapySessions).values([
      { id: ids.session, tenantId, learnerId, therapistId: link.id, sessionDate: new Date(now + 30 * 60_000) },
      { id: ids.laterSession, tenantId, learnerId, therapistId: link.id, sessionDate: new Date(now + 5 * H) },
    ] as any);

    const bearer = async (sub: string, role: string) => ({ authorization: `Bearer ${await signJWT({ sub, tenantId, role }, "5m")}` });
    const read = (headers: Record<string, string>, qs = "") => app.inject({ method: "GET", url: `/api/family/teacher/today${qs}`, headers });

    await t.test("teacher: ranked order, own scope only, no revoked learner", async () => {
      const res = await read(await bearer(teacherId, "TEACHER"));
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.headers["cache-control"], "private, no-store");
      const body = res.json<any>();
      assert.ok(typeof body.readAt === "string");
      assert.equal(body.role, "teacher");
      assert.deepEqual(
        body.items.map((i: any) => [i.kind, i.reasonKey]),
        [
          ["iep_task", "iep_task_overdue"],
          ["review", "review_past_sla"],
          ["review", "review_waiting"],
          ["assignment_due", "assignment_due_soon"],
          ["iep_task", "iep_task_open"],
        ],
      );
      const flat = JSON.stringify(body);
      assert.ok(!flat.includes(ids.otherTeacherTask), "another teacher's task never appears");
      assert.ok(!flat.includes(ids.revokedTask), "a revoked learner's task never appears");
      assert.ok(!flat.includes(ids.farAssignment), "assignments due beyond 24h are not today's work");
      const [top, quiz] = body.items;
      assert.equal(top.id, ids.overdueTask);
      assert.deepEqual(top.target, { route: "/learners/[learnerId]/iep", params: { learnerId } });
      assert.equal(top.title.params.learnerName, "Ada Learner");
      assert.equal(quiz.dueAt, null, "no review deadline is stored, so none is invented");
      assert.deepEqual(quiz.target, { route: "/teacher/quizzes/[id]/submissions/[submissionId]", params: { id: quizId, submissionId: ids.oldSubmission } });
      assert.deepEqual(
        body.coverage.map((c: any) => [c.kind, c.verdict]),
        [["review", "available"], ["session", "no_producer"], ["iep_task", "available"], ["assignment_due", "available"]],
      );
      assert.equal(body.ranking.reviewSlaHours, 48);
      assert.deepEqual(body.items.map((i: any) => i.tier), [0, 1, 3, 3, 3]);
      assert.equal(body.ranking.tiers.length, 4);
      assert.equal(body.truncated, false);
    });

    await t.test("therapist: overdue task before session within the hour; later session excluded", async () => {
      const res = await read(await bearer(therapistId, "THERAPIST"));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json<any>();
      assert.deepEqual(body.items.map((i: any) => i.id), [ids.therapistTask, ids.session]);
      assert.equal(body.items[1].reasonKey, "session_starting_soon");
      assert.deepEqual(body.items[1].target, { route: "/therapist/sessions", params: { learner: learnerId, session: ids.session } });
    });

    await t.test("limit truncates and says so; validation", async () => {
      const res = await read(await bearer(teacherId, "TEACHER"), "?limit=1");
      assert.equal(res.statusCode, 200);
      assert.equal(res.json<any>().items.length, 1);
      assert.equal(res.json<any>().truncated, true);
      for (const qs of ["?limit=0", "?limit=51", "?limit=x"]) {
        assert.equal((await read(await bearer(teacherId, "TEACHER"), qs)).statusCode, 422, qs);
      }
    });

    await t.test("denials: 401 anonymous, typed 403 for other roles", async () => {
      assert.equal((await app.inject({ method: "GET", url: "/api/family/teacher/today" })).statusCode, 401);
      const parent = await read(await bearer(parentId, "PARENT"));
      assert.equal(parent.statusCode, 403);
      assert.equal(parent.json<any>().code, "teacher_today.role_forbidden");
    });

    await t.test("a linked learner of another tenant: their pending submission, stored under the learner's tenant, is a review until the link is revoked", async () => {
      // Owner decision 2026-11-15: the accepted link is the authorization,
      // whatever tenant the teacher is in; the submission is stored under
      // the LEARNER's tenant, which this queue used to exclude.
      const { eq } = await import("drizzle-orm");
      const familyTenantId = randomUUID(), familyParentId = randomUUID(), kidId = randomUUID(), kidUserId = randomUUID();
      const strangerId = randomUUID(), strangerUserId = randomUUID(), linkId = randomUUID();
      const linkedSubmission = randomUUID(), strangerSubmission = randomUUID();
      await db.insert(tenants).values({ id: familyTenantId, name: "Family", slug: `family-${familyTenantId}` });
      await db.insert(users).values([
        { id: familyParentId, tenantId: familyTenantId, name: "Family Parent", email: `${familyParentId}@example.test`, role: "PARENT" },
        { id: kidUserId, tenantId: familyTenantId, name: "Kid", role: "LEARNER" },
        { id: strangerUserId, tenantId: familyTenantId, name: "Stranger", role: "LEARNER" },
      ] as any);
      await db.insert(learners).values([
        { id: kidId, tenantId: familyTenantId, userId: kidUserId, name: "Family Kid", parentId: familyParentId },
        { id: strangerId, tenantId: familyTenantId, userId: strangerUserId, name: "Family Stranger", parentId: familyParentId },
      ] as any);
      await db.insert(learnerTeachers).values({
        id: linkId, tenantId: familyTenantId, learnerId: kidId, teacherUserId: teacherId, teacherEmail: `${teacherId}@example.test`, invitedBy: familyParentId, status: "ACCEPTED",
      } as any);
      await db.insert(quizSubmissions).values([
        { id: linkedSubmission, tenantId: familyTenantId, quizId, learnerId: kidId, status: "submitted", submittedAt: new Date(now - 2 * H) },
        { id: strangerSubmission, tenantId: familyTenantId, quizId, learnerId: strangerId, status: "submitted", submittedAt: new Date(now - 2 * H) },
      ] as any);
      try {
        const reviewIds = async () => ((await read(await bearer(teacherId, "TEACHER"))).json<any>().items as any[]).filter((i) => i.kind === "review").map((i) => i.id);
        const linked = await reviewIds();
        assert.ok(linked.includes(`quiz_submission:${linkedSubmission}`), `the linked learner's submission is a review: ${JSON.stringify(linked)}`);
        assert.ok(linked.includes(`quiz_submission:${ids.oldSubmission}`), "the own-tenant submission is still a review");
        assert.ok(!linked.includes(`quiz_submission:${strangerSubmission}`), "a learner without a link never appears");
        assert.ok(!((await read(await bearer(otherTeacherId, "TEACHER"))).body.includes(linkedSubmission)), "another teacher never sees it");

        await db.update(learnerTeachers).set({ status: "REVOKED", revokedAt: new Date() } as any).where(eq(learnerTeachers.id, linkId));
        const revoked = await reviewIds();
        assert.ok(!revoked.includes(`quiz_submission:${linkedSubmission}`), "a revoked link removes the submission from the queue");
        const [row] = await db.select().from(quizSubmissions).where(eq(quizSubmissions.id, linkedSubmission));
        assert.equal(row.tenantId, familyTenantId, "the submission stays under the learner's tenant");
      } finally {
        // Leave the rows of the surrounding cases as they were.
        await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, familyTenantId));
        await db.delete(learnerTeachers).where(eq(learnerTeachers.id, linkId));
      }
    });

    await t.test("a source that cannot be read fails the whole read with 503", async () => {
      const broken = Fastify({ logger: false });
      (broken as any).db = new Proxy({}, { get: () => () => { throw new Error("db down"); } });
      await registerTeacherRoutes(broken);
      await broken.ready();
      try {
        const res = await broken.inject({ method: "GET", url: "/api/family/teacher/today", headers: await bearer(teacherId, "TEACHER") });
        assert.equal(res.statusCode, 503, res.body);
        assert.equal(res.json<any>().code, "temporarily_unavailable");
        assert.equal(res.json<any>().items, undefined, "never an empty queue on failure");
      } finally {
        await broken.close();
      }
    });
  } finally {
    await app.close();
    await teardown();
  }
});
