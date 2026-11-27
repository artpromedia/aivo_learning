import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("adult homework review uses family authority, shares delivered hints, and keeps the balance private", { skip: dbSuiteSkip() }, async () => {
  const dbm = await import("@aivo/db");
  const security = await import("@aivo/security");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  await security.initKeys();
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const rollback = new Error("rollback isolated homework fixture");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const tenantId = randomUUID();
      const parentId = randomUUID();
      const childId = randomUUID();
      const teacherId = randomUUID();
      const otherId = randomUUID();
      await tx.insert(dbm.tenants).values({ id: tenantId, name: "Homework review fixture", type: "B2C_FAMILY" });
      for (const [id, role] of [[parentId, "PARENT"], [childId, "LEARNER"], [teacherId, "TEACHER"], [otherId, "PARENT"]] as const) {
        await tx.insert(dbm.users).values({ id, tenantId, name: role, role, email: `${id}@test.local` });
      }
      const [learner] = await tx.insert(dbm.learners).values({ tenantId, parentId, userId: childId, name: "Synthetic learner" }).returning();
      const [artifact] = await tx.insert(dbm.homeworkArtifacts).values({ learnerId: learner.id, sha256: "00".repeat(32), mimeType: "image/png", contentBase64: "cGhvdG8=" }).returning();
      const [assignment] = await tx.insert(dbm.homeworkAssignments).values({
        learnerId: learner.id, subject: "MATH", homeworkMode: "SUPPORTED", artifactId: artifact.id, status: "READY",
        extractedProblems: [{ number: 1, problem_text: "Which two shapes fit?", expected_answer: "private key" }],
      }).returning();
      await tx.insert(dbm.homeworkSessions).values({
        learnerId: learner.id, homeworkAssignmentId: assignment.id,
        messages: [{ role: "assistant", content: "Look at the edges.", problemNumber: "1" }],
      });
      // District membership is not consent to inspect uploaded family work.
      await tx.insert(dbm.learnerTeachers).values({
        learnerId: learner.id, tenantId, teacherUserId: teacherId, teacherEmail: `${teacherId}@test.local`,
        source: "district", status: "ACCEPTED", invitedBy: parentId,
      });
      const app = Fastify();
      registerHomeworkRoutes(app, tx);
      try {
        const get = async (id: string, role: string, suffix = "oversight") => {
          const token = await security.signJWT({ sub: id, tenantId, role }, "2m");
          return app.inject({ method: "GET", url: `/api/tutors/homework/${assignment.id}/${suffix}`, headers: { authorization: `Bearer ${token}` } });
        };
        const parent = await get(parentId, "PARENT");
        assert.equal(parent.statusCode, 200, parent.body);
        const review = parent.json();
        assert.equal(review.hasPhoto, true);
        assert.deepEqual(review.problems, ["Which two shapes fit?"]);
        assert.deepEqual(review.sessions[0].hints, [{ text: "Look at the edges.", item: "1" }]);
        assert.equal(review.sessions[0].solutionReveals, 0);
        assert.ok(review.createdAt && review.balance);
        assert.doesNotMatch(parent.body, /private key/);
        assert.equal((await get(otherId, "PARENT")).statusCode, 403);
        assert.equal((await get(childId, "LEARNER")).statusCode, 403);
        assert.equal((await get(teacherId, "TEACHER")).statusCode, 403);
        assert.equal((await get(teacherId, "TEACHER", "artifact")).statusCode, 403);
        const change = async (id: string, role: string, shared: boolean) => app.inject({
          method: "PATCH", url: `/api/tutors/homework/${assignment.id}/teacher-sharing`,
          headers: { authorization: `Bearer ${await security.signJWT({ sub: id, tenantId, role }, "2m")}` }, payload: { shared },
        });
        assert.equal((await change(teacherId, "TEACHER", true)).statusCode, 403);
        assert.equal((await change(otherId, "PARENT", true)).statusCode, 403);
        const enabled = await change(parentId, "PARENT", true);
        assert.equal(enabled.statusCode, 200, enabled.body);
        assert.equal(enabled.json().sharedWithTeachers, true);
        const teacher = await get(teacherId, "TEACHER");
        assert.equal(teacher.statusCode, 200, teacher.body);
        assert.deepEqual(teacher.json().sessions, review.sessions);
        assert.equal(teacher.json().balance, null);
        assert.equal((await get(teacherId, "TEACHER", "artifact")).json().contentBase64, "cGhvdG8=");
        assert.equal((await get(otherId, "TEACHER")).statusCode, 403);
        assert.equal((await change(parentId, "PARENT", false)).statusCode, 200);
        assert.equal((await get(teacherId, "TEACHER")).statusCode, 403);
        assert.equal((await get(teacherId, "TEACHER", "artifact")).statusCode, 403);
      } finally {
        await app.close();
      }
      throw rollback;
    }), (err) => err === rollback);
  } finally {
    await dbm.closeDb(db);
  }
});
