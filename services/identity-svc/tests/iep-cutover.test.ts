/**
 * iep_canonical_cutover — per-tenant legacy-IEP-write retirement
 * (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7).
 *
 * DB-backed: proves the district IEP writer (POST /api/district/iep) and
 * the internal cross-service read (GET /api/internal/iep/cutover) against a
 * real Postgres. Skipped when DATABASE_URL is unset, same convention as
 * tests/district-new-consoles.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP_DB = !process.env.DATABASE_URL;
const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    tenants,
    users,
    learners,
    iepRecords,
    districtSettings,
    spedMigrationRuns,
    spedMigrationReceipts,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerInternalIepCutoverRoutes } = await import(
    "../src/routes/internal-iep-cutover.js"
  );
  const { registerFeatureFlagRoutes } = await import("../src/routes/feature-flags.js");
  const { __resetIepCutoverResolverForTests } = await import("../src/lib/iep-cutover.js");
  // Fresh resolver cache per test — the module-level singleton otherwise
  // carries a stale 30s-TTL entry from an earlier test's tenant.
  __resetIepCutoverResolverForTests();

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  registerInternalIepCutoverRoutes(app, db);
  await registerFeatureFlagRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.floor(performance.now())}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Cutover Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `cutover-da-${stamp}@aivo.test`,
      name: "Cutover District Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash: HASH,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      email: `cutover-learner-${stamp}@aivo.test`,
      name: "Cutover Learner",
      role: "LEARNER",
      tenantId: tenant.id,
      passwordHash: HASH,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: admin.id,
      name: "Cutover Learner",
      gradeLevel: "5",
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };

  return {
    app,
    db,
    tenant,
    admin,
    learner,
    auth,
    tables: {
      tenants,
      users,
      learners,
      iepRecords,
      districtSettings,
      spedMigrationRuns,
      spedMigrationReceipts,
    },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function countIepRecords(db: any, tables: any, learnerId: string): Promise<number> {
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(tables.iepRecords)
    .where(eq(tables.iepRecords.learnerId, learnerId));
  return rows.length;
}

async function cutOver(db: any, tables: any, tenantId: string): Promise<void> {
  await db
    .insert(tables.districtSettings)
    .values({ tenantId, featureOverrides: { iepCanonicalCutover: true } } as any);
}

async function seedCutoverReadiness(db: any, tables: any, tenantId: string, signedBy: string) {
  const { eq } = await import("drizzle-orm");
  const { migrationOwnershipDigest } = await import("@aivo/db");
  const parityIso = new Date(Date.now() + 1_000).toISOString();
  const [run] = await db
    .insert(tables.spedMigrationRuns)
    .values({
      tenantId,
      sourceSystem: "aivo_platform_legacy_iep",
      state: "applied",
      dryRun: false,
      sourceFiles: [{ name: "iep_profiles", sha256: "00", rows: 0 }],
      tallies: { inventoried: 1, mapped: 1, imported: 1, rejected: 0, conflicts: 0, reconciled: 1 },
      signedBy,
      signedAt: new Date(),
      appliedAt: new Date(),
    } as any)
    .returning();
  const reconciliationReportRef = `parity:clean:0:${parityIso}|ownership-v1=${await migrationOwnershipDigest(db, tenantId, run.id)}`;
  const [receipt] = await db
    .insert(tables.spedMigrationReceipts)
    .values({
      tenantId,
      runId: run.id,
      runState: "applied",
      sourceSystem: "aivo_platform_legacy_iep",
      sourceFiles: [{ name: "iep_profiles", sha256: "00", rows: 0 }],
      tallies: { inventoried: 1, mapped: 1, imported: 1, rejected: 0, conflicts: 0, reconciled: 1 },
      conflictSummary: {},
      dryRun: false,
      reconciliationReportRef,
      signedBy,
      signedAt: new Date(),
    } as any)
    .returning();
  await db
    .update(tables.spedMigrationRuns)
    .set({ rollbackRef: receipt.id, reconciliationReportRef })
    .where(eq(tables.spedMigrationRuns.id, run.id));
  return { run, receipt };
}

test(
  "flag OFF: POST /api/district/iep writes exactly as before",
  { skip: SKIP_DB },
  async () => {
    const { app, db, learner, auth, tables } = await bootstrap();
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/district/iep",
        headers: auth,
        payload: JSON.stringify({
          learnerId: learner.id,
          startDate: "2026-01-01",
          reviewDate: "2027-01-01",
        }),
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = JSON.parse(res.body);
      assert.ok(body.iep?.id);
      assert.equal(await countIepRecords(db, tables, learner.id), 1);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "flag ON: POST /api/district/iep answers the typed 410 and writes NOTHING",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, learner, auth, tables } = await bootstrap();
    try {
      await cutOver(db, tables, tenant.id);
      const res = await app.inject({
        method: "POST",
        url: "/api/district/iep",
        headers: auth,
        payload: JSON.stringify({
          learnerId: learner.id,
          startDate: "2026-01-01",
          reviewDate: "2027-01-01",
        }),
      });
      assert.equal(res.statusCode, 410, res.body);
      const body = JSON.parse(res.body);
      assert.deepEqual(body, {
        error: "iep-legacy-write-retired",
        canonical: "POST /api/iep/migration/runs",
        detail: "This tenant has cut over to the canonical IEP service.",
      });
      assert.equal(await countIepRecords(db, tables, learner.id), 0);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "flag ON: reads (GET /api/district/iep/learners) keep working",
  { skip: SKIP_DB },
  async () => {
    const { app, db, tenant, auth, tables } = await bootstrap();
    try {
      await cutOver(db, tables, tenant.id);
      const res = await app.inject({
        method: "GET",
        url: "/api/district/iep/learners",
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      assert.ok(Array.isArray(JSON.parse(res.body).iepLearners));
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "GET /api/internal/iep/cutover and /api/internal/tenants/:tenantId/flags: auth contract + reflects the tenant override",
  { skip: SKIP_DB },
  async () => {
    const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-internal-key";
    try {
      const { app, db, tenant, tables } = await bootstrap();
      try {
        const url = `/api/internal/iep/cutover?tenantId=${tenant.id}`;
        const flagsUrl = `/api/internal/tenants/${tenant.id}/flags`;

        // No key → 401.
        assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
        assert.equal((await app.inject({ method: "GET", url: flagsUrl })).statusCode, 401);

        // Flag off (no override row yet) → enabled: false.
        const off = await app.inject({
          method: "GET",
          url,
          headers: { "x-internal-key": "unit-test-internal-key" },
        });
        assert.equal(off.statusCode, 200, off.body);
        assert.deepEqual(JSON.parse(off.body), { tenantId: tenant.id, enabled: false });

        const flagsOff = await app.inject({
          method: "GET",
          url: flagsUrl,
          headers: { "x-internal-key": "unit-test-internal-key" },
        });
        assert.equal(flagsOff.statusCode, 200, flagsOff.body);
        const flagsOffBody = JSON.parse(flagsOff.body);
        assert.equal(flagsOffBody.tenantId, tenant.id);
        assert.equal(flagsOffBody.flags.iepCanonicalCutover, false);

        // tenantId required.
        assert.equal(
          (
            await app.inject({
              method: "GET",
              url: "/api/internal/iep/cutover",
              headers: { "x-internal-key": "unit-test-internal-key" },
            })
          ).statusCode,
          400,
        );

        // Flip the override on, cache is fresh per-test (bootstrap resets it).
        await cutOver(db, tables, tenant.id);
        const { __resetIepCutoverResolverForTests } = await import("../src/lib/iep-cutover.js");
        __resetIepCutoverResolverForTests();
        const on = await app.inject({
          method: "GET",
          url,
          headers: { "x-internal-key": "unit-test-internal-key" },
        });
        assert.equal(on.statusCode, 200, on.body);
        assert.deepEqual(JSON.parse(on.body), { tenantId: tenant.id, enabled: true });

        const flagsOn = await app.inject({
          method: "GET",
          url: flagsUrl,
          headers: { "x-internal-key": "unit-test-internal-key" },
        });
        assert.equal(flagsOn.statusCode, 200, flagsOn.body);
        const flagsOnBody = JSON.parse(flagsOn.body);
        assert.equal(flagsOnBody.overrides.iepCanonicalCutover, true);
        assert.equal(flagsOnBody.flags.iepCanonicalCutover, true);
      } finally {
        await teardown(app, db);
      }
    } finally {
      if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
      else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
    }
  },
);

test(
  "cutover rehearsal: unready tenant gets 409, ready tenant cuts over and retires legacy writer, emergency off restores immediately",
  { skip: SKIP_DB },
  async () => {
    const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-internal-key";
    const { app, db, tenant, admin, learner, auth, tables } = await bootstrap();
    try {
      const { signJWT } = await import("@aivo/security");
      const { randomUUID } = await import("node:crypto");
      const operator = await signJWT({
        sub: randomUUID(),
        role: "PLATFORM_ADMIN",
        email: "ops@aivo.test",
      } as any);
      const write = () =>
        app.inject({
          method: "POST",
          url: "/api/district/iep",
          headers: auth,
          payload: JSON.stringify({
            learnerId: learner.id,
            startDate: "2026-01-01",
            reviewDate: "2027-01-01",
          }),
        });
      const flip = (enabled: boolean | null, headers: Record<string, string>) =>
        app.inject({
          method: "PATCH",
          url: `/api/admin/tenants/${tenant.id}/flags/iepCanonicalCutover`,
          headers,
          payload: { enabled },
        });
      const cutoverRead = async () =>
        JSON.parse(
          (
            await app.inject({
              method: "GET",
              url: `/api/internal/iep/cutover?tenantId=${tenant.id}`,
              headers: { "x-internal-key": "unit-test-internal-key" },
            })
          ).body,
        ).enabled;

      // Before cutover the legacy writer works and the gate reads off. This
      // read also warms the gate's cache: the flip below must not wait it out.
      assert.equal((await write()).statusCode, 200);
      assert.equal(await cutoverRead(), false);
      assert.equal(await countIepRecords(db, tables, learner.id), 1);

      // Only an AIVO operator can cut a tenant over.
      assert.equal((await flip(true, { authorization: auth.authorization })).statusCode, 403);
      assert.equal(await cutoverRead(), false);

      // Even an AIVO operator cannot enable cutover before migration readiness passes.
      const unready = await flip(true, { authorization: `Bearer ${operator}` });
      assert.equal(unready.statusCode, 409, unready.body);
      const unreadyBody = JSON.parse(unready.body);
      assert.equal(unreadyBody.error, "iep_cutover_not_ready");
      assert.ok(Array.isArray(unreadyBody.blockers));
      assert.ok(unreadyBody.blockers.includes("no_applied_migration_run"));
      assert.equal(await cutoverRead(), false);

      // Seed applied migration run + signed receipt + clean parity after the existing legacy row.
      await seedCutoverReadiness(db, tables, tenant.id, admin.id);

      // Cut over: the very next legacy write is a typed 410 and writes nothing.
      const enabledRes = await flip(true, { authorization: `Bearer ${operator}` });
      assert.equal(enabledRes.statusCode, 200, enabledRes.body);
      assert.equal(await cutoverRead(), true);
      const retired = await write();
      assert.equal(retired.statusCode, 410, retired.body);
      assert.equal(JSON.parse(retired.body).error, "iep-legacy-write-retired");
      assert.equal(await countIepRecords(db, tables, learner.id), 1);

      // Emergency off (explicit false or null override): restores legacy writer immediately.
      assert.equal((await flip(false, { authorization: `Bearer ${operator}` })).statusCode, 200);
      assert.equal(await cutoverRead(), false);
      assert.equal((await flip(null, { authorization: `Bearer ${operator}` })).statusCode, 200);
      assert.equal(await cutoverRead(), false);
      assert.equal((await write()).statusCode, 200);
      assert.equal(await countIepRecords(db, tables, learner.id), 2);
    } finally {
      await teardown(app, db);
      if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
      else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
    }
  },
);
