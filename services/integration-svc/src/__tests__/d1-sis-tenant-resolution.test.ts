/**
 * Round 2 D1 — SIS connection tenant resolution.
 *
 * enterprise_sis_connections.district_id has no foreign key and no writer in
 * this repository that pins it to tenants.id, so the platform drill-down and
 * the internal SIS-health report resolve it instead of assuming it:
 *   - a district_id that is a tenants.id         → that tenant ("tenant");
 *   - a district_id that is a tenant-svc district → its owning tenant
 *     (tenant_service_districts.tenant_id, "district");
 *   - anything else                               → "unresolved": never shown
 *     under a tenant, counted as `unresolvedConnections` in the provider view.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { initKeys, signJWT } from "@aivo/security";
import { enterpriseSisConnections, provisionTestDatabase, tenants } from "@aivo/db";
import { registerPlatformIntegrationRoutes } from "../routes/platform-integrations.js";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { mkdirSync, writeFileSync } from "node:fs";

/** Writes a real server response to $D1_CAPTURE_DIR when set (doc fixtures). */
function capture(name: string, status: number, body: unknown) {
  const dir = process.env.D1_CAPTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2) + "\n");
}

const SKIP = dbSuiteSkip();
const OPERATOR = "0d1d1d1d-0000-4000-8000-00000000000a";
const VENDOR = `d1sis_${Date.now().toString(36)}`;

describe.skipIf(SKIP)("D1 SIS tenant resolution", () => {
  let db: any;
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let tenantDirect: any;
  let tenantOwner: any;
  let admin: Record<string, string>;
  const serviceDistrictId = randomUUID();
  const strayDistrictId = randomUUID();
  const ids: Record<string, string> = {};
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeAll(async () => {
    await initKeys();
    process.env.INTERNAL_SERVICE_TOKEN = "d1-internal-token";
    ({ db, teardown } = await provisionTestDatabase());
    [tenantDirect, tenantOwner] = await db
      .insert(tenants)
      .values([
        { name: "D1 SIS direct", type: "B2B_DISTRICT" },
        { name: "D1 SIS owner", type: "B2B_DISTRICT" },
      ])
      .returning();
    await db.execute(sql`INSERT INTO tenant_service_districts (id, name, tenant_id)
      VALUES (${serviceDistrictId}::uuid, 'D1 roster district', ${tenantOwner.id}::uuid)`);
    const sis = async (key: string, districtId: string) => {
      const [row] = await db
        .insert(enterpriseSisConnections)
        .values({ districtId, vendor: VENDOR, status: "active" } as any)
        .returning();
      ids[key] = row.id;
    };
    await sis("direct", tenantDirect.id);
    await sis("viaDistrict", serviceDistrictId);
    await sis("stray", strayDistrictId);

    app = Fastify({ logger: false });
    registerPlatformIntegrationRoutes(app, db);
    registerInternalReportsRoutes(app as any, db);
    await app.ready();
    admin = { authorization: `Bearer ${await signJWT({ sub: OPERATOR, role: "PLATFORM_ADMIN" } as any)}` };
  });

  afterAll(async () => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
    await app?.close();
    if (db) {
      await db.execute(sql`DELETE FROM enterprise_sis_connections WHERE vendor = ${VENDOR}`);
      await db.execute(sql`DELETE FROM tenant_service_districts WHERE id = ${serviceDistrictId}::uuid`);
    }
    await teardown?.();
  });

  it("tenant detail: direct and district-mapped SIS rows, each under the right tenant", async () => {
    const direct = await app.inject({ url: `/api/platform/integrations/tenants/${tenantDirect.id}`, headers: admin });
    expect(direct.statusCode).toBe(200);
    const directSis = direct.json().items.filter((i: any) => i.source === "sis");
    expect(directSis).toHaveLength(1);
    expect(directSis[0]).toMatchObject({
      connectionId: ids.direct,
      tenantId: tenantDirect.id,
      tenantResolution: "tenant",
      districtId: tenantDirect.id,
    });

    const owner = await app.inject({ url: `/api/platform/integrations/tenants/${tenantOwner.id}`, headers: admin });
    expect(owner.statusCode).toBe(200);
    const ownerSis = owner.json().items.filter((i: any) => i.source === "sis");
    expect(ownerSis).toHaveLength(1);
    expect(ownerSis[0]).toMatchObject({
      connectionId: ids.viaDistrict,
      tenantId: tenantOwner.id,
      tenantResolution: "district",
      districtId: serviceDistrictId,
    });
    expect(owner.json().total).toBe(1);
    capture("d1-integration-tenant-detail.200", owner.statusCode, owner.json());

    // The stray district id is not a tenant: no tenant detail for it.
    const stray = await app.inject({ url: `/api/platform/integrations/tenants/${strayDistrictId}`, headers: admin });
    expect(stray.statusCode).toBe(404);
  });

  it("provider view: resolved rows grouped by their real tenant, unresolved counted, never a tenant", async () => {
    const res = await app.inject({ url: `/api/platform/integrations/providers/${VENDOR}/tenants`, headers: admin });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    capture("d1-integration-provider-tenants.200", res.statusCode, body);
    const tenantIds = body.items.map((i: any) => i.tenantId).sort();
    expect(tenantIds).toEqual([tenantDirect.id, tenantOwner.id].sort());
    expect(tenantIds).not.toContain(serviceDistrictId);
    expect(tenantIds).not.toContain(strayDistrictId);
    expect(body.total).toBe(2);
    expect(body.unresolvedConnections).toBe(1);
    const owner = body.items.find((i: any) => i.tenantId === tenantOwner.id);
    expect(owner.tenantName).toBe("D1 SIS owner");
    expect(owner.connections).toBe(1);
  });

  it("internal SIS health counts a district-mapped connection for its owning tenant", async () => {
    const headers = { authorization: "Bearer d1-internal-token" };
    const owner = await app.inject({ url: `/api/internal/reports/sis-health?tenantId=${tenantOwner.id}`, headers });
    expect(owner.statusCode).toBe(200);
    expect(owner.json().sisStatus).not.toBe("not_connected");
    const direct = await app.inject({ url: `/api/internal/reports/sis-health?tenantId=${tenantDirect.id}`, headers });
    expect(direct.json().sisStatus).not.toBe("not_connected");
    const none = await app.inject({ url: `/api/internal/reports/sis-health?tenantId=${randomUUID()}`, headers });
    expect(none.json().sisStatus).toBe("not_connected");
  });
});
