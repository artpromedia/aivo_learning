/**
 * A2 School overview — tenant-ownership authorization. A school/district admin
 * may only read their own tenant's school overview; requesting another tenant
 * must be refused (IDOR guard). A direct PLATFORM_ADMIN token is refused
 * outright (redesign P0-4) — operators arrive only via audited impersonation
 * tokens that carry the customer role. DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  // Mirror index.ts production wiring: the overview lives inside the
  // ENTERPRISE namespace whose preHandler (requireEnterpriseActor) role-family
  // wall runs BEFORE the route's own guard — the P0-4 boundary must hold at
  // BOTH layers, and testing the route bare would only prove one of them.
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerSchoolOverviewRoutes(ent, db);
  });
  await app.ready();

  const [tenantA] = await db
    .insert(tenants)
    .values({ name: `School A ${Date.now()}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const [tenantB] = await db
    .insert(tenants)
    .values({ name: `School B ${Date.now()}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const [adminA] = await db
    .insert(users)
    .values({
      email: `school-overview-admin-${Date.now()}@aivo.dev`,
      name: "School Admin A",
      role: "SCHOOL_ADMIN",
      tenantId: tenantA.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const tokenA = await signJWT({
    sub: adminA.id,
    role: "SCHOOL_ADMIN",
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

test("school overview: admin reads their OWN school (200)", { skip: SKIP }, async () => {
  const { app, db, tenantA, authA } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenantA.id}/overview`,
      headers: authA,
    });
    assert.equal(res.statusCode, 200, res.body);
  } finally {
    await teardown(app, db);
  }
});

test("school overview: admin requesting ANOTHER school is refused (403)", { skip: SKIP }, async () => {
  const { app, db, tenantB, authA } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenantB.id}/overview`,
      headers: authA,
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal((res.json() as any).error, "forbidden_cross_tenant", res.body);
  } finally {
    await teardown(app, db);
  }
});

// Redesign P0-4: a direct PLATFORM_ADMIN token is refused for ANY school —
// this read model carries learner names + parent contact PII. The audited
// impersonation workflow is the only operator entry path.
test("school overview: direct PLATFORM_ADMIN token is refused (403), any school", { skip: SKIP }, async () => {
  const { app, db, tenantA, tenantB, authPlatform } = await bootstrap();
  try {
    for (const target of [tenantA, tenantB]) {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${target.id}/overview`,
        headers: authPlatform,
      });
      assert.equal(res.statusCode, 403, res.body);
    }
  } finally {
    await teardown(app, db);
  }
});

// SPED leads consume the same read model for the SPED workspace — own school
// only. Cross-school requests are refused like every other customer role.
test("school overview: SPED_LEAD reads OWN school (200), cross-school refused (403)", { skip: SKIP }, async () => {
  const { app, db, tenantA, tenantB } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  try {
    const token = await signJWT({
      sub: "55555555-5555-5555-5555-555555555555",
      role: "SPED_LEAD",
      tenantId: tenantA.id,
    } as any);
    const own = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenantA.id}/overview`,
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(own.statusCode, 200, own.body);
    const cross = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenantB.id}/overview`,
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(cross.statusCode, 403, cross.body);
    assert.equal((cross.json() as any).error, "forbidden_cross_tenant", cross.body);
  } finally {
    await teardown(app, db);
  }
});

// Redesign P0-4: impersonation is the operator entry path. The token carries
// the CUSTOMER role + customer tenant + impersonatedBy; the sensitive-read
// audit row attributes the operator (actorId) and the impersonated customer
// actor (onBehalfOfId) distinctly.
test(
  "school overview: impersonation token is allowed AND audited with operator attribution",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    const { adminAuditLog, users } = await import("@aivo/db");
    const { desc, eq, and } = await import("drizzle-orm");
    try {
      const operatorId = "66666666-6666-6666-6666-666666666666";
      // The impersonated customer must be a REAL user — admin_audit_log's
      // onBehalfOfId FKs users.id.
      const [principal] = await db
        .insert(users)
        .values({
          email: `impersonated-principal-${Date.now()}@aivo.dev`,
          name: "Impersonated Principal",
          role: "SCHOOL_ADMIN",
          tenantId: tenantA.id,
        } as any)
        .returning();
      const customerAdminId = principal.id as string;
      const token = await signJWT({
        sub: customerAdminId,
        role: "SCHOOL_ADMIN",
        email: "impersonated.principal@aivo.dev",
        tenantId: tenantA.id,
        impersonatedBy: operatorId,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenantA.id}/overview`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const [row] = await db
        .select({
          actorId: adminAuditLog.actorId,
          onBehalfOfId: adminAuditLog.onBehalfOfId,
        })
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "school_sped_overview_view"),
            eq(adminAuditLog.resourceId, tenantA.id),
          ),
        )
        .orderBy(desc(adminAuditLog.seq))
        .limit(1);
      assert.ok(row, "expected a school_sped_overview_view audit row");
      assert.equal(row.actorId, operatorId);
      assert.equal(row.onBehalfOfId, customerAdminId);
    } finally {
      await teardown(app, db);
    }
  },
);

test("school overview: a non-admin role is forbidden (403)", { skip: SKIP }, async () => {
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
      url: `/admin/schools/${tenantA.id}/overview`,
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403, res.body);
  } finally {
    await teardown(app, db);
  }
});
