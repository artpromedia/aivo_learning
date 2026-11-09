/**
 * DistrictOverview PROVIDER contract test (2026-08 /admin outage repair,
 * P0-E). Boots the real route (namespace wall + Fastify response schema +
 * real database), reads a seeded district fixture as its own admin, and
 * validates the SERIALIZED payload against the SHARED zod contract from
 * @aivo/admin-contracts — the same schema apps/web enforces before
 * projection. If the route, its Fastify schema, or the shared contract
 * drift apart, this test fails before a release can ship the drift.
 *
 * DATABASE_URL required (real migrated database; no mocks).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, schools, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db);
  });
  await app.ready();

  const stamp = Date.now();
  const [district] = await db
    .insert(tenants)
    .values({ name: `Contract District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: district.id, name: `Contract School ${stamp}` } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: district.id, name: "P", role: "PARENT", email: `p-${stamp}@t.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: district.id, name: "L", role: "LEARNER", email: `l-${stamp}@t.local` } as any)
    .returning();
  await db
    .insert(learners)
    .values({
      tenantId: district.id,
      userId: learnerUser.id,
      parentId: parent.id,
      schoolId: school.id,
      name: `Learner ${stamp}`,
    } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `contract-admin-${stamp}@aivo.dev`,
      name: "Contract Admin",
      role: "DISTRICT_ADMIN",
      tenantId: district.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: district.id,
  } as any);

  return { app, db, district, auth: { authorization: `Bearer ${token}` } };
}

test(
  "authorized district admin gets 200 whose SERIALIZED body passes the shared contract",
  { skip: SKIP },
  async () => {
    const { app, db, district, auth } = await bootstrap();
    const { validateDistrictOverview, DISTRICT_OVERVIEW_CONTRACT } = await import(
      "@aivo/admin-contracts"
    );
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${district.id}/overview?period=7d`,
        headers: auth,
      });
      assert.strictEqual(res.statusCode, 200, res.body);

      // Contract version travels on every response.
      assert.strictEqual(
        res.headers[DISTRICT_OVERVIEW_CONTRACT.header],
        DISTRICT_OVERVIEW_CONTRACT.headerValue,
      );

      // The serialized payload (through the Fastify response schema) passes
      // the SAME validator the web consumer runs before projection.
      const body = res.json();
      const validation = validateDistrictOverview(body);
      assert.ok(
        validation.ok,
        `provider payload violates district-overview.v1: ${
          validation.ok ? "" : validation.mismatches.join("; ")
        }`,
      );

      // Spot-check the fixture actually flowed through (no hollow 200):
      assert.strictEqual(body.districtId, district.id);
      assert.ok(body.schools === null || body.schools.total >= 1);
      assert.ok(body.sources && typeof body.sources === "object");
      // The period control is honored end-to-end.
      assert.strictEqual(body.periodResolution?.requested, "7d");
    } finally {
      const { closeDb } = await import("@aivo/db");
      await app.close();
      await closeDb(db);
    }
  },
);
