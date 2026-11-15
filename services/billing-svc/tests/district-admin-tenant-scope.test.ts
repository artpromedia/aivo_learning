/**
 * billing-svc — customer-org admins stay inside their own tenant on the
 * plans routes (ported from PR #431, source b655bd9b1).
 *
 * `PRIVILEGED_ROLES` used to admit a DISTRICT_ADMIN on ANY tenant's billing
 * (subscription, card, invoices, cancellation, plan changes, entitlements).
 * The shared `adminScopeAllows` (lib/tenant-scope.ts) now decides: only
 * PLATFORM_ADMIN acts across tenants; a DISTRICT_ADMIN is admitted only when
 * its token tenant and the addressed tenant are both set and equal.
 *
 * No DATABASE_URL: the db is a recording fake. Every denial below is also
 * asserted to happen BEFORE the handler touches the database, so the fence
 * cannot be passed and then "fail" later on a missing row. The store rails
 * (apple-iap / google-play) share the same helper and are covered in their
 * own files; the DB-backed allow paths are in plans-rbac.test.ts.
 *
 * billing-svc models no support reason and no delegated billing grant:
 * PLATFORM_ADMIN is global with or without `x-support-reason`, and a
 * caregiver / teacher / therapist in the tenant is never a billing manager.
 * Both are pinned here so a change to either is deliberate.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT, type JWTPayload } from "@aivo/security";
import { adminScopeAllows } from "../src/lib/tenant-scope.js";
import { registerPlanRoutes } from "../src/routes/plans.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const ACTOR = "22222222-2222-4222-8222-222222222222";

/** A drizzle-shaped fake that records every access and answers reads with no rows. */
function recordingDb() {
  const touches: string[] = [];
  const chain: any = {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: (res: (v: unknown[]) => unknown, rej?: (e: unknown) => unknown) =>
      Promise.resolve([]).then(res, rej),
  };
  const db: any = new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string" || prop === "then") return undefined;
        touches.push(prop);
        if (prop === "select") return () => chain;
        throw new Error(`unexpected db.${prop} in a tenant-scope test`);
      },
    },
  );
  return { db, touches };
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  registerPlanRoutes(app as any, db);
  await app.ready();
  return app;
}

async function bearer(role: string, tenantId?: string) {
  const token = await signJWT({
    sub: ACTOR,
    role,
    ...(tenantId ? { tenantId } : {}),
    availableRoles: [role],
  } as any);
  return { authorization: `Bearer ${token}` };
}

type Call = { method: "GET" | "POST"; url: string; payload?: Record<string, unknown> };

/** Every plans route that addresses a tenant, in the path or the body. */
const BILLING_MANAGER_SURFACE = (tenantId: string): Call[] => [
  { method: "GET", url: `/api/billing/subscription/${tenantId}` },
  { method: "POST", url: "/api/billing/subscription", payload: { tenantId, planId: "pro" } },
  { method: "POST", url: "/api/billing/checkout/session", payload: { tenantId, planId: "pro" } },
  { method: "POST", url: "/api/billing/portal/session", payload: { tenantId } },
  { method: "POST", url: `/api/billing/subscription/${tenantId}/cancel` },
  { method: "POST", url: `/api/billing/subscription/${tenantId}/resume` },
  {
    method: "POST",
    url: `/api/billing/subscription/${tenantId}/plan-change`,
    payload: { planId: "premium", termsAccepted: true },
  },
  { method: "POST", url: "/api/billing/free/activate", payload: { tenantId } },
  { method: "POST", url: `/api/billing/subscription/${tenantId}/plan`, payload: { planId: "premium" } },
  {
    method: "POST",
    url: `/api/billing/subscription/${tenantId}/payment-method`,
    payload: { brand: "visa", last4: "4242" },
  },
  { method: "GET", url: `/api/billing/usage/${tenantId}` },
  { method: "GET", url: `/api/billing/invoices/${tenantId}` },
];
const ENTITLEMENTS: (tenantId: string) => Call = (tenantId) => ({
  method: "GET",
  url: `/api/billing/entitlements/${tenantId}`,
});
const TENANT_SURFACE = (tenantId: string): Call[] => [
  ...BILLING_MANAGER_SURFACE(tenantId),
  ENTITLEMENTS(tenantId),
];

// ── adminScopeAllows (the shared decision) ──────────────────────────────────

test("adminScopeAllows: PLATFORM_ADMIN is global; DISTRICT_ADMIN only inside its own tenant", () => {
  const user = (role: string, tenantId?: string | null) => ({ sub: ACTOR, role, tenantId }) as unknown as JWTPayload;

  assert.equal(adminScopeAllows(user("PLATFORM_ADMIN", OTHER_TENANT), TENANT), true);
  assert.equal(adminScopeAllows(user("PLATFORM_ADMIN"), TENANT), true);
  assert.equal(adminScopeAllows(user("PLATFORM_ADMIN", OTHER_TENANT), null), true);

  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN", TENANT), TENANT), true);
  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN", OTHER_TENANT), TENANT), false);
  // A missing tenant on either side is never scope: null === null and
  // undefined === undefined must not admit a tenantless admin.
  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN"), TENANT), false);
  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN", null), null), false);
  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN"), undefined), false);
  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN", ""), ""), false);
  assert.equal(adminScopeAllows(user("DISTRICT_ADMIN", TENANT), null), false);

  // The helper grants the cross-tenant exception only; every other role
  // gets nothing from it, same tenant or not (callers decide same-tenant
  // membership separately).
  for (const role of ["SCHOOL_ADMIN", "PARENT", "TEACHER", "CAREGIVER", "LEARNER", "school_admin"]) {
    assert.equal(adminScopeAllows(user(role, TENANT), TENANT), false, role);
    assert.equal(adminScopeAllows(user(role, OTHER_TENANT), TENANT), false, role);
  }
});

test("adminScopeAllows: the lowercase role spellings seats.ts accepts get the same decision (X31)", () => {
  const user = (role: string, tenantId?: string | null) => ({ sub: ACTOR, role, tenantId }) as unknown as JWTPayload;

  // seats.ts isPlatform / isDistrict accept both spellings; the shared
  // helper used to accept only the enum spelling, so an own-tenant
  // `district_admin` was refused on plans / household / store routes while
  // seats.ts admitted it.
  for (const [upper, lower] of [
    ["PLATFORM_ADMIN", "platform_admin"],
    ["DISTRICT_ADMIN", "district_admin"],
  ] as const) {
    for (const [actorTenant, target] of [
      [TENANT, TENANT],
      [OTHER_TENANT, TENANT],
      [undefined, TENANT],
      [TENANT, null],
      [null, null],
    ] as const) {
      assert.equal(
        adminScopeAllows(user(lower, actorTenant), target),
        adminScopeAllows(user(upper, actorTenant), target),
        `${lower} ${String(actorTenant)} -> ${String(target)}`,
      );
    }
  }
  assert.equal(adminScopeAllows(user("district_admin", TENANT), TENANT), true);
  assert.equal(adminScopeAllows(user("district_admin", OTHER_TENANT), TENANT), false);
  assert.equal(adminScopeAllows(user("platform_admin", OTHER_TENANT), TENANT), true);

  // Only the two exact spellings are roles; anything else stays refused.
  for (const role of ["District_Admin", " DISTRICT_ADMIN", "district-admin", "Platform_Admin", "platform_admin "]) {
    assert.equal(adminScopeAllows(user(role, TENANT), TENANT), false, JSON.stringify(role));
  }
});

// ── cross-tenant deny ───────────────────────────────────────────────────────

test("a DISTRICT_ADMIN of another tenant is refused on every tenant-addressed plans route, before any db read", async () => {
  const { db, touches } = recordingDb();
  const app = await appWith(db);
  const headers = await bearer("DISTRICT_ADMIN", OTHER_TENANT);
  for (const call of TENANT_SURFACE(TENANT)) {
    const res = await app.inject({ ...call, headers });
    assert.equal(res.statusCode, 403, `${call.method} ${call.url}`);
    assert.equal(res.json().error, "Access denied", `${call.method} ${call.url}`);
  }
  assert.deepEqual(touches, [], "the fence fires before the handler reaches the database");
  await app.close();
});

test("an x-support-reason header is not authority: the foreign DISTRICT_ADMIN stays refused", async () => {
  const { db, touches } = recordingDb();
  const app = await appWith(db);
  const headers = { ...(await bearer("DISTRICT_ADMIN", OTHER_TENANT)), "x-support-reason": "ticket 4821" };
  for (const call of TENANT_SURFACE(TENANT)) {
    const res = await app.inject({ ...call, headers });
    assert.equal(res.statusCode, 403, `${call.method} ${call.url}`);
  }
  assert.deepEqual(touches, []);
  await app.close();
});

// ── no-tenant deny ──────────────────────────────────────────────────────────

test("a DISTRICT_ADMIN whose token carries no tenant is refused everywhere", async () => {
  const { db, touches } = recordingDb();
  const app = await appWith(db);
  const headers = await bearer("DISTRICT_ADMIN");
  for (const call of TENANT_SURFACE(TENANT)) {
    const res = await app.inject({ ...call, headers });
    assert.equal(res.statusCode, 403, `${call.method} ${call.url}`);
    assert.equal(res.json().error, "Access denied", `${call.method} ${call.url}`);
  }
  assert.deepEqual(touches, []);
  await app.close();
});

// ── unchanged denials (the fix must not have widened anything) ──────────────

test("other roles from another tenant are still refused (SCHOOL_ADMIN, PARENT)", async () => {
  const { db, touches } = recordingDb();
  const app = await appWith(db);
  for (const role of ["SCHOOL_ADMIN", "PARENT"]) {
    const headers = await bearer(role, OTHER_TENANT);
    for (const call of TENANT_SURFACE(TENANT)) {
      const res = await app.inject({ ...call, headers });
      assert.equal(res.statusCode, 403, `${role} ${call.method} ${call.url}`);
    }
  }
  assert.deepEqual(touches, []);
  await app.close();
});

test("delegated care-team roles in the SAME tenant are not billing managers", async () => {
  const { db, touches } = recordingDb();
  const app = await appWith(db);
  for (const role of ["CAREGIVER", "TEACHER", "THERAPIST", "LEARNER"]) {
    const headers = await bearer(role, TENANT);
    for (const call of BILLING_MANAGER_SURFACE(TENANT)) {
      const res = await app.inject({ ...call, headers });
      assert.equal(res.statusCode, 403, `${role} ${call.method} ${call.url}`);
      assert.equal(
        res.json().error,
        "Billing is only visible to the account owner",
        `${role} ${call.method} ${call.url}`,
      );
    }
  }
  assert.deepEqual(touches, [], "no billing row is read for a non-manager");
  await app.close();
});

// ── allow ───────────────────────────────────────────────────────────────────

test("own-tenant DISTRICT_ADMIN, the account-owner PARENT and a SCHOOL_ADMIN pass the fence", async () => {
  for (const role of ["DISTRICT_ADMIN", "PARENT", "SCHOOL_ADMIN"]) {
    const { db, touches } = recordingDb();
    const app = await appWith(db);
    const res = await app.inject({
      method: "GET",
      url: `/api/billing/invoices/${TENANT}`,
      headers: await bearer(role, TENANT),
    });
    assert.equal(res.statusCode, 200, `${role}: ${res.body}`);
    assert.deepEqual(res.json(), { tenantId: TENANT, invoices: [] });
    assert.deepEqual(touches, ["select"], `${role} reached the tenant's own invoice read`);
    await app.close();
  }
});

// X27, billing half — a reviewed policy change (owner accepted the
// recommended default on 2026-11-15). This test used to pin "PLATFORM_ADMIN
// stays global, with or without a support reason (billing-svc models none)".
// A PLATFORM_ADMIN read of ANOTHER tenant's billing now needs an audited
// x-support-reason; the audit row is written before any read (here the
// recording db refuses the audit transaction, so the read fails closed with
// 503 and no select runs). Its own token tenant is not a support read.
// tests/billing-support-read.test.ts covers the served path on real Postgres.
test("PLATFORM_ADMIN reading another tenant needs an audited support reason (X27)", async () => {
  for (const tokenTenant of [OTHER_TENANT, undefined]) {
    const none = recordingDb();
    const noneApp = await appWith(none.db);
    const refused = await noneApp.inject({
      method: "GET",
      url: `/api/billing/invoices/${TENANT}`,
      headers: await bearer("PLATFORM_ADMIN", tokenTenant),
    });
    assert.equal(refused.statusCode, 403, refused.body);
    assert.equal(refused.json().code, "admin_requires_reason");
    assert.deepEqual(none.touches, [], "nothing is read without a reason");
    await noneApp.close();

    const withReason = recordingDb();
    const reasonApp = await appWith(withReason.db);
    const res = await reasonApp.inject({
      method: "GET",
      url: `/api/billing/invoices/${TENANT}`,
      headers: { ...(await bearer("PLATFORM_ADMIN", tokenTenant)), "x-support-reason": "ticket 4821" },
    });
    assert.equal(res.statusCode, 503, res.body);
    assert.equal(res.json().code, "support_access_audit_failed");
    assert.equal(withReason.touches.includes("select"), false, "no read before the audit row is written");
    await reasonApp.close();
  }

  const own = recordingDb();
  const ownApp = await appWith(own.db);
  const ownRead = await ownApp.inject({
    method: "GET",
    url: `/api/billing/invoices/${TENANT}`,
    headers: await bearer("PLATFORM_ADMIN", TENANT),
  });
  assert.equal(ownRead.statusCode, 200, ownRead.body);
  assert.deepEqual(own.touches, ["select"]);
  await ownApp.close();
});

test("entitlements stay tenant-readable for a same-tenant care-team member, and only for the same tenant", async () => {
  const own = recordingDb();
  const ownApp = await appWith(own.db);
  const allowed = await ownApp.inject({ ...ENTITLEMENTS(TENANT), headers: await bearer("TEACHER", TENANT) });
  assert.notEqual(allowed.statusCode, 403);
  assert.ok(own.touches.length > 0, "the same-tenant read reaches the handler");
  await ownApp.close();

  const foreign = recordingDb();
  const foreignApp = await appWith(foreign.db);
  const denied = await foreignApp.inject({ ...ENTITLEMENTS(TENANT), headers: await bearer("TEACHER", OTHER_TENANT) });
  assert.equal(denied.statusCode, 403);
  assert.deepEqual(foreign.touches, []);
  await foreignApp.close();
});
