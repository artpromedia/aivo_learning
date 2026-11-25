/**
 * Route-level scope tests for the /api/audit-events surface.
 *
 * Append requires a producer principal (service / platform_admin). The
 * previous code accepted any caller and trusted body.actorRole/actorId
 * verbatim — letting any authenticated principal fabricate audit-trail
 * entries (rbac-p1-1). List forces tenant scope onto district/school
 * principals so they cannot read another tenant's events.
 */
import { describe, expect, it, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { InMemoryAuditStore } from "../services/audit-store.js";

type Principal =
  | { kind: "service" }
  | { kind: "platform" }
  | { kind: "district"; tenantId: string }
  | { kind: "parent"; tenantId: string };

function contextFor(p: Principal) {
  switch (p.kind) {
    case "service":
      return { actorId: "internal-service", actorRole: "service", requestId: "rq" };
    case "platform":
      return { actorId: "admin-1", actorRole: "platform_admin", requestId: "rq" };
    case "district":
      return {
        actorId: "admin-2",
        actorRole: "district_admin",
        tenant: { tenantId: p.tenantId, role: "district_admin" },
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
  store: InMemoryAuditStore;
  as: (p: Principal) => void;
}> {
  const store = new InMemoryAuditStore();
  const app = await buildApp({ store, skipAuth: true });
  let principal: Principal = { kind: "service" };
  app.addHook("onRequest", async (req) => {
    (req as { enterpriseContext?: unknown }).enterpriseContext = contextFor(principal);
  });
  return {
    app,
    store,
    as: (p) => {
      principal = p;
    },
  };
}

describe("POST /api/audit-events producer gate", () => {
  let env: { app: FastifyInstance; store: InMemoryAuditStore; as: (p: Principal) => void };
  beforeEach(async () => {
    env = await bootApp();
  });

  it("a service principal can append", async () => {
    env.as({ kind: "service" });
    const res = await env.app.inject({
      method: "POST",
      url: "/api/audit-events",
      payload: {
        actorRole: "parent",
        action: "deletion_requested",
        resourceType: "deletion_request",
      },
    });
    expect(res.statusCode).toBe(201);
    await env.app.close();
  });

  it("a bare platform role cannot append", async () => {
    env.as({ kind: "platform" });
    const res = await env.app.inject({
      method: "POST",
      url: "/api/audit-events",
      payload: {
        actorRole: "platform_admin",
        action: "policy.updated",
        resourceType: "policy",
      },
    });
    expect(res.statusCode).toBe(403);
    await env.app.close();
  });

  it("a district_admin CANNOT append (would forge audit trail)", async () => {
    env.as({ kind: "district", tenantId: "tenant-a" });
    const res = await env.app.inject({
      method: "POST",
      url: "/api/audit-events",
      payload: {
        actorRole: "platform_admin",
        action: "whatever",
        resourceType: "x",
      },
    });
    expect(res.statusCode).toBe(403);
    await env.app.close();
  });

  it("a parent CANNOT append", async () => {
    env.as({ kind: "parent", tenantId: "tenant-a" });
    const res = await env.app.inject({
      method: "POST",
      url: "/api/audit-events",
      payload: {
        actorRole: "parent",
        action: "spam",
        resourceType: "x",
      },
    });
    expect(res.statusCode).toBe(403);
    await env.app.close();
  });
});

describe("GET /api/audit-events tenant scope", () => {
  it("forces a district principal onto its own tenant", async () => {
    const env = await bootApp();
    env.as({ kind: "service" });
    // Seed events in two tenants under a producer principal.
    await env.app.inject({
      method: "POST",
      url: "/api/audit-events",
      payload: {
        tenantId: "tenant-a",
        actorRole: "parent",
        action: "deletion_requested",
        resourceType: "deletion_request",
      },
    });
    await env.app.inject({
      method: "POST",
      url: "/api/audit-events",
      payload: {
        tenantId: "tenant-b",
        actorRole: "parent",
        action: "deletion_requested",
        resourceType: "deletion_request",
      },
    });

    env.as({ kind: "district", tenantId: "tenant-a" });
    // Even passing tenantId=tenant-b in the query is overridden by scope.
    const res = await env.app.inject({
      method: "GET",
      url: "/api/audit-events?tenantId=tenant-b",
    });
    expect(res.statusCode).toBe(200);
    const events = (res.json() as { events: Array<{ tenantId?: string }> }).events;
    expect(events).toHaveLength(1);
    expect(events[0].tenantId).toBe("tenant-a");
    await env.app.close();
  });
});
