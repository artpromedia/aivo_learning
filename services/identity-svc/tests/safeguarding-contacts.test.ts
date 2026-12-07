/** DB-08 on real Postgres: naming and revoking a school's safeguarding contacts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { cleanupTenants } from "./cleanup-tenants.js";

const SKIP = !process.env.DATABASE_URL;
if (SKIP && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error("DATABASE_URL is required for safeguarding certification");
}

async function tokenFor(user: any, tenantId: string, schoolId?: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: user.id, tenantId, role: user.role, email: user.email, name: user.name, ...(schoolId ? { schoolId } : {}) } as any);
}

test("a school admin names, lists and revokes safeguarding contacts; only own active staff", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, schools, users, schoolSafeguardingContacts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { registerSafeguardingContactRoutes } = await import("../src/routes/safeguarding-contacts");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerSafeguardingContactRoutes(app);
  await app.ready();
  const created: string[] = [];
  try {
    const tag = crypto.randomBytes(4).toString("hex");
    const [tenant] = await db.insert(tenants).values({ name: `SG ${tag}`, type: "B2B_DISTRICT" } as any).returning();
    const [other] = await db.insert(tenants).values({ name: `SG other ${tag}`, type: "B2B_DISTRICT" } as any).returning();
    created.push(tenant.id, other.id);
    const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: "North" } as any).returning();
    const mk = async (tenantId: string, role: string, label: string, extra: object = {}) =>
      (await db.insert(users).values({ tenantId, role, name: label, email: `sg-${label}-${tag}@example.com`, ...extra } as any).returning())[0];
    const admin = await mk(tenant.id, "SCHOOL_ADMIN", "admin", { schoolId: school.id });
    const counselor = await mk(tenant.id, "COUNSELOR", "counselor");
    const parent = await mk(tenant.id, "PARENT", "parent");
    const foreign = await mk(other.id, "TEACHER", "foreign");
    const headers = { authorization: `Bearer ${await tokenFor(admin, tenant.id, school.id)}` };

    const named = await app.inject({ method: "POST", url: "/api/school/safeguarding-contacts", headers, payload: { userId: counselor.id, role: "counselor" } });
    assert.equal(named.statusCode, 201, named.body);
    const again = await app.inject({ method: "POST", url: "/api/school/safeguarding-contacts", headers, payload: { userId: counselor.id, role: "counselor" } });
    assert.equal(again.json().alreadyNamed, true);
    for (const userId of [parent.id, foreign.id]) {
      const r = await app.inject({ method: "POST", url: "/api/school/safeguarding-contacts", headers, payload: { userId, role: "designated_reporter" } });
      assert.equal(r.statusCode, 422, r.body);
    }
    const bad = await app.inject({ method: "POST", url: "/api/school/safeguarding-contacts", headers, payload: { userId: counselor.id, role: "principal" } });
    assert.equal(bad.statusCode, 400);

    const list = await app.inject({ method: "GET", url: "/api/school/safeguarding-contacts", headers });
    assert.deepEqual(list.json().contacts.map((c: any) => [c.userId, c.role]), [[counselor.id, "counselor"]]);

    const id = named.json().id;
    const revoked = await app.inject({ method: "DELETE", url: `/api/school/safeguarding-contacts/${id}`, headers });
    assert.equal(revoked.statusCode, 200, revoked.body);
    const [row] = await db.select().from(schoolSafeguardingContacts).where(eq(schoolSafeguardingContacts.id, id));
    assert.ok(row.revokedAt);
    assert.equal(row.revokedBy, admin.id);
    const afterList = await app.inject({ method: "GET", url: "/api/school/safeguarding-contacts", headers });
    assert.equal(afterList.json().contacts.length, 0);
    const officer = await app.inject({ method: "POST", url: "/api/school/safeguarding-contacts", headers, payload: { userId: admin.id, role: "records_officer" } });
    assert.equal(officer.statusCode, 201, officer.body);
    const exported = await app.inject({ method: "GET", url: "/api/school/safeguarding-contacts/access-list", headers });
    assert.equal(exported.statusCode, 200, exported.body);
    assert.deepEqual(exported.json(), { schoolId: school.id, contacts: [{ name: "admin", position: "records_officer" }] });
    const denied = await app.inject({ method: "GET", url: "/api/school/safeguarding-contacts/access-list",
      headers: { authorization: `Bearer ${await tokenFor(parent, tenant.id, school.id)}` } });
    assert.equal(denied.statusCode, 403);
    const twice = await app.inject({ method: "DELETE", url: `/api/school/safeguarding-contacts/${id}`, headers });
    assert.equal(twice.statusCode, 404);
  } finally {
    await app.close();
    await cleanupTenants(db, created);
    await closeDb(db);
  }
});
