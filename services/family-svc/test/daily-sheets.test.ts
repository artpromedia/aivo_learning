/** DV11 on real Postgres: a parent writes the home sheet for a day and reads both sides. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = dbSuiteSkip();

test("parent writes and re-writes the home sheet, sees the school sheet, and cannot write another child's", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, users, learners, homeSchoolDailySheets } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerDailySheetRoutes } = await import("../src/routes/daily-sheets.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerDailySheetRoutes(app);
  await app.ready();
  const created: string[] = [];
  try {
    const tag = crypto.randomBytes(4).toString("hex");
    const [t] = await db.insert(tenants).values({ name: `dv11-${tag}`, type: "B2C_FAMILY" } as any).returning();
    created.push(t.id);
    const mk = async (role: string) => (await db.insert(users).values({ tenantId: t.id, role, name: role, email: `${role.toLowerCase()}-${crypto.randomUUID()}@test.local` } as any).returning())[0];
    const parent = await mk("PARENT");
    const other = await mk("PARENT");
    const child = await mk("LEARNER");
    const teacher = await mk("TEACHER");
    const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Kid" } as any).returning();
    const auth = async (u: any) => ({ authorization: `Bearer ${await signJWT({ sub: u.id, tenantId: t.id, role: "PARENT", email: u.email, name: u.name } as any)}` });
    const url = `/api/family/learners/${learner.id}/daily-sheets`;

    const w1 = await app.inject({ method: "PUT", url: `${url}/2026-12-07`, headers: await auth(parent), payload: { entries: [{ topic: "sleep", text: "Slept well" }] } });
    assert.equal(w1.statusCode, 200, w1.body);
    const w2 = await app.inject({ method: "PUT", url: `${url}/2026-12-07`, headers: await auth(parent), payload: { entries: [{ topic: "sleep", text: "Slept well" }, { topic: "meals", text: "Ate breakfast" }] } });
    assert.equal(w2.json().id, w1.json().id);
    assert.equal(w2.json().entries.length, 2);
    assert.equal((await app.inject({ method: "PUT", url: `${url}/2026-12-07`, headers: await auth(parent), payload: { entries: [{ topic: "diagnosis", text: "x" }] } })).statusCode, 400);
    assert.equal((await app.inject({ method: "PUT", url: `${url}/2026-12-07`, headers: await auth(other), payload: { entries: [] } })).statusCode, 403);

    await db.insert(homeSchoolDailySheets).values({ tenantId: t.id, learnerId: learner.id, sheetDate: "2026-12-07", authorRole: "school", authorId: teacher.id, entries: [{ topic: "successes", text: "Finished puzzle" }] } as any);
    const list = await app.inject({ method: "GET", url: `${url}?from=2026-12-01`, headers: await auth(parent) });
    assert.equal(list.statusCode, 200, list.body);
    assert.deepEqual(list.json().sheets.map((s: any) => s.authorRole).sort(), ["home", "school"]);
  } finally {
    await app.close();
    await cleanupTenants(db, created);
    await closeDb(db);
  }
});
