/**
 * Therapist route scope checks (rbac-p1-12 / rbac-p1-13).
 *
 * GET  /api/family/therapist/goals/:learnerId      — must require ACCEPTED
 *                                                    caseload membership.
 * POST /api/family/iep/:learnerId/contribute        — must require caller to
 *                                                    be parent, accepted
 *                                                    teacher, or accepted
 *                                                    therapist on the team.
 *
 * Skipped without DATABASE_URL — same convention as collaboration.test.ts.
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

test(
  "therapist routes enforce caseload and care-team scope",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    try {
      const { tenants, users, learners, learnerTherapists, therapyGoals, iepGoals } =
        await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const stamp = Date.now();

      const [tenant] = await db
        .insert(tenants)
        .values({ name: `therapist-scope-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();

      const mkUser = async (role: string, name: string) => {
        const [u] = await db
          .insert(users)
          .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
          .returning();
        return u as { id: string; email: string };
      };

      const parent = await mkUser("PARENT", "scope-parent");
      const learnerUser = await mkUser("LEARNER", "scope-learner");
      const therapistOnTeam = await mkUser("THERAPIST", "scope-on-team");
      const therapistStranger = await mkUser("THERAPIST", "scope-stranger");

      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Scope Learner" } as any)
        .returning();

      // Establish an ACCEPTED therapist caseload link only for therapistOnTeam.
      await db
        .insert(learnerTherapists)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          therapistEmail: therapistOnTeam.email,
          therapistUserId: therapistOnTeam.id,
          invitedBy: parent.id,
          status: "ACCEPTED",
        } as any);

      // Seed one therapy goal so /goals would return data if scope passed.
      await db
        .insert(therapyGoals)
        .values({ tenantId: tenant.id, learnerId: learner.id, goalText: "warmup", status: "active" } as any);

      const onTeamToken = await tokenFor({
        sub: therapistOnTeam.id,
        role: "THERAPIST",
        tenantId: tenant.id,
        email: therapistOnTeam.email,
      });
      const strangerToken = await tokenFor({
        sub: therapistStranger.id,
        role: "THERAPIST",
        tenantId: tenant.id,
        email: therapistStranger.email,
      });

      // rbac-p1-12: stranger therapist must NOT read another learner's goals.
      const denyGet = await app.inject({
        method: "GET",
        url: `/api/family/therapist/goals/${learner.id}`,
        headers: { authorization: `Bearer ${strangerToken}` },
      });
      assert.equal(denyGet.statusCode, 403, denyGet.body);

      // Caseload therapist CAN read their own learner's goals.
      const okGet = await app.inject({
        method: "GET",
        url: `/api/family/therapist/goals/${learner.id}`,
        headers: { authorization: `Bearer ${onTeamToken}` },
      });
      assert.equal(okGet.statusCode, 200, okGet.body);
      const goalsList = okGet.json() as Array<{ id: string }>;
      assert.equal(goalsList.length, 1);

      // rbac-p1-13: stranger therapist must NOT contribute IEP goals.
      const denyContribute = await app.inject({
        method: "POST",
        url: `/api/family/iep/${learner.id}/contribute`,
        headers: { authorization: `Bearer ${strangerToken}` },
        payload: { goalText: "should not persist", domain: "Therapy" },
      });
      assert.equal(denyContribute.statusCode, 403, denyContribute.body);
      const noRows = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learner.id));
      assert.equal(noRows.length, 0, "denied contribute must not have written a goal");

      // Caseload therapist IS allowed to contribute.
      const okContribute = await app.inject({
        method: "POST",
        url: `/api/family/iep/${learner.id}/contribute`,
        headers: { authorization: `Bearer ${onTeamToken}` },
        payload: { goalText: "team contribution", domain: "Therapy" },
      });
      assert.equal(okContribute.statusCode, 200, okContribute.body);
      const persisted = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learner.id));
      assert.equal(persisted.length, 1);
      assert.equal(persisted[0].goalText, "team contribution");
    } finally {
      await app.close();
      await teardown();
    }
  },
);
