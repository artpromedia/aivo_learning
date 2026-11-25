/**
 * Sprint 6 (invite-flows) — full-chain integration test.
 *
 * Exercises the inter-flow chain end-to-end in family-svc. Since the
 * adult-journeys authority work (afb50e5c) a teacher's invite-parent is a
 * guardian CONTACT REQUEST, not a profile-access invitation: accept-invite
 * never activates it (a matching pending request answers the 409
 * roster-evidence refusal; a bare email-wide accept skips it entirely — see
 * teacher-parent-invite.test.ts, which pins that contract). The chain now
 * is:
 *
 *   teacher (created by school admin) sends the guardian contact request
 *     → the parent's accept activates NOTHING (pending request untouched,
 *       no learner_teachers seat appears)
 *     → parent invites caregiver and therapist for the same child
 *     → /api/teacher/roster still returns the learner once, classroom-sourced
 *     → /api/family/collaboration/:learnerId/members returns the
 *       caregiver / therapist, and no teacher seat from the contact request
 *
 * The identity-svc side of the chain (district admin → school admin →
 * teacher account) is covered by the existing district route-coverage
 * tests + Sprint 1 unit tests; bringing both services up in a single
 * test would require dual-service bootstrapping that's out of scope
 * here. The shared schema and JWT signing key make this in-process
 * test a tight proxy for what the real chain looks like.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } =
    await import("../src/routes/collaboration.js");
  await initKeys();
  resetInviteRateLimitsForTest();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  await app.close();
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

test(
  "full chain: school staff onboarding → teacher invite → parent accept → roster",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const {
      tenants,
      users,
      learners,
      schools,
      classrooms,
      classroomEnrollments,
      learnerTeachers,
      learnerCaregivers,
      learnerTherapists,
    } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();

    // Stand up a B2B district tenant with a school, a teacher created by
    // the district admin (mirrors what POST /api/district/staff does in
    // identity-svc), a classroom with the teacher assigned, and a parent
    // who already controls a learner enrolled in that classroom.
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `fc-${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();

    const mk = async (role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name,
          role,
          email: `${name}-${stamp}@test.local`,
          // Accept-invite requires a verified email; test users start verified.
          emailVerified: true,
        } as any)
        .returning();
      return u as { id: string; email: string; name: string };
    };
    const districtAdmin = await mk("DISTRICT_ADMIN", "fc-da");
    void districtAdmin;
    const schoolAdmin = await mk("SCHOOL_ADMIN", "fc-sa");
    void schoolAdmin;
    const teacher = await mk("TEACHER", "fc-teacher");
    const parent = await mk("PARENT", "fc-parent");
    const learnerUser = await mk("LEARNER", "fc-luser");

    const [school] = await db
      .insert(schools)
      .values({ tenantId: tenant.id, name: `fc-school-${stamp}` } as any)
      .returning();

    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: learnerUser.id,
        parentId: parent.id,
        name: "Avery Pine",
        schoolId: school.id,
      } as any)
      .returning();

    // District learners are enterprise-sponsored: seat entitlements resolve
    // from learner_plan_assignments + the provisioned contract limits (a
    // learner with no active row is on Free, which excludes caregiver /
    // therapist seats — the parent invites in STEP 4 would be denied).
    const { enterpriseContracts, learnerPlanAssignments } = await import("@aivo/db");
    const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
    const [contract] = await db
      .insert(enterpriseContracts)
      .values({
        tenantId: tenant.id,
        organizationName: `fc-district-${stamp}`,
        status: "active",
        collaborationLimitsProvisioned: true,
        parentsPerLearner: 2,
        caregiversPerLearner: 2,
        parentInvitedTherapistsPerLearner: 1,
        parentInvitedTeachersPerLearner: 1,
        allowParentInvitations: true,
        allowCaregiverInvitations: true,
        allowTeacherInvitations: true,
        allowTherapistInvitations: true,
      } as any)
      .returning();
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: tenant.id,
      accountOwnerId: parent.id,
      planId: "enterprise",
      planVersion: PLAN_CATALOG_VERSION,
      status: "active",
      sponsorshipType: "enterprise",
      enterpriseContractId: contract.id,
    } as any);

    const [classroom] = await db
      .insert(classrooms)
      .values({
        schoolId: school.id,
        tenantId: school.tenantId,
        name: `fc-classroom-${stamp}`,
        teacherId: teacher.id,
      })
      .returning();

    await db
      .insert(classroomEnrollments)
      .values({ classroomId: classroom.id, learnerId: learner.id } as any);

    try {
      const teacherToken = await tokenFor({
        sub: teacher.id,
        role: "TEACHER",
        tenantId: tenant.id,
        email: teacher.email,
      });
      const parentToken = await tokenFor({
        sub: parent.id,
        role: "PARENT",
        tenantId: tenant.id,
        email: parent.email,
      });

      // STEP 1. Teacher sends the guardian contact request.
      const invRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/invite-parent",
        headers: { authorization: `Bearer ${teacherToken}` },
        payload: { learnerId: learner.id, parentEmail: parent.email },
      });
      assert.equal(invRes.statusCode, 201, invRes.body);
      const inviteBody = invRes.json() as any;
      assert.equal(inviteBody.invite.classroomId, classroom.id);

      // STEP 2. The parent's accept activates nothing (adult-journeys): the
      // scoped accept answers the roster-evidence refusal, the bare accept
      // skips the contact request, and the request stays PENDING unbound.
      const { teacherParentInvites } = await import("@aivo/db");
      const targeted = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${parentToken}` },
        payload: { role: "teacher_parent", learnerId: learner.id },
      });
      assert.equal(targeted.statusCode, 409, targeted.body);
      assert.equal((targeted.json() as any).code, "guardian_roster_source_required");
      const accRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(accRes.statusCode, 200);
      const accBody = accRes.json() as any;
      assert.equal(
        accBody.accepted.some((a: any) => a.role === "teacher_parent"),
        false,
        "a guardian contact request is never bulk-accepted into profile access",
      );
      const [stillPending] = await db
        .select()
        .from(teacherParentInvites)
        .where(eq(teacherParentInvites.id, inviteBody.invite.id));
      assert.equal(stillPending.status, "PENDING");
      assert.equal(stillPending.acceptedUserId, null);

      // STEP 3. No inverse learner_teachers seat appears from the request.
      const ltRows = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learner.id));
      assert.equal(ltRows.length, 0);

      // STEP 4. Parent invites caregiver + therapist for the same child.
      const cgRes = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learner.id}/invite/caregiver`,
        headers: { authorization: `Bearer ${parentToken}` },
        payload: { email: `fc-cg-${stamp}@test.local`, relationship: "Grandparent" },
      });
      assert.equal(cgRes.statusCode, 201, cgRes.body);
      const thRes = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learner.id}/invite/therapist`,
        headers: { authorization: `Bearer ${parentToken}` },
        payload: { email: `fc-th-${stamp}@test.local`, specialty: "OT" },
      });
      assert.equal(thRes.statusCode, 201, thRes.body);

      // STEP 5. /members returns the parent-initiated relationships; the
      // contact request added no teacher seat.
      const membersRes = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/members`,
        headers: { authorization: `Bearer ${parentToken}` },
      });
      assert.equal(membersRes.statusCode, 200);
      const members = membersRes.json() as any;
      assert.equal(members.teachers.length, 0);
      assert.equal(members.caregivers.length, 1);
      assert.equal(members.therapists.length, 1);

      // STEP 6. The teacher roster still carries the learner once, from the
      // instructional (classroom) assignment alone.
      const rosterRes = await app.inject({
        method: "GET",
        url: "/api/teacher/roster",
        headers: { authorization: `Bearer ${teacherToken}` },
      });
      assert.equal(rosterRes.statusCode, 200);
      const roster = rosterRes.json() as any[];
      assert.equal(roster.length, 1);
      assert.equal(roster[0].learnerId, learner.id);
      assert.equal(roster[0].source, "classroom");
      assert.equal(roster[0].classroomId, classroom.id);
      assert.equal(roster[0].parentName, parent.name);
    } finally {
      // Cleanup.
      const { teacherParentInvites, learnerPlanAssignments: lpa, enterpriseContracts: ec } =
        await import("@aivo/db");
      await db.delete(lpa).where(eq(lpa.tenantId, tenant.id));
      await db.delete(ec).where(eq(ec.tenantId, tenant.id));
      await db.delete(teacherParentInvites).where(eq(teacherParentInvites.tenantId, tenant.id));
      await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenant.id));
      await db.delete(learnerCaregivers).where(eq(learnerCaregivers.tenantId, tenant.id));
      await db.delete(learnerTherapists).where(eq(learnerTherapists.tenantId, tenant.id));
      await db
        .delete(classroomEnrollments)
        .where(eq(classroomEnrollments.classroomId, classroom.id));
      await db.delete(classrooms).where(eq(classrooms.id, classroom.id));
      await db.delete(learners).where(eq(learners.id, learner.id));
      await db.delete(schools).where(eq(schools.id, school.id));
      await db.delete(users).where(eq(users.tenantId, tenant.id));
      await db.delete(tenants).where(eq(tenants.id, tenant.id));
      await teardown(app, db);
    }
  },
);
