/**
 * D-25 (docs/qa/acceptance-ledger.md): a SCIM class group whose members the
 * roster cannot link records them in the group's audit row (`linkRejected`).
 * A member without a teaching or school-support role (a parent) is rejected
 * as ineligible_role and is never made staff or teacher of record. The SCIM
 * response itself stays RFC 7643 shaped. Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const GROUP_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:Group";

test("D-25: a parent in a SCIM class group is rejected, audited, and never staffs the class", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, schools, classrooms, users, scimTokens, staffAssignments, adminAuditLog } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { registerScimRoutes } = await import("../src/routes/scim");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerScimRoutes(app);
  await app.ready();
  try {
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const [tenant] = await db.insert(tenants).values({ name: `D25 SCIM ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
    const plain = `scim_${crypto.randomBytes(24).toString("base64url")}`;
    await db.insert(scimTokens).values({
      tenantId: tenant.id,
      tokenHash: crypto.createHash("sha256").update(plain).digest("hex"),
      name: "d25",
      prefix: plain.slice(0, 10),
      createdBy: null,
    } as any);
    const schoolName = `Maple ${stamp}`;
    const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: schoolName } as any).returning();
    const mk = async (role: string) =>
      (
        await db
          .insert(users)
          .values({ tenantId: tenant.id, email: `${role.toLowerCase()}-${stamp}@scim.test`, name: role, role, emailVerified: true } as any)
          .returning()
      )[0];
    const parent = await mk("PARENT");
    const teacher = await mk("TEACHER");

    const res = await app.inject({
      method: "POST",
      url: "/scim/v2/Groups",
      headers: { authorization: `Bearer ${plain}`, "content-type": "application/scim+json" },
      // The parent is listed first: before D-25 they became teacher of record.
      payload: { schemas: [GROUP_SCHEMA], displayName: `Class: ${schoolName} / Room 3`, members: [{ value: parent.id }, { value: teacher.id }] },
    });
    assert.equal(res.statusCode, 201, res.body);
    assert.equal("linkRejected" in res.json(), false, "the SCIM resource is not extended");

    const [cls] = await db.select().from(classrooms).where(eq(classrooms.schoolId, school.id));
    assert.equal(cls.teacherId, teacher.id, "the teacher, not the parent, is teacher of record");
    const parentStaff = await db
      .select()
      .from(staffAssignments)
      .where(and(eq(staffAssignments.userId, parent.id), eq(staffAssignments.schoolId, school.id)));
    assert.equal(parentStaff.length, 0, "the parent gets no staff assignment");

    const [audit] = await db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.tenantId, tenant.id), eq(adminAuditLog.action, "SCIM_GROUP_MAPPED")));
    assert.deepEqual((audit.details as any).linkRejected, [{ kind: "teacher", id: parent.id, reason: "ineligible_role" }]);
  } finally {
    await app.close();
    await closeDb(db);
  }
});
