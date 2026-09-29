/**
 * Staging fixture-control route POST /api/__test__/e2e-learner-remove
 * (test-helpers.ts). Deploy-Staging #919: an onboarding transient ("Ctl598s1
 * E2E") could not be removed because a row the route did not know about
 * still referenced it. The route now sweeps every referencing row (from the
 * FK catalog, children first) for an E2E-named learner, and never touches a
 * learner outside the namespace or another learner's rows. Runs vs Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const FIXTURE_TOKEN = "e2e-learner-remove-test-token";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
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
  return { app, db };
}

/** A learner with a sensory profile and a two-level brain chain (state → snapshot, which also references the learner). */
async function seedLearner(db: any, tenantId: string, parentId: string, name: string) {
  const { users, learners } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const [learnerUser] = await db.insert(users).values({ tenantId, name, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId, userId: learnerUser.id, parentId, name } as any).returning();
  await db.execute(sql`insert into sensory_profiles (learner_id) values (${learner.id})`);
  const [state] = (await db.execute(
    sql`insert into brain_states (tenant_id, learner_id) values (${tenantId}, ${learner.id}) returning id`,
  )) as Array<{ id: string }>;
  await db.execute(
    sql`insert into brain_state_snapshots (brain_state_id, learner_id, version, trigger, snapshot)
        values (${state.id}, ${learner.id}, 1, 'initial_clone', '{}'::jsonb)`,
  );
  return learner as { id: string };
}

const remove = (app: any, learnerId: string, expectedName: string) =>
  app.inject({
    method: "POST",
    url: "/api/__test__/e2e-learner-remove",
    headers: { "x-fixture-auth": FIXTURE_TOKEN },
    payload: { learnerId, expectedName, nameMarker: "E2E" },
  });

test("an E2E learner is removed with every row that references it; a real learner's rows are untouched", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenants, users, learners } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const stamp = Date.now();
  const [t] = await db.insert(tenants).values({ name: `rm-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  try {
    const [parent] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Remove Parent", role: "PARENT", email: `rm-parent-${stamp}@test.local` } as any)
      .returning();
    const transient = await seedLearner(db, t.id, parent.id, "Ctl1a1 E2E");
    const legacyPerRun = await seedLearner(db, t.id, parent.id, "Ext472i2");
    const legacyCanon = await seedLearner(db, t.id, parent.id, "E2E Alpha");
    const real = await seedLearner(db, t.id, parent.id, "Mia");
    const nearLegacy = await seedLearner(db, t.id, parent.id, "Ext472i2 Smith");
    const undeclaredMarkerFirst = await seedLearner(db, t.id, parent.id, "E2E Rose");
    const retiredNonCanon = await seedLearner(db, t.id, parent.id, "E2E Notes Kid");

    const res = await remove(app, transient.id, "Ctl1a1 E2E");
    assert.equal(res.statusCode, 200);
    const body = res.json() as { removed: boolean; reason: string; swept: Record<string, number> };
    assert.equal(body.removed, true, JSON.stringify(body));
    assert.equal(body.reason, "removed");
    assert.deepEqual(
      { sensory: body.swept.sensory_profiles, states: body.swept.brain_states, snapshots: body.swept.brain_state_snapshots },
      { sensory: 1, states: 1, snapshots: 1 },
    );
    assert.equal((await db.select().from(learners).where(eq(learners.id, transient.id))).length, 0);

    for (const [learner, name] of [[legacyPerRun, "Ext472i2"], [legacyCanon, "E2E Alpha"]] as const) {
      const legacyRes = await remove(app, learner.id, name);
      assert.equal(legacyRes.statusCode, 200);
      assert.equal((legacyRes.json() as { removed: boolean }).removed, true);
      assert.equal((await db.select().from(learners).where(eq(learners.id, learner.id))).length, 0);
    }

    const left = (await db.execute(
      sql`select (select count(*) from sensory_profiles where learner_id = ${real.id})::int as sensory,
                 (select count(*) from brain_state_snapshots where learner_id = ${real.id})::int as snapshots`,
    )) as Array<{ sensory: number; snapshots: number }>;
    assert.deepEqual({ ...left[0] }, { sensory: 1, snapshots: 1 });

    for (const [learner, name] of [
      [real, "Mia"],
      [nearLegacy, "Ext472i2 Smith"],
      [undeclaredMarkerFirst, "E2E Rose"],
      [retiredNonCanon, "E2E Notes Kid"],
    ] as const) {
      const refused = await remove(app, learner.id, name);
      assert.equal(refused.statusCode, 409);
      assert.equal((refused.json() as { reason: string }).reason, "not_in_e2e_namespace");
    }
  } finally {
    await db.execute(sql`delete from brain_state_snapshots where learner_id in (select id from learners where tenant_id = ${t.id})`);
    await db.execute(sql`delete from brain_states where tenant_id = ${t.id}`);
    await db.execute(sql`delete from sensory_profiles where learner_id in (select id from learners where tenant_id = ${t.id})`);
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
