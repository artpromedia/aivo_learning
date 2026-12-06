/** D14 on real Postgres: a safeguarding alert is kept; deleting its learner is refused. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = !process.env.DATABASE_URL;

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
