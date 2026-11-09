/**
 * Round 2 / R — a learner released from the district (left / graduated) is
 * no longer counted where the district or a school is the subject, against
 * a real Postgres:
 *
 *   - district overview: learners total + per-school slices, and the SPED
 *     roll-up (active IEP goals);
 *   - district adaptive daily rollup (learner population);
 *   - school deployment telemetry + the provisioned-learner seat fallback;
 *   - school overview on a SINGLE-campus tenant, where the campus predicate
 *     is the tenant alone (the released learner keeps its tenant).
 *
 * DATABASE_URL required; skipped otherwise.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function seedDistrict(db: any, t: any, type = "B2B_DISTRICT") {
  const [tenant] = await db.insert(t.tenants).values({ name: `R aggregates ${randomUUID().slice(0, 8)}`, type }).returning();
  const [parent] = await db
    .insert(t.users)
    .values({ tenantId: tenant.id, name: "R Parent", role: "PARENT", email: `r-agg-${randomUUID()}@test.local` })
    .returning();
  const [school] = await db.insert(t.schools).values({ tenantId: tenant.id, name: "R School" } as any).returning();
  const mk = async (released: boolean) => {
    const [l] = await db
      .insert(t.learners)
      .values({
        tenantId: tenant.id,
        userId: parent.id,
        parentId: parent.id,
        name: `R-${randomUUID().slice(0, 6)}`,
        schoolId: released ? null : school.id,
        districtReleasedAt: released ? new Date() : null,
      } as any)
      .returning();
    return l;
  };
  const enrolled = [await mk(false), await mk(false)];
  const released = await mk(true);
  return { tenant, parent, school, enrolled, released };
}

test("district overview counts only unreleased learners (totals and SPED roll-up)", { skip: SKIP }, async () => {
  const t = await import("@aivo/db");
  const db = t.createDb(process.env.DATABASE_URL!);
  try {
    const w = await seedDistrict(db, t);
    // An active IEP goal for every learner, the released one included.
    for (const l of [...w.enrolled, w.released]) {
      await db.insert(t.iepGoals).values({ learnerId: l.id, goalText: "Read fluently", status: "active" } as any);
    }
    const { createDistrictOverviewReader } = await import("../src/lib/district-overview-read");
    const { createLogger } = await import("@aivo/observability");
    const reader = createDistrictOverviewReader({ db, log: createLogger("r-agg") } as any);
    const now = new Date();
    const sections = await reader.read({
      tenantId: w.tenant.id,
      requestedPeriod: "30d",
      trendWindowDays: 30,
      trendSinceKey: new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10),
      contractVersion: 1,
      now,
    } as any);
    assert.ok(sections.learners.ok, JSON.stringify(sections.learners));
    if (sections.learners.ok) assert.equal(sections.learners.value.total, 2);
    assert.ok(sections.sped.ok, JSON.stringify(sections.sped));
    if (sections.sped.ok) assert.equal(sections.sped.value.activeIepGoals, 2);
    await reader.close();
  } finally {
    await t.closeDb(db);
  }
});

test("district adaptive rollup and deployment telemetry exclude released learners", { skip: SKIP }, async () => {
  const t = await import("@aivo/db");
  const db = t.createDb(process.env.DATABASE_URL!);
  try {
    const w = await seedDistrict(db, t);
    const { refreshTenantAdaptiveDaily } = await import("../src/lib/district-adaptive-rollup.js");
    const rollup = await refreshTenantAdaptiveDaily(db, w.tenant.id);
    assert.equal(rollup.learners, 2);

    const { readTelemetry, countProvisionedLearners } = await import("../src/lib/school-deployments/signals.js");
    assert.equal(await countProvisionedLearners(db, { tenantId: w.tenant.id, schoolId: null } as any), 2);
    const telemetry = await readTelemetry(db, { tenantId: w.tenant.id, schoolId: null } as any);
    assert.equal(telemetry.learnersProvisioned, 2);
  } finally {
    await t.closeDb(db);
  }
});

test("school overview on a single-campus tenant does not count a released learner", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const t = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = t.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerSchoolOverviewRoutes(ent, db);
  });
  await app.ready();
  try {
    // A B2B_SCHOOL tenant IS its campus: learners are matched on the tenant.
    const [tenant] = await db
      .insert(t.tenants)
      .values({ name: `R school ${randomUUID().slice(0, 8)}`, type: "B2B_SCHOOL" } as any)
      .returning();
    const [admin] = await db
      .insert(t.users)
      .values({ tenantId: tenant.id, name: "R Principal", role: "SCHOOL_ADMIN", email: `r-p-${randomUUID()}@test.local` } as any)
      .returning();
    const mk = async (released: boolean) =>
      db.insert(t.learners).values({
        tenantId: tenant.id,
        userId: admin.id,
        parentId: admin.id,
        name: `R-${randomUUID().slice(0, 6)}`,
        districtReleasedAt: released ? new Date() : null,
      } as any);
    await mk(false);
    await mk(true);
    const token = await signJWT({ sub: admin.id, role: "SCHOOL_ADMIN", email: admin.email, tenantId: tenant.id } as any);
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenant.id}/overview`,
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((res.json() as any).counts.learners, 1);
  } finally {
    await app.close();
    await t.closeDb(db);
  }
});
