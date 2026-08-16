/**
 * Coupon admin RBAC matrix (lib/platform-authz.ts requirePlatformPermission).
 *
 * The coupon admin surface moved off the blunt `role === "PLATFORM_ADMIN"`
 * gate onto the shared permission policy: platform role + billing:read for
 * reads, billing:manage for mutations, with an explicit token permission bag
 * winning VERBATIM over the role baseline (effectivePermissions). These tests
 * pin the full decision table — including the two properties the migration
 * exists for (Finance can manage coupons; a platform admin can grant/revoke
 * coupon rights per-operator via the bag) and the two walls that must hold
 * (org roles never pass regardless of bag; an explicitly empty bag revokes).
 *
 * DB is a stub — RBAC decisions must not depend on Postgres, so this suite
 * always runs (no DATABASE_URL skip).
 */
import { test } from "node:test";
import assert from "node:assert";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerCouponRoutes } = await import("../src/routes/coupons.js");

  // Every SELECT/INSERT succeeds with one row; audit appends are best-effort
  // (emitBillingAudit catches its own failures), so statuses are pure authz.
  const db: any = {
    execute: async () => ({ rows: [{ code: "RBAC_TEST" }] }),
    transaction: async (fn: (tx: any) => Promise<void>) => fn(db),
  };
  const app = Fastify();
  registerCouponRoutes(app, db);
  await app.ready();

  const token = (role: string, permissions?: string[]) =>
    signJWT({ sub: `op_${role.toLowerCase()}`, role, email: `${role.toLowerCase()}@aivo.dev`, ...(permissions !== undefined ? { permissions } : {}) } as any);

  const createBody = JSON.stringify({ code: "RBAC_TEST", couponType: "DISCOUNT", discountPct: 20 });
  const post = async (auth?: string) =>
    app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
      payload: createBody,
    });
  const list = async (auth?: string) =>
    app.inject({
      method: "GET",
      url: "/api/billing/admin/coupons",
      headers: auth ? { authorization: auth } : {},
    });

  return { app, token, post, list };
}

test("PLATFORM_ADMIN wildcard baseline still creates (regression)", async () => {
  const { app, token, post } = await bootstrap();
  const res = await post(`Bearer ${await token("PLATFORM_ADMIN")}`);
  assert.equal(res.statusCode, 201);
  await app.close();
});

test("FINANCE baseline creates and lists — doc 03's 'finance manages coupons'", async () => {
  const { app, token, post, list } = await bootstrap();
  const auth = `Bearer ${await token("FINANCE")}`;
  assert.equal((await post(auth)).statusCode, 201);
  assert.equal((await list(auth)).statusCode, 200);
  await app.close();
});

test("SUPPORT baseline lacks billing:manage → create refused with the required permission named", async () => {
  const { app, token, post } = await bootstrap();
  const res = await post(`Bearer ${await token("SUPPORT")}`);
  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.json(), { error: "forbidden", required_permission: "billing:manage" });
  await app.close();
});

test("an explicit billing:manage grant on a non-finance platform role creates — RBAC-grantable rights", async () => {
  const { app, token, post } = await bootstrap();
  const res = await post(`Bearer ${await token("SUPPORT", ["billing:manage"])}`);
  assert.equal(res.statusCode, 201);
  await app.close();
});

test("an explicitly EMPTY permission bag revokes even FINANCE's baseline", async () => {
  const { app, token, post, list } = await bootstrap();
  const auth = `Bearer ${await token("FINANCE", [])}`;
  assert.equal((await post(auth)).statusCode, 403);
  assert.equal((await list(auth)).statusCode, 403);
  await app.close();
});

test("org roles never pass the platform wall, even with a smuggled bag", async () => {
  const { app, token, post } = await bootstrap();
  const res = await post(`Bearer ${await token("DISTRICT_ADMIN", ["billing:manage", "*"])}`);
  assert.equal(res.statusCode, 403);
  await app.close();
});

test("consumer roles are refused reads", async () => {
  const { app, token, list } = await bootstrap();
  const res = await list(`Bearer ${await token("LEARNER")}`);
  assert.equal(res.statusCode, 403);
  await app.close();
});

test("missing bearer still 401s", async () => {
  const { app, post, list } = await bootstrap();
  assert.equal((await post()).statusCode, 401);
  assert.equal((await list()).statusCode, 401);
  await app.close();
});

test("read permission is not write permission: billing:read alone lists but cannot create", async () => {
  const { app, token, post, list } = await bootstrap();
  const auth = `Bearer ${await token("SUPPORT", ["billing:read"])}`;
  assert.equal((await list(auth)).statusCode, 200);
  assert.equal((await post(auth)).statusCode, 403);
  await app.close();
});
