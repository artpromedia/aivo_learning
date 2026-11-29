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

test("siblings independently receive their district or sponsor plan", { skip: SKIP }, async () => {
  const { learners, seatPools, tenants, users } = await import("@aivo/db");
  const { loadLearnerPlan } = await import("@aivo/entitlement-runtime");
  const { assignLearnerEnterpriseSeat } = await import("../src/lib/enterprise-seats.js");
  const { issueSponsorVouchers, redeemSponsorVoucher } = await import("../src/lib/sponsor-vouchers.js");
  const districtName = `Synthetic District ${tenantId}`;
  const sponsorName = `Synthetic Sponsor ${tenantId}`;
  const [district, sponsor] = await db.insert(tenants).values([
    { type: "B2B_DISTRICT", name: districtName },
    { type: "B2B_DISTRICT", name: sponsorName },
  ]).returning();
  await db.insert(seatPools).values([
    { tenantId: district.id, planId: "enterprise", total: 3 },
    { tenantId: sponsor.id, planId: "pro", total: 1 },
  ]);

  const siblings = [];
  for (const position of [2, 3, 4]) {
    const name = `Synthetic Learner ${position}`;
    const [user] = await db.insert(users).values({
      tenantId, name, role: "LEARNER", email: `learner-${position}-${tenantId}@example.test`,
    }).returning();
    const [learner] = await db.insert(learners).values({ tenantId, parentId, name, userId: user.id }).returning();
    siblings.push(learner);
  }
  const districtLearnerIds = [learnerRowId, siblings[0].id, siblings[1].id];
  const sponsoredLearnerId = siblings[2].id;
  for (const learnerId of districtLearnerIds) {
    const seat = await assignLearnerEnterpriseSeat(db, { sponsorTenantId: district.id, learnerId, assignedBy: districtAdminId });
    assert.equal(seat.ok, true);
  }
  const issued = await issueSponsorVouchers(db, { sponsorTenantId: sponsor.id, issuedBy: districtAdminId, count: 1, tier: "pro" });
  assert.ok(issued.ok);
  const redeemed = await redeemSponsorVoucher(db, {
    code: issued.vouchers[0].code,
    parentUserId: parentId,
    parentEmail: "synthetic-parent@example.test",
    familyTenantId: tenantId,
    learnerId: sponsoredLearnerId,
  });
  assert.ok(redeemed.ok);
  assert.equal(redeemed.status, "redeemed");

  const authorization = `Bearer ${await token(parentId, "PARENT")}`;
  for (const [learnerId, planId, organization] of [
    ...districtLearnerIds.map((id) => [id, "enterprise", districtName]),
    [sponsoredLearnerId, "pro", sponsorName],
  ]) {
    const response = await app.inject({
      method: "GET", url: `/api/billing/learners/${learnerId}/plan`, headers: { authorization },
    });
    assert.equal(response.statusCode, 200);
    const plan = response.json();
    assert.equal(plan.learnerId, learnerId);
    assert.equal(plan.planId, planId);
    assert.equal(plan.sponsorshipType, "enterprise");
    assert.equal(plan.sponsor.name, organization);
    assert.equal((await loadLearnerPlan(db, learnerId, tenantId)).planId, planId);
  }
});
