/**
 * Route-level proof of the capability convergence (admin-estate Prompt 2):
 * admin-svc's platform routes now authorize through the CANONICAL policy
 * (@aivo/security platform-capabilities) instead of the literal
 * PLATFORM_ADMIN role check.
 *
 *   - specialized operators PASS for capabilities the access matrix grants
 *     (Marketing manages content, Finance manages billing limits,
 *     Engineering/Security read audit + security) — the "unexpected 403"
 *     drift, closed;
 *   - read-only Engineering still cannot mutate anything;
 *   - customer roles, unknown roles, revoked (empty-bag) sessions and
 *     impersonation tokens are refused with the STRUCTURED denial body
 *     (required_capability + machine reason);
 *   - a narrowed permission bag from the signed token is authoritative.
 *
 * DATABASE_URL required (allow-path routes read/write real tables).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { createDb } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { registerPronunciationRoutes } from "../src/routes/pronunciation.js";
import { registerCollaborationLimitRoutes } from "../src/routes/collaboration-limits.js";
import { registerAuditVerifyRoutes } from "../src/routes/audit-verify.js";
import { registerSecurityRoutes } from "../src/routes/security.js";

const SKIP = !process.env.DATABASE_URL;

async function tokenFor(role: string, extra: Record<string, unknown> = {}) {
  return `Bearer ${await signJWT({
    sub: "11119999-0000-4000-8000-0000000000aa",
    role,
    email: `${role.toLowerCase()}@aivo.test`,
    ...extra,
  } as any)}`;
}

async function buildApp() {
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  registerPronunciationRoutes(app, db);
  registerCollaborationLimitRoutes(app, db as any);
  registerAuditVerifyRoutes(app, db);
  registerSecurityRoutes(app, db);
  await app.ready();
  return app;
}

test("platform capability authorization over real routes", { skip: SKIP }, async (t) => {
  const app = await buildApp();
  try {
    // D18 choice 5: the content seat manages learner content, and super holds
    // it until someone is named. Marketing reads.
    await t.test("the content seat, held by super, manages content (create + delete a pronunciation override)", async () => {
      const auth = await tokenFor("PLATFORM_ADMIN");
      const created = await app.inject({
        method: "POST",
        url: "/api/admin-svc/audio/pronunciation",
        headers: { authorization: auth },
        payload: { token: `aivo-${Date.now()}`, replacement: "ay-voh", scope: "platform" },
      });
      assert.equal(created.statusCode, 201);
      const id = (created.json() as { override: { id: string } }).override.id;
      const removed = await app.inject({
        method: "DELETE",
        url: `/api/admin-svc/audio/pronunciation/${id}`,
        headers: { authorization: auth },
      });
      assert.equal(removed.statusCode, 200);
    });

    await t.test("Marketing cannot change content", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin-svc/audio/pronunciation",
        headers: { authorization: await tokenFor("MARKETING") },
        payload: { token: "x", replacement: "y", scope: "platform" },
      });
      assert.equal(res.statusCode, 403);
      assert.deepEqual(res.json(), {
        error: "forbidden",
        code: "capability_required",
        required_capability: "content.manage",
        reason: "missing_permission",
      });
    });

    await t.test("Finance passes the billing.read gate on collaboration limits", async () => {
      const read = await app.inject({
        method: "GET",
        url: "/api/admin-svc/enterprise-contracts/9e9e0000-1111-4000-8000-0000000000ee/collaboration-limits",
        headers: { authorization: await tokenFor("FINANCE") },
      });
      // 404 = authorized but no such contract — the capability gate passed
      // (denials answer 403 with a structured body).
      assert.equal(read.statusCode, 404);
      assert.equal((read.json() as { error: string }).error, "Contract not found");
    });

    await t.test("Security & Trust and Engineering read the audit chain and security consoles", async () => {
      for (const role of ["SECURITY", "ENGINEERING", "DEVOPS"]) {
        const auth = await tokenFor(role);
        const verify = await app.inject({
          method: "GET",
          url: "/api/admin-svc/audit-log/verify",
          headers: { authorization: auth },
        });
        assert.equal(verify.statusCode, 200, `${role} audit verify`);
        const controls = await app.inject({
          method: "GET",
          url: "/api/admin-svc/security/controls",
          headers: { authorization: auth },
        });
        assert.equal(controls.statusCode, 200, `${role} security controls`);
      }
    });

    await t.test("read-only Engineering cannot mutate content", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin-svc/audio/pronunciation",
        headers: { authorization: await tokenFor("ENGINEERING") },
        payload: { token: "x", replacement: "y", scope: "platform" },
      });
      assert.equal(res.statusCode, 403);
      assert.deepEqual(res.json(), {
        error: "forbidden",
        code: "capability_required",
        required_capability: "content.manage",
        reason: "missing_permission",
      });
    });

    await t.test("customer-support operators cannot reach security reads they lack", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/security/controls",
        headers: { authorization: await tokenFor("SUPPORT") },
      });
      assert.equal(res.statusCode, 403);
      assert.equal((res.json() as { reason: string }).reason, "missing_permission");
    });

    await t.test("customer roles are refused as non-platform, whatever they hold", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/enterprise-contracts/9e9e0000-1111-4000-8000-0000000000ee/collaboration-limits",
        headers: { authorization: await tokenFor("DISTRICT_ADMIN", { permissions: ["*"] }) },
      });
      assert.equal(res.statusCode, 403);
      assert.equal((res.json() as { reason: string }).reason, "not_platform_role");
    });

    await t.test("unknown roles fail closed", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/enterprise-contracts/9e9e0000-1111-4000-8000-0000000000ee/collaboration-limits",
        headers: { authorization: await tokenFor("INTERN") },
      });
      assert.equal(res.statusCode, 403);
      assert.equal((res.json() as { reason: string }).reason, "not_platform_role");
    });

    await t.test("a revoked session (explicit empty bag) authorizes nothing — super included", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/audit-log/verify",
        headers: { authorization: await tokenFor("PLATFORM_ADMIN", { permissions: [] }) },
      });
      assert.equal(res.statusCode, 403);
      assert.equal((res.json() as { reason: string }).reason, "missing_permission");
    });

    await t.test("a narrowed bag keeps exactly what it names", async () => {
      const narrowed = await tokenFor("DEVOPS", { permissions: ["security:read"] });
      const read = await app.inject({
        method: "GET",
        url: "/api/admin-svc/security/controls",
        headers: { authorization: narrowed },
      });
      assert.equal(read.statusCode, 200);
      const verify = await app.inject({
        method: "GET",
        url: "/api/admin-svc/audit-log/verify",
        headers: { authorization: narrowed },
      });
      assert.equal(verify.statusCode, 403);
    });

    await t.test("impersonation tokens never open the control plane", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/audit-log/verify",
        headers: {
          authorization: await tokenFor("PLATFORM_ADMIN", { impersonatedBy: "op-1" }),
        },
      });
      assert.equal(res.statusCode, 403);
      assert.equal((res.json() as { reason: string }).reason, "impersonated_token");
    });
  } finally {
    await app.close();
  }
});
