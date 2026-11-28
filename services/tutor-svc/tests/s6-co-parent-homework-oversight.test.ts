import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

/**
 * S6 (docs/qa/acceptance-ledger.md): an ACTIVE co-parent (an ACCEPTED or
 * ACTIVE learner_parents seat) sees the same homework oversight as the
 * primary parent, whether the co-parent signs in under the learner's tenant
 * or their own family tenant. A pending, suspended or removed seat does not.
 */
test("S6: active co-parents see homework oversight; pending or removed seats do not", { skip: dbSuiteSkip() }, async () => {
  const dbm = await import("@aivo/db");
  const security = await import("@aivo/security");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  await security.initKeys();
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const rollback = new Error("rollback isolated co-parent fixture");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const tenantId = randomUUID();
      const coParentTenantId = randomUUID();
      const parentId = randomUUID();
      const childId = randomUUID();
      const sameTenantCoParent = randomUUID();
      const ownTenantCoParent = randomUUID();
      const pendingCoParent = randomUUID();
      const removedCoParent = randomUUID();
      await tx.insert(dbm.tenants).values({ id: tenantId, name: "Co-parent fixture", type: "B2C_FAMILY" });
      await tx.insert(dbm.tenants).values({ id: coParentTenantId, name: "Co-parent own family", type: "B2C_FAMILY" });
      for (const [id, role, t] of [
        [parentId, "PARENT", tenantId],
        [childId, "LEARNER", tenantId],
        [sameTenantCoParent, "PARENT", tenantId],
        [ownTenantCoParent, "PARENT", coParentTenantId],
        [pendingCoParent, "PARENT", tenantId],
        [removedCoParent, "PARENT", tenantId],
      ] as const) {
        await tx.insert(dbm.users).values({ id, tenantId: t, name: role, role, email: `${id}@test.local` });
      }
      const [learner] = await tx.insert(dbm.learners).values({ tenantId, parentId, userId: childId, name: "Synthetic learner" }).returning();
      for (const [userId, status] of [
        [sameTenantCoParent, "ACCEPTED"],
        [ownTenantCoParent, "ACTIVE"],
        [pendingCoParent, "PENDING"],
        [removedCoParent, "REMOVED"],
      ] as const) {
        await tx.insert(dbm.learnerParents).values({ tenantId, learnerId: learner.id, userId, status, invitedBy: parentId } as any);
      }
      const [assignment] = await tx.insert(dbm.homeworkAssignments).values({
        learnerId: learner.id, subject: "MATH", homeworkMode: "SUPPORTED", status: "READY",
        extractedProblems: [{ number: 1, problem_text: "14 + 9", expected_answer: "23" }],
      }).returning();
      await tx.insert(dbm.homeworkSessions).values({
        learnerId: learner.id, homeworkAssignmentId: assignment.id,
        messages: [{ role: "assistant", content: "Make a ten first.", problemNumber: "1" }],
      });
      const app = Fastify();
      registerHomeworkRoutes(app, tx);
      try {
        const get = async (id: string, t: string) => {
          const token = await security.signJWT({ sub: id, tenantId: t, role: "PARENT" }, "2m");
          return app.inject({ method: "GET", url: `/api/tutors/homework/${assignment.id}/oversight`, headers: { authorization: `Bearer ${token}` } });
        };
        const primary = await get(parentId, tenantId);
        assert.equal(primary.statusCode, 200, primary.body);
        const same = await get(sameTenantCoParent, tenantId);
        assert.equal(same.statusCode, 200, same.body);
        assert.deepEqual(same.json().sessions, primary.json().sessions);
        assert.deepEqual(same.json().problems, ["14 + 9"]);
        assert.ok(same.json().balance, "a co-parent sees the family balance like the primary parent");
        const own = await get(ownTenantCoParent, coParentTenantId);
        assert.equal(own.statusCode, 200, own.body);
        assert.equal((await get(pendingCoParent, tenantId)).statusCode, 403);
        assert.equal((await get(removedCoParent, tenantId)).statusCode, 403);
      } finally {
        await app.close();
      }
      throw rollback;
    }), (err) => err === rollback);
  } finally {
    await dbm.closeDb(db);
  }
});
