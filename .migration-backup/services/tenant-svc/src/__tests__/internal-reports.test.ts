/**
 * /api/internal/reports/tenants — service-token auth, fail-closed behavior,
 * and the tenant/school universe shape (one row per school; school-less
 * tenants appear once with schoolId === tenantId).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { tenants, schools } from "@aivo/db";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";

const T_DISTRICT = "11111111-1111-4111-8111-111111111111";
const T_FAMILY = "22222222-2222-4222-8222-222222222222";
const T_SUSPENDED = "33333333-3333-4333-8333-333333333333";
const SCHOOL_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SCHOOL_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** Minimal thenable drizzle stub: canned rows keyed by table object. */
function fakeDb(rowsByTable: Map<unknown, unknown[]>) {
  return {
    select() {
      const q: any = {
        _rows: [] as unknown[],
        from(table: unknown) {
          q._rows = rowsByTable.get(table) ?? [];
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(q._rows).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

function seededDb() {
  const created = new Date("2025-01-05T00:00:00.000Z");
  return fakeDb(
    new Map<unknown, unknown[]>([
      [
        tenants,
        [
          { id: T_DISTRICT, name: "Springfield USD", createdAt: created, status: "active" },
          { id: T_FAMILY, name: "Harbor Family", createdAt: created, status: "active" },
          { id: T_SUSPENDED, name: "Closed Org", createdAt: created, status: "suspended" },
        ],
      ],
      [
        schools,
        [
          { id: SCHOOL_A, tenantId: T_DISTRICT, name: "Northside Elementary", createdAt: created },
          { id: SCHOOL_B, tenantId: T_DISTRICT, name: "Southside Middle", createdAt: created },
        ],
      ],
    ]),
  );
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  registerInternalReportsRoutes(app as any, db);
  await app.ready();
  return app;
}

describe("GET /api/internal/reports/tenants", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("401s without the service token", async () => {
    const app = await appWith(seededDb());
    const res = await app.inject({ method: "GET", url: "/api/internal/reports/tenants" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("503s fail-closed when INTERNAL_SERVICE_TOKEN is not configured", async () => {
    delete process.env.INTERNAL_SERVICE_TOKEN;
    const app = await appWith(seededDb());
    const res = await app.inject({
      method: "GET",
      url: "/api/internal/reports/tenants",
      headers: { authorization: "Bearer anything" },
    });
    expect(res.statusCode).toBe(503);
    await app.close();
  });

  it("503s fail-closed without a database (never invents rows)", async () => {
    const app = await appWith(null);
    const res = await app.inject({
      method: "GET",
      url: "/api/internal/reports/tenants",
      headers: { authorization: "Bearer unit-test-token" },
    });
    expect(res.statusCode).toBe(503);
    await app.close();
  });

  it("emits one row per school, one row for school-less tenants, none for inactive", async () => {
    const app = await appWith(seededDb());
    const res = await app.inject({
      method: "GET",
      url: "/api/internal/reports/tenants",
      headers: { authorization: "Bearer unit-test-token" },
    });
    expect(res.statusCode).toBe(200);
    const { rows } = res.json() as { rows: { tenantId: string; schoolId: string; name: string; districtId: string }[] };
    expect(rows).toHaveLength(3); // 2 schools + 1 school-less family tenant
    const bySchool = new Map(rows.map((r) => [r.schoolId, r]));
    expect(bySchool.get(SCHOOL_A)?.name).toBe("Northside Elementary");
    expect(bySchool.get(SCHOOL_A)?.tenantId).toBe(T_DISTRICT);
    expect(bySchool.get(SCHOOL_A)?.districtId).toBe(T_DISTRICT);
    expect(bySchool.get(T_FAMILY)?.name).toBe("Harbor Family");
    expect(rows.some((r) => r.tenantId === T_SUSPENDED)).toBe(false);
    await app.close();
  });
});
