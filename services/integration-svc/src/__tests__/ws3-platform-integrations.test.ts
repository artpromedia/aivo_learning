/**
 * C6 (WS3) — operator integration drill-down:
 *
 *   GET /api/platform/integrations/tenants/:tenantId
 *   GET /api/platform/integrations/providers/:providerId/tenants
 *
 * Proves, against real Postgres through buildApp: per-connection freshness
 * is always present (fresh / stale / never_synced / not_applicable /
 * not_tracked) with sync times null only when genuinely unknown; readAt and
 * sourceAsOf on every body; cursor pages disjoint and exhaustive with a
 * total; tenant isolation of the detail; no credentials/config leak; each
 * read audited; typed 401/403/404/422; 503 when the store or the audit
 * chain is unavailable.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { initKeys, signJWT } from "@aivo/security";
import {
  enterpriseSisConnections,
  integrationConnections,
  integrationSyncLogs,
  provisionTestDatabase,
  tenants,
} from "@aivo/db";
import Fastify from "fastify";
import { buildApp } from "../server.js";
import { InMemorySyncQueue } from "../queue/retry.js";
import { registerPlatformIntegrationRoutes } from "../routes/platform-integrations.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

const OPERATOR = "0b0b0b0b-0000-4000-8000-00000000000a";
/** Run-unique provider id: the suite shares one database with other suites. */
const PROVIDER = `ws3probe_${Date.now().toString(36)}`;
const HOURS = 3_600_000;
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

describe.skipIf(SKIP)("C6 platform integration drill-down", () => {
  let db: any;
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let tenantA: any;
  let tenantB: any;
  let tenantC: any;
  let admin: Record<string, string>;
  const connIds: Record<string, string> = {};

  beforeAll(async () => {
    await initKeys();
    ({ db, teardown } = await provisionTestDatabase());
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
    [tenantA, tenantB, tenantC] = await db
      .insert(tenants)
      .values([
        { name: "WS3 integ A", type: "B2B_DISTRICT" },
        { name: "WS3 integ B", type: "B2B_DISTRICT" },
        { name: "WS3 integ C", type: "B2B_DISTRICT" },
      ])
      .returning();
    const conn = async (tenantId: string, connectorId: string, status: string, key: string) => {
      const [c] = await db
        .insert(integrationConnections)
        .values({
          tenantId,
          connectorId,
          connectorName: connectorId,
          connectorType: "lms",
          status,
          credentials: { accessToken: "SECRET-TOKEN" },
          config: { syncMode: "classwork", apiBase: "https://secret.example" },
        } as any)
        .returning();
      connIds[key] = c.id;
      return c.id as string;
    };
    const log = async (connectionId: string, status: string, hoursAgo: number) => {
      const at = new Date(Date.now() - hoursAgo * HOURS);
      await db.insert(integrationSyncLogs).values({
        connectionId,
        syncType: "instructional_classwork",
        status,
        startedAt: at,
        completedAt: status === "running" ? null : at,
      } as any);
    };
    // Tenant A: a fresh, a stale, a never-synced and an errored LMS
    // connection, plus a SIS row (no sync linkage → not_tracked).
    await log(await conn(tenantA.id, PROVIDER, "active", "fresh"), "completed", 2);
    const stale = await conn(tenantA.id, PROVIDER, "active", "stale");
    await log(stale, "completed", 50);
    await log(stale, "failed", 1);
    await conn(tenantA.id, PROVIDER, "active", "never");
    await conn(tenantA.id, PROVIDER, "error", "error");
    await db.insert(enterpriseSisConnections).values({ districtId: tenantA.id, vendor: "powerschool", status: "active" } as any);
    // Tenants B and C each hold one connection to the same provider.
    await log(await conn(tenantB.id, PROVIDER, "active", "b"), "completed", 1);
    await conn(tenantC.id, PROVIDER, "pending", "c");
    admin = {
      authorization: `Bearer ${await signJWT({ sub: OPERATOR, role: "PLATFORM_ADMIN" } as any)}`,
    };
  });

  afterAll(async () => {
    await app?.close();
    await teardown?.();
  });

  const auditCount = async (eventType: string) =>
    Number(rows(await db.execute(sql`SELECT count(*)::int AS n FROM audit_events WHERE event_type = ${eventType} AND user_id = ${OPERATOR}::uuid`))[0].n);

  it("tenant detail: per-connection freshness, summary, isolation, no secrets, audited", async () => {
    const before = await auditCount("integration.tenant_detail.read");
    const res = await app.inject({ url: `/api/platform/integrations/tenants/${tenantA.id}`, headers: admin });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    capture("integration-tenant-detail.200", res.statusCode, body);
    expect(body.contract).toBe("integration-tenant-detail/v1");
    expect(body.tenant.id).toBe(tenantA.id);
    expect(body.total).toBe(5);
    expect(typeof body.readAt).toBe("string");
    expect(typeof body.sourceAsOf).toBe("string");
    const byId = new Map(body.items.map((i: any) => [i.connectionId, i]));
    expect((byId.get(connIds.fresh) as any).freshness).toBe("fresh");
    const staleRow = byId.get(connIds.stale) as any;
    expect(staleRow.freshness).toBe("stale");
    expect(staleRow.lastSyncStatus).toBe("failed");
    expect(Date.parse(staleRow.lastSyncAt)).toBeGreaterThan(Date.parse(staleRow.lastSuccessfulSyncAt));
    const never = byId.get(connIds.never) as any;
    expect(never.freshness).toBe("never_synced");
    expect(never.lastSuccessfulSyncAt).toBeNull();
    expect((byId.get(connIds.error) as any).freshness).toBe("not_applicable");
    const sis = body.items.find((i: any) => i.source === "sis");
    expect(sis.freshness).toBe("not_tracked");
    expect(sis.lastSyncAt).toBeNull();
    expect(body.summary.health).toBe("error");
    expect(body.items.every((i: any) => i.tenantId === tenantA.id)).toBe(true);
    const wire = JSON.stringify(body);
    expect(wire).not.toContain("SECRET-TOKEN");
    expect(wire).not.toContain("secret.example");
    expect(await auditCount("integration.tenant_detail.read")).toBe(before + 1);
  });

  it("tenant detail pages are disjoint and exhaustive", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await app.inject({
        url: `/api/platform/integrations/tenants/${tenantA.id}?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
        headers: admin,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().total).toBe(5);
      seen.push(...res.json().items.map((i: any) => i.connectionId));
      cursor = res.json().nextCursor;
      pages += 1;
    } while (cursor && pages < 10);
    expect(pages).toBe(3);
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
  });

  it("provider → tenants drill-down: one row per tenant, paged, freshness counts", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let total: number | null = null;
    do {
      const res = await app.inject({
        url: `/api/platform/integrations/providers/${PROVIDER}/tenants?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
        headers: admin,
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      if (pages === 0) capture("integration-provider-tenants.200", res.statusCode, body);
      total ??= body.total;
      seen.push(...body.items.map((i: any) => i.tenantId));
      const a = body.items.find((i: any) => i.tenantId === tenantA.id);
      if (a) {
        expect(a.connections).toBe(4);
        expect(a).toMatchObject({ freshCount: 1, staleCount: 1, neverSyncedCount: 1, health: "error", tenantName: "WS3 integ A" });
        expect(typeof a.lastSuccessfulSyncAt).toBe("string");
      }
      const c = body.items.find((i: any) => i.tenantId === tenantC.id);
      if (c) {
        expect(c.health).toBe("disconnected");
        expect(c.lastSyncAt).toBeNull();
        expect(c.sourceAsOf).not.toBeNull();
      }
      cursor = body.nextCursor;
      pages += 1;
    } while (cursor && pages < 10);
    expect(total).toBe(3);
    expect(new Set(seen)).toEqual(new Set([tenantA.id, tenantB.id, tenantC.id]));
    expect(seen).toHaveLength(3);
  });

  it("typed denials and validation", async () => {
    const anon = await app.inject({ url: `/api/platform/integrations/tenants/${tenantA.id}` });
    expect(anon.statusCode).toBe(401);
    expect(anon.json().code).toBe("missing_bearer_token");
    const district = await app.inject({
      url: `/api/platform/integrations/tenants/${tenantA.id}`,
      headers: { authorization: `Bearer ${await signJWT({ sub: OPERATOR, role: "DISTRICT_ADMIN", tenantId: tenantA.id } as any)}` },
    });
    expect(district.statusCode).toBe(403);
    expect(district.json().code).toBe("platform.forbidden");
    capture("integration-tenant-detail.403", district.statusCode, district.json());
    const unknown = await app.inject({ url: "/api/platform/integrations/tenants/00000000-0000-4000-8000-000000000000", headers: admin });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().code).toBe("tenant_not_found");
    capture("integration-tenant-detail.404", unknown.statusCode, unknown.json());
    const malformed = await app.inject({ url: "/api/platform/integrations/tenants/nope", headers: admin });
    expect(malformed.statusCode).toBe(404);
    for (const q of ["?limit=0", "?limit=201", "?cursor=@@"]) {
      const r = await app.inject({ url: `/api/platform/integrations/tenants/${tenantA.id}${q}`, headers: admin });
      expect(r.statusCode, q).toBe(422);
    }
    const districtProvider = await app.inject({
      url: `/api/platform/integrations/providers/${PROVIDER}/tenants`,
      headers: { authorization: `Bearer ${await signJWT({ sub: OPERATOR, role: "TEACHER", tenantId: tenantA.id } as any)}` },
    });
    expect(districtProvider.statusCode).toBe(403);
    expect(districtProvider.json().code).toBe("platform.forbidden");
    capture("integration-provider-tenants.403", districtProvider.statusCode, districtProvider.json());
    const badProvider = await app.inject({ url: "/api/platform/integrations/providers/%20bad/tenants", headers: admin });
    expect(badProvider.statusCode).toBe(422);
    expect(badProvider.json().code).toBe("invalid_provider_id");
  });

  it("fails closed: store outage and audit outage are 503", async () => {
    const broken = Fastify();
    registerPlatformIntegrationRoutes(broken, {
      execute() {
        throw new Error("connection refused");
      },
    });
    const down = await broken.inject({ url: `/api/platform/integrations/tenants/${tenantA.id}`, headers: admin });
    expect(down.statusCode).toBe(503);
    expect(down.json().code).toBe("temporarily_unavailable");
    capture("integration-tenant-detail.503", down.statusCode, down.json());
    await broken.close();

    const noAudit = Fastify();
    registerPlatformIntegrationRoutes(
      noAudit,
      new Proxy(db, {
        get(target, prop) {
          if (prop === "transaction") {
            return async () => {
              throw new Error("audit chain unavailable");
            };
          }
          const v = target[prop];
          return typeof v === "function" ? v.bind(target) : v;
        },
      }),
    );
    const refused = await noAudit.inject({ url: `/api/platform/integrations/providers/${PROVIDER}/tenants`, headers: admin });
    expect(refused.statusCode).toBe(503);
    expect(refused.json().reason).toBe("audit_unavailable");
    expect(refused.json().items).toBeUndefined();
    await noAudit.close();
  });
});
