/**
 * Tenant/connection authorization on GET /api/integrations/sync/:syncId/status.
 *
 * The sync-status read is the one integration read that takes a bare resource
 * id (a syncId) instead of a connectionId. Without an ownership check, any
 * authenticated caller from ANY tenant could read another tenant's sync status
 * — counts and the raw errors[] — by knowing or guessing a syncId. These tests
 * pin the fix: the handler resolves the log's owning connection and denies
 * (404, no existence leak) when the caller's tenant doesn't own it.
 *
 * The db is faked (the drizzle chain is modelled; `where` is ignored because
 * each test controls its own store) so the authorization decision is exercised
 * without a live Postgres. Tokens are real RS256 JWTs minted with the same
 * in-process key `verifyJWT` accepts.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { signJWT } from "@aivo/security";
import { integrationConnections, integrationSyncLogs } from "@aivo/db";
import { buildApp } from "../server.js";

interface Store {
  syncLogs?: Array<Record<string, unknown>>;
  connections?: Array<Record<string, unknown>>;
}

/** Minimal drizzle-shaped fake: select().from(TABLE).where(...).limit(n). */
function makeDb(store: Store) {
  return {
    select() {
      return {
        from(table: unknown) {
          const rows =
            table === integrationSyncLogs
              ? store.syncLogs ?? []
              : table === integrationConnections
                ? store.connections ?? []
                : [];
          const builder: Record<string, unknown> = {
            where: () => builder,
            orderBy: () => builder,
            limit: () => Promise.resolve(rows),
          };
          return builder;
        },
      };
    },
  } as unknown;
}

let tokenTenantA: string;
let tokenTenantB: string;
let tokenPlatformAdmin: string;

beforeAll(async () => {
  tokenTenantA = await signJWT({ sub: "user-a", role: "DISTRICT_ADMIN", tenantId: "tenant-a" });
  tokenTenantB = await signJWT({ sub: "user-b", role: "DISTRICT_ADMIN", tenantId: "tenant-b" });
  tokenPlatformAdmin = await signJWT({ sub: "root", role: "PLATFORM_ADMIN", tenantId: "tenant-a" });
});

let app: FastifyInstance | null = null;
afterEach(async () => {
  if (app) await app.close();
  app = null;
});

async function boot(store: Store): Promise<FastifyInstance> {
  app = await buildApp({ skipAuth: true, db: makeDb(store) as never });
  await app.ready();
  return app;
}

function statusReq(a: FastifyInstance, syncId: string, token: string) {
  return a.inject({
    method: "GET",
    url: `/api/integrations/sync/${syncId}/status`,
    headers: { authorization: `Bearer ${token}` },
  });
}

const OWNED = {
  syncLogs: [{ id: "sync-a", connectionId: "conn-a", status: "completed", errors: ["secret detail"] }],
  connections: [{ id: "conn-a", tenantId: "tenant-a" }],
};

describe("GET /sync/:syncId/status — tenant/connection authorization", () => {
  it("returns the log to a caller whose tenant owns the connection", async () => {
    const a = await boot(OWNED);
    const res = await statusReq(a, "sync-a", tokenTenantA);
    expect(res.statusCode).toBe(200);
    expect(res.json().id).toBe("sync-a");
  });

  it("DENIES a cross-tenant caller (404, no existence/error leak) for a known syncId", async () => {
    const a = await boot(OWNED);
    const res = await statusReq(a, "sync-a", tokenTenantB);
    expect(res.statusCode).toBe(404);
    // The 404 body must not leak the log's contents.
    expect(JSON.stringify(res.json())).not.toContain("secret detail");
  });

  it("allows a PLATFORM_ADMIN to read any tenant's sync status", async () => {
    const a = await boot(OWNED);
    const res = await statusReq(a, "sync-a", tokenPlatformAdmin);
    expect(res.statusCode).toBe(200);
    expect(res.json().id).toBe("sync-a");
  });

  it("404s an unknown syncId (same shape as a denied one)", async () => {
    const a = await boot({ syncLogs: [], connections: [] });
    const res = await statusReq(a, "does-not-exist", tokenTenantA);
    expect(res.statusCode).toBe(404);
  });

  it("requires authentication", async () => {
    const a = await boot(OWNED);
    const res = await a.inject({ method: "GET", url: "/api/integrations/sync/sync-a/status" });
    expect(res.statusCode).toBe(401);
  });
});
