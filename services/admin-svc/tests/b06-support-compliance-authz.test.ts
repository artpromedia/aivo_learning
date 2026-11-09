/**
 * B06 (BR07): support.ts and compliance.ts authorize through the CANONICAL
 * capability policy, not literal role lists.
 *
 * Proves, against the real registered routes:
 *   - denial paths never need the DB: a customer/unknown role, an explicit
 *     EMPTY permission bag (a revocation, not an absence), a read-only bag
 *     attempting a mutation, and an impersonation token are all refused with
 *     the structured body (required_capability + machine reason) BEFORE any
 *     query runs (the stub DB throws on first touch);
 *   - district roles stay outside the platform namespace: DISTRICT_ADMIN is
 *     denied /compliance/controls (its surface is district-compliance.ts);
 *   - SECURITY, FINANCE and DEVOPS read compliance posture per policy;
 *   - with a real DB, CUSTOMER_CARE completes a case end-to-end (create →
 *     comment → resolve) inside its tenant scope and cannot file across
 *     tenants, and a SUPPORT session narrowed to support:read can list but
 *     not mutate.
 *
 * The DB-backed part skips when DATABASE_URL is unset (CI's Postgres job
 * runs it), the pure-authz part always runs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { registerSupportRoutes } from "../src/routes/support.js";
import { registerComplianceRoutes } from "../src/routes/compliance.js";

const DB_SKIP = !process.env.DATABASE_URL;

async function tokenFor(role: string, extra: Record<string, unknown> = {}) {
  return `Bearer ${await signJWT({
    sub: "b0600000-0000-4000-8000-0000000000aa",
    role,
    email: `${role.toLowerCase().replace(/[^a-z]/g, "")}@aivo.test`,
    ...extra,
  } as any)}`;
}

/** A DB that fails the test the moment a denied request reaches a query. */
function throwingDb(): unknown {
  return new Proxy(
    {},
    {
      get(_t, prop) {
        throw new Error(`authz must deny before the DB is touched (accessed db.${String(prop)})`);
      },
    },
  );
}

async function buildAuthzApp() {
  const app = Fastify({ logger: false });
  registerSupportRoutes(app, throwingDb());
  await app.ready();
  return app;
}

test("support routes deny by canonical policy before any query", async (t) => {
  const app = await buildAuthzApp();
  try {
    await t.test("customer role (TEACHER) is not a platform role", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets",
        headers: { authorization: await tokenFor("TEACHER") },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().required_capability, "support.read");
      assert.equal(res.json().reason, "not_platform_role");
    });

    await t.test("unknown role holds nothing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets",
        headers: { authorization: await tokenFor("INTERN") },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().reason, "not_platform_role");
    });

    await t.test("SUPPORT with an EXPLICIT empty bag is revoked, not defaulted", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets",
        headers: { authorization: await tokenFor("SUPPORT", { permissions: [] }) },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().reason, "missing_permission");
    });

    await t.test("read-only SUPPORT bag cannot mutate (PATCH needs support.manage)", async () => {
      const res = await app.inject({
        method: "PATCH",
        url: "/api/admin-svc/support/tickets/00000000-0000-4000-8000-000000000001",
        headers: {
          authorization: await tokenFor("SUPPORT", { permissions: ["support:read"] }),
        },
        payload: { priority: "high" },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().required_capability, "support.manage");
      assert.equal(res.json().reason, "missing_permission");
    });

    await t.test("read-only SUPPORT bag cannot create or comment either", async () => {
      const create = await app.inject({
        method: "POST",
        url: "/api/admin-svc/support/tickets",
        headers: {
          authorization: await tokenFor("SUPPORT", { permissions: ["support:read"] }),
        },
        payload: { subject: "nope" },
      });
      assert.equal(create.statusCode, 403, create.body);
      const comment = await app.inject({
        method: "POST",
        url: "/api/admin-svc/support/tickets/00000000-0000-4000-8000-000000000001/comments",
        headers: {
          authorization: await tokenFor("SUPPORT", { permissions: ["support:read"] }),
        },
        payload: { body: "nope" },
      });
      assert.equal(comment.statusCode, 403, comment.body);
    });

    await t.test("an impersonation token never opens the support console", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets",
        headers: {
          authorization: await tokenFor("SUPPORT", {
            impersonatedBy: "b0600000-0000-4000-8000-0000000000bb",
          }),
        },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().reason, "impersonated_token");
    });

    await t.test("ENGINEERING (read-only estate) has no support visibility", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/support/tickets",
        headers: { authorization: await tokenFor("ENGINEERING") },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().reason, "missing_permission");
    });

    await t.test("missing bearer is 401", async () => {
      const res = await app.inject({ method: "GET", url: "/api/admin-svc/support/tickets" });
      assert.equal(res.statusCode, 401, res.body);
    });
  } finally {
    await app.close();
  }
});

test("compliance controls follow canonical policy", async (t) => {
  // The probes each catch their own errors (a failed probe is "unknown"),
  // so the stub DB proves authz ordering on denials AND lets allowed roles
  // exercise the full handler without Postgres.
  const app = Fastify({ logger: false });
  registerComplianceRoutes(app, throwingDb());
  await app.ready();
  try {
    await t.test("DISTRICT_ADMIN stays outside the platform namespace", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/compliance/controls",
        headers: { authorization: await tokenFor("DISTRICT_ADMIN") },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().required_capability, "compliance.read");
      assert.equal(res.json().reason, "not_platform_role");
    });

    await t.test("MARKETING holds no compliance read", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/compliance/controls",
        headers: { authorization: await tokenFor("MARKETING") },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().reason, "missing_permission");
    });

    await t.test("SECURITY with an empty bag is revoked", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin-svc/compliance/controls",
        headers: { authorization: await tokenFor("SECURITY", { permissions: [] }) },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(res.json().reason, "missing_permission");
    });

    for (const role of ["SECURITY", "FINANCE", "DEVOPS", "PLATFORM_ADMIN"]) {
      await t.test(`${role} reads compliance posture`, async () => {
        const res = await app.inject({
          method: "GET",
          url: "/api/admin-svc/compliance/controls",
          headers: { authorization: await tokenFor(role) },
        });
        assert.equal(res.statusCode, 200, res.body);
        const body = res.json() as { controls: Array<{ id: string; status: string }> };
        assert.ok(body.controls.length > 0);
        // DB-backed probes degrade to "unknown" on the stub — never a free pass.
        const mfa = body.controls.find((c) => c.id === "mfa-adoption");
        assert.equal(mfa?.status, "unknown");
      });
    }
  } finally {
    await app.close();
  }
});

const TENANT_A = "11111111-1111-1111-1111-111111111111";
const TENANT_B = "22222222-2222-2222-2222-222222222222";

test("CUSTOMER_CARE works a case within its tenant scope (DB)", { skip: DB_SKIP }, async () => {
  const { createDb, closeDb, tenants } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  registerSupportRoutes(app, db);
  await app.ready();
  const care = await tokenFor("CUSTOMER_CARE", { tenantId: TENANT_A });
  try {
    await db
      .insert(tenants)
      .values([
        { id: TENANT_A, name: "Tenant A (b06 test)", type: "B2B_DISTRICT" },
        { id: TENANT_B, name: "Tenant B (b06 test)", type: "B2B_DISTRICT" },
      ] as any)
      .onConflictDoNothing();

    // Create (force-scoped to tenant A), comment, resolve — a complete case.
    const created = await app.inject({
      method: "POST",
      url: "/api/admin-svc/support/tickets",
      headers: { authorization: care },
      payload: { subject: "Parent cannot log in", priority: "high" },
    });
    assert.equal(created.statusCode, 201, created.body);
    const ticket = created.json().ticket;
    assert.equal(ticket.tenantId, TENANT_A);

    const commented = await app.inject({
      method: "POST",
      url: `/api/admin-svc/support/tickets/${ticket.id}/comments`,
      headers: { authorization: care },
      payload: { body: "Reset link re-sent; confirmed delivery." },
    });
    assert.equal(commented.statusCode, 201, commented.body);

    const resolved = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/tickets/${ticket.id}`,
      headers: { authorization: care },
      payload: { status: "resolved", resolution: "Login restored after reset." },
    });
    assert.equal(resolved.statusCode, 200, resolved.body);
    assert.equal(resolved.json().ticket.status, "resolved");

    // Still tenant-scoped: cannot file against tenant B.
    const crossFile = await app.inject({
      method: "POST",
      url: "/api/admin-svc/support/tickets",
      headers: { authorization: care },
      payload: { subject: "sneaky", tenantId: TENANT_B },
    });
    assert.equal(crossFile.statusCode, 403, crossFile.body);

    // A read-only SUPPORT session can see the queue but not touch the case.
    const readOnly = await tokenFor("SUPPORT", {
      tenantId: TENANT_A,
      permissions: ["platform:read", "support:read"],
    });
    const listed = await app.inject({
      method: "GET",
      url: "/api/admin-svc/support/tickets",
      headers: { authorization: readOnly },
    });
    assert.equal(listed.statusCode, 200, listed.body);
    const patched = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/support/tickets/${ticket.id}`,
      headers: { authorization: readOnly },
      payload: { priority: "urgent" },
    });
    assert.equal(patched.statusCode, 403, patched.body);
  } finally {
    await app.close();
    await closeDb(db);
  }
});
