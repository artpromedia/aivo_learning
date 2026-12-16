import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { validateDistrictOverview } from "@aivo/admin-contracts";
import { registerDistrictOverviewRoutes } from "../src/routes/district-overview.js";
import { createDistrictOverviewReader } from "../src/lib/district-overview-read.js";

const SKIP_DB = !process.env.DATABASE_URL;

test("item 1.1: default district overview stays <=8 statements; includeActivity=1 isolates lesson_sessions", { skip: SKIP_DB }, async () => {
  const { createDb, tenants, schools, users, learners, lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);

  const stamp = Date.now();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `D14-1.1-${stamp}`, type: "B2B_DISTRICT" })
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `Campus-${stamp}` })
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `parent-11-${stamp}@aivo.test`,
      name: "Parent",
      role: "PARENT",
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `learner-11-${stamp}@aivo.test`,
      name: "Learner",
      role: "LEARNER",
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      schoolId: school.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Active Learner",
    } as any)
    .returning();
  await db.insert(lessonSessions).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    tutorSku: "math-tutor",
    subject: "math",
    status: "COMPLETED",
    startedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
  } as any);

  let readStatements = 0;
  let lessonSessionQueries = 0;
  let failActivity = false;
  const instrumentedDb = {
    execute: async (q: any) => {
      const sqlText = JSON.stringify(q);
      if (sqlText.includes("lesson_sessions")) {
        lessonSessionQueries += 1;
        if (failActivity) {
          throw new Error("simulated lesson_sessions timeout");
        }
      }
      if (!sqlText.includes("district_overview_snapshots")) {
        readStatements += 1;
      }
      return db.execute(q);
    },
  };

  const reader = createDistrictOverviewReader({
    db: instrumentedDb,
    log: { warn() {}, error() {}, info() {}, debug() {} } as any,
    freshWindowMs: 0,
  });

  const app = Fastify({ logger: false });
  registerDistrictOverviewRoutes(app, db, { reader });
  await app.ready();

  const token = await signJWT({
    sub: parent.id,
    role: "DISTRICT_ADMIN",
    tenantId: tenant.id,
  } as any);

  try {
    // 1. Default path (flags off): <= 8 read statements, newInPeriod populated, no lesson_sessions read.
    readStatements = 0;
    lessonSessionQueries = 0;
    const resDefault = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/overview?period=30d`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resDefault.statusCode, 200, resDefault.body);
    assert.ok(readStatements <= 8, `default path must stay <=8 read statements (got ${readStatements})`);
    assert.equal(lessonSessionQueries, 0, "default path must not query lesson_sessions");
    const bodyDefault = resDefault.json();
    assert.equal(validateDistrictOverview(bodyDefault).ok, true);
    assert.equal(bodyDefault.learners.newInPeriod, 1);
    assert.equal(bodyDefault.learners.previousNewInPeriod, 0);
    assert.equal(bodyDefault.learners.activityState, undefined);
    assert.equal(bodyDefault.participationTrend.previousWindowState, "ok");

    // 2. Opt-in path (?includeActivity=1): returns activeInPeriod via isolated query.
    const resOptIn = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/overview?period=30d&includeActivity=1`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resOptIn.statusCode, 200, resOptIn.body);
    const bodyOptIn = resOptIn.json();
    assert.equal(validateDistrictOverview(bodyOptIn).ok, true);
    assert.equal(bodyOptIn.learners.activityState, "ok");
    assert.equal(bodyOptIn.learners.activeInPeriod, 1);
    assert.equal(bodyOptIn.learners.previousActiveInPeriod, 0);

    // 3. Isolated failure on lesson_sessions: activityState=unavailable, 8 core sections remain ok.
    failActivity = true;
    const resFail = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/overview?period=30d&includeActivity=1`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(resFail.statusCode, 200, resFail.body);
    const bodyFail = resFail.json();
    assert.equal(validateDistrictOverview(bodyFail).ok, true);
    assert.equal(bodyFail.learners.activityState, "unavailable");
    assert.equal(bodyFail.learners.activeInPeriod, null);
    assert.equal(bodyFail.sources.learners.state, "ok");
    assert.equal(bodyFail.learners.total, 1);
  } finally {
    await app.close();
    await db.delete(lessonSessions).where(eq(lessonSessions.tenantId, tenant.id));
    await db.delete(learners).where(eq(learners.tenantId, tenant.id));
    await db.delete(users).where(eq(users.tenantId, tenant.id));
    await db.delete(schools).where(eq(schools.tenantId, tenant.id));
    // tenants row is referenced by immutable admin_audit_log; clean up if unreferenced.
    try {
      await db.delete(tenants).where(eq(tenants.id, tenant.id));
    } catch {
      // expected when append-only admin_audit_log recorded the read audit
    }
  }
});
