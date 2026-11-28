/**
 * D-12 (docs/qa/acceptance-ledger.md): SIS / SCIM class-group sync links a
 * teacher to the learners of THEIR class, never to every learner at the
 * school. Removing a member revokes only that class's links, and a pair still
 * taught together in another class keeps its link. Ids the link sync cannot
 * use are reported, not dropped. Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function fixture() {
  const { createDb, users, tenants, schools, learners, classrooms } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [tenant] = await db.insert(tenants).values({ name: `D12 ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `D12 School ${stamp}` } as any).returning();
  const mkUser = async (name: string, role: string) =>
    (
      await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `${name.toLowerCase().replace(/\s/g, "-")}-${stamp}@aivo.dev`, schoolId: school.id } as any)
        .returning()
    )[0];
  const teacherA = await mkUser("Teacher A", "TEACHER");
  const teacherB = await mkUser("Teacher B", "TEACHER");
  const parent = await mkUser("Parent", "PARENT");
  const mkLearner = async (name: string) => {
    const u = await mkUser(name, "LEARNER");
    const [l] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: u.id, parentId: parent.id, schoolId: school.id, name } as any)
      .returning();
    return { user: u, learner: l };
  };
  const l1 = await mkLearner("Learner One");
  const l2 = await mkLearner("Learner Two");
  const l3 = await mkLearner("Learner Three");
  const [class1] = await db.insert(classrooms).values({ schoolId: school.id, tenantId: tenant.id, name: "Room 1" } as any).returning();
  const [class2] = await db.insert(classrooms).values({ schoolId: school.id, tenantId: tenant.id, name: "Room 2" } as any).returning();
  return { db, tenant, school, teacherA, teacherB, l1, l2, l3, class1, class2 };
}

async function activeLinks(db: any, tenantId: string, teacherId: string): Promise<string[]> {
  const { learnerTeachers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select({ learnerId: learnerTeachers.learnerId })
    .from(learnerTeachers)
    .where(and(eq(learnerTeachers.tenantId, tenantId), eq(learnerTeachers.teacherUserId, teacherId), eq(learnerTeachers.status, "ACCEPTED")));
  return rows.map((r: { learnerId: string }) => r.learnerId).sort();
}

test("D-12: each teacher is linked only to the learners of their own class", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb } = await import("@aivo/db");
  const { applyClassGroupMembers } = await import("../src/services/roster-core");
  try {
    const r1 = await applyClassGroupMembers(f.db, f.tenant.id, f.class1, f.school.id, [f.teacherA.id, f.l1.user.id, f.l2.user.id]);
    assert.deepEqual(r1.applied, [f.teacherA.id]);
    assert.deepEqual(r1.enrolledLearnerIds.sort(), [f.l1.learner.id, f.l2.learner.id].sort());
    const r2 = await applyClassGroupMembers(f.db, f.tenant.id, f.class2, f.school.id, [f.teacherB.id, f.l3.user.id]);
    assert.deepEqual(r2.applied, [f.teacherB.id]);

    assert.deepEqual(await activeLinks(f.db, f.tenant.id, f.teacherA.id), [f.l1.learner.id, f.l2.learner.id].sort());
    assert.deepEqual(await activeLinks(f.db, f.tenant.id, f.teacherB.id), [f.l3.learner.id], "teacher B never sees room 1");
  } finally {
    await closeDb(f.db);
  }
});

test("D-12: removing a learner revokes only that class's link; a pair taught in another class keeps it", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb, classrooms } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { applyClassGroupMembers, removeClassGroupMember } = await import("../src/services/roster-core");
  try {
    await applyClassGroupMembers(f.db, f.tenant.id, f.class1, f.school.id, [f.teacherA.id, f.l1.user.id, f.l2.user.id]);
    // Teacher A also teaches Learner One in room 2.
    await applyClassGroupMembers(f.db, f.tenant.id, f.class2, f.school.id, [f.teacherA.id, f.l1.user.id]);
    const [room1] = await f.db.select().from(classrooms).where(eq(classrooms.id, f.class1.id));
    await removeClassGroupMember(f.db, f.tenant.id, room1, f.school.id, f.l1.user.id);
    await removeClassGroupMember(f.db, f.tenant.id, room1, f.school.id, f.l2.user.id);
    assert.deepEqual(
      await activeLinks(f.db, f.tenant.id, f.teacherA.id),
      [f.l1.learner.id],
      "Learner Two is revoked; Learner One stays linked through room 2",
    );
  } finally {
    await closeDb(f.db);
  }
});

test("D-12: ids the link sync cannot use are reported, never dropped silently", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb, syncClassroomTeacherLinks } = await import("@aivo/db");
  try {
    const result = await syncClassroomTeacherLinks(f.db, {
      tenantId: f.tenant.id,
      actorUserId: f.teacherA.id,
      currentTeacherIds: [f.teacherA.id, "not-a-uuid", f.l1.user.id],
      currentLearnerIds: [f.l1.learner.id, "bad-learner"],
      source: "sis",
    });
    assert.equal(result.added, 1);
    assert.deepEqual(
      result.rejected.sort((a, b) => a.id.localeCompare(b.id)),
      [
        { kind: "learner", id: "bad-learner", reason: "invalid_id" },
        { kind: "teacher", id: f.l1.user.id, reason: "ineligible_role" },
        { kind: "teacher", id: "not-a-uuid", reason: "invalid_id" },
      ].sort((a, b) => a.id.localeCompare(b.id)),
    );
  } finally {
    await closeDb(f.db);
  }
});
