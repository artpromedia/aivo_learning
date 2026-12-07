/** D14 on real Postgres: a safeguarding alert is kept; deleting its learner is refused. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = !process.env.DATABASE_URL;
if (SKIP && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error("DATABASE_URL is required for learner deletion certification");
}

test("a learner with a safety_concern alert is reported; other alerts go with the learner", { skip: SKIP }, async () => {
  const { createDb, closeDb, tenants, users, learners, learnerAdultAlerts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { learnersWithSafetyRecords, deleteLearnerCascade } = await import("../src/routes/auth");
  const db = createDb(process.env.DATABASE_URL!);
  const created: string[] = [];
  try {
    const tag = crypto.randomBytes(4).toString("hex");
    const [tenant] = await db.insert(tenants).values({ name: `DEL ${tag}`, type: "B2C_FAMILY" } as any).returning();
    created.push(tenant.id);
    const [parent] = await db.insert(users).values({ tenantId: tenant.id, role: "PARENT", name: "P", email: `del-${tag}@example.com` } as any).returning();
    const mkLearner = async (name: string) => {
      const [child] = await db.insert(users).values({ tenantId: tenant.id, role: "LEARNER", name, email: `del-${name}-${tag}@example.com` } as any).returning();
      return (await db.insert(learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name } as any).returning())[0];
    };
    const kept = await mkLearner("Kept");
    const plain = await mkLearner("Plain");
    const alert = (learnerId: string, reason: string, urgency: string) => ({
      tenantId: tenant.id,
      learnerId,
      requestKey: `${reason}-${learnerId}`,
      reason,
      urgency,
      context: "home",
      sourceService: "test",
      safetyCategory: reason === "safety_concern" ? "distress" : null,
    });
    await db.insert(learnerAdultAlerts).values([
      alert(kept.id, "safety_concern", "immediate"),
      alert(kept.id, "break", "soon"),
      alert(plain.id, "break", "soon"),
    ] as any);

    assert.deepEqual(await learnersWithSafetyRecords(db, [kept.id, plain.id]), [kept.id]);
    assert.deepEqual(await learnersWithSafetyRecords(db, [plain.id]), []);

    await deleteLearnerCascade(db, plain.id);
    assert.equal((await db.select().from(learners).where(eq(learners.id, plain.id))).length, 0);
    assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.learnerId, plain.id))).length, 0);
    // The safety record is never removed by the cascade.
    await assert.rejects(deleteLearnerCascade(db, kept.id));
    const left = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.learnerId, kept.id));
    assert.deepEqual(left.map((r: any) => r.reason), ["safety_concern"]);
  } finally {
    await cleanupTenants(db, created);
    await closeDb?.(db);
  }
});

test("direct account and learner deletes send family-only safety cases to the deletion request flow", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const argon2 = (await import("argon2")).default;
  const { createDb, closeDb, tenants, users, learners, learnerAdultAlerts, schools, classrooms, classroomEnrollments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  const rollback = new Error("rollback test fixture");
  const password = "test-password-only";
  await initKeys();
  try {
    await assert.rejects(db.transaction(async (tx) => {
      (app as any).db = tx;
      await registerAuthRoutes(app);
      const [tenant] = await tx.insert(tenants).values({ name: "Direct deletion fixture", type: "B2C_FAMILY" }).returning();
      const passwordHash = await argon2.hash(password);
      const [school] = await tx.insert(schools).values({ tenantId: tenant!.id, name: "Fixture school" } as any).returning();
      const [room] = await tx.insert(classrooms).values({ tenantId: tenant!.id, schoolId: school!.id, name: "Room 1" } as any).returning();
      // An unknown-context record is a family record here only for a learner
      // with no school and no active enrollment (0501's placement test).
      const cases = [
        { contexts: ["family"], enrolled: false, familyOnly: true },
        { contexts: ["school"], enrolled: false, familyOnly: false },
        { contexts: [null], enrolled: false, familyOnly: true },
        { contexts: [null], enrolled: true, familyOnly: false },
        { contexts: ["family", "school"], enrolled: false, familyOnly: false },
      ] as const;
      for (const { contexts, enrolled, familyOnly } of cases) {
        const [parent] = await tx.insert(users).values({
          tenantId: tenant!.id, role: "PARENT", name: "Parent", email: `${crypto.randomUUID()}@example.test`, passwordHash,
        }).returning();
        const [childLogin] = await tx.insert(users).values({ tenantId: tenant!.id, role: "LEARNER", name: "Child" }).returning();
        const [learner] = await tx.insert(learners).values({
          tenantId: tenant!.id, userId: childLogin!.id, parentId: parent!.id, name: "Child",
        }).returning();
        if (enrolled) await tx.insert(classroomEnrollments).values({ classroomId: room!.id, learnerId: learner!.id } as any);
        await tx.insert(learnerAdultAlerts).values(contexts.map((serviceContext) => ({
          tenantId: tenant!.id, learnerId: learner!.id, requestKey: crypto.randomUUID(), reason: "safety_concern",
          urgency: "immediate", context: "home", safetyCategory: "distress", sourceService: "test", serviceContext,
        })));
        const token = await signJWT({ sub: parent!.id, tenantId: tenant!.id, role: "PARENT" });
        const headers = { authorization: `Bearer ${token}` };
        const expected = familyOnly ? {
          error: "deletion_request_required",
          detail: "Submit a deletion request in Privacy settings to continue.",
          deletionRequestPath: "/parent/privacy/delete",
        } : {
          error: "safety_record_retained",
          detail: "This learner has a safeguarding record that must be kept. Contact the school's designated safeguarding lead or support to arrange deletion.",
        };
        const account = await app.inject({ method: "DELETE", url: "/api/auth/account", headers, payload: { password } });
        const child = await app.inject({ method: "DELETE", url: `/api/auth/learner/${learner!.id}`, headers });
        for (const response of [account, child]) {
          assert.equal(response.statusCode, 409, response.body);
          assert.deepEqual(response.json(), expected);
        }
        assert.equal((await tx.select().from(learners).where(eq(learners.id, learner!.id))).length, 1);
        assert.equal((await tx.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.learnerId, learner!.id))).length, contexts.length);
      }
      throw rollback;
    }), (err) => err === rollback);
  } finally {
    await app.close();
    await closeDb(db);
  }
});
