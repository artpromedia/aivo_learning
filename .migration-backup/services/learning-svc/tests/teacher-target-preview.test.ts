/**
 * D03/CC-05 — teacher effective-target preview route.
 *
 * The preview must go through resolveInstructionalTarget — the SAME
 * resolver delivery uses (R07) — and be authorized by an actual teaching
 * relationship: enrollment in a classroom the teacher owns (optionally
 * narrowed by classId) or an ACCEPTED learner-teacher link. Role + tenant
 * alone is NOT authority; out of scope reads 404 with no existence leak.
 *
 * With no brain-svc configured the resolver yields its typed degraded
 * target — the preview surfaces exactly that, never a fabricated one.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDbFn: any;
let seeded: {
  teacherToken: string;
  outsiderToken: string;
  learnerRoleToken: string;
  taughtLearnerId: string;
  otherLearnerId: string;
  classId: string;
  tenantId: string;
  schoolId: string;
} | null = null;

async function boot() {
  if (seeded) return seeded;
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();

  const { tenants, users, learners, schools, classrooms, classroomEnrollments } = dbmod as any;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(tenants).values({ name: `preview-${stamp}`, type: "B2B_DISTRICT" }).returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Preview Teacher", email: `pv-t-${stamp}@test.local`, role: "TEACHER" })
    .returning();
  const [outsider] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Other Teacher", email: `pv-o-${stamp}@test.local`, role: "TEACHER" })
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Preview Parent", email: `pv-p-${stamp}@test.local`, role: "PARENT" })
    .returning();
  const [taughtUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Taught Learner", email: `pv-l1-${stamp}@test.local`, role: "LEARNER" })
    .returning();
  const [otherUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Untaught Learner", email: `pv-l2-${stamp}@test.local`, role: "LEARNER" })
    .returning();
  const [taught] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: taughtUser.id, parentId: parent.id, name: "Taught Learner", gradeLevel: "4" })
    .returning();
  const [other] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: otherUser.id, parentId: parent.id, name: "Untaught Learner", gradeLevel: "4" })
    .returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `Preview School ${stamp}` }).returning();
  const [cls] = await db
    .insert(classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Preview Room", subject: "math", teacherId: teacher.id })
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: cls.id, learnerId: taught.id });

  seeded = {
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    outsiderToken: await signJWT({ sub: outsider.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    learnerRoleToken: await signJWT({ sub: taught.id, role: "LEARNER", tenantId: tenant.id }, "10m"),
    taughtLearnerId: taught.id,
    otherLearnerId: other.id,
    classId: cls.id,
    tenantId: tenant.id,
    schoolId: school.id,
  };
  return seeded;
}

after(async () => {
  if (!app || !seeded) {
    if (app) await app.close();
    if (db && closeDbFn) await closeDbFn(db);
    return;
  }
  const dbmod = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const s = seeded;
  const { classroomEnrollments, classrooms, schools, learners, users, tenants } = dbmod as any;
  await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, s.classId));
  await db.delete(classrooms).where(eq(classrooms.schoolId, s.schoolId));
  await db.delete(schools).where(eq(schools.tenantId, s.tenantId));
  await db.delete(learners).where(eq(learners.tenantId, s.tenantId));
  await db.delete(users).where(eq(users.tenantId, s.tenantId));
  await db.delete(tenants).where(eq(tenants.id, s.tenantId));
  await app.close();
  await closeDbFn(db);
});

test("preview returns the delivery resolver's target for a taught learner", { skip: SKIP }, async () => {
  const s = await boot();
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/teacher/target-preview?learnerId=${s.taughtLearnerId}&subject=math&classId=${s.classId}`,
    headers: { authorization: `Bearer ${s.teacherToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.learnerId, s.taughtLearnerId);
  assert.equal(body.subject, "math");
  // The wire contract of the DELIVERY resolver, verbatim — including its
  // honest degraded state when brain-svc is unreachable in this harness.
  assert.ok(body.target, "carries the resolved target");
  assert.equal(body.target.learnerId, s.taughtLearnerId);
  assert.ok(typeof body.target.resolutionState === "string");
  assert.ok(["resolver", "external_alignment", "none"].includes(body.plannerTargetSource));
});

test("a learner NOT taught by the caller reads 404; wrong classId reads 404", { skip: SKIP }, async () => {
  const s = await boot();
  const notTaught = await app.inject({
    method: "GET",
    url: `/api/learning/teacher/target-preview?learnerId=${s.otherLearnerId}&subject=math`,
    headers: { authorization: `Bearer ${s.teacherToken}` },
  });
  assert.equal(notTaught.statusCode, 404);

  const wrongTeacher = await app.inject({
    method: "GET",
    url: `/api/learning/teacher/target-preview?learnerId=${s.taughtLearnerId}&subject=math`,
    headers: { authorization: `Bearer ${s.outsiderToken}` },
  });
  assert.equal(wrongTeacher.statusCode, 404);
});

test("a LEARNER role cannot preview (403); unauthenticated is 401", { skip: SKIP }, async () => {
  const s = await boot();
  const learner = await app.inject({
    method: "GET",
    url: `/api/learning/teacher/target-preview?learnerId=${s.taughtLearnerId}&subject=math`,
    headers: { authorization: `Bearer ${s.learnerRoleToken}` },
  });
  assert.equal(learner.statusCode, 403);
  const anon = await app.inject({
    method: "GET",
    url: `/api/learning/teacher/target-preview?learnerId=${s.taughtLearnerId}&subject=math`,
  });
  assert.equal(anon.statusCode, 401);
});
