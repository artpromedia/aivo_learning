/**
 * D-11 / D-13 (docs/qa/acceptance-ledger.md): a school-created learner and
 * their district seat claim commit together.
 *   - With seats left: the learner holds an active enterprise seat and a
 *     per-learner enterprise plan assignment, so they never resolve to Free.
 *   - With the pool exhausted: 409, and NOTHING is saved (no orphan learner,
 *     no placeholder family, no learner user).
 * Real Postgres on DATABASE_URL, exercised through Fastify.inject.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(opts: { poolTotal: number; seatsUsed: number }) {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    users,
    tenants,
    schools,
    learners,
    schoolAdminAssignments,
    seatPools,
    enterpriseContracts,
    enterpriseSeatAssignments,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolRoutes } = await import("../src/routes/school");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerSchoolRoutes(app as any);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `D11 District ${stamp}`, type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED" } as any)
    .returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `D11 Campus ${stamp}` } as any).returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `d11-admin-${stamp}@aivo.dev`,
      name: "D11 Admin",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
      schoolId: school.id,
      passwordHash: "x",
    } as any)
    .returning();
  await db.insert(schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: admin.id,
    schoolId: school.id,
    role: "SCHOOL_ADMIN",
  } as any);

  await db.insert(seatPools).values({ tenantId: tenant.id, planId: "pro", total: opts.poolTotal } as any);
  const [contract] = await db
    .insert(enterpriseContracts)
    .values({ tenantId: tenant.id, pricingModel: "seat", seatLimit: opts.poolTotal, status: "active", startsAt: new Date("2026-08-01") } as any)
    .returning();
  // Fill `seatsUsed` seats with existing learners.
  for (let i = 0; i < opts.seatsUsed; i++) {
    const [l] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: admin.id, parentId: admin.id, schoolId: school.id, name: `D11 Existing ${i}` } as any)
      .returning();
    await db.insert(enterpriseSeatAssignments).values({
      contractId: contract.id,
      learnerId: l.id,
      tenantId: tenant.id,
      status: "active",
      assignedAt: new Date(),
    } as any);
  }

  const token = await signJWT({ sub: admin.id, role: "SCHOOL_ADMIN", email: admin.email, tenantId: tenant.id, schoolId: school.id } as any);
  return { app, db, tenant, school, contract, headers: { authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("D-11: a school-created learner gets an enterprise seat and plan assignment in the same commit", { skip: SKIP }, async () => {
  const ctx = await bootstrap({ poolTotal: 5, seatsUsed: 1 });
  try {
    const { learners, enterpriseSeatAssignments, effectiveLearnerPlanAssignments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/school/learners",
      headers: ctx.headers,
      payload: { name: "Seated Learner" },
    });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json();
    assert.equal(body.seat.assigned, true);
    assert.equal(body.seat.contractId, ctx.contract.id);
    const learnerId = body.learner.id;
    const seats = await ctx.db.select().from(enterpriseSeatAssignments).where(eq(enterpriseSeatAssignments.learnerId, learnerId));
    assert.equal(seats.length, 1);
    assert.equal(seats[0].status, "active");
    const plans = await ctx.db
      .select()
      .from(effectiveLearnerPlanAssignments)
      .where(eq(effectiveLearnerPlanAssignments.learnerId, learnerId));
    assert.equal(plans.length, 1);
    assert.equal(plans[0].sponsorshipType, "enterprise");
    assert.equal(plans[0].enterpriseContractId, ctx.contract.id);
    const [row] = await ctx.db.select().from(learners).where(eq(learners.id, learnerId));
    assert.equal(row.schoolId, ctx.school.id);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("D-11 / D-13: an exhausted seat pool refuses with 409 and leaves no orphan learner", { skip: SKIP }, async () => {
  const ctx = await bootstrap({ poolTotal: 1, seatsUsed: 1 });
  try {
    const { learners, users } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    const before = await ctx.db.select().from(learners).where(eq(learners.tenantId, ctx.tenant.id));
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/school/learners",
      headers: ctx.headers,
      payload: { name: "Unseated Learner" },
    });
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "seat_pool_exhausted");
    const after = await ctx.db.select().from(learners).where(eq(learners.tenantId, ctx.tenant.id));
    assert.equal(after.length, before.length, "the refused learner was rolled back");
    const strays = await ctx.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, ctx.tenant.id), eq(users.name, "Unseated Learner")));
    assert.equal(strays.length, 0, "the learner user was rolled back");
    const families = await ctx.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, ctx.tenant.id), eq(users.name, "Unseated Learner Family")));
    assert.equal(families.length, 0, "the placeholder family was rolled back");
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});
