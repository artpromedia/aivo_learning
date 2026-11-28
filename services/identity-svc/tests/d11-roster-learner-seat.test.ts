/**
 * D-11 / D-13 (docs/qa/acceptance-ledger.md): the roster learner upsert that
 * SIS, OneRoster and the admin CSV import all go through.
 *   - An exhausted seat pool is a typed 409 (seat_pool_exhausted), with the
 *     learner, its user and its placeholder family rolled back.
 *   - Re-rostering an existing learner that holds no seat claims one.
 * Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function district(poolTotal: number) {
  const { createDb, tenants, schools, seatPools, enterpriseContracts } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `D11R ${stamp}`, type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED" } as any)
    .returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `D11R School ${stamp}` } as any).returning();
  await db.insert(seatPools).values({ tenantId: tenant.id, planId: "pro", total: poolTotal } as any);
  const [contract] = await db
    .insert(enterpriseContracts)
    .values({ tenantId: tenant.id, pricingModel: "seat", seatLimit: poolTotal, status: "active", startsAt: new Date("2026-08-01") } as any)
    .returning();
  return { db, tenant, school, contract, stamp };
}

test("D-11: a roster learner upsert on an exhausted pool is a typed 409 and saves nothing", { skip: SKIP }, async () => {
  const d = await district(1);
  const { closeDb, users } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { applyLearnerUpsert } = await import("../src/services/roster-core");
  try {
    const first = await applyLearnerUpsert(d.db, {
      tenantId: d.tenant.id,
      externalId: `ext-1-${d.stamp}`,
      name: "First Student",
      schoolId: d.school.id,
      provisionedBy: "csv",
    });
    assert.equal(first.ok, true);
    assert.equal(first.ok && first.seat?.assigned, true);

    const second = await applyLearnerUpsert(d.db, {
      tenantId: d.tenant.id,
      externalId: `ext-2-${d.stamp}`,
      name: "Second Student",
      schoolId: d.school.id,
      provisionedBy: "csv",
    });
    assert.equal(second.ok, false);
    assert.equal(!second.ok && second.error.status, 409);
    assert.equal(!second.ok && second.error.code, "seat_pool_exhausted");
    const strays = await d.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, d.tenant.id), eq(users.externalId, `ext-2-${d.stamp}`)));
    assert.equal(strays.length, 0, "the refused learner user was rolled back");
  } finally {
    await closeDb(d.db);
  }
});

test("D-13: re-rostering an existing learner with no seat claims one", { skip: SKIP }, async () => {
  const d = await district(5);
  const { closeDb, enterpriseSeatAssignments, effectiveLearnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { applyLearnerUpsert } = await import("../src/services/roster-core");
  try {
    const created = await applyLearnerUpsert(d.db, {
      tenantId: d.tenant.id,
      externalId: `ext-3-${d.stamp}`,
      name: "Seatless Student",
      schoolId: d.school.id,
      provisionedBy: "sis",
    });
    assert.ok(created.ok);
    const learnerId = created.learner.id;
    // Simulate a learner rostered before seats existed: drop the seat.
    await d.db.delete(enterpriseSeatAssignments).where(eq(enterpriseSeatAssignments.learnerId, learnerId));

    const updated = await applyLearnerUpsert(d.db, {
      tenantId: d.tenant.id,
      externalId: `ext-3-${d.stamp}`,
      name: "Seatless Student",
      schoolId: d.school.id,
      provisionedBy: "sis",
    });
    assert.ok(updated.ok);
    assert.equal(updated.created, false);
    assert.deepEqual(updated.seat && { assigned: updated.seat.assigned }, { assigned: true });
    const seats = await d.db.select().from(enterpriseSeatAssignments).where(eq(enterpriseSeatAssignments.learnerId, learnerId));
    assert.equal(seats.length, 1);
    const plans = await d.db
      .select()
      .from(effectiveLearnerPlanAssignments)
      .where(eq(effectiveLearnerPlanAssignments.learnerId, learnerId));
    assert.equal(plans[0]?.sponsorshipType, "enterprise");
  } finally {
    await closeDb(d.db);
  }
});

test("D-11: the admin CSV payload through /internal/roster/users/upsert makes a seated learner at the school", { skip: SKIP }, async () => {
  const d = await district(5);
  const TOKEN = "d11-csv-service-token";
  process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
  const Fastify = (await import("fastify")).default;
  const { closeDb, rosterEntityLinks, tenantStudentDataConsent, learners, enterpriseSeatAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { registerInternalRosterRoutes } = await import("../src/routes/internal-roster");
  const app = Fastify();
  registerInternalRosterRoutes(app, d.db);
  await app.ready();
  try {
    await d.db.insert(tenantStudentDataConsent).values({ tenantId: d.tenant.id, basis: "ferpa_school_official" } as any);
    // What admin-svc's learner-import store writes and sends (D-11).
    const orgSourcedId = `aivo-admin-csv:school:${d.school.id}`;
    await d.db.insert(rosterEntityLinks).values({
      tenantId: d.tenant.id,
      provider: "csv",
      entityKind: "orgs",
      sourcedId: orgSourcedId,
      schoolId: d.school.id,
    } as any);
    const res = await app.inject({
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: { authorization: `Bearer ${TOKEN}` },
      payload: {
        tenantId: d.tenant.id,
        provider: "csv",
        record: {
          sourcedId: `aivo-admin-csv:${d.school.id}:S-1`,
          givenName: "Csv",
          familyName: "Student",
          primaryRole: "student",
          grades: ["4"],
          orgSourcedIds: [orgSourcedId],
        },
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.ok, true);
    assert.equal(body.created, true);
    // D-13: the response carries the seat so the CSV import can report it.
    assert.equal(body.seat?.assigned, true);
    const [learner] = await d.db.select().from(learners).where(eq(learners.id, body.learnerId));
    assert.equal(learner.schoolId, d.school.id);
    const seats = await d.db.select().from(enterpriseSeatAssignments).where(eq(enterpriseSeatAssignments.learnerId, body.learnerId));
    assert.equal(seats.length, 1);
  } finally {
    await app.close();
    await closeDb(d.db);
  }
});
