/** DV11 on real Postgres: the learner-facing transition read refuses honestly. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { cleanupTenants } from "./cleanup-tenants.js";
import { ageOn } from "../src/routes/learner-transition.js";

test("ageOn counts birthdays", () => {
  assert.equal(ageOn("2012-12-06", new Date("2026-12-06T12:00:00Z")), 14);
  assert.equal(ageOn("2012-12-07", new Date("2026-12-06T12:00:00Z")), 13);
});

test("only the learner, aged 14+, with an active transition plan, gets one", { skip: dbSuiteSkip() }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, users, learners } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { registerLearnerTransitionRoutes } = await import("../src/routes/learner-transition.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTransitionRoutes(app);
  await app.ready();
  const created: string[] = [];
  try {
    const [t] = await db.insert(tenants).values({ name: `dv11t-${crypto.randomBytes(4).toString("hex")}`, type: "B2C_FAMILY" } as any).returning();
    created.push(t.id);
    const mk = async (role: string) => (await db.insert(users).values({ tenantId: t.id, role, name: role, email: `${role.toLowerCase()}-${crypto.randomUUID()}@test.local` } as any).returning())[0];
    const parent = await mk("PARENT");
    const kid = await mk("LEARNER");
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: kid.id, parentId: parent.id, name: "Teen" } as any).returning();
    const auth = async (u: any) => ({ authorization: `Bearer ${await signJWT({ sub: u.id, tenantId: t.id, role: u.role, email: u.email, name: u.name } as any)}` });
    const get = async (u: any) => app.inject({ method: "GET", url: "/api/family/learner/me/transition-plan", headers: await auth(u) });

    assert.equal((await get(parent)).statusCode, 403);
    assert.equal((await get(kid)).json().reason, "age_unknown");
    await db.update(learners).set({ dateOfBirth: "2018-01-01" } as any).where(eq(learners.id, learner.id));
    assert.equal((await get(kid)).json().reason, "under_14");
    await db.update(learners).set({ dateOfBirth: "2010-01-01" } as any).where(eq(learners.id, learner.id));
    const none = await get(kid);
    assert.equal(none.statusCode, 404);
    assert.equal(none.json().reason, "no_transition_plan");
  } finally {
    await app.close();
    await cleanupTenants(db, created);
    await closeDb(db);
  }
});
