/**
 * D-25 (docs/qa/acceptance-ledger.md): a classroom roster write whose ids the
 * teacher-link sync cannot use returns them as `teacherLinkRejected` and
 * records them in the operation's audit details, instead of dropping them.
 * Real Postgres on DATABASE_URL (the in-memory classroom store skips link sync).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";

const SKIP = !process.env.DATABASE_URL;

test("D-25: roster ids the link sync rejects are returned and audited", { skip: SKIP }, async () => {
  const { createDb, closeDb, tenants, schools, users, adminAuditLog } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { and, eq } = await import("drizzle-orm");
  const { registerClassroomRoutes } = await import("../src/routes/classrooms.js");
  const { PostgresClassroomStore } = await import("../src/stores/classroom-store.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  try {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const [tenant] = await db.insert(tenants).values({ name: `D25 ${stamp}`, type: "B2B_SCHOOL" } as any).returning();
    const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `D25 Campus ${stamp}` } as any).returning();
    const [admin] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "D25 Admin", role: "SCHOOL_ADMIN", email: `d25-admin-${stamp}@aivo.dev`, schoolId: school.id } as any)
      .returning();
    const [teacher] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "D25 Teacher", role: "TEACHER", email: `d25-teacher-${stamp}@aivo.dev`, schoolId: school.id } as any)
      .returning();
    registerClassroomRoutes(app, db, new PostgresClassroomStore(db));
    await app.ready();
    const token = await signJWT({ sub: admin.id, role: "SCHOOL_ADMIN", email: admin.email, tenantId: tenant.id, name: "D25 Admin" } as any);
    const headers = { Authorization: `Bearer ${token}` };

    const created = await app.inject({
      method: "POST",
      url: `/admin/schools/${school.id}/classrooms`,
      headers,
      payload: { name: "Room D25", grade: "4", teacherIds: [teacher.id] },
    });
    assert.equal(created.statusCode, 201, created.body);
    const cls = created.json() as { id: string };

    const roster = await app.inject({
      method: "POST",
      url: `/admin/schools/${school.id}/classrooms/${cls.id}/roster`,
      headers,
      payload: { addLearnerIds: ["not-a-learner-uuid"] },
    });
    assert.equal(roster.statusCode, 200, roster.body);
    assert.deepEqual(roster.json().teacherLinkRejected, [{ kind: "learner", id: "not-a-learner-uuid", reason: "invalid_id" }]);

    const audits = await db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.tenantId, tenant.id), eq(adminAuditLog.action, "classroom_roster_changed")));
    assert.equal(audits.length, 1);
    assert.deepEqual((audits[0].details as any).teacherLinkRejected, [
      { kind: "learner", id: "not-a-learner-uuid", reason: "invalid_id" },
    ]);
  } finally {
    await app.close();
    await closeDb(db);
  }
});
