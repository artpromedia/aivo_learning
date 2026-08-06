/**
 * A3 District overview — tenant-ownership authorization. A district admin may
 * only read their own district's overview; requesting another district must be
 * refused (IDOR guard). DATABASE_URL required.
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
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  // Mirror index.ts production wiring: the overview lives inside the
  // ENTERPRISE namespace whose preHandler (requireEnterpriseActor) role-family
  // wall runs BEFORE the route's own guard. Bootstrapping the route bare let a
  // regression hide: the route admitted sponsor admins while the namespace
  // wall still 403'd them.
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db);
  });
  await app.ready();

  const [tenantA] = await db
    .insert(tenants)
    .values({ name: `District A ${Date.now()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [tenantB] = await db
    .insert(tenants)
    .values({ name: `District B ${Date.now()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [adminA] = await db
    .insert(users)
    .values({
      email: `district-overview-admin-${Date.now()}@aivo.dev`,
      name: "District Admin A",
      role: "DISTRICT_ADMIN",
      tenantId: tenantA.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const tokenA = await signJWT({
    sub: adminA.id,
    role: "DISTRICT_ADMIN",
    email: adminA.email,
    tenantId: tenantA.id,
  } as any);

  const tokenPlatform = await signJWT({
    sub: adminA.id,
    role: "PLATFORM_ADMIN",
    email: adminA.email,
    tenantId: tenantA.id,
  } as any);

  return {
    app,
    db,
    tenantA,
    tenantB,
    authA: { Authorization: `Bearer ${tokenA}` },
    authPlatform: { Authorization: `Bearer ${tokenPlatform}` },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("district overview: admin reads their OWN district (200)", { skip: SKIP }, async () => {
  const { app, db, tenantA, authA } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenantA.id}/overview`,
      headers: authA,
    });
    assert.equal(res.statusCode, 200, res.body);
    // Inc 33-34b: spedSummary must round-trip with bySchool array
    // present (even when empty). A future contract drift on these
    // fields would silently break the district console.
    const body = res.json() as {
      districtId: string;
      orgKind: string;
      compliance: { state: string };
      spedSummary: {
        reviewWindowDays: number;
        bySchool: unknown[];
        reviewBuckets: Record<string, number>;
      };
      trend: Array<{ observed: boolean }>;
      readState: { contractVersion: number; sources: Record<string, { state: string }> };
    };
    assert.equal(body.districtId, tenantA.id);
    assert.equal(body.spedSummary.reviewWindowDays, 120);
    assert.ok(Array.isArray(body.spedSummary.bySchool));
    // SPEC P0-1/§12: district compliance is `not_configured` until a
    // tenant-scoped evidence model exists — NEVER the platform SOC-2 score.
    assert.equal(body.compliance.state, "not_configured");
    assert.equal(body.readState.sources.compliance?.state, "not_configured");
    // SPEC §18-2: the additive envelope names every district source.
    assert.equal(body.readState.contractVersion, 1);
    for (const key of [
      "identity", "roster", "pilots", "trend", "activity", "rosterSync", "setup", "sped",
    ]) {
      assert.ok(body.readState.sources[key], `source ${key} present`);
    }
    // SPEC §7: review urgency buckets are real DB counts.
    for (const bucket of ["overdue", "due7", "due30", "due120"]) {
      assert.equal(
        typeof body.spedSummary.reviewBuckets[bucket],
        "number",
        `reviewBuckets.${bucket}`,
      );
    }
    // Doc 02 terminology: a B2B_DISTRICT tenant resolves to the district kind.
    assert.equal(body.orgKind, "district");
    // P0-3: every trend point declares whether it was observed.
    assert.ok(body.trend.every((p) => typeof p.observed === "boolean"));
  } finally {
    await teardown(app, db);
  }
});

test(
  "district overview: missing bearer token is rejected (401, Inc 38 hardening)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA } = await bootstrap();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantA.id}/overview`,
      });
      assert.equal(res.statusCode, 401, res.body);
    } finally {
      await teardown(app, db);
    }
  },
);

test("district overview: admin requesting ANOTHER district is refused (403)", { skip: SKIP }, async () => {
  const { app, db, tenantB, authA } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenantB.id}/overview`,
      headers: authA,
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal((res.json() as any).error, "forbidden_cross_tenant", res.body);
  } finally {
    await teardown(app, db);
  }
});

// SPEC P0-4: raw operator tokens are refused on customer overview routes —
// even for the tenant the token is pinned to. Operators impersonate, and the
// impersonation token carries the customer role.
test("district overview: raw PLATFORM_ADMIN token is refused (403)", { skip: SKIP }, async () => {
  const { app, db, tenantA, tenantB, authPlatform } = await bootstrap();
  try {
    for (const tenant of [tenantA, tenantB]) {
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenant.id}/overview`,
        headers: authPlatform,
      });
      assert.equal(res.statusCode, 403, res.body);
    }
  } finally {
    await teardown(app, db);
  }
});

test("district overview: a non-admin role is forbidden (403)", { skip: SKIP }, async () => {
  const { app, db, tenantA } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  try {
    const token = await signJWT({
      sub: "00000000-0000-0000-0000-000000000000",
      role: "TEACHER",
      tenantId: tenantA.id,
    } as any);
    const res = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenantA.id}/overview`,
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403, res.body);
  } finally {
    await teardown(app, db);
  }
});

// F-42 regression: a provisioned sponsor-org admin (FOUNDATION_ADMIN /
// NONPROFIT_ADMIN) lands on the district console, whose landing widget is this
// overview. The guard must admit them for their OWN tenant (they were 403'd on
// first login) while still refusing cross-tenant reads.
for (const role of ["FOUNDATION_ADMIN", "NONPROFIT_ADMIN"] as const) {
  test(`district overview: ${role} reads their OWN tenant (200)`, { skip: SKIP }, async () => {
    const { app, db, tenantA } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    try {
      const token = await signJWT({
        sub: "00000000-0000-0000-0000-000000000000",
        role,
        tenantId: tenantA.id,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantA.id}/overview`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);
    } finally {
      await teardown(app, db);
    }
  });

  test(`district overview: ${role} requesting ANOTHER tenant is refused (403)`, { skip: SKIP }, async () => {
    const { app, db, tenantA, tenantB } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    try {
      const token = await signJWT({
        sub: "00000000-0000-0000-0000-000000000000",
        role,
        tenantId: tenantA.id,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantB.id}/overview`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal((res.json() as any).error, "forbidden_cross_tenant", res.body);
    } finally {
      await teardown(app, db);
    }
  });
}
