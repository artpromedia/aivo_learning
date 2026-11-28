/**
 * D-26 (docs/qa/acceptance-ledger.md): creating a district classroom with a
 * learner id that is a valid UUID but names no learner never answers with a
 * raw 500 from the learner_teachers foreign key. The id is reported as
 * rejected, gets no link and no enrollment; a foreign-key violation that
 * still reaches the route (a learner deleted mid-request) is a typed 409.
 * Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";

const SKIP = !process.env.DATABASE_URL;

async function setup(dbOverride?: (db: any) => any) {
  const { createDb, tenants, users, schools } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin");
  const { registerDistrictRoutes } = await import("../src/routes/district");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [district] = await db.insert(tenants).values({ name: `D26 District ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [admin] = await db
    .insert(users)
    .values({ email: `d26-da-${stamp}@aivo.test`, name: "Dana", role: "DISTRICT_ADMIN", tenantId: district.id } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({ email: `d26-t-${stamp}@aivo.test`, name: "Terry", role: "TEACHER", tenantId: district.id } as any)
    .returning();
  const [school] = await db.insert(schools).values({ tenantId: district.id, name: `D26 School ${stamp}` } as any).returning();
  const app = Fastify();
  (app as any).db = dbOverride ? dbOverride(db) : db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await app.ready();
  const token = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", email: admin.email, name: admin.name, tenantId: district.id } as any);
  const create = (payload: Record<string, unknown>) =>
    app.inject({
      method: "POST",
      url: "/api/district/classrooms",
      headers: { authorization: `Bearer ${token}` },
      payload: { schoolId: school.id, name: `Room ${stamp}`, ...payload },
    });
  return { db, app, teacher, create };
}

test("D-26: a nonexistent learner UUID is rejected, not a 500, with a teacher on the class", { skip: SKIP }, async () => {
  const { closeDb, learnerTeachers, classroomEnrollments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const s = await setup();
  const ghost = randomUUID();
  try {
    const res = await s.create({ teacherId: s.teacher.id, learnerIds: [ghost] });
    assert.ok(res.statusCode === 200 || res.statusCode === 201, res.body);
    const body = res.json();
    assert.deepEqual(body.teacherLinkRejected, [{ kind: "learner", id: ghost, reason: "not_found" }]);
    const links = await s.db.select().from(learnerTeachers).where(eq(learnerTeachers.learnerId, ghost));
    assert.equal(links.length, 0);
    const enrolled = await s.db.select().from(classroomEnrollments).where(eq(classroomEnrollments.classroomId, body.classroom.id));
    assert.equal(enrolled.length, 0);
  } finally {
    await s.app.close();
    await closeDb(s.db);
  }
});

test("D-26: a nonexistent learner UUID without a teacher creates the class with no enrollment", { skip: SKIP }, async () => {
  const { closeDb, classroomEnrollments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const s = await setup();
  try {
    const res = await s.create({ learnerIds: [randomUUID()] });
    assert.ok(res.statusCode === 200 || res.statusCode === 201, res.body);
    const enrolled = await s.db.select().from(classroomEnrollments).where(eq(classroomEnrollments.classroomId, res.json().classroom.id));
    assert.equal(enrolled.length, 0);
  } finally {
    await s.app.close();
    await closeDb(s.db);
  }
});

test("D-26: a foreign-key violation that reaches the route is a typed 409, not a raw 500", { skip: SKIP }, async () => {
  const { closeDb } = await import("@aivo/db");
  const fkError = Object.assign(new Error("insert or update on table violates foreign key constraint"), {
    cause: { code: "23503" },
  });
  // The roster's learner disappears mid-request: the transaction fails on the FK.
  const s = await setup((db) =>
    new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "transaction") return async () => Promise.reject(fkError);
        return Reflect.get(target, prop, receiver);
      },
    }),
  );
  try {
    const res = await s.create({ teacherId: s.teacher.id, learnerIds: [randomUUID()] });
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "roster_learner_not_found");
  } finally {
    await s.app.close();
    await closeDb(s.db);
  }
});
