/**
 * A2 School overview — tenant-ownership authorization. A school/district admin
 * may only read their own tenant's school overview; requesting another tenant
 * must be refused (IDOR guard). Raw PLATFORM_ADMIN tokens are refused —
 * operators reach customer consoles only through impersonation tokens that
 * carry the customer role and tenant pin (SPEC P0-4). DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSchoolOverviewRoutes(app, db);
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
    // SPEC §18-2: the additive read-state envelope rides along, and the
    // principal payload serves every source (none role-excluded).
    const body = res.json() as {
      completionObserved: boolean;
      hasTermTrend: boolean;
      reviewBuckets: Record<string, number>;
      sis: { connections: unknown[]; connected: boolean };
      readState: { contractVersion: number; sources: Record<string, { state: string }> };
    };
    assert.equal(body.readState.contractVersion, 1);
    for (const key of [
      "identity", "roster", "sessions", "mastery", "iep",
      "assignments", "imports", "sis", "caseload", "interventions", "consent",
    ]) {
      assert.ok(body.readState.sources[key], `source ${key} present`);
      assert.notEqual(
        body.readState.sources[key].state,
        "permission_limited",
        `principal source ${key} must not be role-excluded`,
      );
    }
    // P0-3: absence of sessions is marked, not rendered as a real 0%.
    assert.equal(typeof body.completionObserved, "boolean");
    assert.equal(typeof body.hasTermTrend, "boolean");
    // SPEC §7: review urgency buckets are real DB counts.
    for (const bucket of ["overdue", "due7", "due30", "due120"]) {
      assert.equal(typeof body.reviewBuckets[bucket], "number", `reviewBuckets.${bucket}`);
    }
    // P1-1: SIS state is server truth.
    assert.ok(Array.isArray(body.sis.connections));
    assert.equal(typeof body.sis.connected, "boolean");
  } finally {
    await teardown(app, db);
  }
});

// SPEC P1-2/§17-5: the SPED payload is narrowed at the SOURCE — the
// class-mastery, session, assignment, import, and SIS reads never run, the
// envelope marks them permission_limited, and no parent email ships.
test("school overview: SPED lead gets the narrowed payload (200)", { skip: SKIP }, async () => {
  const { app, db, tenantA } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  try {
    const token = await signJWT({
      sub: "00000000-0000-0000-0000-000000000000",
      role: "SPED_LEAD",
      tenantId: tenantA.id,
    } as any);
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${tenantA.id}/overview`,
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as {
      classes: Array<{ avgMastery: number | null; completionRate: number | null; iepLearners: number }>;
      parentAcknowledgmentsSummary: { recent: Array<{ parentEmail: string | null }> };
      readState: { sources: Record<string, { state: string }> };
    };
    for (const excluded of ["sessions", "mastery", "assignments", "imports", "sis"]) {
      assert.equal(
        body.readState.sources[excluded]?.state,
        "permission_limited",
        `SPED source ${excluded} must be role-excluded`,
      );
    }
    for (const served of ["iep", "caseload", "interventions", "consent", "roster"]) {
      assert.notEqual(
        body.readState.sources[served]?.state,
        "permission_limited",
        `SPED source ${served} must be served`,
      );
    }
    for (const c of body.classes) {
      assert.equal(c.avgMastery, null, "SPED class rows carry no mastery");
      assert.equal(c.completionRate, null, "SPED class rows carry no completion");
      assert.ok(c.iepLearners > 0, "SPED class list is IEP classes only");
    }
    for (const ack of body.parentAcknowledgmentsSummary.recent) {
      assert.equal(ack.parentEmail, null, "SPED consent rows carry no parent email");
    }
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

// SPEC P0-4: raw operator tokens are refused on customer overview routes —
// even for the operator's "own" pinned tenant. Operators impersonate, and the
// impersonation token carries the customer role.
test("school overview: raw PLATFORM_ADMIN token is refused (403)", { skip: SKIP }, async () => {
  const { app, db, tenantA, tenantB, authPlatform } = await bootstrap();
  try {
    for (const tenant of [tenantA, tenantB]) {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview`,
        headers: authPlatform,
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal((res.json() as any).error, "forbidden", res.body);
    }
  } finally {
    await teardown(app, db);
  }
});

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
