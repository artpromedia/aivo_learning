/** PostgreSQL preserves sub-millisecond timestamps that JavaScript Date drops. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

process.env.TZ = "UTC";
const SKIP = dbSuiteSkip();
const NOW = new Date("2026-10-26T12:00:00.000Z");

test("task keysets neither repeat ASC rows nor skip DESC rows with PostgreSQL microseconds", { skip: SKIP }, async (t) => {
  const schema = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { buildRoleTaskFeed } = await import("../src/lib/role-tasks.js");
  const { dayRangeInZone } = await import("../src/lib/therapy.js");
  const { db, teardown } = await schema.provisionTestDatabase();
  try {
    const tenantId = randomUUID();
    const teacherId = randomUUID();
    const therapistId = randomUUID();
    const caregiverId = randomUUID();
    const parentId = randomUUID();
    const learnerUserId = randomUUID();
    const learnerId = randomUUID();
    await db.insert(schema.tenants).values({ id: tenantId, name: "Microsecond tasks", slug: `micro-${tenantId}` });
    await db.insert(schema.users).values([
      { id: teacherId, tenantId, role: "TEACHER", name: "Teacher", email: `${teacherId}@example.test` },
      { id: therapistId, tenantId, role: "THERAPIST", name: "Therapist", email: `${therapistId}@example.test` },
      { id: caregiverId, tenantId, role: "CAREGIVER", name: "Caregiver", email: `${caregiverId}@example.test` },
      { id: parentId, tenantId, role: "PARENT", name: "Parent", email: `${parentId}@example.test` },
      { id: learnerUserId, tenantId, role: "LEARNER", name: "Learner" },
    ] as any);
    await db.insert(schema.learners).values({ id: learnerId, tenantId, userId: learnerUserId, parentId, name: "Learner" });
    await db.insert(schema.learnerTeachers).values({ tenantId, learnerId, teacherUserId: teacherId, teacherEmail: `${teacherId}@example.test`, invitedBy: parentId, status: "ACCEPTED" });
    const therapistLinkId = randomUUID();
    await db.insert(schema.learnerTherapists).values({ id: therapistLinkId, tenantId, learnerId, therapistUserId: therapistId, therapistEmail: `${therapistId}@example.test`, invitedBy: parentId, specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED" });
    const caregiverGrantId = randomUUID();
    await db.insert(schema.learnerAccessGrants).values({ id: caregiverGrantId, tenantId, learnerId, grantedBy: parentId, userId: caregiverId, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED" });
    await db.insert(schema.accessGrantPermissions).values({ grantId: caregiverGrantId, permissionKey: "caregiver.assignments.view", grantedBy: parentId });
    const quizId = randomUUID();
    await db.insert(schema.teacherQuizzes).values({ id: quizId, tenantId, teacherUserId: teacherId, title: "Microsecond ordering", status: "published" });
    const prefix = randomUUID().slice(0, 24);
    const idAt = (n: number) => `${prefix}${n.toString(16).padStart(12, "0")}`;
    // Use raw SQL stamps, not Date fixtures: Date would erase the very
    // precision that exposed the duplicate/skip bug in the cursor predicate.
    const stamps = ["123001", "123333", "123888", "124001", "124999"];
    const submissionIds = stamps.map((_, i) => idAt(i + 1));
    const sessionIds = stamps.map((_, i) => idAt(i + 101));
    const assignmentIds = stamps.map((_, i) => idAt(i + 201));
    await db.insert(schema.quizSubmissions).values(submissionIds.map((id) => ({ id, tenantId, learnerId, quizId, status: "submitted", submittedAt: NOW, gradedAt: null })));
    await db.insert(schema.therapySessions).values(sessionIds.map((id) => ({ id, tenantId, learnerId, therapistId: therapistLinkId, sessionDate: new Date(NOW.getTime() - 86_400_000), duration: "45 min" })));
    await db.insert(schema.homeworkAssignments).values(assignmentIds.map((id) => ({ id, learnerId, subject: "math", homeworkMode: "STANDARD" as const, status: "READY" as const, createdAt: NOW })));
    for (let i = 0; i < stamps.length; i++) {
      const stamp = `2026-10-25T12:00:00.${stamps[i]}`;
      await db.execute(sql`update ${schema.quizSubmissions} set submitted_at = ${stamp}::timestamp where id = ${submissionIds[i]}`);
      await db.execute(sql`update ${schema.therapySessions} set session_date = ${stamp}::timestamp where id = ${sessionIds[i]}`);
      const assignmentStamp = `2026-10-26T08:00:00.${stamps[i]}+00:00`;
      await db.execute(sql`update ${schema.homeworkAssignments} set created_at = ${assignmentStamp}::timestamptz where id = ${assignmentIds[i]}`);
    }
    const raw = await db.execute(sql`select to_char(submitted_at, 'US') as micros from ${schema.quizSubmissions} where id = ${submissionIds[0]}`);
    assert.equal((raw as any)[0].micros, "123001", "the regression fixture really retains PostgreSQL microseconds");

    const traverse = async (role: "teacher" | "therapist" | "caregiver", kind: "grading_due" | "session_note_due" | "shared_assignment_today", database: any = db) => {
      const seen: string[] = [];
      let cursor: string | undefined;
      let exhausted = false;
      for (let page = 0; page < 8; page++) {
        const feed = await buildRoleTaskFeed({ db: database, role, viewerUserId: role === "teacher" ? teacherId : role === "therapist" ? therapistId : caregiverId, tenantId, learnerId, kind, now: NOW, limit: 1, cursor });
        const coverage = feed.coverage.find((entry) => entry.kind === kind)!;
        assert.equal(coverage.verdict, "available", coverage.reason);
        seen.push(...feed.tasks.map((task) => task.subjectId!));
        if (!coverage.nextCursor) { exhausted = true; break; }
        cursor = coverage.nextCursor;
      }
      assert.equal(exhausted, true, "keyset traversal must terminate rather than repeat a raw timestamp's row");
      assert.equal(new Set(seen).size, seen.length, "no row repeats across millisecond cursors");
      return seen;
    };
    await t.test("ascending grading traverses every row exactly once", async () => {
      assert.deepEqual(await traverse("teacher", "grading_due"), submissionIds);
    });
    await t.test("descending note obligations retain rows within the same millisecond", async () => {
      assert.deepEqual(await traverse("therapist", "session_note_due"), [...sessionIds].reverse());
    });
    await t.test("timestamptz assignments retain their UTC position under a non-UTC database timezone", async () => {
      await db.transaction(async (tx) => {
        await tx.execute(sql`set local time zone 'America/Chicago'`);
        const zone = await tx.execute(sql`show time zone`);
        assert.equal((zone as any)[0].TimeZone, "America/Chicago");
        const storedType = await tx.execute(sql`select pg_typeof(created_at)::text as type from ${schema.homeworkAssignments} where id = ${assignmentIds[0]}`);
        assert.equal((storedType as any)[0].type, "timestamp with time zone");
        assert.deepEqual(await traverse("caregiver", "shared_assignment_today", tx), [...assignmentIds].reverse());
      });
    });
    await t.test("assignment cursors cannot continue across a changed day or timezone filter", async () => {
      const base = { db, role: "caregiver" as const, viewerUserId: caregiverId, tenantId, learnerId, kind: "shared_assignment_today" as const, now: NOW, limit: 1 };
      const first = await buildRoleTaskFeed({ ...base, day: dayRangeInZone(NOW, "UTC", "request") });
      const cursor = first.coverage.find((entry) => entry.kind === "shared_assignment_today")!.nextCursor!;
      assert.ok(cursor);
      const invalid = (error: unknown) => (error as { code?: string }).code === "invalid_task_cursor";
      await assert.rejects(buildRoleTaskFeed({ ...base, cursor, day: dayRangeInZone(NOW, "America/Los_Angeles", "request") }), invalid);
      await assert.rejects(buildRoleTaskFeed({ ...base, cursor, day: dayRangeInZone(new Date(NOW.getTime() + 86_400_000), "UTC", "request") }), invalid);
    });
  } finally { await teardown(); }
});
