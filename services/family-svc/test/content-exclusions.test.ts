/** DV18 on real Postgres: a parent sets and clears content exclusions; team exclusions stay with the team. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = dbSuiteSkip();

test("a parent sets, lists and clears an exclusion; a team exclusion is not theirs to clear; events are enqueued", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, users, learners, learnerWholeLearnerExclusions } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { sql } = await import("drizzle-orm");
  const { registerContentExclusionRoutes } = await import("../src/routes/content-exclusions.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerContentExclusionRoutes(app);
  await app.ready();
  const created: string[] = [];
  try {
    const tag = crypto.randomBytes(4).toString("hex");
    const [t] = await db.insert(tenants).values({ name: `dv18-${tag}`, type: "B2C_FAMILY" } as any).returning();
    created.push(t.id);
    const mk = async (role: string) => (await db.insert(users).values({ tenantId: t.id, role, name: role, email: `${role.toLowerCase()}-${tag}@test.local` } as any).returning())[0];
    const parent = await mk("PARENT");
    const other = await mk("PARENT");
    const child = await mk("LEARNER");
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Kid" } as any).returning();
    const auth = async (u: any) => ({ authorization: `Bearer ${await signJWT({ sub: u.id, tenantId: t.id, role: "PARENT", email: u.email, name: u.name } as any)}` });
    const url = (topic = "") => `/api/family/learners/${learner.id}/content-exclusions${topic ? `/${topic}` : ""}`;

    const set = await app.inject({ method: "PUT", url: url("death_and_grief"), headers: await auth(parent) });
    assert.equal(set.statusCode, 201, set.body);
    const again = await app.inject({ method: "PUT", url: url("death_and_grief"), headers: await auth(parent) });
    assert.equal(again.statusCode, 200);
    assert.equal(again.json().changed, false);
    assert.equal((await app.inject({ method: "PUT", url: url("not_a_topic"), headers: await auth(parent) })).statusCode, 400);
    assert.equal((await app.inject({ method: "PUT", url: url("violence"), headers: await auth(other) })).statusCode, 403);

    await db.insert(learnerWholeLearnerExclusions).values({ tenantId: t.id, learnerId: learner.id, topic: "violence", source: "iep_team", planRef: "plan-1" } as any);
    const list = await app.inject({ method: "GET", url: url(), headers: await auth(parent) });
    assert.deepEqual(list.json().exclusions.map((e: any) => [e.topic, e.source]).sort(), [["death_and_grief", "parent"], ["violence", "iep_team"]]);
    const team = await app.inject({ method: "DELETE", url: url("violence"), headers: await auth(parent) });
    assert.equal(team.statusCode, 409);
    const cleared = await app.inject({ method: "DELETE", url: url("death_and_grief"), headers: await auth(parent) });
    assert.equal(cleared.statusCode, 200, cleared.body);
    assert.equal((await app.inject({ method: "DELETE", url: url("death_and_grief"), headers: await auth(parent) })).statusCode, 404);

    const ev: any = await db.execute(sql`SELECT payload FROM adaptive_event_outbox WHERE learner_id = ${learner.id} AND event_type = 'learner.content_exclusion.changed' ORDER BY created_at`);
    const changes = (ev.rows ?? ev).map((r: any) => r.payload.change);
    assert.deepEqual(changes, ["set", "cleared"]);
  } finally {
    await app.close();
    await cleanupTenants(db, created);
    await closeDb(db);
  }
});
