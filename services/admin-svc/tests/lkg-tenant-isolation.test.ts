/**
 * Release certification (WS-F): cached last-known-good data NEVER crosses
 * tenant boundaries — proven through the REAL route during a shared read
 * failure, with a fresher, differently-valued snapshot sitting in the
 * sibling tenant's key space the whole time. DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const { createDistrictOverviewReader } = await import("../src/lib/district-overview-read");
  const { createDistrictOverviewSnapshotStore } = await import(
    "../src/lib/district-overview-snapshots"
  );
  const { createLogger } = await import("@aivo/observability");

  const db = createDb(process.env.DATABASE_URL!);
  const log = createLogger("lkg-isolation-test");

  // Every AGGREGATE read fails; only the snapshot store (healthy handle)
  // works — the exact posture of a database incident with LKG coverage.
  const brokenPool = {
    execute: async () => {
      const err: Error & { code?: string } = new Error("connection refused");
      err.code = "08006";
      throw err;
    },
  };
  const store = createDistrictOverviewSnapshotStore({ db, log });
  const reader = createDistrictOverviewReader({
    db: brokenPool,
    log,
    snapshots: store,
    freshWindowMs: 0,
  } as never);

  const app = Fastify();
  await app.register(async (ent: unknown) => {
    (ent as { addHook: (h: string, f: unknown) => void }).addHook(
      "preHandler",
      requireEnterpriseActor,
    );
    registerDistrictOverviewRoutes(ent as never, db, { reader } as never);
  });
  await app.ready();

  const stamp = Date.now();
  const [tenantA] = await db
    .insert(tenants)
    .values({ name: `LKG District A ${stamp}`, type: "B2B_DISTRICT" } as never)
    .returning();
  const [tenantB] = await db
    .insert(tenants)
    .values({ name: `LKG District B ${stamp}`, type: "B2B_DISTRICT" } as never)
    .returning();
  const mkAdmin = async (tenantId: string, label: string) => {
    const [admin] = await db
      .insert(users)
      .values({
        email: `lkg-${label}-${stamp}@aivo.dev`,
        name: `LKG Admin ${label}`,
        role: "DISTRICT_ADMIN",
        tenantId,
        passwordHash:
          "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      } as never)
      .returning();
    const token = await signJWT({
      sub: admin.id,
      role: "DISTRICT_ADMIN",
      email: admin.email,
      tenantId,
    } as never);
    return { Authorization: `Bearer ${token}` };
  };

  return {
    app,
    db,
    store,
    tenantA,
    tenantB,
    authA: await mkAdmin(tenantA.id, "a"),
    authB: await mkAdmin(tenantB.id, "b"),
  };
}

test(
  "LKG snapshots serve ONLY their own tenant through the route during a shared failure",
  { skip: SKIP },
  async () => {
    const { app, db, store, tenantA, tenantB, authA, authB } = await bootstrap();
    try {
      const olderAt = new Date(Date.now() - 60_000).toISOString();
      const freshAt = new Date().toISOString();
      // Distinctive per-tenant values; B's snapshot is NEWER — a lookup that
      // ignored the tenant key would prefer it.
      await store.save(tenantA.id, "90d|90", 1, [
        { sourceKey: "learners", envelope: { state: "ok", readAt: olderAt, data: { total: 111, delta30d: 1 } } as never },
      ]);
      await store.save(tenantB.id, "90d|90", 1, [
        { sourceKey: "learners", envelope: { state: "ok", readAt: freshAt, data: { total: 999, delta30d: 9 } } as never },
      ]);

      const readA = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantA.id}/overview?period=90d`,
        headers: authA,
      });
      assert.strictEqual(readA.statusCode, 200, readA.body);
      const bodyA = readA.json();
      assert.strictEqual(bodyA.sources.learners.state, "stale");
      assert.strictEqual(bodyA.learners.total, 111, "tenant A must serve A's snapshot value");
      assert.notStrictEqual(bodyA.learners.total, 999, "B's fresher snapshot must never bleed into A");

      const readB = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantB.id}/overview?period=90d`,
        headers: authB,
      });
      assert.strictEqual(readB.statusCode, 200, readB.body);
      assert.strictEqual(readB.json().learners.total, 999);

      // Support diagnostics carry no sibling-tenant identity: the whole
      // payload for A never mentions B.
      assert.ok(!readA.body.includes(tenantB.id), "tenant A payload must not contain tenant B's id");
      assert.ok(!readB.body.includes(tenantA.id), "tenant B payload must not contain tenant A's id");

      // Purging B's snapshots (offboarding) leaves A's fallback intact.
      await store.purgeTenant(tenantB.id);
      const readA2 = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantA.id}/overview?period=90d`,
        headers: authA,
      });
      assert.strictEqual(readA2.json().learners.total, 111);
      const readB2 = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantB.id}/overview?period=90d`,
        headers: authB,
      });
      assert.strictEqual(readB2.json().sources.learners.state, "unavailable");
      assert.strictEqual(readB2.json().learners, null, "purged tenant falls to honest unavailable, never zero");
    } finally {
      const { closeDb } = await import("@aivo/db");
      await app.close();
      await closeDb(db);
    }
  },
);
