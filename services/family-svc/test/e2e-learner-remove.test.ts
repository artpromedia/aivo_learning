/**
 * Staging fixture-control route POST /api/__test__/e2e-learner-remove
 * (test-helpers.ts): when a row the route does not own still references the
 * learner, the refusal names the blocking constraint and table (Deploy-Staging
 * #918: the driver message alone was "Failed query: delete from learners …").
 * Runs vs Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const FIXTURE_TOKEN = "e2e-learner-remove-test-token";

test("a foreign-key refusal names the constraint and table, and the learner stays", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, sensoryProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");

  process.env.FAMILY_TEST_MODE = "1";
  if (process.env.NODE_ENV === "production") delete process.env.NODE_ENV;
  delete process.env.SEED_DATABASE_URL;
  delete process.env.E2E_LEARNER_NAME_MARKER;
  process.env.FIXTURE_AUTH_TOKEN = FIXTURE_TOKEN;

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  registerTestHelperRoutes(app);
  await app.ready();

  const stamp = Date.now();
  const [t] = await db.insert(tenants).values({ name: `rm-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  try {
    const [parent] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Remove Parent", role: "PARENT", email: `rm-parent-${stamp}@test.local` } as any)
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Remove Learner", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Ctl1a1 E2E" } as any)
      .returning();
    await db.insert(sensoryProfiles).values({ learnerId: learner.id } as any);

    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/e2e-learner-remove",
      headers: { "x-fixture-auth": FIXTURE_TOKEN },
      payload: { learnerId: learner.id, expectedName: "Ctl1a1 E2E", nameMarker: "E2E" },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { removed: boolean; reason: string; detail: string };
    assert.equal(body.removed, false);
    assert.equal(body.reason, "delete_failed");
    assert.match(body.detail, /23503 constraint \S+ on sensory_profiles/);
    assert.doesNotMatch(body.detail, /Failed query/);
    assert.equal((await db.select().from(learners).where(eq(learners.id, learner.id))).length, 1);

    await db.delete(sensoryProfiles).where(eq(sensoryProfiles.learnerId, learner.id));
    await db.delete(learners).where(eq(learners.id, learner.id));
  } finally {
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
