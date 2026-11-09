/**
 * Round 2 / R — the billing half of a learner's district release, against a
 * real Postgres:
 *
 *   - before the release the district's sponsorship keeps the household
 *     price preview closed (409 LEARNER_SPONSORED);
 *   - POST /api/billing/internal/learners/:id/district-release (identity-svc's
 *     outbox delivery) refuses non-service callers, other services, a
 *     mismatched tenant and a learner the district still holds;
 *   - for a released learner it releases the enterprise seat, cancels the
 *     enterprise plan assignment and the district-sponsored household row in
 *     one transaction — and a redelivery is a no-op;
 *   - afterwards the parent's household price preview OFFERS a plan for the
 *     learner, with no charge and no subscription created;
 *   - the district's admin no longer reaches the released learner's
 *     household billing.
 * Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.INTERNAL_SERVICE_TOKEN = "r-district-release-internal-token";
process.env.BILLING_PREVIEW_SIGNING_SECRET ??= "r-district-release-signing-secret";

const url = process.env.DATABASE_URL;
const SKIP = !url;

/** Set R_FIXTURE_DIR to capture server-produced payloads for the doc. */
async function capture(name: string, res: { statusCode: number; body: string }) {
  const dir = process.env.R_FIXTURE_DIR;
  if (!dir) return;
  const { mkdirSync, writeFileSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/billing.${name}.json`, JSON.stringify({ status: res.statusCode, body: JSON.parse(res.body) }, null, 2));
}

let db: any;
let app: any;
let t: any;
let signJWT: any;
let internalServiceHeaders: any;
let fx: {
  tenantId: string;
  otherTenantId: string;
  parentId: string;
  adminId: string;
  learnerId: string;
  seatId: string;
  assignmentId: string;
  sponsoredSubId: string;
  householdId: string;
};

before(async () => {
  if (SKIP) return;
  t = await import("@aivo/db");
  ({ signJWT, internalServiceHeaders } = await import("@aivo/security"));
  db = t.createDb(url!);
  const stamp = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db.insert(t.tenants).values({ name: `R billing ${stamp}`, type: "B2B_DISTRICT" }).returning();
  const [other] = await db.insert(t.tenants).values({ name: `R billing other ${stamp}`, type: "B2B_DISTRICT" }).returning();
  const [parent] = await db
    .insert(t.users)
    .values({ tenantId: tenant.id, email: `r-bp-${stamp}@aivo.test`, name: "Pat Parent", role: "PARENT" })
    .returning();
  const [admin] = await db
    .insert(t.users)
    .values({ tenantId: tenant.id, email: `r-bda-${stamp}@aivo.test`, name: "Dana District", role: "DISTRICT_ADMIN" })
    .returning();
  const [lu] = await db
    .insert(t.users)
    .values({ tenantId: tenant.id, name: "Maya", role: "LEARNER" })
    .returning();
  const [learner] = await db
    .insert(t.learners)
    .values({ tenantId: tenant.id, userId: lu.id, parentId: parent.id, name: "Maya Rivera" })
    .returning();
  const [contract] = await db
    .insert(t.enterpriseContracts)
    .values({ tenantId: tenant.id, organizationName: "R District", seatLimit: 100, status: "active" })
    .returning();
  const [seat] = await db
    .insert(t.enterpriseSeatAssignments)
    .values({ contractId: contract.id, learnerId: learner.id, tenantId: tenant.id, status: "active" })
    .returning();
  const [assignment] = await db
    .insert(t.learnerPlanAssignments)
    .values({
      learnerId: learner.id,
      tenantId: tenant.id,
      planId: "enterprise",
      planVersion: "2026-08-15.1",
      status: "active",
      sponsorshipType: "enterprise",
      enterpriseContractId: contract.id,
    })
    .returning();
  const [household] = await db
    .insert(t.householdBillingAccounts)
    .values({ accountOwnerId: parent.id, tenantId: tenant.id, status: "active" })
    .returning();
  const [sponsored] = await db
    .insert(t.learnerSubscriptions)
    .values({
      householdBillingAccountId: household.id,
      learnerId: learner.id,
      planId: "pro",
      planVersion: "2026-08-15.1",
      provider: "stripe",
      providerSubscriptionId: null,
      billingInterval: "monthly",
      listAmountCents: 3999,
      netAmountCents: 0,
      status: "active",
      fundingSource: "district",
    })
    .returning();
  fx = {
    tenantId: tenant.id,
    otherTenantId: other.id,
    parentId: parent.id,
    adminId: admin.id,
    learnerId: learner.id,
    seatId: seat.id,
    assignmentId: assignment.id,
    sponsoredSubId: sponsored.id,
    householdId: household.id,
  };

  const Fastify = (await import("fastify")).default;
  const { registerHouseholdBillingRoutes } = await import("../src/routes/household-billing.js");
  const { registerDistrictReleaseRoutes } = await import("../src/routes/district-release.js");
  app = Fastify({ logger: false });
  registerHouseholdBillingRoutes(app, db);
  registerDistrictReleaseRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app.close();
  await (db as any).$client?.end?.();
});

const releasePath = () => `/api/billing/internal/learners/${fx.learnerId}/district-release`;

function serviceHeaders(over: Record<string, string> = {}) {
  return {
    ...internalServiceHeaders({
      serviceName: "identity-svc",
      audience: "billing-svc",
      tenantId: fx.tenantId,
      idempotencyKey: "op-1:identity.learner.released.billing:billing",
    }),
    ...over,
  };
}

async function bearer(sub: string, role: string) {
  return { authorization: `Bearer ${await signJWT({ sub, role, tenantId: fx.tenantId, token_use: "access" })}` };
}

async function preview(sub: string, role: string) {
  return app.inject({
    method: "POST",
    url: `/api/billing/learners/${fx.learnerId}/price-preview`,
    headers: { ...(await bearer(sub, role)), "content-type": "application/json" },
    payload: { planId: "pro", billingInterval: "monthly" },
  });
}

test("before the release the district's sponsorship closes the household preview", { skip: SKIP }, async () => {
  const res = await preview(fx.parentId, "PARENT");
  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().code, "LEARNER_SPONSORED");
  await capture("price-preview.409-before-release", res);
});

test("the internal route refuses humans, other services, other tenants and an unreleased learner", { skip: SKIP }, async () => {
  const none = await app.inject({ method: "POST", url: releasePath(), payload: {} });
  assert.equal(none.statusCode, 401);
  assert.equal(none.json().code, "SERVICE_TOKEN_REQUIRED");

  const bad = await app.inject({
    method: "POST",
    url: releasePath(),
    headers: serviceHeaders({ "x-service-token": "wrong" }),
    payload: {},
  });
  assert.equal(bad.statusCode, 401);
  assert.equal(bad.json().code, "SERVICE_TOKEN_INVALID");

  const otherSvc = await app.inject({
    method: "POST",
    url: releasePath(),
    headers: serviceHeaders({ "x-internal-service": "family-svc" }),
    payload: {},
  });
  assert.equal(otherSvc.statusCode, 403);
  assert.equal(otherSvc.json().code, "SERVICE_NOT_ALLOWED");

  const otherTenant = await app.inject({
    method: "POST",
    url: releasePath(),
    headers: serviceHeaders({ "x-tenant-id": fx.otherTenantId }),
    payload: {},
  });
  assert.equal(otherTenant.statusCode, 403);
  assert.equal(otherTenant.json().code, "TENANT_MISMATCH");

  const notReleased = await app.inject({ method: "POST", url: releasePath(), headers: serviceHeaders(), payload: {} });
  assert.equal(notReleased.statusCode, 409);
  assert.equal(notReleased.json().code, "LEARNER_NOT_RELEASED");
  await capture("district-release.409-not-released", notReleased);
  const [seat] = await db.select().from(t.enterpriseSeatAssignments).where((await import("drizzle-orm")).eq(t.enterpriseSeatAssignments.id, fx.seatId));
  assert.equal(seat.status, "active");
});

test("a released learner's district coverage ends once; then the preview offers a plan with no charge", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  // identity-svc's release committed (learners.district_released_at set).
  await db.update(t.learners).set({ districtReleasedAt: new Date() }).where(eq(t.learners.id, fx.learnerId));

  const res = await app.inject({
    method: "POST",
    url: releasePath(),
    headers: serviceHeaders(),
    payload: { learnerId: fx.learnerId, tenantId: fx.tenantId, operationId: crypto.randomUUID(), reason: "graduated" },
  });
  assert.equal(res.statusCode, 200, res.body);
  await capture("district-release.200", res);
  assert.deepEqual(res.json(), {
    learnerId: fx.learnerId,
    coverage: "ended",
    seatsReleased: 1,
    sponsoredAssignmentsEnded: 1,
    sponsoredSubscriptionsEnded: 1,
    manualReview: [],
  });
  const [seat] = await db.select().from(t.enterpriseSeatAssignments).where(eq(t.enterpriseSeatAssignments.id, fx.seatId));
  assert.equal(seat.status, "released");
  assert.ok(seat.revokedAt);
  const [assignment] = await db.select().from(t.learnerPlanAssignments).where(eq(t.learnerPlanAssignments.id, fx.assignmentId));
  assert.equal(assignment.status, "canceled");
  const [sub] = await db.select().from(t.learnerSubscriptions).where(eq(t.learnerSubscriptions.id, fx.sponsoredSubId));
  assert.equal(sub.status, "canceled");
  assert.equal(sub.fundingSource, "district", "history keeps who funded it");

  // Redelivery (at-least-once outbox) is a no-op.
  const again = await app.inject({ method: "POST", url: releasePath(), headers: serviceHeaders(), payload: {} });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().seatsReleased, 0);
  assert.equal(again.json().sponsoredAssignmentsEnded, 0);
  assert.equal(again.json().sponsoredSubscriptionsEnded, 0);

  // The parent is now offered a plan for the learner — even after the
  // platform suspends the district (the household path carries no tenant
  // status gate; identity-svc keeps a fully released family signed in).
  await db.update(t.tenants).set({ status: "suspended", suspendedAt: new Date() }).where(eq(t.tenants.id, fx.tenantId));
  const offer = await preview(fx.parentId, "PARENT");
  assert.equal(offer.statusCode, 200, offer.body);
  await capture("price-preview.200-after-release", offer);
  const p = offer.json();
  assert.equal(p.learnerId, fx.learnerId);
  assert.equal(p.planId, "pro");
  assert.ok(p.netAmountCents > 0);
  assert.ok(p.previewId);
  // No charge: nothing live was created for the learner.
  const subs = await db.select().from(t.learnerSubscriptions).where(eq(t.learnerSubscriptions.learnerId, fx.learnerId));
  assert.equal(subs.filter((s: any) => ["active", "trialing", "past_due", "pending_provider"].includes(s.status)).length, 0);

  // The district's admin no longer reaches the family's billing for them.
  const da = await preview(fx.adminId, "DISTRICT_ADMIN");
  assert.equal(da.statusCode, 403);
  assert.equal(da.json().code, "LEARNER_OUTSIDE_HOUSEHOLD");
  const transition = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${fx.learnerId}/provider-transition`,
    headers: { ...(await bearer(fx.adminId, "DISTRICT_ADMIN")), "content-type": "application/json" },
    payload: { to: "sponsor:district" },
  });
  assert.equal(transition.statusCode, 403);
  assert.equal(transition.json().code, "learner_released");
});

test("a released learner in a one-learner district no longer inherits the district's tenant subscription", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const { loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js");
  const stamp = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db.insert(t.tenants).values({ name: `R solo ${stamp}`, type: "B2B_DISTRICT" }).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "P", role: "PARENT" }).returning();
  const [lu] = await db.insert(t.users).values({ tenantId: tenant.id, name: "Solo", role: "LEARNER" }).returning();
  const [learner] = await db
    .insert(t.learners)
    .values({ tenantId: tenant.id, userId: lu.id, parentId: parent.id, name: "Solo Learner" })
    .returning();
  await db.insert(t.subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "enterprise",
    status: "ACTIVE",
    currentPeriodEnd: new Date(Date.now() + 30 * 86400_000),
  } as any);
  const before = await loadLearnerEffectivePlan(db, learner.id, tenant.id);
  assert.equal(before.planId, "enterprise");
  await db.update(t.learners).set({ districtReleasedAt: new Date() }).where(eq(t.learners.id, learner.id));
  const after = await loadLearnerEffectivePlan(db, learner.id, tenant.id);
  assert.equal(after.planId, "free");
});

test("a sponsored row that still carries a provider subscription is left for manual review", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const { endDistrictCoverage } = await import("../src/lib/district-release.js");
  const [lu] = await db.insert(t.users).values({ tenantId: fx.tenantId, name: "Zoe", role: "LEARNER" }).returning();
  const [learner] = await db
    .insert(t.learners)
    .values({ tenantId: fx.tenantId, userId: lu.id, parentId: fx.parentId, name: "Zoe Rivera", districtReleasedAt: new Date() })
    .returning();
  const [legacy] = await db
    .insert(t.learnerSubscriptions)
    .values({
      householdBillingAccountId: fx.householdId,
      learnerId: learner.id,
      planId: "pro",
      planVersion: "2026-08-15.1",
      provider: "stripe",
      providerSubscriptionId: `sub_legacy_${crypto.randomBytes(3).toString("hex")}`,
      billingInterval: "monthly",
      listAmountCents: 3999,
      netAmountCents: 0,
      status: "active",
      fundingSource: "school",
    })
    .returning();
  const r = await endDistrictCoverage(db, { learnerId: learner.id });
  assert.deepEqual(r.manualReview, [legacy.id]);
  assert.equal(r.sponsoredSubscriptionsEnded, 0);
  const [row] = await db.select().from(t.learnerSubscriptions).where(eq(t.learnerSubscriptions.id, legacy.id));
  assert.equal(row.status, "active");
});
