import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { registerSponsorVoucherRoutes } from "../src/routes/sponsor-vouchers.js";

const SPONSOR_TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";

async function buildTestApp() {
  const app = Fastify();
  const sentinelDb = new Proxy(
    {},
    {
      get() {
        throw new Error("passed_authz_guard");
      },
    },
  );
  registerSponsorVoucherRoutes(app, sentinelDb);
  await app.ready();
  return app;
}

test("B2.1: refuses direct PLATFORM_ADMIN without impersonation (403)", async () => {
  const app = await buildTestApp();
  try {
    const token = await signJWT({
      sub: "op-1",
      role: "PLATFORM_ADMIN",
      tenantId: OTHER_TENANT,
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/billing/sponsors/${SPONSOR_TENANT}/dashboard`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await app.close();
  }
});

test("B2.1: refuses cross-tenant FOUNDATION_ADMIN and NONPROFIT_ADMIN (403)", async () => {
  const app = await buildTestApp();
  try {
    for (const role of ["FOUNDATION_ADMIN", "NONPROFIT_ADMIN"] as const) {
      const token = await signJWT({
        sub: "sp-other",
        role,
        tenantId: OTHER_TENANT,
      });
      const res = await app.inject({
        method: "GET",
        url: `/api/billing/sponsors/${SPONSOR_TENANT}/dashboard`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 403, `${role} on wrong tenant must get 403`);
    }
  } finally {
    await app.close();
  }
});

test("B2.1: admits FOUNDATION_ADMIN, NONPROFIT_ADMIN, and (until D4.3) DISTRICT_ADMIN on own tenant", async () => {
  const app = await buildTestApp();
  try {
    for (const role of ["FOUNDATION_ADMIN", "NONPROFIT_ADMIN", "DISTRICT_ADMIN"] as const) {
      const token = await signJWT({
        sub: `u-${role}`,
        role,
        tenantId: SPONSOR_TENANT,
      });
      const res = await app.inject({
        method: "GET",
        url: `/api/billing/sponsors/${SPONSOR_TENANT}/dashboard`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.notEqual(res.statusCode, 403, `${role} on own tenant must pass guard`);
      assert.notEqual(res.statusCode, 401, `${role} on own tenant must pass auth`);
    }
  } finally {
    await app.close();
  }
});
