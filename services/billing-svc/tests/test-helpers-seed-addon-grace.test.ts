/**
 * O21 follow-up: the test-mode seed route (POST /api/__test__/billing/seed-addon,
 * BILLING_TEST_MODE=1 and not production) was the last writer that could
 * create a `grace_period` tutor add-on with a NULL `grace_ends_at`, which
 * isTutorAddonGranting reads as granting for ever and the expiry job never
 * ends. A seeded grace row now carries an end seven days out, like every
 * production writer; other statuses carry none.
 *
 * Real migrated Postgres; skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP) {
  throw new Error("seed-addon grace tests require real Postgres");
}

const DAY = 24 * 3_600_000;

let db: any;
let schema: any;
const savedEnv = { mode: process.env.BILLING_TEST_MODE, node: process.env.NODE_ENV };

before(async () => {
  if (SKIP) return;
  process.env.BILLING_TEST_MODE = "1";
  if (process.env.NODE_ENV === "production") process.env.NODE_ENV = "test";
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
});

after(async () => {
  if (db) await schema.closeDb(db);
  if (savedEnv.mode === undefined) delete process.env.BILLING_TEST_MODE;
  else process.env.BILLING_TEST_MODE = savedEnv.mode;
  if (savedEnv.node === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = savedEnv.node;
});

test("seed-addon stamps a seven-day end on a grace row and none on other rows", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { registerBillingTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  const { isTutorAddonGranting, normalizeTutorSubscriptionStatus } = await import(
    "@aivo/billing-entitlements"
  );
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `seed-addon-${suffix}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      name: "Seed Parent",
      email: `seed-addon-${suffix}@grace.test.local`,
      role: "PARENT",
    } as any)
    .returning();

  const app = Fastify();
  registerBillingTestHelperRoutes(app as any, db);
  await app.ready();
  try {
    const t0 = Date.now();
    for (const [tutorSku, status] of [
      ["ADDON_TUTOR_CODING", "grace_period"],
      ["ADDON_TUTOR_MATH", "active"],
      ["ADDON_TUTOR_ELA", "canceled"],
    ] as const) {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/billing/seed-addon",
        payload: { tenantId: tenant.id, userId: parent.id, tutorSku, status },
      });
      assert.equal(res.statusCode, 200, res.body);
    }
    const rows: any[] = await db
      .select()
      .from(schema.tutorSubscriptions)
      .where(and(eq(schema.tutorSubscriptions.tenantId, tenant.id)));
    const bySku = Object.fromEntries(rows.map((r) => [r.tutorSku, r]));

    const grace = bySku.ADDON_TUTOR_CODING;
    assert.equal(grace.status, "grace_period");
    assert.ok(grace.graceEndsAt instanceof Date, "a seeded grace row must carry an end");
    assert.ok(Math.abs(grace.graceEndsAt.getTime() - (t0 + 7 * DAY)) < 60_000);
    assert.ok(grace.deactivatedAt instanceof Date);
    const reading = { status: normalizeTutorSubscriptionStatus(grace.status), graceEndsAt: grace.graceEndsAt };
    assert.equal(isTutorAddonGranting(reading, new Date()), true);
    assert.equal(isTutorAddonGranting(reading, new Date(grace.graceEndsAt.getTime() + 1000)), false);

    assert.equal(bySku.ADDON_TUTOR_MATH.graceEndsAt, null);
    assert.equal(bySku.ADDON_TUTOR_MATH.deactivatedAt, null);
    assert.equal(bySku.ADDON_TUTOR_ELA.graceEndsAt, null);
  } finally {
    await app.close();
  }
});
