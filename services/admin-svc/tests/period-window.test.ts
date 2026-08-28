/**
 * Round-2 period windows — term/year resolve against REAL school-calendar
 * terms; a tenant without one gets an HONEST non-resolution, never an
 * invented term. Pinned end-to-end through the school overview route.
 *
 * DATABASE_URL required; skipped otherwise.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;
const DAY_MS = 24 * 60 * 60 * 1000;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerSchoolOverviewRoutes(ent, db);
  });
  await app.ready();
  const stamp = Date.now();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Period School ${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `period-admin-${stamp}@aivo.dev`,
      name: "Period Admin",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "SCHOOL_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  return { app, db, tenant, admin, auth: { Authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("period=term without a calendar → honest non-resolution + fixed fallback", { skip: SKIP }, async () => {
  const { app, db, tenant, auth } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenant.id}/overview?period=term`,
      headers: auth,
    });
    assert.strictEqual(res.statusCode, 200, res.body);
    const body = res.json();
    assert.strictEqual(body.periodResolution.requested, "term");
    assert.strictEqual(body.periodResolution.resolved, false);
    assert.strictEqual(body.periodResolution.reasonCode, "no_term_calendar");
    assert.strictEqual(body.periodResolution.windowDays, 30, "fixed 30d fallback applied");
    assert.strictEqual(body.windowDays, 30);
  } finally {
    await teardown(app, db);
  }
});

test("period=term/year with a REAL current term → calendar-resolved window", { skip: SKIP }, async () => {
  const { app, db, tenant, admin, auth } = await bootstrap();
  try {
    const { users, learners, schoolCalendars, schoolCalendarTerms } = await import("@aivo/db");
    const [learnerUser] = await db
      .insert(users)
      .values({
        email: `period-learner-${Date.now()}@aivo.dev`,
        name: "Period Learner",
        role: "LEARNER",
        tenantId: tenant.id,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: learnerUser.id,
        parentId: admin.id,
        name: "Period Learner",
      } as any)
      .returning();
    const [calendar] = await db
      .insert(schoolCalendars)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        scopeType: "LEARNER",
        scopeId: learner.id,
        academicYear: "2026-2027",
      } as any)
      .returning();
    const day = (offset: number) => new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
    // Term 1 ended 60 days ago after 30 days; term 2 started 14 days ago.
    await db.insert(schoolCalendarTerms).values([
      { calendarId: calendar.id, termNumber: 1, startDate: day(-90), endDate: day(-60) },
      { calendarId: calendar.id, termNumber: 2, startDate: day(-14), endDate: day(45) },
    ] as any);

    const term = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenant.id}/overview?period=term`,
      headers: auth,
    });
    assert.strictEqual(term.statusCode, 200, term.body);
    const termRes = term.json().periodResolution;
    assert.strictEqual(termRes.resolved, true);
    assert.strictEqual(termRes.source, "school_calendar_terms");
    assert.strictEqual(termRes.termStart, day(-14));
    assert.strictEqual(termRes.termEnd, day(45));
    assert.strictEqual(termRes.windowDays, 15, "days since the current term start, inclusive");
    assert.strictEqual(term.json().windowDays, 15);

    // Year window reaches back to the school year's FIRST term start.
    const year = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenant.id}/overview?period=year`,
      headers: auth,
    });
    const yearRes = year.json().periodResolution;
    assert.strictEqual(yearRes.resolved, true);
    assert.strictEqual(yearRes.termStart, day(-90));
    assert.strictEqual(yearRes.windowDays, 91);
    assert.strictEqual(yearRes.academicYear, "2026-2027");

    // Fixed windows still resolve as themselves.
    const fixed = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenant.id}/overview?period=7d`,
      headers: auth,
    });
    assert.strictEqual(fixed.json().periodResolution.windowDays, 7);
    assert.strictEqual(fixed.json().periodResolution.source, "fixed");
  } finally {
    await teardown(app, db);
  }
});
