/**
 * Sprint 6 (invite-flows) — Track 1: teacher enrolls a learner.
 *
 * Exercises POST /api/teacher/enroll end-to-end against a real Postgres:
 *   1. A district teacher (no pre-existing learner) enrolls a new student,
 *      supplying the parent's email.
 *   2. The learner + a PENDING parent user are created, the learner is enrolled
 *      in the teacher's (auto-created) classroom, and a teacher_parent_invite is
 *      issued.
 *   3. GET /api/teacher/roster returns the new learner with source "classroom".
 *
 * Skips when DATABASE_URL is not set — matches the sibling invite-flow tests.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerTeacherRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  await app.close();
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("teacher → enroll learner: creates learner + pending parent + classroom + invite, shows on roster", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, teacherParentInvites } =
    await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db
    .insert(tenants)
    .values({ name: `enroll-${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ms. Enroll", role: "TEACHER", email: `enroll-teacher-${stamp}@test.local` } as any)
    .returning();

  const parentEmail = `enroll-parent-${stamp}@test.local`;
  let foreignTenantId: string | undefined;

  try {
    const [foreignTenant] = await db
      .insert(tenants)
      .values({ name: `enroll-foreign-${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();
    foreignTenantId = foreignTenant.id;
    const [foreignSchool] = await db
      .insert(schools)
      .values({ tenantId: foreignTenant.id, name: `enroll-foreign-school-${stamp}` } as any)
      .returning();

    const teacherToken = await tokenFor({
      sub: teacher.id,
      role: "TEACHER",
      tenantId: t.id,
      email: teacher.email,
      name: "Ms. Enroll",
    });

    // 1. Enroll a brand-new student.
    const res = await app.inject({
      method: "POST",
      url: "/api/teacher/enroll",
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: { learnerName: "Robin Vega", gradeLevel: "Grade 3", parentEmail },
    });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json() as any;
    assert.ok(body.learner?.id, "returns the created learner id");
    assert.equal(body.learner.name, "Robin Vega");
    assert.equal(body.invite.parentEmail, parentEmail);
    const [classroom] = await db.select().from(classrooms).where(eq(classrooms.teacherId, teacher.id));
    const [school] = await db.select().from(schools).where(eq(schools.id, classroom.schoolId));
    assert.equal(classroom.tenantId, t.id);
    assert.equal(school.tenantId, t.id);
    assert.notEqual(school.id, foreignSchool.id);

    // 1b. BX08 item 1: joining the classroom enqueued brain-svc's pacing
    //     refresh in the same transaction (outbox → /internal/pacing-refresh).
    const { adaptiveEventOutbox } = await import("@aivo/db");
    const [refresh] = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(
        eq(
          adaptiveEventOutbox.idempotencyKey,
          `pacing-refresh|classroom_joined|${body.learner.id}|${classroom.id}`,
        ),
      );
    assert.ok(refresh, "classroom join enqueues pacing.refresh.requested");
    assert.equal(refresh.eventType, "pacing.refresh.requested");
    assert.equal(refresh.audience, "brain-svc");
    assert.equal(refresh.targetPath, "/api/brain/pacing/internal/pacing-refresh");
    assert.deepEqual((refresh.payload as any).learnerIds, [body.learner.id]);
    assert.equal((refresh.payload as any).reason, "classroom_joined");
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.id, refresh.id));

    // 2. A PENDING parent user was materialised with that email.
    const [parentUser] = await db.select().from(users).where(eq(users.email, parentEmail));
    assert.ok(parentUser, "pending parent user created");
    assert.equal(parentUser.role, "PARENT");
    // 2b. The learner points at that parent (FK satisfied before the parent joins).
    const [learnerRow] = await db.select().from(learners).where(eq(learners.id, body.learner.id));
    assert.equal(learnerRow.parentId, parentUser.id);

    // 3. A pending teacher→parent invite exists.
    const invites = await db
      .select()
      .from(teacherParentInvites)
      .where(eq(teacherParentInvites.learnerId, body.learner.id));
    assert.equal(invites.length, 1);
    assert.equal(invites[0].status, "PENDING");

    // 4. The learner now shows on the teacher's unified roster as a classroom enrollment.
    const rosterRes = await app.inject({
      method: "GET",
      url: "/api/teacher/roster",
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(rosterRes.statusCode, 200, rosterRes.body);
    const roster = rosterRes.json() as any[];
    const entry = roster.find((r) => r.learnerId === body.learner.id);
    assert.ok(entry, "enrolled learner appears on the roster");
    assert.equal(entry.source, "classroom");

    // 5. The learner also appears in the main students composite (which now unifies
    //    classroom enrollments with parent-invite links).
    const studentsRes = await app.inject({
      method: "GET",
      url: "/api/family/teacher/students",
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(studentsRes.statusCode, 200, studentsRes.body);
    const students = studentsRes.json() as any[];
    assert.ok(students.find((s) => s.id === body.learner.id), "enrolled learner appears in /students");

    // 6. The teacher calendar surfaces the pending parent-invite expiry as a "meetings" event.
    const calRes = await app.inject({
      method: "GET",
      url: "/api/family/teacher/calendar",
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(calRes.statusCode, 200, calRes.body);
    const cal = calRes.json() as { events: any[] };
    const meeting = cal.events.find((e) => e.kind === "meetings" && e.learnerId === body.learner.id);
    assert.ok(meeting, "invite expiry shows on the teacher calendar");
    assert.ok(!Number.isNaN(Date.parse(meeting.date)), "calendar event has a valid ISO date");

    // 7. Report data for the enrolled learner is teacher-scoped and well-formed.
    const reportRes = await app.inject({
      method: "GET",
      url: `/api/family/teacher/reports/${body.learner.id}/data`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(reportRes.statusCode, 200, reportRes.body);
    const report = reportRes.json() as any;
    assert.equal(report.learnerName, "Robin Vega");
    assert.ok(Array.isArray(report.goals), "report includes a goals array");
    assert.ok(!Number.isNaN(Date.parse(report.generatedAt)), "report has a valid generatedAt");

    // 8. Mastery gradebook surfaces seeded skill entries for the enrolled learner.
    const { gradebookEntries } = await import("@aivo/db");
    await db.insert(gradebookEntries).values({ tenantId: t.id, learnerId: body.learner.id, subject: "Math", skill: "Addition", masteryScore: 0.8, trend: "up" } as any);
    const gbRes = await app.inject({
      method: "GET",
      url: "/api/family/teacher/gradebook",
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(gbRes.statusCode, 200, gbRes.body);
    const gb = gbRes.json() as { subjects: string[]; learners: any[] };
    assert.ok(gb.subjects.includes("Math"), "gradebook lists the seeded subject");
    const gbLearner = gb.learners.find((l) => l.learnerId === body.learner.id);
    assert.ok(gbLearner, "enrolled learner appears in the gradebook");
    assert.equal(gbLearner.subjectAvgs.Math, 80, "0.8 mastery normalised to 80%");
  } finally {
    // Cleanup in FK order: enrollments + invites → classrooms → learners → schools → users → tenant.
    const teacherClassrooms = await db.select({ id: classrooms.id }).from(classrooms).where(eq(classrooms.teacherId, teacher.id));
    for (const c of teacherClassrooms) {
      await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, c.id));
    }
    await db.delete(teacherParentInvites).where(eq(teacherParentInvites.tenantId, t.id));
    const { gradebookEntries } = await import("@aivo/db");
    await db.delete(gradebookEntries).where(eq(gradebookEntries.tenantId, t.id));
    await db.delete(classrooms).where(eq(classrooms.teacherId, teacher.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(schools).where(eq(schools.tenantId, t.id));
    if (foreignTenantId) {
      await db.delete(schools).where(eq(schools.tenantId, foreignTenantId));
      await db.delete(tenants).where(eq(tenants.id, foreignTenantId));
    }
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await teardown(app, db);
  }
});

test("SEC-4: a self-registered school awaiting verification cannot enroll a learner; verification flips it", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `enroll-pending-${stamp}`, type: "B2B_SCHOOL", verificationStatus: "pending" } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Mx. Pending", role: "TEACHER", email: `enroll-pending-${stamp}@test.local` } as any)
    .returning();
  try {
    const teacherToken = await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email });
    const enroll = () =>
      app.inject({
        method: "POST",
        url: "/api/teacher/enroll",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { learnerName: "Pat Pending", gradeLevel: "Grade 2", parentEmail: `enroll-pending-parent-${stamp}@test.local` },
      });
    const refused = await enroll();
    assert.equal(refused.statusCode, 403, refused.body);
    assert.equal(refused.json().code, "tenant_verification_pending");
    assert.equal((await db.select().from(learners).where(eq(learners.tenantId, t.id))).length, 0);

    await db.update(tenants).set({ verificationStatus: "verified" } as any).where(eq(tenants.id, t.id));
    const ok = await enroll();
    assert.equal(ok.statusCode, 201, ok.body);
    assert.equal((await db.select().from(learners).where(eq(learners.tenantId, t.id))).length, 1);
  } finally {
    await teardown(app, db);
  }
});
