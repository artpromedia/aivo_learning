import { test, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;
after(async () => { if (cached) { await cached.app.close(); await (cached.db as any).$client?.end?.(); } });

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerUserRoutes(app);
  await app.ready();
  return { app, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

const PW = "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function seed(db: any) {
  const { tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Curriculum Tenant ${stamp}`, type: "B2C_FAMILY", licensingTier: "B2B_SEAT_LICENSED" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ email: `cur-parent-${stamp}@example.test`, name: "Cur Parent", role: "PARENT", tenantId: tenant.id, passwordHash: PW } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({ email: `cur-admin-${stamp}@example.test`, name: "Platform Admin", role: "PLATFORM_ADMIN", tenantId: tenant.id, passwordHash: PW } as any)
    .returning();
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id, email: parent.email, name: parent.name } as any);
  const adminToken = await signJWT({ sub: admin.id, role: "PLATFORM_ADMIN", tenantId: tenant.id, email: admin.email, name: admin.name } as any);
  return { tenant, parent, admin, parentToken, adminToken };
}

// Mint a JWT for an admin of an arbitrary role within a given tenant (F-41 —
// the override is authorized for every role that may provision a learner).
async function tokenForRole(db: any, tenantId: string, role: string) {
  const { users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [u] = await db
    .insert(users)
    .values({ email: `cur-${role.toLowerCase()}-${stamp}@example.test`, name: role, role, tenantId, passwordHash: PW } as any)
    .returning();
  return signJWT({ sub: u.id, role, tenantId, email: u.email, name: u.name } as any);
}

async function createLearner(app: any, parentToken: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${parentToken}` },
    payload: { name: "Curriculum Learner", gradeLevel: "3", pin: "1234" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json().learner;
}

test("admin can override learner curriculum; change is persisted, sourced, and audited", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { learners, auditEvents } = await import("@aivo/db");
  const { eq, and, desc } = await import("drizzle-orm");
  const { parentToken, adminToken } = await seed(db);
  const learner = await createLearner(app, parentToken);

  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/curriculum`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { reason: "Family transferred to a new district", country: "US" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.success, true);
  assert.equal(body.curriculum.curriculumSource, "manual_override");
  assert.ok(body.curriculum.curriculumFramework, "a framework was resolved");

  // Persisted on the learner row.
  const [row] = await db.select().from(learners).where(eq(learners.id, learner.id));
  assert.equal(row.curriculumSource, "manual_override");
  assert.ok(row.curriculumFramework);

  // Audited with before/after + reason on the learner's tenant chain.
  const [evt] = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.resourceId, learner.id), eq(auditEvents.eventType, "LEARNER_CURRICULUM_OVERRIDDEN")))
    .orderBy(desc(auditEvents.createdAt))
    .limit(1);
  assert.ok(evt, "an override audit event was written");
  assert.equal(evt.details.reason, "Family transferred to a new district");
  assert.ok(evt.details.before, "before snapshot recorded");
  assert.ok(evt.details.after, "after snapshot recorded");
});

test("a parent cannot override curriculum (403)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { parentToken } = await seed(db);
  const learner = await createLearner(app, parentToken);

  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/curriculum`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { reason: "I want a different curriculum", country: "US" },
  });
  assert.equal(res.statusCode, 403, res.body);
});

test("override requires a reason (400)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { parentToken, adminToken } = await seed(db);
  const learner = await createLearner(app, parentToken);

  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/curriculum`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { country: "US" },
  });
  assert.equal(res.statusCode, 400, res.body);
});

test("curriculum override rejects a region with control characters", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { parentToken, adminToken } = await seed(db);
  const learner = await createLearner(app, parentToken);
  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/curriculum`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { reason: "Corrected jurisdiction", country: "US", region: "North\nDakota" },
  });
  assert.equal(res.statusCode, 400, res.body);
  assert.equal(res.json().error, "invalid_region");
});

// F-41 — every admin role that may PROVISION a learner may also correct its
// curriculum. Previously only DISTRICT_ADMIN / PLATFORM_ADMIN were allowed.
for (const role of ["DISTRICT_ADMIN", "SCHOOL_ADMIN", "SPED_LEAD", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]) {
  test(`${role} (own tenant) can override learner curriculum`, async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { app, db } = await setup();
    const { learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { tenant, parentToken } = await seed(db);
    const learner = await createLearner(app, parentToken);
    const token = await tokenForRole(db, tenant.id, role);

    const res = await app.inject({
      method: "PATCH",
      url: `/api/users/learners/${learner.id}/curriculum`,
      headers: { authorization: `Bearer ${token}` },
      payload: { reason: "Corrected mis-resolved jurisdiction", country: "US" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.success, true);
    assert.equal(body.curriculum.curriculumSource, "manual_override");

    const [row] = await db.select().from(learners).where(eq(learners.id, learner.id));
    assert.equal(row.curriculumSource, "manual_override");
    assert.ok(row.curriculumFramework, "framework persisted");
  });
}

// F-41 — a non-provisioning role (e.g. plain TEACHER-less LEARNER) stays denied.
test("a LEARNER cannot override curriculum (403)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { tenant, parentToken } = await seed(db);
  const learner = await createLearner(app, parentToken);
  const token = await tokenForRole(db, tenant.id, "LEARNER");

  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/curriculum`,
    headers: { authorization: `Bearer ${token}` },
    payload: { reason: "not allowed", country: "US" },
  });
  assert.equal(res.statusCode, 403, res.body);
});

// F-41 — an admin of ANOTHER tenant is still confined to its own tenant.
test("a DISTRICT_ADMIN of a different tenant cannot override (403)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { tenants } = await import("@aivo/db");
  const { parentToken } = await seed(db);
  const learner = await createLearner(app, parentToken);

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [otherTenant] = await db
    .insert(tenants)
    .values({ name: `Other Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const token = await tokenForRole(db, otherTenant.id, "DISTRICT_ADMIN");

  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/curriculum`,
    headers: { authorization: `Bearer ${token}` },
    payload: { reason: "cross-tenant", country: "US" },
  });
  assert.equal(res.statusCode, 403, res.body);
});

// F-43 — a learner whose jurisdiction can't be resolved is created but routed
// to the district manual-review queue: framework NULL, source pending_review.
test("unresolvable jurisdiction: learner created but flagged for manual review", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { parentToken } = await seed(db);

  // No zip + unseeded country => not resolvable authoritatively.
  const res = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${parentToken}` },
    payload: { name: "Pending Learner", gradeLevel: "3", pin: "1234", country: "ZZ" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.curriculumReviewPending, true, "response flags pending review");
  const learner = body.learner;

  const [row] = await db.select().from(learners).where(eq(learners.id, learner.id));
  assert.equal(row.curriculumFramework, null, "framework left NULL for the review queue");
  assert.equal(row.curriculumSource, "pending_review");
  assert.ok(row.jurisdiction, "jurisdiction label recorded for reviewers");
});
