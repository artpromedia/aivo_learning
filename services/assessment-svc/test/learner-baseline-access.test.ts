/**
 * Learner-baseline routes authorize through the canonical `canAccessLearner`
 * policy (plus the internal SERVICE principal), never ad hoc role checks:
 *
 *   GET  /api/assessments/learner/discovery/:learnerId/status     (always live)
 *   POST /api/assessments/learner/discovery/:learnerId/chapter    (always live)
 *   POST /api/assessments/learner/discovery/:learnerId/complete   (flag ON)
 *   GET  /api/assessments/learner/baseline/:learnerId             (flag ON)
 *   POST /api/ai/generate-baseline with a learner_id hint          (flag ON)
 *
 * Before this the routes refused only a LEARNER or PARENT whose id did not
 * match: every other role, from any tenant, read the learner's baseline and
 * approval status and drove generation that folds the learner's IEP, therapy
 * and caregiver context into the prompt; the generate-baseline hint was not
 * checked at all.
 *
 * Pinned here, on every one of the five routes:
 *   • allow — the owner, the learner's own session (by users.id sub, with or
 *     without the learnerId claim), a co-parent seat and a guardian grant,
 *     the classroom teacher (the roster link the enroll flow writes) and a
 *     parent-invited teacher, a therapist with a progress grant or an active
 *     caseload, a caregiver with a progress grant, the school admin assigned
 *     to the learner's campus, a district admin of the learner's tenant,
 *     platform support, and the internal SERVICE principal;
 *   • deny (403, ai-svc never called, nothing written) — another family in
 *     the same tenant and in another tenant, another learner, a caregiver
 *     with no grant and one whose grant carries no progress key, a caregiver
 *     / therapist / teacher / co-parent whose grant was revoked, a teacher
 *     with no link (a bare classroom enrollment is not a teacher link in
 *     this policy) and an unlinked therapist, a school admin of another
 *     campus, and school / district admins, SPED leads, teachers, therapists
 *     and caregivers of another tenant;
 *   • a bearer token that merely claims role SERVICE is not the SERVICE
 *     principal; a wrong service token is not a principal at all;
 *   • a hint the caller may not reach never reaches enrichment or ai-svc;
 *   • a policy lookup that cannot decide is the retryable 503 on every
 *     route — never an allow, and never the 500 / 502 the route's own error
 *     handling would otherwise turn it into.
 *
 * Skips cleanly without DATABASE_URL (FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;
const FLAG = "AIVO_FEATURE_LEGACY_CLIENT_BASELINE";
const SERVICE_TOKEN = `svc-${randomUUID()}`;
/** A marker only the learner's stored context carries: it must never reach ai-svc for a denied caller. */
const IEP_SENTINEL = `IEP-ACCOMMODATION-${randomUUID().slice(0, 8)}`;

let db: any;
let app: any;
let aiApp: any;
const aiBodies: any[] = [];
let learnerId = "";
let learnerUserId = "";
let multiCampusLearnerId = "";
const tenantIds: string[] = [];
const t: Record<string, string> = {};
const envPrev: Record<string, string | undefined> = {};

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const {
    createDb, tenants, users, learners, schools, schoolAdminAssignments, parentAssessments, iepProfiles,
    learnerAccessGrants, accessGrantPermissions, learnerTeachers, learnerParents, caseloadAssignments,
    classrooms, classroomEnrollments,
  } = await import("@aivo/db");
  const { initKeys, signJWT, getLearnerPermission } = await import("@aivo/security");
  await initKeys();
  db = createDb(URL);

  // tA: the learner's tenant — ONE campus, so tenant-wide school roles are in
  // scope. tM: a multi-campus tenant, where only a campus assignment is.
  // tB: another district entirely.
  const [tA] = await db.insert(tenants).values({ name: uniq("lba-a"), type: "B2B_DISTRICT" } as any).returning();
  const [tM] = await db.insert(tenants).values({ name: uniq("lba-m"), type: "B2B_DISTRICT" } as any).returning();
  const [tB] = await db.insert(tenants).values({ name: uniq("lba-b"), type: "B2B_DISTRICT" } as any).returning();
  tenantIds.push(tA.id, tM.id, tB.id);
  const [schoolA] = await db.insert(schools).values({ tenantId: tA.id, name: uniq("school-a") } as any).returning();
  const [schoolM1] = await db.insert(schools).values({ tenantId: tM.id, name: uniq("school-m1") } as any).returning();
  const [schoolM2] = await db.insert(schools).values({ tenantId: tM.id, name: uniq("school-m2") } as any).returning();
  const [schoolB] = await db.insert(schools).values({ tenantId: tB.id, name: uniq("school-b") } as any).returning();

  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@lba.test`, emailVerified: true } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const tok = (u: { id: string }, role: string, tenantId: string, extra: Record<string, unknown> = {}) =>
    signJWT({ sub: u.id, tenantId, role, ...extra } as any, "10m");

  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  const mkLearner = async (tenantId: string, schoolId: string, parent: { id: string }, name: string) => {
    const learnerUser = await mkUser(tenantId, "LEARNER", name);
    const [learner] = await db
      .insert(learners)
      .values({ tenantId, userId: learnerUser.id, parentId: parent.id, schoolId, name, gradeLevel: "3" } as any)
      .returning();
    await grantGuardianConsent(db, { learnerId: learner.id, tenantId, parentId: parent.id });
    await db.insert(parentAssessments).values({
      tenantId,
      learnerId: learner.id,
      submittedBy: parent.id,
      submitterRelationship: "parent",
      verifiedEducationDecisionAuthority: true,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      diagnoses: [],
      responses: {},
      completedAt: new Date(),
    } as any);
    return { learner, learnerUser };
  };

  const parent = await mkUser(tA.id, "PARENT", "parent");
  const { learner, learnerUser } = await mkLearner(tA.id, schoolA.id, parent, "kid");
  learnerId = learner.id;
  learnerUserId = learnerUser.id;
  // Stored context the proxy folds into the prompt for an AUTHORIZED hint.
  await db.insert(iepProfiles).values({
    learnerId,
    lifecycleState: "finalised",
    accommodations: [IEP_SENTINEL],
    gradeLevel: "3",
  } as any);

  // Another family in the SAME tenant, and its learner.
  const otherParent = await mkUser(tA.id, "PARENT", "parent-other-family");
  const { learnerUser: otherLearnerUser, learner: otherLearner } = await mkLearner(tA.id, schoolA.id, otherParent, "kid-other-family");

  const grantWith = async (args: { userId: string; relationship: string; status?: string; permissions: string[] }) => {
    const [grant] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId: tA.id,
        learnerId,
        grantedBy: parent.id,
        userId: args.userId,
        relationship: args.relationship,
        invitationSource: "parent_invited",
        status: args.status ?? "ACCEPTED",
        ...(args.status === "REVOKED" ? { revokedAt: new Date(), revokedBy: parent.id } : {}),
      } as any)
      .returning();
    for (const key of args.permissions) {
      await db.insert(accessGrantPermissions).values({
        grantId: grant.id,
        permissionKey: key,
        sensitiveCategory: getLearnerPermission(key as any)?.sensitive ?? null,
        grantedBy: parent.id,
      } as any);
    }
  };
  const legacyTeacher = async (u: { id: string; email: string }, source = "parent_invited") =>
    db.insert(learnerTeachers).values({
      tenantId: tA.id, learnerId, teacherEmail: u.email, teacherUserId: u.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date(), source,
    } as any);
  const seat = async (u: { id: string; email: string }, status: string) =>
    db.insert(learnerParents).values({
      tenantId: tA.id, learnerId, userId: u.id, parentEmail: u.email, isPrimary: false, source: "family_invitation", status, invitedBy: parent.id, acceptedAt: new Date(),
    } as any);

  // Delegated guardians.
  const coParentSeat = await mkUser(tA.id, "PARENT", "coparent-seat");
  await seat(coParentSeat, "ACCEPTED");
  const coParentGrant = await mkUser(tA.id, "PARENT", "coparent-grant");
  await grantWith({ userId: coParentGrant.id, relationship: "guardian", permissions: [] });
  const coParentRevoked = await mkUser(tA.id, "PARENT", "coparent-revoked");
  await seat(coParentRevoked, "REVOKED");

  // Teachers: the teacher who runs the learner's classroom, with the roster
  // link the enroll flow writes beside the enrollment (source "district");
  // a classroom teacher holding ONLY the enrollment row (canAccessLearner
  // decides on the teacher link, so this one is refused); a parent-invited
  // teacher; one whose grant the parent revoked; one with no relationship.
  const classroomTeacher = await mkUser(tA.id, "TEACHER", "teacher-classroom");
  const [room] = await db.insert(classrooms).values({ schoolId: schoolA.id, tenantId: tA.id, name: "Room 3", teacherId: classroomTeacher.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId } as any);
  await legacyTeacher(classroomTeacher, "district");
  const classroomOnlyTeacher = await mkUser(tA.id, "TEACHER", "teacher-classroom-only");
  const [room2] = await db.insert(classrooms).values({ schoolId: schoolA.id, tenantId: tA.id, name: "Room 4", teacherId: classroomOnlyTeacher.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room2.id, learnerId } as any);
  const linkedTeacher = await mkUser(tA.id, "TEACHER", "teacher-linked");
  await legacyTeacher(linkedTeacher);
  const revokedTeacher = await mkUser(tA.id, "TEACHER", "teacher-revoked");
  await legacyTeacher(revokedTeacher);
  await grantWith({ userId: revokedTeacher.id, relationship: "parent_invited_teacher", status: "REVOKED", permissions: [] });
  const unlinkedTeacher = await mkUser(tA.id, "TEACHER", "teacher-unlinked");

  // Therapists: a progress grant, an active caseload, a revoked grant, none.
  const therapistGranted = await mkUser(tA.id, "THERAPIST", "therapist-granted");
  await grantWith({ userId: therapistGranted.id, relationship: "parent_invited_therapist", permissions: ["therapist.progress.view"] });
  const therapistCaseload = await mkUser(tA.id, "THERAPIST", "therapist-caseload");
  await db.insert(caseloadAssignments).values({
    tenantId: tA.id, therapistUserId: therapistCaseload.id, learnerId, organizationId: tA.id, status: "active", assignedBy: parent.id,
  } as any);
  const therapistRevoked = await mkUser(tA.id, "THERAPIST", "therapist-revoked");
  await grantWith({ userId: therapistRevoked.id, relationship: "parent_invited_therapist", status: "REVOKED", permissions: ["therapist.progress.view"] });
  const unlinkedTherapist = await mkUser(tA.id, "THERAPIST", "therapist-unlinked");

  // Caregivers: WITH the progress permission; with an ACCEPTED grant that
  // does NOT carry it (schedule and meetings only — neither is one of the
  // progress-read keys); revoked; and none.
  const caregiverProgress = await mkUser(tA.id, "CAREGIVER", "caregiver-progress");
  await grantWith({ userId: caregiverProgress.id, relationship: "caregiver", permissions: ["caregiver.progress.view"] });
  const caregiverSchedule = await mkUser(tA.id, "CAREGIVER", "caregiver-schedule");
  await grantWith({ userId: caregiverSchedule.id, relationship: "caregiver", permissions: ["caregiver.schedule.view", "caregiver.meetings.view"] });
  const caregiverRevoked = await mkUser(tA.id, "CAREGIVER", "caregiver-revoked");
  await grantWith({ userId: caregiverRevoked.id, relationship: "caregiver", status: "REVOKED", permissions: ["caregiver.progress.view"] });
  const unlinkedCaregiver = await mkUser(tA.id, "CAREGIVER", "caregiver-unlinked");

  // School-scoped staff of the learner's own (single-campus) tenant.
  const schoolAdmin = await mkUser(tA.id, "SCHOOL_ADMIN", "school-admin");
  await db.insert(schoolAdminAssignments).values({ tenantId: tA.id, userId: schoolAdmin.id, schoolId: schoolA.id, role: "SCHOOL_ADMIN" } as any);
  const districtAdmin = await mkUser(tA.id, "DISTRICT_ADMIN", "district-admin");
  const platformAdmin = await mkUser(tA.id, "PLATFORM_ADMIN", "platform-admin");

  // The multi-campus tenant: a learner at campus M1, an admin assigned to M1
  // and one assigned to M2.
  const parentM = await mkUser(tM.id, "PARENT", "parent-m");
  const { learner: learnerM } = await mkLearner(tM.id, schoolM1.id, parentM, "kid-m");
  multiCampusLearnerId = learnerM.id;
  const campusAdmin = await mkUser(tM.id, "SCHOOL_ADMIN", "school-admin-m1");
  await db.insert(schoolAdminAssignments).values({ tenantId: tM.id, userId: campusAdmin.id, schoolId: schoolM1.id, role: "SCHOOL_ADMIN" } as any);
  const wrongCampusAdmin = await mkUser(tM.id, "SCHOOL_ADMIN", "school-admin-m2");
  await db.insert(schoolAdminAssignments).values({ tenantId: tM.id, userId: wrongCampusAdmin.id, schoolId: schoolM2.id, role: "SCHOOL_ADMIN" } as any);

  // Another tenant entirely.
  const foreignDistrictAdmin = await mkUser(tB.id, "DISTRICT_ADMIN", "district-admin-foreign");
  const foreignSchoolAdmin = await mkUser(tB.id, "SCHOOL_ADMIN", "school-admin-foreign");
  await db.insert(schoolAdminAssignments).values({ tenantId: tB.id, userId: foreignSchoolAdmin.id, schoolId: schoolB.id, role: "SCHOOL_ADMIN" } as any);
  const foreignSpedLead = await mkUser(tB.id, "SPED_LEAD", "sped-foreign");
  const foreignNonprofit = await mkUser(tB.id, "NONPROFIT_ADMIN", "nonprofit-foreign");
  const foreignParent = await mkUser(tB.id, "PARENT", "parent-foreign");
  const foreignTeacher = await mkUser(tB.id, "TEACHER", "teacher-foreign");
  const foreignTherapist = await mkUser(tB.id, "THERAPIST", "therapist-foreign");
  const foreignCaregiver = await mkUser(tB.id, "CAREGIVER", "caregiver-foreign");

  Object.assign(t, {
    // allow
    parent: await tok(parent, "PARENT", tA.id),
    learner: await tok(learnerUser, "LEARNER", tA.id),
    learnerWithClaim: await tok(learnerUser, "LEARNER", tA.id, { learnerId }),
    coParentSeat: await tok(coParentSeat, "PARENT", tA.id),
    coParentGrant: await tok(coParentGrant, "PARENT", tA.id),
    classroomTeacher: await tok(classroomTeacher, "TEACHER", tA.id),
    linkedTeacher: await tok(linkedTeacher, "TEACHER", tA.id),
    therapistGranted: await tok(therapistGranted, "THERAPIST", tA.id),
    therapistCaseload: await tok(therapistCaseload, "THERAPIST", tA.id),
    caregiverProgress: await tok(caregiverProgress, "CAREGIVER", tA.id),
    schoolAdmin: await tok(schoolAdmin, "SCHOOL_ADMIN", tA.id, { schoolId: schoolA.id }),
    districtAdmin: await tok(districtAdmin, "DISTRICT_ADMIN", tA.id),
    platformAdmin: await tok(platformAdmin, "PLATFORM_ADMIN", tA.id),
    // deny — same tenant
    otherFamilyParent: await tok(otherParent, "PARENT", tA.id),
    otherLearner: await tok(otherLearnerUser, "LEARNER", tA.id, { learnerId: otherLearner.id }),
    coParentRevoked: await tok(coParentRevoked, "PARENT", tA.id),
    revokedTeacher: await tok(revokedTeacher, "TEACHER", tA.id),
    classroomOnlyTeacher: await tok(classroomOnlyTeacher, "TEACHER", tA.id),
    unlinkedTeacher: await tok(unlinkedTeacher, "TEACHER", tA.id),
    therapistRevoked: await tok(therapistRevoked, "THERAPIST", tA.id),
    unlinkedTherapist: await tok(unlinkedTherapist, "THERAPIST", tA.id),
    caregiverSchedule: await tok(caregiverSchedule, "CAREGIVER", tA.id),
    caregiverRevoked: await tok(caregiverRevoked, "CAREGIVER", tA.id),
    unlinkedCaregiver: await tok(unlinkedCaregiver, "CAREGIVER", tA.id),
    // A bearer token CLAIMING the service role (same tenant, and the "*" the
    // real principal carries) is an ordinary caller.
    serviceRoleJwt: await tok(unlinkedTeacher, "SERVICE", tA.id),
    serviceRoleJwtStar: await tok(unlinkedTeacher, "SERVICE", "*"),
    // deny — another tenant
    foreignDistrictAdmin: await tok(foreignDistrictAdmin, "DISTRICT_ADMIN", tB.id),
    foreignSchoolAdmin: await tok(foreignSchoolAdmin, "SCHOOL_ADMIN", tB.id, { schoolId: schoolB.id }),
    foreignSpedLead: await tok(foreignSpedLead, "SPED_LEAD", tB.id),
    foreignNonprofit: await tok(foreignNonprofit, "NONPROFIT_ADMIN", tB.id),
    foreignParent: await tok(foreignParent, "PARENT", tB.id),
    foreignTeacher: await tok(foreignTeacher, "TEACHER", tB.id),
    foreignTherapist: await tok(foreignTherapist, "THERAPIST", tB.id),
    foreignCaregiver: await tok(foreignCaregiver, "CAREGIVER", tB.id),
    // the multi-campus tenant
    campusAdmin: await tok(campusAdmin, "SCHOOL_ADMIN", tM.id, { schoolId: schoolM1.id }),
    wrongCampusAdmin: await tok(wrongCampusAdmin, "SCHOOL_ADMIN", tM.id, { schoolId: schoolM2.id }),
  });

  // Fake ai-svc: any call reaching it for a denied caller means they got through.
  aiApp = Fastify({ logger: false });
  aiApp.post("/*", async (req: any) => {
    aiBodies.push(req.body);
    return { questions: [], subjects: [], activities: [], note: "proxied" };
  });
  await aiApp.listen({ port: 0, host: "127.0.0.1" });
  for (const k of ["AI_SVC_URL", FLAG, "INTERNAL_SERVICE_TOKEN"]) envPrev[k] = process.env[k];
  process.env.AI_SVC_URL = `http://127.0.0.1:${(aiApp.server.address() as any).port}`;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  delete process.env[FLAG];

  const { registerLearnerBaselineRoutes } = await import("../src/routes/learner-baseline.js");
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerBaselineRoutes(app);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(envPrev)) {
    if (v === undefined) delete (process.env as any)[k];
    else (process.env as any)[k] = v;
  }
  const { sql } = await import("drizzle-orm");
  for (const tenantId of tenantIds) {
    await db
      .execute(sql`DELETE FROM assessment_responses WHERE attempt_id IN (SELECT id FROM assessment_attempts WHERE tenant_id = ${tenantId})`)
      .catch(() => {});
    await db
      .execute(sql`DELETE FROM access_grant_permissions WHERE grant_id IN (SELECT id FROM learner_access_grants WHERE tenant_id = ${tenantId})`)
      .catch(() => {});
    for (const table of ["iep_profiles", "classroom_enrollments"]) {
      await db
        .execute(sql.raw(`DELETE FROM ${table} WHERE learner_id IN (SELECT id FROM learners WHERE tenant_id = '${tenantId}')`))
        .catch(() => {});
    }
    for (const table of [
      "assessment_attempts",
      "baseline_readiness_snapshots",
      "baseline_requirement_sets",
      "adaptive_event_outbox",
      "parent_assessments",
      "learner_access_grants",
      "learner_teachers",
      "learner_parents",
      "caseload_assignments",
      "classrooms",
      "school_admin_assignments",
      "learners",
      "users",
      "schools",
    ]) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE tenant_id = '${tenantId}'`)).catch(() => {});
    }
    await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`).catch(() => {});
  }
  await app?.close();
  await aiApp?.close();
  await (db as any)?.$client?.end?.({ timeout: 2 });
});

const ALLOWED = [
  "parent",
  "learner",
  "learnerWithClaim",
  "coParentSeat",
  "coParentGrant",
  "classroomTeacher",
  "linkedTeacher",
  "therapistGranted",
  "therapistCaseload",
  "caregiverProgress",
  "schoolAdmin",
  "districtAdmin",
  "platformAdmin",
] as const;

const DENIED = [
  "otherFamilyParent",
  "otherLearner",
  "coParentRevoked",
  "revokedTeacher",
  "classroomOnlyTeacher",
  "unlinkedTeacher",
  "therapistRevoked",
  "unlinkedTherapist",
  "caregiverSchedule",
  "caregiverRevoked",
  "unlinkedCaregiver",
  "serviceRoleJwt",
  "serviceRoleJwtStar",
  "foreignDistrictAdmin",
  "foreignSchoolAdmin",
  "foreignSpedLead",
  "foreignNonprofit",
  "foreignParent",
  "foreignTeacher",
  "foreignTherapist",
  "foreignCaregiver",
] as const;

const bearer = (name: string) => ({ authorization: `Bearer ${t[name]}` });
const service = () => ({ "x-service-token": SERVICE_TOKEN, "x-internal-service": "web" });

const status = (headers: Record<string, string>, id = learnerId) =>
  app.inject({ method: "GET", url: `/api/assessments/learner/discovery/${id}/status`, headers });
const chapter = (headers: Record<string, string>, id = learnerId) =>
  app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${id}/chapter`,
    headers,
    payload: { chapter: { id: "math", subject: "MATH" } },
  });
const complete = (headers: Record<string, string>, id = learnerId) =>
  app.inject({
    method: "POST",
    url: `/api/assessments/learner/discovery/${id}/complete`,
    headers,
    payload: { totalCorrect: 1, totalAttempts: 1, chapterResults: [] },
  });
const legacyBaseline = (headers: Record<string, string>, id = learnerId) =>
  app.inject({ method: "GET", url: `/api/assessments/learner/baseline/${id}`, headers });
/** `hint`: the learner_id to send; `null` sends none; omitted sends the learner's learners.id. */
const generate = (headers: Record<string, string>, hint: string | null = learnerId) =>
  app.inject({
    method: "POST",
    url: "/api/ai/generate-baseline",
    headers,
    payload: { parent_assessment: { functioningLevel: "STANDARD" }, ...(hint === null ? {} : { learner_id: hint }) },
  });

function assertDenied(res: any, label: string) {
  assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
  assert.deepEqual(res.json(), { error: "Access denied" }, label);
}

async function attemptCount(id = learnerId): Promise<number> {
  const { sql } = await import("drizzle-orm");
  const rows = await db.execute(sql`SELECT count(*)::int AS n FROM assessment_attempts WHERE learner_id = ${id}`);
  return Number((rows as any)[0]?.n ?? (rows as any).rows?.[0]?.n ?? 0);
}

/**
 * X34: the status route answers a learner the caller may not reach exactly as
 * it answers an id no learner has — the frozen 404 — so the answer does not
 * reveal whether the learner exists. (The other learner-baseline routes keep
 * their 403 `Access denied`.)
 */
function assertStatusNotAvailable(res: any, label: string) {
  assert.equal(res.statusCode, 404, `${label}: ${res.body}`);
  assert.deepEqual(res.json(), { error: "Learner not available" }, label);
}

test("status: another family, another learner, unlinked or revoked staff and every other-tenant role are refused", { skip: SKIP }, async () => {
  for (const name of DENIED) {
    const byRow = await status(bearer(name));
    assertStatusNotAvailable(byRow, name);
    // The learner's users.id resolves to the same learner — and the same refusal.
    assertStatusNotAvailable(await status(bearer(name), learnerUserId), `${name} (by users.id)`);
    // Byte for byte the answer for an id no learner has.
    const unknown = await status(bearer(name), randomUUID());
    assert.equal(byRow.statusCode, unknown.statusCode, `${name}: unknown vs unreachable status`);
    assert.equal(byRow.body, unknown.body, `${name}: unknown vs unreachable body`);
    assert.equal(byRow.headers["content-type"], unknown.headers["content-type"], `${name}: unknown vs unreachable type`);
  }
  // No token, a garbage token and a wrong service token are not principals at all.
  assert.equal((await status({})).statusCode, 401);
  assert.equal((await status({ authorization: "Bearer not-a-jwt" })).statusCode, 401);
  assert.equal((await status({ "x-service-token": `${SERVICE_TOKEN}x`, "x-internal-service": "web" })).statusCode, 401);
});

test("status: the owner, the learner, delegated guardians, linked staff with authority, campus-scoped admins and the SERVICE principal read it", { skip: SKIP }, async () => {
  for (const name of ALLOWED) {
    const res = await status(bearer(name));
    assert.equal(res.statusCode, 200, `${name}: ${res.body}`);
    assert.equal(res.json().learnerId, learnerId, name);
    assert.equal(res.json().parentAssessmentCompleted, true, name);
  }
  const svc = await status(service());
  assert.equal(svc.statusCode, 200, svc.body);
  assert.equal(svc.json().learnerId, learnerId);
});

test("status: an unknown or malformed id is the frozen 404 for every caller, the SERVICE principal included (X34)", { skip: SKIP }, async () => {
  for (const headers of [bearer(ALLOWED[0]), bearer(DENIED[0]), service()]) {
    for (const id of [randomUUID(), "not-a-uuid", "00000000-0000-0000-0000-000000000000"]) {
      assertStatusNotAvailable(await status(headers, id), `${id}`);
    }
  }
});

test("school scope is the learner's campus: the assigned admin reads it, an admin of another campus of the same tenant does not", { skip: SKIP }, async () => {
  const assigned = await status(bearer("campusAdmin"), multiCampusLearnerId);
  assert.equal(assigned.statusCode, 200, assigned.body);
  assert.equal(assigned.json().learnerId, multiCampusLearnerId);

  const before = aiBodies.length;
  assertStatusNotAvailable(await status(bearer("wrongCampusAdmin"), multiCampusLearnerId), "status");
  assertDenied(await chapter(bearer("wrongCampusAdmin"), multiCampusLearnerId), "chapter");
  // An admin of the learner's own campus in ANOTHER tenant's roster is no one here.
  assertStatusNotAvailable(await status(bearer("schoolAdmin"), multiCampusLearnerId), "cross-tenant campus admin");
  assert.equal(aiBodies.length, before);
});

test("chapter: a denied caller never reaches ai-svc; an authorized one does", { skip: SKIP }, async () => {
  const before = aiBodies.length;
  for (const name of DENIED) assertDenied(await chapter(bearer(name)), name);
  assert.equal(aiBodies.length, before, "no denied caller reached generation");

  for (const name of ALLOWED) {
    const res = await chapter(bearer(name));
    assert.notEqual(res.statusCode, 401, `${name}: ${res.body}`);
    assert.notEqual(res.statusCode, 403, `${name}: ${res.body}`);
  }
  const svc = await chapter(service());
  assert.notEqual(svc.statusCode, 403, svc.body);
  assert.ok(aiBodies.length > before, "authorized callers reached generation");
});

test("flag ON: complete, the legacy baseline GET and generate-baseline refuse the same callers and write nothing", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  try {
    const before = aiBodies.length;
    const attemptsBefore = await attemptCount();
    for (const name of DENIED) {
      assertDenied(await complete(bearer(name)), `complete ${name}`);
      assertDenied(await legacyBaseline(bearer(name)), `legacy ${name}`);
      assertDenied(await generate(bearer(name)), `generate ${name}`);
      // The hint may also be the learner's users.id: same learner, same refusal.
      assertDenied(await generate(bearer(name), learnerUserId), `generate ${name} (by users.id)`);
    }
    assert.equal(aiBodies.length, before, "no denied caller reached ai-svc");
    assert.equal(await attemptCount(), attemptsBefore, "no denied caller wrote an attempt");
  } finally {
    delete process.env[FLAG];
  }
});

test("flag ON: generate-baseline enriches only for a hint the caller may reach", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  try {
    // The owner's hint pulls the learner's stored IEP context into the forward.
    let mark = aiBodies.length;
    const owner = await generate(bearer("parent"));
    assert.equal(owner.statusCode, 200, owner.body);
    assert.equal(owner.json().note, "proxied");
    assert.equal(aiBodies.length, mark + 1);
    assert.ok(JSON.stringify(aiBodies[mark]).includes(IEP_SENTINEL), "the authorized hint is enriched");
    assert.equal(aiBodies[mark].learner_id, undefined, "the hint itself is never forwarded");

    for (const name of ["coParentSeat", "linkedTeacher", "caregiverProgress", "schoolAdmin"]) {
      mark = aiBodies.length;
      const res = await generate(bearer(name));
      assert.equal(res.statusCode, 200, `${name}: ${res.body}`);
      assert.ok(JSON.stringify(aiBodies[mark]).includes(IEP_SENTINEL), `${name} is enriched`);
    }
    mark = aiBodies.length;
    const svc = await generate(service());
    assert.equal(svc.statusCode, 200, svc.body);
    assert.ok(JSON.stringify(aiBodies[mark]).includes(IEP_SENTINEL), "the SERVICE principal is enriched");

    // No hint, an unknown learner and a malformed hint proxy the caller's own
    // payload: nothing of any learner is loaded.
    for (const [label, hint] of [["no hint", null], ["unknown learner", randomUUID()], ["malformed hint", "not-a-uuid"]] as const) {
      mark = aiBodies.length;
      const res = await generate(bearer("unlinkedTeacher"), hint);
      assert.equal(res.statusCode, 200, `${label}: ${res.body}`);
      assert.equal(aiBodies.length, mark + 1, label);
      assert.ok(!JSON.stringify(aiBodies[mark]).includes(IEP_SENTINEL), `${label}: no learner context`);
    }

    // The legacy batch GET is the same decision for the owner.
    const legacy = await legacyBaseline(bearer("parent"));
    assert.equal(legacy.statusCode, 200, legacy.body);
  } finally {
    delete process.env[FLAG];
  }
});

test("flag OFF: the retired routes still answer 410 before any access decision", { skip: SKIP }, async () => {
  delete process.env[FLAG];
  for (const name of ["parent", "unlinkedTeacher", "foreignDistrictAdmin"]) {
    assert.equal((await complete(bearer(name))).statusCode, 410, name);
    assert.equal((await legacyBaseline(bearer(name))).statusCode, 410, name);
    assert.equal((await generate(bearer(name))).statusCode, 410, name);
  }
});

test("a policy lookup that cannot decide is a 503 on every route — never an allow", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { registerLearnerBaselineRoutes } = await import("../src/routes/learner-baseline.js");
  /** The real database, with one method failing the way an unavailable store does. */
  const failing = (method: "transaction" | "select") =>
    new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === method) {
          return () => {
            throw new Error("policy store unavailable");
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  const appFor = async (database: unknown) => {
    const instance = Fastify({ logger: false });
    (instance as any).db = database;
    await registerLearnerBaselineRoutes(instance);
    await instance.ready();
    return instance;
  };
  // Relationship lookups (guardian seat, teacher link, grants) run in a
  // tenant-scoped transaction: with that failing, the learner row still
  // loads but the policy cannot decide.
  const undecided = await appFor(failing("transaction"));
  // With reads failing, the generate-baseline hint cannot even be resolved.
  const unreadable = await appFor(failing("select"));
  const call = (instance: any, method: "GET" | "POST", url: string, name: string, payload?: unknown) =>
    instance.inject({ method, url, headers: bearer(name), ...(payload === undefined ? {} : { payload }) });
  const assertUnavailable = (res: any, label: string) => {
    assert.equal(res.statusCode, 503, `${label}: ${res.body}`);
    assert.match(res.body, /authorization_unavailable/, label);
  };

  process.env[FLAG] = "true";
  try {
    const before = aiBodies.length;
    const attemptsBefore = await attemptCount();
    // Callers whose answer needs a relationship lookup: a co-parent (allowed
    // when it can be read), another family, an unlinked teacher, a caregiver.
    for (const name of ["coParentSeat", "otherFamilyParent", "unlinkedTeacher", "caregiverProgress"]) {
      assertUnavailable(await call(undecided, "GET", `/api/assessments/learner/discovery/${learnerId}/status`, name), `status ${name}`);
      assertUnavailable(
        await call(undecided, "POST", `/api/assessments/learner/discovery/${learnerId}/chapter`, name, { chapter: { id: "math", subject: "MATH" } }),
        `chapter ${name}`,
      );
      assertUnavailable(
        await call(undecided, "POST", `/api/assessments/learner/discovery/${learnerId}/complete`, name, { totalCorrect: 1, totalAttempts: 1, chapterResults: [] }),
        `complete ${name}`,
      );
      assertUnavailable(await call(undecided, "GET", `/api/assessments/learner/baseline/${learnerId}`, name), `legacy ${name}`);
      assertUnavailable(
        await call(undecided, "POST", "/api/ai/generate-baseline", name, { parent_assessment: { functioningLevel: "STANDARD" }, learner_id: learnerId }),
        `generate ${name}`,
      );
    }
    assertUnavailable(
      await call(unreadable, "POST", "/api/ai/generate-baseline", "parent", { parent_assessment: { functioningLevel: "STANDARD" }, learner_id: learnerId }),
      "generate (hint lookup failed)",
    );
    assert.equal(aiBodies.length, before, "an undecided caller never reached ai-svc");
    assert.equal(await attemptCount(), attemptsBefore, "and wrote nothing");
  } finally {
    delete process.env[FLAG];
    await undecided.close();
    await unreadable.close();
  }
});
