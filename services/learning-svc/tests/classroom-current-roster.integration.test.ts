import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

test("live classroom, assignment targets and roster counts agree on current learners", { skip: dbSuiteSkip() }, async () => {
  const { provisionTestDatabase, tenants, schools, users, classrooms, learners, classroomEnrollments } = await import("@aivo/db");
  const { classroomRoster, rosterCounts, assertLearnerInClass, enrolledSubset, learnersInCallerClasses } =
    await import("../src/services/classroom/authority.js");
  const { db, teardown } = await provisionTestDatabase();
  const rollback = new Error("discard synthetic classroom");
  try {
    await db.transaction(async (tx) => {
      const tenantId = randomUUID();
      await tx.insert(tenants).values({ id: tenantId, name: "Live roster" });
      const [school, other] = await tx.insert(schools).values([{ tenantId, name: "School" }, { tenantId, name: "Other" }]).returning();
      const user = async (role: "TEACHER" | "PARENT" | "LEARNER") =>
        (await tx.insert(users).values({ tenantId, name: role, role, email: `${randomUUID()}@example.test` }).returning())[0];
      const teacher = await user("TEACHER");
      const parent = await user("PARENT");
      const [room] = await tx.insert(classrooms).values({ tenantId, name: "Math", schoolId: school.id, teacherId: teacher.id }).returning();
      const enroll = async (schoolId: string, offset: number) => {
        const [learner] = await tx.insert(learners).values({
          tenantId, userId: (await user("LEARNER")).id, parentId: parent.id, name: "Learner", schoolId,
        }).returning();
        await tx.insert(classroomEnrollments).values({
          classroomId: room.id, learnerId: learner.id, enrolledAt: new Date(Date.now() + offset),
        });
        return learner.id;
      };
      const current = await enroll(school.id, -60000);
      const future = await enroll(school.id, 3600000);
      const transferred = await enroll(other.id, -60000);
      const ids = [current, future, transferred];
      const caller = { sub: teacher.id, tenantId, role: "TEACHER", isService: false, serviceName: null };
      assert.deepEqual((await classroomRoster(tx, room)).map(row => row.learnerId), [current]);
      assert.equal((await rosterCounts(tx, [room.id])).get(room.id), 1);
      assert.deepEqual(await enrolledSubset(tx, room, ids), new Set([current]));
      assert.deepEqual(await learnersInCallerClasses(tx, caller, ids), new Set([current]));
      for (const id of ids) assert.equal(await assertLearnerInClass(tx, room, id), id === current);
      throw rollback;
    }).catch(error => { if (error !== rollback) throw error; });
  } finally {
    await teardown();
  }
});
