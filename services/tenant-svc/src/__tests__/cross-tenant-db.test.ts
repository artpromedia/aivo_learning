/**
 * DB-backed cross-tenant isolation tests for the district hierarchy.
 *
 * Proves the per-row tenant-ownership enforcement (assertDistrictOwned) added
 * to every district/school/class/roster write and read:
 *   - a district_admin of tenant A cannot create a school/class or import a
 *     roster into tenant B's district, and cannot read tenant B's schools;
 *   - GET /api/districts is tenant-filtered (no cross-tenant enumeration);
 *   - platform_admin legitimately operates across tenants.
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips cleanly without a
 * DB (same convention as the other db-backed suites).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { createDb } from "@aivo/db";
import { buildApp } from "../server.js";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const describeIf = URL ? describe : describe.skip;

type Ctx = { actorId: string; actorRole: string; tenant?: { tenantId: string; role: string }; requestId: string };

function platform(): Ctx {
  return { actorId: "admin-1", actorRole: "platform_admin", requestId: "rq" };
}
function districtAdmin(tenantId: string): Ctx {
  return { actorId: "da-" + tenantId, actorRole: "district_admin", tenant: { tenantId, role: "district_admin" }, requestId: "rq" };
}

describeIf("tenant-svc cross-tenant DB isolation", () => {
  let app: FastifyInstance;
  let db: ReturnType<typeof createDb>;
  let current: Ctx = platform();
  let tenantA = "";
  let tenantB = "";
  let districtA = "";
  let districtB = "";

  beforeAll(async () => {
    db = createDb(URL);
    app = await buildApp({ skipAuth: true, db });
    app.addHook("onRequest", async (req) => {
      (req as { enterpriseContext?: unknown }).enterpriseContext = current;
    });
    await app.ready();

    // Two tenants each provision their own district (as platform admin, on
    // behalf of a specific tenant via the body tenantId).
    tenantA = crypto.randomUUID();
    tenantB = crypto.randomUUID();
    current = platform();
    const ra = await app.inject({ method: "POST", url: "/api/districts", payload: { name: "District A", tenantId: tenantA } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    districtA = (ra.json() as any).id;
    const rb = await app.inject({ method: "POST", url: "/api/districts", payload: { name: "District B", tenantId: tenantB } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    districtB = (rb.json() as any).id;
  });

  afterAll(async () => {
    await db.execute(sql`DELETE FROM tenant_service_schools WHERE district_id IN (${districtA}, ${districtB})`);
    await db.execute(sql`DELETE FROM tenant_service_districts WHERE id IN (${districtA}, ${districtB})`);
    await app.close();
  });

  afterEach(() => {
    current = platform();
  });

  it("stamps the owning tenant on a provisioned district", async () => {
    const [row] = (await db.execute(
      sql`SELECT tenant_id FROM tenant_service_districts WHERE id = ${districtA}`,
    )) as unknown as Array<{ tenant_id: string }>;
    expect(row.tenant_id).toBe(tenantA);
  });

  it("district A admin CANNOT create a school in district B", async () => {
    current = districtAdmin(tenantA);
    const res = await app.inject({
      method: "POST",
      url: `/api/districts/${districtB}/schools`,
      payload: { name: "Sneaky School" },
    });
    expect(res.statusCode).toBe(404);
    // And nothing was written.
    const [{ count }] = (await db.execute(
      sql`SELECT count(*)::int AS count FROM tenant_service_schools WHERE district_id = ${districtB}`,
    )) as unknown as Array<{ count: number }>;
    expect(count).toBe(0);
  });

  it("district A admin CAN create a school in their own district", async () => {
    current = districtAdmin(tenantA);
    const res = await app.inject({
      method: "POST",
      url: `/api/districts/${districtA}/schools`,
      payload: { name: "Legit School" },
    });
    expect(res.statusCode).toBe(201);
  });

  it("district A admin CANNOT read district B's schools", async () => {
    current = districtAdmin(tenantA);
    const res = await app.inject({ method: "GET", url: `/api/districts/${districtB}/schools` });
    expect(res.statusCode).toBe(404);
  });

  it("GET /api/districts is tenant-filtered", async () => {
    current = districtAdmin(tenantA);
    const res = await app.inject({ method: "GET", url: "/api/districts" });
    expect(res.statusCode).toBe(200);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const districts = (res.json() as any).districts as Array<{ id: string; tenantId: string }>;
    expect(districts.every((d) => d.tenantId === tenantA)).toBe(true);
    expect(districts.some((d) => d.id === districtB)).toBe(false);
  });

  it("platform admin sees districts across tenants", async () => {
    current = platform();
    const res = await app.inject({ method: "GET", url: "/api/districts" });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const districts = (res.json() as any).districts as Array<{ id: string }>;
    const ids = districts.map((d) => d.id);
    expect(ids).toContain(districtA);
    expect(ids).toContain(districtB);
  });

  it("district A admin CANNOT import a roster into district B", async () => {
    current = districtAdmin(tenantA);
    const res = await app.inject({
      method: "POST",
      url: "/api/rosters/import",
      payload: { districtId: districtB, schools: [], teachers: [], students: [], classes: [], enrollments: [] },
    });
    expect(res.statusCode).toBe(404);
  });
});
