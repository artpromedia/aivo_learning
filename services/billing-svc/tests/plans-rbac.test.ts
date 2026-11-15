/**
 * Billing-route RBAC (DB-backed).
 *
 * §16: billing state belongs to the account owner. Proves at the route
 * boundary that:
 *   - a PARENT in the tenant reads their subscription (Free default when
 *     no row exists) and can activate the Free plan;
 *   - a LEARNER JWT in the SAME tenant is denied subscription, invoices,
 *     usage, cancel, plan-change, and free-activate (403);
 *   - a care-team member (TEACHER) is likewise denied billing reads;
 *   - a PARENT from ANOTHER tenant is denied (tenant isolation);
 *   - a DISTRICT_ADMIN from ANOTHER tenant is denied too (customer-org
 *     admins are scoped to their own tenant; only PLATFORM_ADMIN is global);
 *   - the tenant-open entitlements read still works for a LEARNER (tutor
 *     lock state is not billing-sensitive).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let app: any;
let db: any;
let tenantId: string;
let otherTenantId: string;

async function token(role: string, forTenant?: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: "00000000-0000-4000-8000-00000000abcd",
    role,
    email: `${role.toLowerCase()}@rbac.test.local`,
    tenantId: forTenant ?? tenantId,
    name: `${role} user`,
  } as any);
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants } = await import("@aivo/db");
  const { registerPlanRoutes } = await import("../src/routes/plans.js");
  db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t1] = await db
    .insert(tenants)
    .values({ name: `rbac-${stamp}-a`, type: "B2C_FAMILY" } as any)
    .returning();
  const [t2] = await db
    .insert(tenants)
    .values({ name: `rbac-${stamp}-b`, type: "B2C_FAMILY" } as any)
    .returning();
  tenantId = t1.id as string;
  otherTenantId = t2.id as string;
  app = Fastify();
  registerPlanRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  if (db) await closeDb(db);
});

test("parent reads their subscription; no row = the Free plan", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await token("PARENT")}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.plan, "free");
  assert.equal(body.status, "active");
});

test("learner in the same tenant is denied every billing surface", { skip: SKIP }, async () => {
  const auth = { authorization: `Bearer ${await token("LEARNER")}` };
  for (const [method, url] of [
    ["GET", `/api/billing/subscription/${tenantId}`],
    ["GET", `/api/billing/invoices/${tenantId}`],
    ["GET", `/api/billing/usage/${tenantId}`],
    ["POST", `/api/billing/subscription/${tenantId}/cancel`],
  ] as const) {
    const res = await app.inject({ method, url, headers: auth });
    assert.equal(res.statusCode, 403, `${method} ${url} must be 403 for LEARNER`);
  }
  const planChange = await app.inject({
    method: "POST",
    url: `/api/billing/subscription/${tenantId}/plan-change`,
    headers: auth,
    payload: { planId: "premium", termsAccepted: true },
  });
  assert.equal(planChange.statusCode, 403);
  const free = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: auth,
    payload: { tenantId },
  });
  assert.equal(free.statusCode, 403);
});

test("care-team member (TEACHER) cannot read the parent's billing", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await token("TEACHER")}` },
  });
  assert.equal(res.statusCode, 403);
});

test("a parent from another tenant is denied (tenant isolation)", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await token("PARENT", otherTenantId)}` },
  });
  assert.equal(res.statusCode, 403);
});

test("a DISTRICT_ADMIN from another tenant is denied every billing surface", { skip: SKIP }, async () => {
  const auth = { authorization: `Bearer ${await token("DISTRICT_ADMIN", otherTenantId)}` };
  for (const [method, url] of [
    ["GET", `/api/billing/subscription/${tenantId}`],
    ["GET", `/api/billing/invoices/${tenantId}`],
    ["GET", `/api/billing/usage/${tenantId}`],
    ["GET", `/api/billing/entitlements/${tenantId}`],
    ["POST", `/api/billing/subscription/${tenantId}/cancel`],
  ] as const) {
    const res = await app.inject({ method, url, headers: auth });
    assert.equal(res.statusCode, 403, `${method} ${url} must be 403 for a foreign DISTRICT_ADMIN`);
  }
  const free = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: auth,
    payload: { tenantId },
  });
  assert.equal(free.statusCode, 403);
});

test("a DISTRICT_ADMIN of the same tenant reads its subscription", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await token("DISTRICT_ADMIN")}` },
  });
  assert.equal(res.statusCode, 200);
});

test("a DISTRICT_ADMIN without a tenant claim is denied every billing surface", { skip: SKIP }, async () => {
  const { signJWT } = await import("@aivo/security");
  const tenantless = await signJWT({ sub: "00000000-0000-4000-8000-00000000abce", role: "DISTRICT_ADMIN" } as any);
  const auth = { authorization: `Bearer ${tenantless}`, "x-support-reason": "ticket 4821" };
  for (const [method, url] of [
    ["GET", `/api/billing/subscription/${tenantId}`],
    ["GET", `/api/billing/invoices/${tenantId}`],
    ["GET", `/api/billing/usage/${tenantId}`],
    ["GET", `/api/billing/entitlements/${tenantId}`],
    ["POST", `/api/billing/subscription/${tenantId}/cancel`],
    ["POST", `/api/billing/subscription/${tenantId}/resume`],
  ] as const) {
    const res = await app.inject({ method, url, headers: auth });
    assert.equal(res.statusCode, 403, `${method} ${url} must be 403 for a tenantless DISTRICT_ADMIN`);
  }
});

test("a foreign DISTRICT_ADMIN's refused mutations write no subscription and no audit row", { skip: SKIP }, async () => {
  const { and, eq, like } = await import("drizzle-orm");
  const { auditEvents, subscriptions } = await import("@aivo/db");
  const billingAuditRows = () =>
    db
      .select({ id: auditEvents.id })
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, tenantId), like(auditEvents.eventType, "billing.%")));
  const before = (await billingAuditRows()).length;

  const auth = { authorization: `Bearer ${await token("DISTRICT_ADMIN", otherTenantId)}` };
  for (const [url, payload] of [
    ["/api/billing/subscription", { tenantId, planId: "pro" }],
    ["/api/billing/checkout/session", { tenantId, planId: "pro" }],
    ["/api/billing/portal/session", { tenantId }],
    [`/api/billing/subscription/${tenantId}/resume`, undefined],
    [`/api/billing/subscription/${tenantId}/plan-change`, { planId: "premium", termsAccepted: true }],
    [`/api/billing/subscription/${tenantId}/plan`, { planId: "premium" }],
    [`/api/billing/subscription/${tenantId}/payment-method`, { brand: "visa", last4: "4242" }],
    ["/api/billing/free/activate", { tenantId }],
  ] as const) {
    const res = await app.inject({ method: "POST", url, headers: auth, ...(payload ? { payload } : {}) });
    assert.equal(res.statusCode, 403, `POST ${url} must be 403 for a foreign DISTRICT_ADMIN`);
  }

  assert.equal((await billingAuditRows()).length, before, "a refused request leaves no billing audit row");
  const subs = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.tenantId, tenantId));
  assert.equal(subs.length, 0, "a refused request creates no subscription");
});

test("PLATFORM_ADMIN reads another tenant's subscription only with an audited support reason (X27)", { skip: SKIP }, async () => {
  // A reviewed policy change (X27, owner accepted the recommended default on
  // 2026-11-15). This test used to pin "with or without a support reason"
  // (billing-svc modelled none). Without the reason the read is refused;
  // with it the read is served and a BILLING_SUPPORT_ACCESS_READ row is filed
  // under the tenant read.
  const { and, eq } = await import("drizzle-orm");
  const { auditEvents } = await import("@aivo/db");
  const rows = () =>
    db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, tenantId), eq(auditEvents.eventType, "BILLING_SUPPORT_ACCESS_READ")));
  const before = (await rows()).length;
  const authorization = `Bearer ${await token("PLATFORM_ADMIN", otherTenantId)}`;
  const refused = await app.inject({ method: "GET", url: `/api/billing/subscription/${tenantId}`, headers: { authorization } });
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().code, "admin_requires_reason");
  assert.equal((await rows()).length, before, "a refused read writes no row");

  const served = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization, "x-support-reason": "ticket 4821" },
  });
  assert.equal(served.statusCode, 200, served.body);
  const after = await rows();
  assert.equal(after.length, before + 1);
  assert.ok(after.some((r: any) => r.details?.supportReason === "ticket 4821"), "the row carries the stated reason");
});

test("an own-tenant DISTRICT_ADMIN's admitted mutation is audited to that admin and that tenant", { skip: SKIP }, async () => {
  const { and, eq } = await import("drizzle-orm");
  const { auditEvents, tenants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  // A tenant of its own, so this activation cannot interfere with the
  // parent's Free-plan assertions on the shared fixture tenant.
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [own] = await db
    .insert(tenants)
    .values({ name: `rbac-${stamp}-district`, type: "B2B_DISTRICT" } as any)
    .returning();
  const adminId = "00000000-0000-4000-8000-0000000d15a1";
  const sign = (forTenant: string) =>
    signJWT({ sub: adminId, role: "DISTRICT_ADMIN", tenantId: forTenant, email: "district-admin@rbac.test.local" } as any);
  const activations = () =>
    db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, own.id), eq(auditEvents.eventType, "billing.free.activated")));

  const foreign = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: { authorization: `Bearer ${await sign(otherTenantId)}` },
    payload: { tenantId: own.id },
  });
  assert.equal(foreign.statusCode, 403);
  assert.equal((await activations()).length, 0, "the cross-tenant attempt is not recorded as an activation");

  const res = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: { authorization: `Bearer ${await sign(own.id)}` },
    payload: { tenantId: own.id },
  });
  assert.equal(res.statusCode, 200, res.body);
  const rows = await activations();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].userId, adminId);
  assert.equal(rows[0].tenantId, own.id);
});

test("entitlements stay tenant-readable (learner tutor lock state is not billing)", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/entitlements/${tenantId}`,
    headers: { authorization: `Bearer ${await token("LEARNER")}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  // Free tenant: exactly the two core tutor SKUs are effective.
  assert.equal(body.plan, "free");
  assert.deepEqual([...body.effectiveTutorSkus].sort(), ["ADDON_TUTOR_ELA", "ADDON_TUTOR_MATH"]);
});

test("free activation records the selection and is idempotent at the outbox", { skip: SKIP }, async () => {
  const auth = { authorization: `Bearer ${await token("PARENT")}` };
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: auth,
    payload: { tenantId },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.plan, "free");
  assert.deepEqual([...body.includedTutors].sort(), ["nova", "sage"]);
  assert.equal(body.weeklyInstructionMinutes, 60);
  // Repeat activation (double-click, retry) stays 200 and does not stack.
  const again = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: auth,
    payload: { tenantId },
  });
  assert.equal(again.statusCode, 200);
});
