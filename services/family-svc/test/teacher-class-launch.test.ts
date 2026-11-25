import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTeacherClassLaunchRoutes } = await import("../src/routes/teacher-class-launch.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  registerTeacherClassLaunchRoutes(app);
  await app.ready();
  return { app, db, signJWT };
}

async function seed(db: any) {
  const {
    tenants,
    schools,
    users,
    learners,
    classrooms,
    classroomEnrollments,
    districtLaunchPolicies,
    consents,
  } = await import("@aivo/db");
  const stamp = crypto.randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Teacher Launch ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  await db.insert(districtLaunchPolicies).values({
    tenantId: tenant.id,
    parentRequestsPolicy: "disabled",
  } as any);
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `Oak School ${stamp}` } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Ms Assigned", email: `t1-${stamp}@district.test`, role: "TEACHER" } as any)
    .returning();
  const [otherTeacher] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Mr Unassigned", email: `t2-${stamp}@district.test`, role: "TEACHER" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Parent", email: `p-${stamp}@home.test`, role: "PARENT" } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Learner One", role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, parentId: parent.id, userId: learnerUser.id, schoolId: school.id, name: "Learner One" } as any)
    .returning();
  await db.insert(consents).values({
    tenantId: tenant.id,
    subjectId: learner.id,
    consentType: "child_data_collection",
    granted: true,
    grantedBy: parent.id,
    grantedAt: new Date(),
  } as any);
  const [classroom] = await db
    .insert(classrooms)
    .values({ tenantId: tenant.id, schoolId: school.id, teacherId: teacher.id, name: `Period 1 ${stamp}` } as any)
    .returning();
  await db.insert(classroomEnrollments).values({
    classroomId: classroom.id,
    learnerId: learner.id,
  } as any);
  return { tenant, school, teacher, otherTeacher, learner, classroom };
}

test("B12/B13: teacher class readiness, setup-preferences optimistic lock, and roster discrepancy flow", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const { tenant, teacher, otherTeacher, learner, classroom } = await seed(db);
    const { auditEvents } = await import("@aivo/db");
    const tJwt = await signJWT({ sub: teacher.id, tenantId: tenant.id, role: "TEACHER", email: teacher.email } as any, "10m");
    const otherJwt = await signJWT({ sub: otherTeacher.id, tenantId: tenant.id, role: "TEACHER", email: otherTeacher.email } as any, "10m");

    // Unassigned teacher denied
    const denied = await app.inject({
      method: "GET",
      url: `/api/family/teacher/classes/${classroom.id}/readiness`,
      headers: { authorization: `Bearer ${otherJwt}` },
    });
    assert.equal(denied.statusCode, 403);

    // Assigned teacher reads full Readback contract
    const readyRes = await app.inject({
      method: "GET",
      url: `/api/family/teacher/classes/${classroom.id}/readiness`,
      headers: { authorization: `Bearer ${tJwt}` },
    });
    assert.equal(readyRes.statusCode, 200);
    const rb = readyRes.json();
    assert.equal(rb.classId, classroom.id);
    assert.equal(rb.openIssue, false);
    assert.equal(rb.learners.length, 1);
    assert.equal(rb.learners[0].learnerId, learner.id);
    assert.equal(rb.learners[0].consent, "verified");
    assert.equal(rb.learners[0].parentPolicy, "disabled");
    assert.equal(rb.learners[0].canRequestGuardian, false);

    // Save setup preferences with optimistic lock + idempotency
    const prefKey = crypto.randomUUID();
    const prefPayload = {
      termId: rb.termId,
      expectedRevision: rb.preferenceRevision,
      idempotencyKey: prefKey,
      displayLabel: "Morning Reading Group",
      proposedDiscoveryWindow: rb.scheduledWindows["Morning instruction"],
    };
    const patch1 = await app.inject({
      method: "PATCH",
      url: `/api/family/teacher/classes/${classroom.id}/setup-preferences`,
      headers: { authorization: `Bearer ${tJwt}`, "idempotency-key": prefKey },
      payload: prefPayload,
    });
    assert.equal(patch1.statusCode, 200);
    assert.equal(patch1.json().revision, "2");

    // Replay returns identical receipt
    const patchReplay = await app.inject({
      method: "PATCH",
      url: `/api/family/teacher/classes/${classroom.id}/setup-preferences`,
      headers: { authorization: `Bearer ${tJwt}`, "idempotency-key": prefKey },
      payload: prefPayload,
    });
    assert.equal(patchReplay.statusCode, 200);
    assert.equal(patchReplay.json().revision, "2");

    // Stale revision -> 409
    const patchStale = await app.inject({
      method: "PATCH",
      url: `/api/family/teacher/classes/${classroom.id}/setup-preferences`,
      headers: { authorization: `Bearer ${tJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: { ...prefPayload, expectedRevision: "1", idempotencyKey: crypto.randomUUID() },
    });
    assert.equal(patchStale.statusCode, 409);

    // Report discrepancy -> creates open issue + blocks duplicate open issue
    const discKey = crypto.randomUUID();
    const disc1 = await app.inject({
      method: "POST",
      url: `/api/family/teacher/classes/${classroom.id}/roster-discrepancies`,
      headers: { authorization: `Bearer ${tJwt}`, "idempotency-key": discKey },
      payload: {
        termId: rb.termId,
        category: "missing_enrollment",
        observedRosterRevision: rb.revision,
        idempotencyKey: discKey,
      },
    });
    assert.equal(disc1.statusCode, 200);
    assert.equal(disc1.json().status, "open");

    const dup = await app.inject({
      method: "POST",
      url: `/api/family/teacher/classes/${classroom.id}/roster-discrepancies`,
      headers: { authorization: `Bearer ${tJwt}`, "idempotency-key": crypto.randomUUID() },
      payload: {
        termId: rb.termId,
        category: "extra_enrollment",
        observedRosterRevision: rb.revision,
      },
    });
    assert.equal(dup.statusCode, 409);

    // Readiness now reflects openIssue = true & status = "mismatch"
    const afterDisc = await app.inject({
      method: "GET",
      url: `/api/family/teacher/classes/${classroom.id}/readiness`,
      headers: { authorization: `Bearer ${tJwt}` },
    });
    assert.equal(afterDisc.statusCode, 200);
    assert.equal(afterDisc.json().openIssue, true);
    assert.equal(afterDisc.json().status, "mismatch");

    const audits = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, tenant.id), eq(auditEvents.eventType, "TEACHER_ROSTER_DISCREPANCY_REPORTED")));
    assert.equal(audits.length, 1);
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});
