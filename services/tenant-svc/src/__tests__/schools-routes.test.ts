/**
 * Tenant scope tests for /api/districts/:districtId/schools.
 *
 * The GET twin of POST previously had no scope check; any authenticated
 * principal could enumerate the schools of any district (rbac-p0-3). These
 * tests pin the wiring: parents/learners are refused at the role gate, and
 * cross-tenant district admins are forced off via 404 (same response shape
 * as a missing record, so existence is not leaked).
 */
import { describe, expect, it, afterEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { clearSchoolsForTest } from "../routes/schools.js";

type Principal =
  | { kind: "platform" }
  | { kind: "district"; tenantId: string }
  | { kind: "school"; tenantId: string }
  | { kind: "parent"; tenantId: string };

function contextFor(p: Principal) {
  switch (p.kind) {
    case "platform":
      return { actorId: "admin-1", actorRole: "platform_admin", requestId: "rq" };
    case "district":
      return {
        actorId: "admin-2",
        actorRole: "district_admin",
        tenant: { tenantId: p.tenantId, role: "district_admin" },
        requestId: "rq",
      };
    case "school":
      return {
        actorId: "admin-3",
        actorRole: "school_admin",
        tenant: { tenantId: p.tenantId, role: "school_admin" },
        requestId: "rq",
      };
    case "parent":
      return {
        actorId: "parent-1",
        actorRole: "parent",
        tenant: { tenantId: p.tenantId, role: "parent" },
        requestId: "rq",
      };
  }
}

async function bootApp(): Promise<{
  app: FastifyInstance;
  as: (p: Principal) => void;
}> {
  // Force the in-memory store (no db) so tests don't touch Postgres — an
  // explicit null overrides any ambient DATABASE_URL (these tests pin the
  // tenant-scope wiring, not persistence, and use non-uuid fixture ids).
  const app = await buildApp({ skipAuth: true, db: null });
  let principal: Principal = { kind: "platform" };
  app.addHook("onRequest", async (req) => {
    (req as { enterpriseContext?: unknown }).enterpriseContext = contextFor(principal);
  });
  return {
    app,
    as: (p) => {
      principal = p;
    },
  };
}

describe("GET /api/districts/:districtId/schools tenant scope", () => {
  afterEach(() => {
    clearSchoolsForTest();
  });

  it("refuses parents at the role gate (cannot read tenant topology)", async () => {
    const env = await bootApp();
    env.as({ kind: "parent", tenantId: "tenant-a" });
    const res = await env.app.inject({
      method: "GET",
      url: "/api/districts/tenant-a/schools",
    });
    expect(res.statusCode).toBe(403);
    await env.app.close();
  });

  it("district admin sees their own district", async () => {
    const env = await bootApp();
    env.as({ kind: "district", tenantId: "tenant-a" });
    // Seed by POSTing as platform admin first.
    env.as({ kind: "platform" });
    await env.app.inject({
      method: "POST",
      url: "/api/districts/tenant-a/schools",
      payload: { name: "School A" },
    });
    env.as({ kind: "district", tenantId: "tenant-a" });
    const res = await env.app.inject({
      method: "GET",
      url: "/api/districts/tenant-a/schools",
    });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { schools: unknown[] }).schools).toHaveLength(1);
    await env.app.close();
  });

  it("district A cannot read district B (returns empty 404, doesn't leak existence)", async () => {
    const env = await bootApp();
    env.as({ kind: "platform" });
    await env.app.inject({
      method: "POST",
      url: "/api/districts/tenant-b/schools",
      payload: { name: "School B" },
    });
    env.as({ kind: "district", tenantId: "tenant-a" });
    const res = await env.app.inject({
      method: "GET",
      url: "/api/districts/tenant-b/schools",
    });
    expect(res.statusCode).toBe(404);
    await env.app.close();
  });

  it("platform admin can read any district", async () => {
    const env = await bootApp();
    env.as({ kind: "platform" });
    await env.app.inject({
      method: "POST",
      url: "/api/districts/tenant-c/schools",
      payload: { name: "School C" },
    });
    const res = await env.app.inject({
      method: "GET",
      url: "/api/districts/tenant-c/schools",
    });
    expect(res.statusCode).toBe(200);
    await env.app.close();
  });
});
