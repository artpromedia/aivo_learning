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
      spedSummary: { reviewWindowDays: number; bySchool: unknown[] };
    };
    assert.equal(body.districtId, tenantA.id);
    assert.equal(body.spedSummary.reviewWindowDays, 120);
    assert.ok(Array.isArray(body.spedSummary.bySchool));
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

// Redesign P0-4: the overview is a CUSTOMER read model. A direct
// PLATFORM_ADMIN token — even one naming the target tenant — is refused at
// the namespace wall. Operators reach customer consoles exclusively through
// the audited impersonation workflow, whose token carries the customer role.
test("district overview: direct PLATFORM_ADMIN token is refused (403), any tenant", { skip: SKIP }, async () => {
  const { app, db, tenantA, tenantB, authPlatform } = await bootstrap();
  try {
    for (const target of [tenantA, tenantB]) {
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${target.id}/overview`,
        headers: authPlatform,
      });
      assert.equal(res.statusCode, 403, res.body);
    }
  } finally {
    await teardown(app, db);
  }
});

// Redesign P0-4: the audited impersonation path REPLACES direct platform
// access. The impersonation token carries the CUSTOMER role + the customer
// tenant + `impersonatedBy` operator attribution; it passes the guard like
// the customer's own staff and the audit row distinguishes the operator
// (actorId) from the customer actor (onBehalfOfId).
test(
  "district overview: impersonation token (customer role + impersonatedBy) is allowed AND audited with operator attribution",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    const { adminAuditLog, users } = await import("@aivo/db");
    const { desc, eq, and } = await import("drizzle-orm");
    try {
      const operatorId = "11111111-1111-1111-1111-111111111111";
      // The impersonated customer must be a REAL user — admin_audit_log's
      // onBehalfOfId FKs users.id (impersonation always names a real
      // customer actor, never a synthetic id).
      const [customerAdmin] = await db
        .insert(users)
        .values({
          email: `impersonated-customer-${Date.now()}@aivo.dev`,
          name: "Impersonated Customer Admin",
          role: "DISTRICT_ADMIN",
          tenantId: tenantA.id,
        } as any)
        .returning();
      const customerAdminId = customerAdmin.id as string;
      const token = await signJWT({
        sub: customerAdminId,
        role: "DISTRICT_ADMIN",
        email: "impersonated.customer@aivo.dev",
        tenantId: tenantA.id,
        impersonatedBy: operatorId,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantA.id}/overview`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);

      // The sensitive-read audit row must attribute the OPERATOR as the
      // actor and record the impersonated customer as on-behalf-of. The
      // audit is DURABLE but written OFF the read path (WS-G queue), so
      // poll briefly instead of expecting it inside the response cycle.
      let row:
        | { actorId: string; onBehalfOfId: string | null; actorRole: string }
        | undefined;
      const deadline = Date.now() + 5000;
      while (!row && Date.now() < deadline) {
        [row] = await db
          .select({
            actorId: adminAuditLog.actorId,
            onBehalfOfId: adminAuditLog.onBehalfOfId,
            actorRole: adminAuditLog.actorRole,
          })
          .from(adminAuditLog)
          .where(
            and(
              eq(adminAuditLog.action, "district_overview_view"),
              eq(adminAuditLog.resourceId, tenantA.id),
            ),
          )
          .orderBy(desc(adminAuditLog.seq))
          .limit(1);
        if (!row) await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.ok(row, "expected a district_overview_view audit row");
      assert.equal(row.actorId, operatorId);
      assert.equal(row.onBehalfOfId, customerAdminId);
      assert.equal(row.actorRole, "DISTRICT_ADMIN");
    } finally {
      await teardown(app, db);
    }
  },
);

// An EXPIRED impersonation token is denied at token verification (401) —
// impersonation windows are hard-bounded and an elapsed token grants nothing.
test(
  "district overview: expired impersonation token is denied (401)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    try {
      const token = await signJWT(
        {
          sub: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
          role: "DISTRICT_ADMIN",
          tenantId: tenantA.id,
          impersonatedBy: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
        } as any,
        "-1m",
      );
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenantA.id}/overview`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 401, res.body);
    } finally {
      await teardown(app, db);
    }
  },
);

// An impersonation-shaped token that carries a PLATFORM role instead of a
// customer role must still be refused — the customer role on the token is
// the grant, not the impersonatedBy marker.
test(
  "district overview: impersonatedBy with a platform role is still refused (403)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    try {
      const token = await signJWT({
        sub: "33333333-3333-3333-3333-333333333333",
        role: "PLATFORM_ADMIN",
        tenantId: tenantA.id,
        impersonatedBy: "44444444-4444-4444-4444-444444444444",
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
  },
);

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
