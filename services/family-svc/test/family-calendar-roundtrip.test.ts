/**
 * Round-trip test for parent-created calendar events:
 *   - POST /api/family/calendar persists into web_calendar_events
 *     (family-calendar-tutors.ts), and
 *   - GET  /api/family/learners/:learnerId/calendar (reports-recs.ts) must
 *     return those rows merged with the lesson-session-derived events —
 *     previously created events disappeared on reload because the read
 *     path never looked at web_calendar_events.
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without
 * DATABASE_URL so CI without a DB just no-ops.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerFamilyCalendarTutorsRoutes } = await import(
    "../src/routes/family-calendar-tutors.js"
  );
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerFamilyCalendarTutorsRoutes(app);
  await registerReportsRecsRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** learners.user_id is NOT NULL — every learner needs a backing LEARNER user row. */
async function makeLearner(db: any, tenantId: string, parentId: string, name: string) {
  const { users, learners } = await import("@aivo/db");
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId,
      name,
      role: "LEARNER",
      email: `learner-${crypto.randomUUID()}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId, name } as any)
    .returning();
  return learner;
}

async function makeParent(db: any, tenantId: string, name: string, stamp: string) {
  const { users } = await import("@aivo/db");
  const [parent] = await db
    .insert(users)
    .values({
      tenantId,
      name,
      role: "PARENT",
      email: `${name.toLowerCase().replace(/\s+/g, "-")}-${stamp}@test.local`,
    } as any)
    .returning();
  return parent;
}

test(
  "family-calendar: created events come back on the learner calendar read",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants } = await import("@aivo/db");
    const stamp = `${Date.now()}`;

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `cal-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const parent = await makeParent(db, tenant.id, "Cal Parent", stamp);
    const learner = await makeLearner(db, tenant.id, parent.id, "Cal Kid");

    const token = await tokenFor({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenant.id,
      email: parent.email,
    });

    try {
      // 1. Create an event via the web write path.
      const createRes = await app.inject({
        method: "POST",
        url: "/api/family/calendar",
        headers: { authorization: `Bearer ${token}` },
        payload: { title: "IEP review meeting", date: "2026-07-15", kind: "meeting" },
      });
      assert.equal(createRes.statusCode, 201, createRes.body);
      const created = createRes.json() as any;
      assert.ok(created.id, "create returns the event id");

      // 2. Reload: the learner calendar read must include the created event.
      const readRes = await app.inject({
        method: "GET",
        url: `/api/family/learners/${learner.id}/calendar`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(readRes.statusCode, 200, readRes.body);
      const events = readRes.json() as any[];
      const evt = events.find((e) => e.id === created.id);
      assert.ok(evt, "created event is returned by the calendar read");
      assert.equal(evt.title, "IEP review meeting");
      assert.equal(evt.kind, "meeting");
      assert.equal(evt.startsAt, "2026-07-15T09:00:00.000Z");
      assert.equal(evt.endsAt, "2026-07-15T10:00:00.000Z");
      assert.ok(evt.color, "created event carries a colour for the UI chip");
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "family-calendar: another parent's calendar does not leak the event",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants } = await import("@aivo/db");
    const stamp = `${Date.now()}`;

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `cal-leak-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const owner = await makeParent(db, tenant.id, "Owner Parent", stamp);
    await makeLearner(db, tenant.id, owner.id, "Owner Kid");
    const other = await makeParent(db, tenant.id, "Other Parent", stamp);
    const otherKid = await makeLearner(db, tenant.id, other.id, "Other Kid");

    const ownerToken = await tokenFor({
      sub: owner.id,
      role: "PARENT",
      tenantId: tenant.id,
      email: owner.email,
    });
    const otherToken = await tokenFor({
      sub: other.id,
      role: "PARENT",
      tenantId: tenant.id,
      email: other.email,
    });

    try {
      const createRes = await app.inject({
        method: "POST",
        url: "/api/family/calendar",
        headers: { authorization: `Bearer ${ownerToken}` },
        payload: { title: "Private meeting", date: "2026-07-20" },
      });
      assert.equal(createRes.statusCode, 201, createRes.body);
      const created = createRes.json() as any;

      // The other parent reads their OWN learner's calendar — the owner's
      // created event must not appear (events are owner-scoped).
      const readRes = await app.inject({
        method: "GET",
        url: `/api/family/learners/${otherKid.id}/calendar`,
        headers: { authorization: `Bearer ${otherToken}` },
      });
      assert.equal(readRes.statusCode, 200, readRes.body);
      const events = readRes.json() as any[];
      assert.ok(
        !events.some((e) => e.id === created.id),
        "owner-scoped event does not leak to another parent",
      );
    } finally {
      await app.close();
      await teardown();
    }
  },
);
