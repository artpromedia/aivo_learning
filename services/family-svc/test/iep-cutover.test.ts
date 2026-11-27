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

async function seed(db: any) {
  const { tenants, users, learners, learnerTherapists, therapyGoals } = await import("@aivo/db");
  const stamp = Date.now();

  const [tenant] = await db
    .insert(tenants)
    .values({ name: `iep-cutover-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();

  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
      .returning();
    return u as { id: string; email: string };
  };

  const parent = await mkUser("PARENT", "cut-parent");
  const learnerUser = await mkUser("LEARNER", "cut-learner");
  const therapist = await mkUser("THERAPIST", "cut-therapist");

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
    tenantId: tenant.id,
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
  "flag ON: POST .../contribute answers the typed 410 and writes NOTHING",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const { iepGoals } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
      const { learner, tenant, token } = await seed(db);

      __setIepCutoverLoaderForTests(async (tenantId) =>
        tenantId === tenant.id ? { iepCanonicalCutover: true } : null,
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
        canonical: "POST /api/iep/observations",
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
