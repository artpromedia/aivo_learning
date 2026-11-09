/**
 * Audit A02 — tenant membership must NOT become billing authority.
 *
 * The old `scopeLearner` granted a "tenant" management role to ANY caller in
 * the learner's tenant and mapped DISTRICT_ADMIN to global admin. These tests
 * drive the real per-learner billing routes and assert:
 *
 *   - a same-tenant, unrelated user (not owner/self/admin) is denied read AND
 *     management on another child's plan;
 *   - the account-owner parent reads their child's plan;
 *   - the learner reads their own plan but cannot change subjects;
 *   - a district admin in the tenant may read, but cannot manage a family's
 *     private consumer plan.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let app: any;
let db: any;
let tenantId: string;
let parentId: string;
let learnerRowId: string;
let learnerUserId: string;
let strangerId: string;
let districtAdminId: string;

async function token(sub: string, role: string, forTenant?: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub,
    role,
    email: `${role.toLowerCase()}-${sub.slice(0, 8)}@scope.test.local`,
    tenantId: forTenant ?? tenantId,
    name: `${role} user`,
  } as any);
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners } = await import("@aivo/db");
  const { registerLearnerBillingRoutes } = await import("../src/routes/learner-billing.js");
  db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `lb-scope-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  tenantId = t.id as string;
  const mk = async (role: string, label: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: label, role, email: `${label}-${stamp}@scope.test.local`, emailVerified: true } as any)
      .returning();
    return u.id as string;
  };
  parentId = await mk("PARENT", "lb-parent");
  learnerUserId = await mk("LEARNER", "lb-kid");
  strangerId = await mk("LEARNER", "lb-stranger"); // same tenant, unrelated
  districtAdminId = await mk("DISTRICT_ADMIN", "lb-district");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUserId, parentId, name: "Scope Kid" } as any)
    .returning();
  learnerRowId = learner.id as string;
  app = Fastify();
  registerLearnerBillingRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  if (db) await closeDb(db);
});

async function getPlan(sub: string, role: string) {
  return app.inject({
    method: "GET",
    url: `/api/billing/learners/${learnerRowId}/plan`,
    headers: { authorization: `Bearer ${await token(sub, role)}` },
  });
}
async function putSubjects(sub: string, role: string) {
  return app.inject({
    method: "PUT",
    url: `/api/billing/learners/${learnerRowId}/subjects`,
    headers: { authorization: `Bearer ${await token(sub, role)}` },
    payload: { subjects: ["science"] },
  });
}

test("same-tenant unrelated user is denied plan read and management", { skip: SKIP }, async () => {
  assert.equal((await getPlan(strangerId, "LEARNER")).statusCode, 403, "no tenant-membership read");
  assert.equal((await putSubjects(strangerId, "LEARNER")).statusCode, 403, "no tenant-membership management");
});

test("account-owner parent reads the plan", { skip: SKIP }, async () => {
  assert.equal((await getPlan(parentId, "PARENT")).statusCode, 200);
});

test("learner reads own plan but cannot change subjects", { skip: SKIP }, async () => {
  assert.equal((await getPlan(learnerUserId, "LEARNER")).statusCode, 200);
  assert.equal((await putSubjects(learnerUserId, "LEARNER")).statusCode, 403, "learner cannot self-manage");
});

test("district admin reads but cannot manage a family's consumer plan", { skip: SKIP }, async () => {
  assert.equal((await getPlan(districtAdminId, "DISTRICT_ADMIN")).statusCode, 200, "district admin may read in-tenant");
  // Free/consumer plan (no enterprise sponsorship) → district admin management denied.
  assert.equal(
    (await putSubjects(districtAdminId, "DISTRICT_ADMIN")).statusCode,
    403,
    "district admin must not manage a private consumer plan",
  );
});
