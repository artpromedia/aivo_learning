/**
 * GET /api/admin/tenants serves two callers (owner decision "restore
 * tenants, keep retirement"):
 *
 *  - platform tenant management: a platform role holding the canonical
 *    `tenants.read` capability lists and searches EVERY tenant;
 *  - the district directory: a district admin sees only its own tenant.
 *
 * An impersonated (legacy) or view-session token never gets the platform
 * branch, and a narrowed staff bag without tenants.read is refused with the
 * typed capability denial. Against a real Postgres via Fastify.inject;
 * skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

test("tenant directory: platform staff search across tenants, a district admin sees its own", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerAdminRoutes } = await import("../src/routes/admin.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerAdminRoutes(app);

  const tag = `TDIR${crypto.randomBytes(4).toString("hex")}`;
  try {
    const [districtA, districtB, platformHome] = await db
      .insert(dbm.tenants)
      .values([
        { name: `${tag} Alpha District`, type: "B2B_DISTRICT" },
        { name: `${tag} Beta District`, type: "B2B_DISTRICT" },
        { name: `${tag} Platform`, type: "B2B_DISTRICT" },
      ])
      .returning();
    const [districtAdmin, operator, teacher] = await db
      .insert(dbm.users)
      .values([
        { tenantId: districtA.id, name: "District A Admin", email: `${tag}-da@aivo.test`, role: "DISTRICT_ADMIN" },
        { tenantId: platformHome.id, name: "Platform Operator", email: `${tag}-op@aivo.test`, role: "PLATFORM_ADMIN" },
        { tenantId: districtA.id, name: "Teacher", email: `${tag}-t@aivo.test`, role: "TEACHER" },
      ])
      .returning();
    const sid = crypto.randomUUID();
    const bearer = (claims: Record<string, unknown>) => signJWT({ token_use: "access", sid, ...claims } as any, "5m");
    const list = async (token: string) =>
      app.inject({
        method: "GET",
        url: `/api/admin/tenants?search=${tag}`,
        headers: { authorization: `Bearer ${token}` },
      });

    // Platform tenant management: every tenant matching the search.
    const platform = await list(
      await bearer({ sub: operator.id, role: "PLATFORM_ADMIN", tenantId: platformHome.id }),
    );
    assert.equal(platform.statusCode, 200, platform.body);
    const all = platform.json() as { tenants: Array<{ id: string }>; total: number };
    assert.equal(all.total, 3);
    assert.deepEqual(
      all.tenants.map((t) => t.id).sort(),
      [districtA.id, districtB.id, platformHome.id].sort(),
    );

    // District directory: the same search shows only the admin's own tenant.
    const district = await list(
      await bearer({ sub: districtAdmin.id, role: "DISTRICT_ADMIN", tenantId: districtA.id }),
    );
    assert.equal(district.statusCode, 200, district.body);
    const own = district.json() as { tenants: Array<{ id: string }>; total: number };
    assert.equal(own.total, 1);
    assert.deepEqual(own.tenants.map((t) => t.id), [districtA.id]);

    // A narrowed staff bag without tenants.read: typed capability denial.
    const narrowed = await list(
      await bearer({ sub: operator.id, role: "SUPPORT", tenantId: platformHome.id, permissions: ["support:read"] }),
    );
    assert.equal(narrowed.statusCode, 403);
    assert.deepEqual(narrowed.json(), {
      error: "forbidden",
      required_capability: "tenants.read",
      reason: "missing_permission",
    });

    // A legacy impersonated token carrying a platform role is refused by the
    // capability decision itself…
    const impersonated = await list(
      await bearer({ sub: operator.id, role: "PLATFORM_ADMIN", tenantId: platformHome.id, impersonatedBy: crypto.randomUUID() }),
    );
    assert.equal(impersonated.statusCode, 403);
    assert.equal(impersonated.json().reason, "impersonated_token");

    // …and a view-session token (customer role, imp) never reaches the
    // platform branch: the district directory refuses it.
    const viewSession = await list(
      await bearer({
        sub: teacher.id,
        role: "TEACHER",
        tenantId: districtA.id,
        imp: true,
        act: operator.id,
        imp_sid: crypto.randomUUID(),
        imp_exp: Math.floor(Date.now() / 1000) + 300,
      }),
    );
    assert.equal(viewSession.statusCode, 403);
    assert.deepEqual(viewSession.json(), { error: "forbidden" });

    // An impersonated district admin cannot use the district branch either.
    const impersonatedDistrict = await list(
      await bearer({ sub: districtAdmin.id, role: "DISTRICT_ADMIN", tenantId: districtA.id, impersonatedBy: operator.id }),
    );
    assert.equal(impersonatedDistrict.statusCode, 403);
    assert.deepEqual(impersonatedDistrict.json(), { error: "forbidden" });

    const missing = await app.inject({ method: "GET", url: "/api/admin/tenants" });
    assert.equal(missing.statusCode, 401);
  } finally {
    await app.close();
    await (db as any).$client?.end?.();
  }
});
