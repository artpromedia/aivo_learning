/**
 * Scratch-pad learner access follows active relationships, not tenant
 * membership. Synthetic rows exercise the real resolver and PostgreSQL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const SCRATCH_DIR = join(tmpdir(), `aivo-scratch-pad-access-${process.pid}-${randomUUID()}`);

let dbmod: typeof import("@aivo/db");
let db: any;
let app: any;
let tenantId: string;
let otherTenantId: string;
let learnerId: string;
let learnerUserId: string;
let guardianId: string;
let secondGuardianId: string;
let caregiverId: string;
let unrelatedTeacherId: string;
let linkedTeacherId: string;
let classRosterTeacherId: string;
let therapistId: string;
let schoolAdminId: string;
let crossTenantTeacherId: string;
let schoolId: string;
let classroomId: string;
const sessionIds: string[] = [];
const createdUserIds: string[] = [];
let originalNodeEnv: string | undefined;
let originalScratchDir: string | undefined;

function authHeaders(sub: string, role: string, actorTenantId: string, extra: Record<string, string> = {}) {
  return {
    "x-test-sub": sub,
    "x-test-role": role,
    "x-test-tenant": actorTenantId,
    ...extra,
  };
}

async function request(
  sub: string,
  role: string,
  actorTenantId: string,
  method: string,
  url: string,
  payload?: unknown,
  extraHeaders: Record<string, string> = {},
) {
  return app.inject({
    method,
    url,
    headers: authHeaders(sub, role, actorTenantId, extraHeaders),
    ...(payload === undefined ? {} : { payload }),
  });
}

async function createSession(sub: string, role: string, actorTenantId: string, extraHeaders: Record<string, string> = {}) {
  const response = await request(
    sub,
    role,
    actorTenantId,
    "POST",
    "/api/learning/scratch-pad/sessions",
    { learnerId, mode: "free_draw", prompt: "Synthetic relationship test" },
    extraHeaders,
  );
  if (response.statusCode === 201) {
    sessionIds.push(response.json().session.id);
  }
  return response;
}

before(async () => {
  if (SKIP) return;
  originalNodeEnv = process.env.NODE_ENV;
  originalScratchDir = process.env.SCRATCH_PAD_LOCAL_DIR;
  process.env.NODE_ENV = "test";
  process.env.SCRATCH_PAD_LOCAL_DIR = SCRATCH_DIR;

  dbmod = await import("@aivo/db");
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { registerScratchPadRoutes } = await import("../src/routes/scratch-pad.js");
  app = Fastify({ logger: false });
  app.addHook("onRequest", async (request) => {
    const sub = request.headers["x-test-sub"];
    if (typeof sub === "string" && sub) {
      (request as any).auth = {
        sub,
        role: String(request.headers["x-test-role"] ?? ""),
        tenantId: String(request.headers["x-test-tenant"] ?? ""),
      };
    }
  });
  registerScratchPadRoutes(app, db);
  await app.ready();

  const stamp = randomUUID();
  const [tenant] = await db.insert(dbmod.tenants).values({
    name: `scratch-access-${stamp}`,
    type: "B2B_DISTRICT",
  } as any).returning();
  const [otherTenant] = await db.insert(dbmod.tenants).values({
    name: `scratch-access-other-${stamp}`,
    type: "B2C_FAMILY",
  } as any).returning();
  tenantId = tenant.id;
  otherTenantId = otherTenant.id;

  const mkUser = async (actorTenantId: string, role: string, name: string) => {
    const [user] = await db.insert(dbmod.users).values({
      tenantId: actorTenantId,
      name: `Scratch access ${name}`,
      email: `scratch-access-${name}-${stamp}@test.local`,
      role,
    } as any).returning();
    createdUserIds.push(user.id);
    return user.id as string;
  };

  guardianId = await mkUser(tenantId, "PARENT", "guardian");
  secondGuardianId = await mkUser(tenantId, "PARENT", "second-guardian");
  caregiverId = await mkUser(tenantId, "CAREGIVER", "caregiver");
  learnerUserId = await mkUser(tenantId, "LEARNER", "learner");
  unrelatedTeacherId = await mkUser(tenantId, "TEACHER", "unrelated-teacher");
  linkedTeacherId = await mkUser(tenantId, "TEACHER", "linked-teacher");
  classRosterTeacherId = await mkUser(tenantId, "TEACHER", "class-roster-teacher");
  therapistId = await mkUser(tenantId, "THERAPIST", "therapist");
  schoolAdminId = await mkUser(tenantId, "SCHOOL_ADMIN", "school-admin");
  crossTenantTeacherId = await mkUser(otherTenantId, "TEACHER", "cross-tenant-teacher");

  const [school] = await db.insert(dbmod.schools).values({
    tenantId,
    name: `Scratch access school ${stamp}`,
  } as any).returning();
  schoolId = school.id;

  const [learner] = await db.insert(dbmod.learners).values({
    tenantId,
    userId: learnerUserId,
    parentId: guardianId,
    schoolId,
    name: `Scratch access learner ${stamp}`,
    gradeLevel: "3",
  } as any).returning();
  learnerId = learner.id;

  const [classroom] = await db.insert(dbmod.classrooms).values({
    tenantId,
    schoolId,
    name: `Scratch access classroom ${stamp}`,
    teacherId: classRosterTeacherId,
  } as any).returning();
  classroomId = classroom.id;
  await db.insert(dbmod.classroomEnrollments).values({
    classroomId,
    learnerId,
  } as any);

  await db.insert(dbmod.learnerParents).values({
    tenantId,
    learnerId,
    userId: secondGuardianId,
    isPrimary: false,
    source: "family_invitation",
    status: "ACCEPTED",
    invitedBy: guardianId,
    acceptedAt: new Date(),
  } as any);
  await db.insert(dbmod.learnerCaregivers).values({
    tenantId,
    learnerId,
    caregiverEmail: `scratch-access-caregiver-${stamp}@test.local`,
    caregiverUserId: caregiverId,
    invitedBy: guardianId,
    status: "ACCEPTED",
  } as any);
  await db.insert(dbmod.learnerTeachers).values({
    tenantId,
    learnerId,
    teacherEmail: `scratch-access-linked-teacher-${stamp}@test.local`,
    teacherUserId: linkedTeacherId,
    invitedBy: guardianId,
    status: "ACCEPTED",
    role: "teacher",
    source: "parent_invited",
  } as any);
  await db.insert(dbmod.caseloadAssignments).values({
    tenantId,
    therapistUserId: therapistId,
    learnerId,
    assignedBy: guardianId,
    status: "active",
  } as any);
  await db.insert(dbmod.schoolAdminAssignments).values({
    tenantId,
    userId: schoolAdminId,
    schoolId,
    role: "SCHOOL_ADMIN",
    assignedBy: guardianId,
  } as any);
});

after(async () => {
  if (SKIP) return;
  try {
    if (app) await app.close();
    if (sessionIds.length > 0) {
      await db.delete(dbmod.scratchPadReviewEvents)
        .where(inArray(dbmod.scratchPadReviewEvents.sessionId, sessionIds));
      await db.delete(dbmod.scratchPadExports)
        .where(inArray(dbmod.scratchPadExports.sessionId, sessionIds));
      await db.delete(dbmod.scratchPadActivityLinks)
        .where(inArray(dbmod.scratchPadActivityLinks.sessionId, sessionIds));
      await db.delete(dbmod.scratchPadPages)
        .where(inArray(dbmod.scratchPadPages.sessionId, sessionIds));
      await db.delete(dbmod.scratchPadSessions)
        .where(inArray(dbmod.scratchPadSessions.id, sessionIds));
    }
    if (learnerId) {
      await db.delete(dbmod.learnerParents).where(eq(dbmod.learnerParents.learnerId, learnerId));
      await db.delete(dbmod.learnerCaregivers).where(eq(dbmod.learnerCaregivers.learnerId, learnerId));
      await db.delete(dbmod.learnerTeachers).where(eq(dbmod.learnerTeachers.learnerId, learnerId));
      await db.delete(dbmod.caseloadAssignments).where(eq(dbmod.caseloadAssignments.learnerId, learnerId));
      if (schoolAdminId) {
        await db.delete(dbmod.schoolAdminAssignments)
          .where(eq(dbmod.schoolAdminAssignments.userId, schoolAdminId));
      }
      if (classroomId) {
        await db.delete(dbmod.classroomEnrollments)
          .where(eq(dbmod.classroomEnrollments.classroomId, classroomId));
        await db.delete(dbmod.classrooms).where(eq(dbmod.classrooms.id, classroomId));
      }
      await db.delete(dbmod.learners).where(eq(dbmod.learners.id, learnerId));
    }
    if (createdUserIds.length > 0) {
      await db.delete(dbmod.users).where(inArray(dbmod.users.id, createdUserIds));
    }
    if (schoolId) await db.delete(dbmod.schools).where(eq(dbmod.schools.id, schoolId));
    if (tenantId && otherTenantId) {
      await db.delete(dbmod.tenants).where(inArray(dbmod.tenants.id, [tenantId, otherTenantId]));
    }
  } finally {
    if (db) await dbmod.closeDb(db);
    rmSync(SCRATCH_DIR, { recursive: true, force: true });
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalScratchDir === undefined) delete process.env.SCRATCH_PAD_LOCAL_DIR;
    else process.env.SCRATCH_PAD_LOCAL_DIR = originalScratchDir;
  }
});

test(
  "scratch-pad access requires an active learner relationship and audits support and export access",
  { skip: SKIP },
  async () => {
    const unrelated = await createSession(unrelatedTeacherId, "TEACHER", tenantId);
    assert.equal(unrelated.statusCode, 403);

    const teacher = await createSession(linkedTeacherId, "TEACHER", tenantId);
    assert.equal(teacher.statusCode, 201, teacher.body);

    const classRosterTeacher = await createSession(classRosterTeacherId, "TEACHER", tenantId);
    assert.equal(classRosterTeacher.statusCode, 201, classRosterTeacher.body);

    const therapist = await createSession(therapistId, "THERAPIST", tenantId);
    assert.equal(therapist.statusCode, 201, therapist.body);

    const primaryGuardian = await createSession(guardianId, "PARENT", tenantId);
    assert.equal(primaryGuardian.statusCode, 201, primaryGuardian.body);

    const secondGuardian = await createSession(secondGuardianId, "PARENT", tenantId);
    assert.equal(secondGuardian.statusCode, 201, secondGuardian.body);

    const caregiver = await createSession(caregiverId, "CAREGIVER", tenantId);
    assert.equal(caregiver.statusCode, 403);

    const unsupportedAdmin = await createSession(schoolAdminId, "SCHOOL_ADMIN", tenantId);
    assert.equal(unsupportedAdmin.statusCode, 403);
    assert.deepEqual(unsupportedAdmin.json(), { error: "support_reason_required" });

    const supportReason = "review the learner's synthetic scratch-pad access";
    const supportedAdmin = await createSession(schoolAdminId, "SCHOOL_ADMIN", tenantId, {
      "x-support-reason": supportReason,
    });
    assert.equal(supportedAdmin.statusCode, 201, supportedAdmin.body);
    const supportAudits = await db.select().from(dbmod.auditEvents).where(and(
      eq(dbmod.auditEvents.eventType, "LEARNER_SUPPORT_ACCESS"),
      eq(dbmod.auditEvents.tenantId, tenantId),
    ));
    const supportAudit = supportAudits.find((row: any) =>
      (row.details as any)?.learnerId === learnerId &&
      (row.details as any)?.supportReason === supportReason,
    );
    assert.ok(supportAudit);
    assert.equal((supportAudit.details as any).route, "/api/learning/scratch-pad/sessions");
    assert.equal((supportAudit.details as any).relationship, "school_admin");

    const crossTenant = await createSession(crossTenantTeacherId, "TEACHER", otherTenantId);
    assert.equal(crossTenant.statusCode, 403);

    const learnerSelf = await createSession(learnerUserId, "LEARNER", tenantId);
    assert.equal(learnerSelf.statusCode, 201, learnerSelf.body);

    const ownerSession = await createSession(learnerUserId, "LEARNER", tenantId);
    assert.equal(ownerSession.statusCode, 201, ownerSession.body);
    const sessionId = ownerSession.json().session.id as string;
    const exported = await request(
      linkedTeacherId,
      "TEACHER",
      tenantId,
      "POST",
      `/api/learning/scratch-pad/sessions/${sessionId}/export`,
      { format: "svg" },
    );
    assert.equal(exported.statusCode, 201, exported.body);
    const exportId = exported.json().exportId as string;
    const download = await request(
      linkedTeacherId,
      "TEACHER",
      tenantId,
      "GET",
      `/api/learning/scratch-pad/sessions/${sessionId}/exports/${exportId}`,
    );
    assert.equal(download.statusCode, 200, download.body);
    const [downloadEvent] = await db.select().from(dbmod.scratchPadReviewEvents).where(and(
      eq(dbmod.scratchPadReviewEvents.sessionId, sessionId),
      eq(dbmod.scratchPadReviewEvents.action, "export_downloaded"),
    ));
    assert.ok(downloadEvent);
  },
);
