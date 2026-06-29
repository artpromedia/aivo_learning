import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;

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

async function createLearner(app: any, parentToken: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { name: "Curriculum Learner", pin: "1234" },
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
