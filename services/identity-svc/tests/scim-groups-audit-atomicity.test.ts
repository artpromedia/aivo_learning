/**
 * X24 — SCIM GROUP writes and their audit rows commit together.
 *
 * The group routes used to commit the class mapping / membership change
 * first and then append the audit row best-effort, swallowing a failure: a
 * class an IdP created or re-staffed could exist with no audit row. The user
 * routes already wrote the audit row in the mutation's transaction; the group
 * routes now do the same, a refused PatchOp rolls back the operations before
 * it, and a refusal that writes nothing (DELETE) fails the request when its
 * audit row cannot be written.
 *
 * admin_audit_log.ip_address is varchar(45): an over-long forwarded address
 * makes the append itself fail, with no mocking (the same lever
 * scim-users.test.ts uses). DB-backed; skips without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const PATCH_OP = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
const GROUP_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:Group";
const UNAUDITABLE = { "x-forwarded-for": "f".repeat(80) };

async function setup() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, schools, classrooms, users, scimTokens, staffAssignments, scimUnmappedGroups, adminAuditLog } =
    await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { registerScimRoutes } = await import("../src/routes/scim");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerScimRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `SCIM Group Audit ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const plain = `scim_${crypto.randomBytes(24).toString("base64url")}`;
  await db.insert(scimTokens).values({
    tenantId: tenant.id,
    tokenHash: crypto.createHash("sha256").update(plain).digest("hex"),
    name: "test-token",
    prefix: plain.slice(0, 10),
    createdBy: null,
  } as any);
  const schoolName = `Lincoln ${stamp}`;
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: schoolName } as any).returning();
  const mkTeacher = async () => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `teacher-${stamp}-${crypto.randomBytes(2).toString("hex")}@scim.test`,
        name: `Teacher ${stamp}`,
        role: "TEACHER",
        emailVerified: true,
      } as any)
      .returning();
    return u;
  };
  const headers = (extra: Record<string, string> = {}) => ({
    authorization: `Bearer ${plain}`,
    "content-type": "application/scim+json",
    ...extra,
  });
  const classroomsOf = async () => db.select().from(classrooms).where(eq(classrooms.schoolId, school.id));
  const readClass = async (id: string) => (await db.select().from(classrooms).where(eq(classrooms.id, id)))[0];
  const assignments = async (userId: string) =>
    db.select().from(staffAssignments).where(and(eq(staffAssignments.userId, userId), eq(staffAssignments.schoolId, school.id)));
  const audits = async (action: string) =>
    db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.tenantId, tenant.id), eq(adminAuditLog.action, action)));
  const unmapped = async () => db.select().from(scimUnmappedGroups).where(eq(scimUnmappedGroups.tenantId, tenant.id));
  const close = async () => {
    const { closeDb } = await import("@aivo/db");
    await app.close();
    await closeDb(db);
  };
  return { app, db, tenant, school, schoolName, mkTeacher, headers, classroomsOf, readClass, assignments, audits, unmapped, close };
}

test("POST /scim/v2/Groups: an audit failure leaves no class, no staffing and no unmapped record; a retry lands both once", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    const teacher = await t.mkTeacher();
    const displayName = `Class: ${t.schoolName} / Period 1`;
    const payload = { schemas: [GROUP_SCHEMA], displayName, members: [{ value: teacher.id }] };

    const refused = await t.app.inject({ method: "POST", url: "/scim/v2/Groups", headers: t.headers(UNAUDITABLE), payload });
    assert.equal(refused.statusCode, 500, refused.body);
    assert.match(refused.headers["content-type"] as string, /scim\+json/);
    assert.equal(/insert into|Failed query|admin_audit_log/i.test(refused.body), false, "no query text reaches the IdP");
    assert.deepEqual(await t.classroomsOf(), [], "no class without its audit row");
    assert.deepEqual(await t.assignments(teacher.id), [], "no staffing without its audit row");
    assert.equal((await t.audits("SCIM_GROUP_MAPPED")).length, 0);

    const unknownSchool = await t.app.inject({
      method: "POST",
      url: "/scim/v2/Groups",
      headers: t.headers(UNAUDITABLE),
      payload: { schemas: [GROUP_SCHEMA], displayName: "Class: Nowhere High / Period 1" },
    });
    assert.equal(unknownSchool.statusCode, 500, unknownSchool.body);
    assert.deepEqual(await t.unmapped(), [], "no unmapped record without its audit row");
    assert.equal((await t.audits("SCIM_GROUP_UNMAPPED")).length, 0);

    const ok = await t.app.inject({ method: "POST", url: "/scim/v2/Groups", headers: t.headers(), payload });
    assert.equal(ok.statusCode, 201, ok.body);
    const [created] = await t.classroomsOf();
    assert.equal(created.teacherId, teacher.id);
    assert.equal((await t.assignments(teacher.id)).length, 1);
    const mapped = await t.audits("SCIM_GROUP_MAPPED");
    assert.equal(mapped.length, 1);
    assert.equal(mapped[0].resourceId, created.id);
  } finally {
    await t.close();
  }
});

test("PATCH /scim/v2/Groups/:id: an audit failure rolls every operation back; a refused operation rolls back the ones before it", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    const first = await t.mkTeacher();
    const second = await t.mkTeacher();
    const created = await t.app.inject({
      method: "POST",
      url: "/scim/v2/Groups",
      headers: t.headers(),
      payload: { schemas: [GROUP_SCHEMA], displayName: `Class: ${t.schoolName} / Period 2`, members: [{ value: first.id }] },
    });
    assert.equal(created.statusCode, 201, created.body);
    const id = JSON.parse(created.body).id;
    const before = await t.readClass(id);

    const unaudited = await t.app.inject({
      method: "PATCH",
      url: `/scim/v2/Groups/${id}`,
      headers: t.headers(UNAUDITABLE),
      payload: {
        schemas: [PATCH_OP],
        Operations: [
          { op: "add", path: "members", value: [{ value: second.id }] },
          { op: "replace", path: "displayName", value: `Class: ${t.schoolName} / Renamed` },
        ],
      },
    });
    assert.equal(unaudited.statusCode, 500, unaudited.body);
    assert.deepEqual(await t.readClass(id), before, "rename and membership rolled back");
    assert.deepEqual(await t.assignments(second.id), [], "no unaudited staffing");
    assert.equal((await t.audits("SCIM_GROUP_PATCHED")).length, 0);

    // The second operation is refused after the first applied: nothing stays.
    const partial = await t.app.inject({
      method: "PATCH",
      url: `/scim/v2/Groups/${id}`,
      headers: t.headers(),
      payload: {
        schemas: [PATCH_OP],
        Operations: [
          { op: "add", path: "members", value: [{ value: second.id }] },
          { op: "replace", path: "displayName", value: "not the class convention" },
        ],
      },
    });
    assert.equal(partial.statusCode, 400, partial.body);
    assert.equal(JSON.parse(partial.body).scimType, "invalidValue");
    assert.deepEqual(await t.readClass(id), before);
    assert.deepEqual(await t.assignments(second.id), [], "the applied add rolled back with the refusal");

    const unsupported = await t.app.inject({
      method: "PATCH",
      url: `/scim/v2/Groups/${id}`,
      headers: t.headers(),
      payload: {
        schemas: [PATCH_OP],
        Operations: [
          { op: "remove", path: `members[value eq "${first.id}"]` },
          { op: "move", path: "members" },
        ],
      },
    });
    assert.equal(unsupported.statusCode, 400, unsupported.body);
    assert.equal(JSON.parse(unsupported.body).scimType, "invalidPath");
    assert.equal((await t.readClass(id)).teacherId, first.id, "the applied remove rolled back with the refusal");
    assert.equal((await t.assignments(first.id))[0].removedAt, null);

    const ok = await t.app.inject({
      method: "PATCH",
      url: `/scim/v2/Groups/${id}`,
      headers: t.headers(),
      payload: { schemas: [PATCH_OP], Operations: [{ op: "add", path: "members", value: [{ value: second.id }] }] },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal((await t.assignments(second.id)).length, 1);
    assert.equal((await t.audits("SCIM_GROUP_PATCHED")).length, 1);
  } finally {
    await t.close();
  }
});

test("PUT /scim/v2/Groups/:id: an audit failure keeps the teacher of record", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    const first = await t.mkTeacher();
    const second = await t.mkTeacher();
    const created = await t.app.inject({
      method: "POST",
      url: "/scim/v2/Groups",
      headers: t.headers(),
      payload: { schemas: [GROUP_SCHEMA], displayName: `Class: ${t.schoolName} / Period 3`, members: [{ value: first.id }] },
    });
    const id = JSON.parse(created.body).id;
    const payload = { schemas: [GROUP_SCHEMA], displayName: `Class: ${t.schoolName} / Period 3`, members: [{ value: second.id }] };

    const unaudited = await t.app.inject({ method: "PUT", url: `/scim/v2/Groups/${id}`, headers: t.headers(UNAUDITABLE), payload });
    assert.equal(unaudited.statusCode, 500, unaudited.body);
    assert.equal((await t.readClass(id)).teacherId, first.id, "the clear and re-apply rolled back");
    assert.deepEqual(await t.assignments(second.id), []);
    assert.equal((await t.audits("SCIM_GROUP_REPLACED")).length, 0);

    const ok = await t.app.inject({ method: "PUT", url: `/scim/v2/Groups/${id}`, headers: t.headers(), payload });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal((await t.readClass(id)).teacherId, second.id);
    assert.equal((await t.audits("SCIM_GROUP_REPLACED")).length, 1);
  } finally {
    await t.close();
  }
});

test("DELETE /scim/v2/Groups/:id: an unrecorded refusal fails the request; a recorded one is the 400", { skip: SKIP }, async () => {
  const t = await setup();
  try {
    for (const id of ["TEACHER", crypto.randomUUID()]) {
      const unaudited = await t.app.inject({ method: "DELETE", url: `/scim/v2/Groups/${id}`, headers: t.headers(UNAUDITABLE) });
      assert.equal(unaudited.statusCode, 500, `${id}: ${unaudited.body}`);
      const refused = await t.app.inject({ method: "DELETE", url: `/scim/v2/Groups/${id}`, headers: t.headers() });
      assert.equal(refused.statusCode, 400, refused.body);
      assert.equal(JSON.parse(refused.body).scimType, "mutability");
    }
    assert.equal((await t.audits("SCIM_GROUP_DELETE_REFUSED")).length, 2);
  } finally {
    await t.close();
  }
});
