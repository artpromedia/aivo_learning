/**
 * iep_canonical_cutover — per-tenant legacy-IEP-write retirement
 * (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7).
 *
 * POST /api/family/iep/:learnerId/contribute is family-svc's one legacy IEP
 * write path (contributeToIep). Flag OFF behaves exactly as
 * therapist-scope.test.ts already proves; these tests add flag ON → typed
 * 410 + zero rows written, and flag ON → reads (GET .../therapist/goals)
 * keep working. The tenant-override loader is injected directly
 * (__setIepCutoverLoaderForTests) so this suite needs no live identity-svc.
 *
 * Skipped without DATABASE_URL — same convention as therapist-scope.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTherapistRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function seed(db: any, crossTenantProvider = false) {
  const { tenants, users, learners, learnerTherapists, therapyGoals } = await import("@aivo/db");
  const stamp = Date.now();

  const [tenant] = await db
    .insert(tenants)
    .values({ name: `iep-cutover-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();

  const mkUser = async (role: string, name: string, tenantId: string = tenant.id) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${name}-${stamp}@test.local` } as any)
      .returning();
    return u as { id: string; email: string };
  };

  const parent = await mkUser("PARENT", "cut-parent");
  const learnerUser = await mkUser("LEARNER", "cut-learner");
  const [providerTenant] = crossTenantProvider
    ? await db.insert(tenants).values({ name: `iep-provider-${stamp}`, type: "B2C_FAMILY" }).returning()
    : [tenant];
  const therapist = await mkUser("THERAPIST", "cut-therapist", providerTenant.id);

  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Cutover Learner" } as any)
    .returning();

  await db
    .insert(learnerTherapists)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      therapistEmail: therapist.email,
      therapistUserId: therapist.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any);

  await db
    .insert(therapyGoals)
    .values({ tenantId: tenant.id, learnerId: learner.id, goalText: "warmup", status: "active" } as any);

  const token = await tokenFor({
    sub: therapist.id,
    role: "THERAPIST",
    tenantId: providerTenant.id,
    email: therapist.email,
  });

  return { tenant, learner, therapist, token };
}

test(
  "flag OFF: POST .../contribute writes exactly as before",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const { iepGoals } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const { learner, token } = await seed(db);

      const res = await app.inject({
        method: "POST",
        url: `/api/family/iep/${learner.id}/contribute`,
        headers: { authorization: `Bearer ${token}` },
        payload: { goalText: "flag-off contribution", domain: "Therapy" },
      });
      assert.equal(res.statusCode, 200, res.body);
      assert.deepEqual(res.json(), { contributed: true });
      const rows = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learner.id));
      assert.equal(rows.length, 1);
      assert.equal(rows[0].goalText, "flag-off contribution");
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "an authorized cross-tenant contribution respects the learner's flag ON and writes nothing",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const { iepGoals } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
      const { learner, tenant, token } = await seed(db, true);

      __setIepCutoverLoaderForTests(async (tenantId) =>
        ({ iepCanonicalCutover: tenantId === tenant.id }),
      );

      const res = await app.inject({
        method: "POST",
        url: `/api/family/iep/${learner.id}/contribute`,
        headers: { authorization: `Bearer ${token}` },
        payload: { goalText: "should not persist", domain: "Therapy" },
      });
      assert.equal(res.statusCode, 410, res.body);
      assert.deepEqual(res.json(), {
        error: "iep-legacy-write-retired",
        canonical: "POST /api/iep/learners/:learnerId/provider-contributions",
        detail: "This tenant has cut over to the canonical IEP service.",
      });
      const rows = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learner.id));
      assert.equal(rows.length, 0, "cutover contribute must not have written a goal");
    } finally {
      const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
      __setIepCutoverLoaderForTests(null);
      await app.close();
      await teardown();
    }
  },
);

test(
  "flag ON: reads (GET .../therapist/goals) keep working",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
      const { learner, tenant, token } = await seed(db);
      __setIepCutoverLoaderForTests(async (tenantId) =>
        tenantId === tenant.id ? { iepCanonicalCutover: true } : null,
      );

      const res = await app.inject({
        method: "GET",
        url: `/api/family/therapist/goals/${learner.id}`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const goals = res.json() as Array<{ id: string }>;
      assert.equal(goals.length, 1);
    } finally {
      const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
      __setIepCutoverLoaderForTests(null);
      await app.close();
      await teardown();
    }
  },
);


test("teacher report and calendar and therapist caseload use the same in-force plan", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  const teacherApp = (await import("fastify")).default({ logger: false });
  try {
    const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
    teacherApp.decorate("db", db);
    await registerTeacherRoutes(teacherApp);
    const { tenant, learner, token } = await seed(db);
    const { iepGoals, spedGoals, spedIepPlans, spedIepVersions, users, learnerTeachers } =
      await import("@aivo/db");
    const teacherId = crypto.randomUUID();
    const email = teacherId + "@example.test";
    await db
      .insert(users)
      .values({ id: teacherId, tenantId: tenant.id, role: "TEACHER", name: "Roster Teacher", email });
    await db
      .insert(learnerTeachers)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        teacherEmail: email,
        teacherUserId: teacherId,
        invitedBy: learner.parentId,
        status: "ACCEPTED",
        acceptedAt: new Date(),
      });
    const teacherToken = await tokenFor({ sub: teacherId, tenantId: tenant.id, role: "TEACHER", email });
    await db.insert(iepGoals).values({ learnerId: learner.id, goalText: "Legacy-only goal", domain: "reading" });
    const scope = {
      tenantId: tenant.id,
      learnerId: learner.id,
      schoolId: crypto.randomUUID(),
      districtId: tenant.id,
    };
    const [plan] = await db
      .insert(spedIepPlans)
      .values({ ...scope, lifecycleState: "active", annualReviewDue: "2032-03-17" })
      .returning();
    const [version] = await db
      .insert(spedIepVersions)
      .values({
        ...scope,
        planId: plan.id,
        versionNumber: 1,
        state: "active",
        reason: "initial",
        activatedAt: new Date("2025-03-17"),
        contentHash: "current",
      })
      .returning();
    const [draft] = await db
      .insert(spedIepVersions)
      .values({
        ...scope,
        planId: plan.id,
        versionNumber: 2,
        state: "draft",
        reason: "amendment",
        contentHash: "draft",
      })
      .returning();
    const goal = {
      ...scope,
      planId: plan.id,
      baselineStatement: "Baseline",
      targetStatement: "Target",
      domain: "reading",
    };
    await db.insert(spedGoals).values({ ...goal, versionId: draft.id, statement: "Unpublished draft goal" });
    const teacher = (path: string) =>
      teacherApp.inject({
        method: "GET",
        url: "/api/family/teacher/" + path,
        headers: { authorization: "Bearer " + teacherToken },
      });
    const caseload = () =>
      app.inject({
        method: "GET",
        url: "/api/family/therapist/caseload",
        headers: { authorization: "Bearer " + token },
      });
    const report = () => teacher("reports/" + learner.id + "/data");
    const before = await report();
    assert.equal(before.statusCode, 200, before.body);
    assert.match(before.body, /Legacy-only goal/);
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    const empty = await caseload();
    assert.equal(empty.statusCode, 200, empty.body);
    assert.equal(empty.json()[0].hasIep, true);
    assert.equal(empty.json()[0].goalsCount, 0);
    await db.insert(spedGoals).values([
      { ...goal, versionId: version.id, statement: "Current reading goal" },
      { ...goal, versionId: version.id, statement: "Second current goal" },
    ]);
    const current = await report();
    assert.equal(current.statusCode, 200, current.body);
    assert.deepEqual(
      current
        .json()
        .goals.map((g: { goal: string }) => g.goal)
        .sort(),
      ["Current reading goal", "Second current goal"],
    );
    assert.equal((await caseload()).json()[0].goalsCount, 2);
    const calendar = await teacher("calendar");
    assert.equal(calendar.statusCode, 200, calendar.body);
    assert.equal(
      calendar.json().events.find((e: { kind: string }) => e.kind === "iep")?.date,
      "2032-03-17T00:00:00.000Z",
    );
    __setIepCutoverLoaderForTests(async () => {
      throw new Error("offline");
    });
    assert.equal((await report()).statusCode, 503);
    assert.equal((await caseload()).statusCode, 503);
  } finally {
    __setIepCutoverLoaderForTests(null);
    await teacherApp.close();
    await app.close();
    await teardown();
  }
});
