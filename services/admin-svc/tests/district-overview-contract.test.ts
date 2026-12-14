/**
 * DistrictOverview PROVIDER contract test (2026-08 /admin outage repair,
 * P0-E). Boots the real route (namespace wall + Fastify response schema +
 * real database), reads a seeded district fixture as its own admin, and
 * validates the SERIALIZED payload against the SHARED zod contract from
 * @aivo/admin-contracts — the same schema apps/web enforces before
 * projection. If the route, its Fastify schema, or the shared contract
 * drift apart, this test fails before a release can ship the drift.
 *
 * DATABASE_URL required (real migrated database; no mocks).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(routeOptions?: (db: any) => Promise<any> | any) {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, schools, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  const options = routeOptions ? await routeOptions(db) : {};
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db, options);
  });
  await app.ready();

  const stamp = Date.now();
  const [district] = await db
    .insert(tenants)
    .values({ name: `Contract District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: district.id, name: `Contract School ${stamp}` } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: district.id, name: "P", role: "PARENT", email: `p-${stamp}@t.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: district.id, name: "L", role: "LEARNER", email: `l-${stamp}@t.local` } as any)
    .returning();
  await db
    .insert(learners)
    .values({
      tenantId: district.id,
      userId: learnerUser.id,
      parentId: parent.id,
      schoolId: school.id,
      name: `Learner ${stamp}`,
    } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `contract-admin-${stamp}@aivo.dev`,
      name: "Contract Admin",
      role: "DISTRICT_ADMIN",
      tenantId: district.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: district.id,
  } as any);

  return { app, db, district, auth: { authorization: `Bearer ${token}` } };
}

test(
  "authorized district admin gets 200 whose SERIALIZED body passes the shared contract",
  { skip: SKIP },
  async () => {
    const { app, db, district, auth } = await bootstrap();
    const { validateDistrictOverview, DISTRICT_OVERVIEW_CONTRACT } = await import(
      "@aivo/admin-contracts"
    );
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${district.id}/overview?period=7d`,
        headers: auth,
      });
      assert.strictEqual(res.statusCode, 200, res.body);

      // Contract version travels on every response.
      assert.strictEqual(
        res.headers[DISTRICT_OVERVIEW_CONTRACT.header],
        DISTRICT_OVERVIEW_CONTRACT.headerValue,
      );

      // The serialized payload (through the Fastify response schema) passes
      // the SAME validator the web consumer runs before projection.
      const body = res.json();
      const validation = validateDistrictOverview(body);
      assert.ok(
        validation.ok,
        `provider payload violates district-overview.v1: ${
          validation.ok ? "" : validation.mismatches.join("; ")
        }`,
      );

      // Spot-check the fixture actually flowed through (no hollow 200):
      assert.strictEqual(body.districtId, district.id);
      assert.ok(body.schools === null || body.schools.total >= 1);
      assert.ok(body.sources && typeof body.sources === "object");
      assert.equal(body.participationTrend.previousWindow.daysObserved, 0);
      assert.equal(body.participationTrend.previousWindow.avgMastery, null);
      assert.equal(body.participationTrend.previousWindow.avgOnTrack, null);
      // The period control is honored end-to-end.
      assert.strictEqual(body.periodResolution?.requested, "7d");
    } finally {
      const { closeDb } = await import("@aivo/db");
      await app.close();
      await closeDb(db);
    }
  },
);

test(
  "district overview adds prior trend and rolling activity without changing current values",
  { skip: SKIP },
  async () => {
    const { app, db, district, auth } = await bootstrap();
    const { districtMasteryDaily, learners, lessonSessions, users } = await import("@aivo/db");
    const now = new Date();
    const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const currentDay = daysAgo(2).toISOString().slice(0, 10);
    const previousDay = daysAgo(10).toISOString().slice(0, 10);
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    try {
      const [parent] = await db
        .insert(users)
        .values({
          tenantId: district.id,
          name: "Activity Parent",
          role: "PARENT",
          email: `activity-parent-${stamp}@t.local`,
        } as any)
        .returning();
      const addLearner = async (label: string, createdAt: Date) => {
        const [learnerUser] = await db
          .insert(users)
          .values({
            tenantId: district.id,
            name: label,
            role: "LEARNER",
            email: `activity-${label}-${stamp}@t.local`,
          } as any)
          .returning();
        const [learner] = await db
          .insert(learners)
          .values({
            tenantId: district.id,
            userId: learnerUser.id,
            parentId: parent.id,
            name: label,
            createdAt,
          } as any)
          .returning();
        return learner;
      };
      const currentLearner = await addLearner("Current Activity", daysAgo(2));
      const previousLearner = await addLearner("Previous Activity", daysAgo(10));
      await db.insert(lessonSessions).values([
        {
          tenantId: district.id,
          learnerId: currentLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          startedAt: daysAgo(2),
        },
        {
          tenantId: district.id,
          learnerId: previousLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          startedAt: daysAgo(10),
        },
      ] as any);
      await db.insert(districtMasteryDaily).values([
        {
          tenantId: district.id,
          day: currentDay,
          mastery: 88,
          onTrack: 79,
          atRisk: 14,
          needsSupport: 7,
        },
        {
          tenantId: district.id,
          day: previousDay,
          mastery: 52,
          onTrack: 44,
          atRisk: 31,
          needsSupport: 25,
        },
      ] as any);

      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${district.id}/overview?period=7d`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.learners.total, 3, "the established learner total is unchanged");
      assert.equal(body.learners.activeInPeriod, 1);
      assert.equal(body.learners.previousActiveInPeriod, 1);
      assert.equal(body.learners.newInPeriod, 2);
      assert.equal(body.learners.previousNewInPeriod, 1);
      assert.equal(body.learners.activityState, "ok");
      assert.equal(
        Date.parse(body.learners.previousWindow.windowEnd) -
          Date.parse(body.learners.previousWindow.windowStart),
        7 * 24 * 60 * 60 * 1000,
      );
      assert.equal(
        Date.parse(body.generatedAt) - Date.parse(body.learners.previousWindow.windowEnd),
        7 * 24 * 60 * 60 * 1000,
      );
      assert.equal(body.trend.length, 7);
      assert.deepEqual(body.trend.find((point: any) => point.day === currentDay), {
        day: currentDay,
        mastery: 88,
        onTrack: 79,
        atRisk: 14,
        needsSupport: 7,
      });
      assert.equal(body.trend.some((point: any) => point.day === previousDay), false);
      assert.equal(body.observedTrendDays, 1, "the previous row does not change the current trend");
      assert.deepEqual(body.participationTrend.previousWindow, {
        windowStart: body.participationTrend.previousWindow.windowStart,
        windowEnd: body.participationTrend.previousWindow.windowEnd,
        daysObserved: 1,
        avgMastery: 52,
        avgOnTrack: 44,
      });
      assert.equal(body.participationTrend.previousWindowState, "ok");
      assert.equal(
        Date.parse(body.participationTrend.previousWindow.windowEnd) -
          Date.parse(body.participationTrend.previousWindow.windowStart),
        7 * 24 * 60 * 60 * 1000,
      );
    } finally {
      const { closeDb } = await import("@aivo/db");
      await app.close();
      await closeDb(db);
    }
  },
);

test(
  "district overview keeps every existing field unchanged when R9 fails without a snapshot",
  { skip: SKIP },
  async (t) => {
    let activityUnavailable = false;
    const auditEntries: any[] = [];
    const { app, db, district, auth } = await bootstrap(async (mainDb) => {
      const { PgDialect } = await import("drizzle-orm/pg-core");
      const { createDistrictOverviewReader } = await import("../src/lib/district-overview-read");
      const { createLogger } = await import("@aivo/observability");
      const dialect = new PgDialect();
      const overviewDb = {
        execute(q: any) {
          if (activityUnavailable && dialect.sqlToQuery(q).sql.includes("lesson_sessions")) {
            return Promise.reject(
              Object.assign(new Error("activity read unavailable"), { code: "08006" }),
            );
          }
          return mainDb.execute(q);
        },
      };
      const snapshots = {
        async load() {
          return new Map();
        },
        async save() {},
        async purgeTenant() {
          return 0;
        },
        toStaleEnvelope() {
          return null;
        },
      };
      const reader = createDistrictOverviewReader({
        db: overviewDb,
        log: createLogger("district-overview-contract-test"),
        snapshots: snapshots as any,
        freshWindowMs: -1,
      });
      return {
        reader,
        auditQueue: {
          enqueue(entry: any) {
            auditEntries.push(entry);
          },
          async close() {},
        },
      };
    });
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
    try {
      const url = `/admin/districts/${district.id}/overview?period=7d`;
      const successfulRes = await app.inject({ method: "GET", url, headers: auth });
      assert.equal(successfulRes.statusCode, 200, successfulRes.body);
      const successfulBody = successfulRes.json() as any;

      activityUnavailable = true;
      const failedRes = await app.inject({ method: "GET", url, headers: auth });
      assert.equal(failedRes.statusCode, 200, failedRes.body);
      const body = failedRes.json() as any;
      const existingFields = (response: any) => {
        const copy = structuredClone(response);
        for (const field of [
          "activeInPeriod",
          "previousActiveInPeriod",
          "newInPeriod",
          "previousNewInPeriod",
          "previousWindow",
          "activityState",
        ]) {
          delete copy.learners[field];
        }
        delete copy.participationTrend.previousWindow;
        delete copy.participationTrend.previousWindowState;
        return copy;
      };
      assert.deepEqual(existingFields(body), existingFields(successfulBody));
      assert.deepEqual(body.sources, successfulBody.sources);
      assert.equal("learnerActivity" in body.sources, false);
      assert.equal(body.learners.total, 1);
      assert.equal(body.learners.activityState, "unavailable");
      assert.equal(body.learners.activeInPeriod, null);
      assert.equal(body.learners.previousActiveInPeriod, null);
      assert.equal(body.learners.newInPeriod, null);
      assert.equal(body.learners.previousNewInPeriod, null);
      assert.equal(auditEntries.at(-1)?.details?.learnerActivityState, "unavailable");
    } finally {
      t.mock.timers.reset();
      await app.close();
      const { closeDb } = await import("@aivo/db");
      await closeDb(db);
    }
  },
);
