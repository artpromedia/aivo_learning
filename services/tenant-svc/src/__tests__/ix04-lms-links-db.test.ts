/**
 * IX04 §C2 / §C3 / §C4 against real Postgres:
 *  - POST /internal/lms/course-link: one classroom per (tenant, provider,
 *    issuer, course), idempotent; school from teacher → configured default →
 *    the only active school → 409; teacher / school / LTI context of another
 *    tenant refused or ignored; teacher of record set only when empty.
 *  - POST /internal/lms/enroll: tenant-checked, idempotent, re-enrol clears
 *    removed_at.
 *  - /api/lms/student-data-consent: tenant from the JWT only; district admin
 *    records / revokes; platform admin may read, never assert; audited.
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without one.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  auditEvents,
  classroomEnrollments,
  classrooms,
  createDb,
  dpaAcceptances,
  learners,
  lmsCourseLinks,
  ltiContexts,
  ltiDeployments,
  ltiPlatforms,
  schools,
  tenants,
  tenantStudentDataConsent,
  users,
} from "@aivo/db";
import { buildApp } from "../server.js";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
// AIVO_REQUIRE_REAL_DB=1 (the CI DB-backed job) turns the skip into a failure.
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && !URL) {
  throw new Error("IX04 tenant-svc DB suite requires real Postgres (AIVO_TEST_DATABASE_URL / DATABASE_URL)");
}
const describeIf = URL ? describe : describe.skip;
const TOKEN = "ix04-tenant-lms-db-token";
const AUTH = { authorization: `Bearer ${TOKEN}` };
const ISSUER = "https://lms.ix04.test";

type Ctx = { actorId: string; actorRole: string; tenant?: { tenantId: string; role: string }; requestId: string };

describeIf("IX04 tenant-svc LMS course links, enrollment and consent basis", () => {
  let app: FastifyInstance;
  let db: ReturnType<typeof createDb>;
  let current: Ctx | null = null;
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeAll(async () => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    db = createDb(URL);
    app = await buildApp({ skipAuth: true, db });
    app.addHook("onRequest", async (req) => {
      if (current) (req as { enterpriseContext?: unknown }).enterpriseContext = current;
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    if (savedToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = savedToken;
  });

  async function newTenant() {
    const [t] = await db
      .insert(tenants)
      .values({ name: `IX04 LMS ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT" } as any)
      .returning();
    return t;
  }
  async function newSchool(tenantId: string, status = "active") {
    const [s] = await db.insert(schools).values({ tenantId, name: `S ${randomUUID().slice(0, 6)}`, status } as any).returning();
    return s;
  }
  async function newUser(tenantId: string, role: string, schoolId?: string) {
    const [u] = await db.insert(users).values({ tenantId, name: role, role, schoolId: schoolId ?? null } as any).returning();
    return u;
  }
  async function newLearner(tenantId: string) {
    const parent = await newUser(tenantId, "PARENT");
    const kid = await newUser(tenantId, "LEARNER");
    const [l] = await db.insert(learners).values({ tenantId, userId: kid.id, parentId: parent.id, name: "Kid" } as any).returning();
    return l;
  }
  async function newLtiContext(tenantId: string) {
    const [p] = await db
      .insert(ltiPlatforms)
      .values({
        tenantId,
        issuer: `${ISSUER}/${randomUUID().slice(0, 6)}`,
        clientId: "client",
        jwksUrl: `${ISSUER}/jwks`,
        authTokenUrl: `${ISSUER}/token`,
        authLoginUrl: `${ISSUER}/auth`,
      })
      .returning();
    const [d] = await db.insert(ltiDeployments).values({ platformId: p.id, deploymentId: "dep-1" }).returning();
    const [c] = await db.insert(ltiContexts).values({ deploymentId: d.id, ltiContextId: "ctx-1", title: "Math" }).returning();
    return c;
  }
  function courseLink(payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/internal/lms/course-link",
      headers: { ...AUTH, "x-tenant-id": String(payload.tenantId) },
      payload,
    });
  }
  function enroll(payload: Record<string, unknown>) {
    return app.inject({ method: "POST", url: "/internal/lms/enroll", headers: AUTH, payload });
  }

  it("course-link: teacher's school, idempotent re-launch, title/context refresh, one classroom", async () => {
    const tenant = await newTenant();
    const schoolA = await newSchool(tenant.id);
    await newSchool(tenant.id); // two schools: only the teacher's school can decide
    const teacher = await newUser(tenant.id, "TEACHER", schoolA.id);
    const context = await newLtiContext(tenant.id);
    const course = `course-${randomUUID()}`;
    const base = { tenantId: tenant.id, provider: "lti", issuer: ISSUER, externalCourseId: course, title: "Grade 4 Math" };

    const first = await courseLink({ ...base, teacherUserId: teacher.id, ltiContextId: context.id });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().created).toBe(true);
    const classroomId = first.json().classroomId;
    const [room] = await db.select().from(classrooms).where(eq(classrooms.id, classroomId));
    expect(room).toMatchObject({ tenantId: tenant.id, schoolId: schoolA.id, teacherId: teacher.id, name: "Grade 4 Math" });
    const [linkRow] = await db.select().from(lmsCourseLinks).where(eq(lmsCourseLinks.classroomId, classroomId));
    expect(linkRow.ltiContextId).toBe(context.id);

    const again = await courseLink({ ...base, title: "Grade 4 Math (renamed)" });
    expect(again.json()).toEqual({ classroomId, created: false });
    const [refreshed] = await db.select().from(lmsCourseLinks).where(eq(lmsCourseLinks.id, linkRow.id));
    expect(refreshed.title).toBe("Grade 4 Math (renamed)");

    // A different teacher re-launching never displaces the teacher of record.
    const other = await newUser(tenant.id, "TEACHER", schoolA.id);
    await courseLink({ ...base, teacherUserId: other.id });
    const [still] = await db.select().from(classrooms).where(eq(classrooms.id, classroomId));
    expect(still.teacherId).toBe(teacher.id);
    expect((await db.select().from(lmsCourseLinks).where(eq(lmsCourseLinks.tenantId, tenant.id))).length).toBe(1);

    // Same course id on a DIFFERENT issuer is a different course.
    const otherIssuer = await courseLink({ ...base, issuer: "https://other-lms.test", teacherUserId: teacher.id });
    expect(otherIssuer.json().created).toBe(true);
    expect(otherIssuer.json().classroomId).not.toBe(classroomId);
  });

  it("course-link school resolution: default school, the only active school, else 409", async () => {
    const tenant = await newTenant();
    const only = await newSchool(tenant.id);
    await newSchool(tenant.id, "inactive");
    const viaOnly = await courseLink({ tenantId: tenant.id, provider: "lti", issuer: ISSUER, externalCourseId: `c-${randomUUID()}`, title: "" });
    expect(viaOnly.statusCode, viaOnly.body).toBe(200);
    const [r1] = await db.select().from(classrooms).where(eq(classrooms.id, viaOnly.json().classroomId));
    expect(r1.schoolId).toBe(only.id);
    expect(r1.teacherId).toBeNull();

    const second = await newSchool(tenant.id);
    const ambiguous = await courseLink({ tenantId: tenant.id, provider: "google_classroom", issuer: "https://classroom.googleapis.com", externalCourseId: `c-${randomUUID()}`, title: "Science" });
    expect(ambiguous.statusCode).toBe(409);
    expect(ambiguous.json()).toEqual({ error: "school_unresolved" });

    const viaDefault = await courseLink({ tenantId: tenant.id, provider: "canvas", issuer: "https://canvas.test", externalCourseId: `c-${randomUUID()}`, title: "Art", defaultSchoolId: second.id });
    expect(viaDefault.statusCode, viaDefault.body).toBe(200);
    const [r2] = await db.select().from(classrooms).where(eq(classrooms.id, viaDefault.json().classroomId));
    expect(r2.schoolId).toBe(second.id);
  });

  it("course-link tenant isolation: foreign teacher/school refused, foreign LTI context ignored", async () => {
    const tenant = await newTenant();
    await newSchool(tenant.id);
    const foreign = await newTenant();
    const foreignSchool = await newSchool(foreign.id);
    const foreignTeacher = await newUser(foreign.id, "TEACHER", foreignSchool.id);
    const foreignContext = await newLtiContext(foreign.id);
    const base = { tenantId: tenant.id, provider: "lti", issuer: ISSUER, externalCourseId: `c-${randomUUID()}`, title: "T" };

    const t = await courseLink({ ...base, teacherUserId: foreignTeacher.id });
    expect(t.statusCode).toBe(422);
    expect(t.json()).toEqual({ error: "teacher_not_in_tenant" });
    const s = await courseLink({ ...base, defaultSchoolId: foreignSchool.id });
    expect(s.statusCode).toBe(422);
    expect(s.json()).toEqual({ error: "school_not_in_tenant" });

    const c = await courseLink({ ...base, ltiContextId: foreignContext.id });
    expect(c.statusCode, c.body).toBe(200);
    const [row] = await db.select().from(lmsCourseLinks).where(eq(lmsCourseLinks.classroomId, c.json().classroomId));
    expect(row.ltiContextId).toBeNull();

    const bad = await courseLink({ ...base, provider: "moodle" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: "invalid_request", field: "provider" });
  });

  it("enroll: tenant-checked, idempotent, re-enrol clears removed_at", async () => {
    const tenant = await newTenant();
    await newSchool(tenant.id);
    const { classroomId } = (await courseLink({ tenantId: tenant.id, provider: "lti", issuer: ISSUER, externalCourseId: `c-${randomUUID()}`, title: "R" })).json();
    const learner = await newLearner(tenant.id);

    const first = await enroll({ tenantId: tenant.id, classroomId, learnerId: learner.id });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().created).toBe(true);
    const again = await enroll({ tenantId: tenant.id, classroomId, learnerId: learner.id });
    expect(again.json()).toEqual({ enrollmentId: first.json().enrollmentId, created: false });

    await db.update(classroomEnrollments).set({ removedAt: new Date() }).where(eq(classroomEnrollments.id, first.json().enrollmentId));
    const back = await enroll({ tenantId: tenant.id, classroomId, learnerId: learner.id });
    expect(back.json().enrollmentId).toBe(first.json().enrollmentId);
    const [row] = await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.id, first.json().enrollmentId));
    expect(row.removedAt).toBeNull();

    const foreign = await newTenant();
    const foreignLearner = await newLearner(foreign.id);
    const crossLearner = await enroll({ tenantId: tenant.id, classroomId, learnerId: foreignLearner.id });
    expect(crossLearner.statusCode).toBe(404);
    expect(crossLearner.json()).toEqual({ error: "learner_not_found" });
    const crossRoom = await enroll({ tenantId: foreign.id, classroomId, learnerId: foreignLearner.id });
    expect(crossRoom.statusCode).toBe(404);
    expect(crossRoom.json()).toEqual({ error: "classroom_not_found" });
    const badId = await enroll({ tenantId: tenant.id, classroomId: "nope", learnerId: learner.id });
    expect(badId.statusCode).toBe(400);
  });

  it("consent basis API: JWT tenant only, district admin asserts/revokes, platform admin reads only", async () => {
    const tenant = await newTenant();
    const admin = await newUser(tenant.id, "DISTRICT_ADMIN");
    const asRole = (role: string, tenantId = tenant.id, actorId = admin.id): Ctx => ({
      actorId,
      actorRole: role,
      tenant: { tenantId, role },
      requestId: "rq",
    });

    current = null;
    expect((await app.inject({ method: "GET", url: "/api/lms/student-data-consent" })).statusCode).toBe(401);

    current = asRole("school_admin");
    const empty = await app.inject({ method: "GET", url: "/api/lms/student-data-consent" });
    expect(empty.statusCode).toBe(200);
    expect(empty.json()).toEqual({ basis: null, recordedAt: null, evidenceRef: null, dpaAcceptanceId: null, revokedAt: null, live: false });

    current = asRole("teacher");
    expect((await app.inject({ method: "GET", url: "/api/lms/student-data-consent" })).statusCode).toBe(403);
    current = asRole("platform_admin");
    const platformPut = await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "ferpa_school_official" } });
    expect(platformPut.statusCode).toBe(403);
    expect(platformPut.json()).toEqual({ error: "forbidden" });
    current = asRole("school_admin");
    expect((await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "ferpa_school_official" } })).statusCode).toBe(403);

    current = asRole("district_admin");
    const badBasis = await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "implied" } });
    expect(badBasis.statusCode).toBe(400);
    const foreign = await newTenant();
    const [foreignDpa] = await db
      .insert(dpaAcceptances)
      .values({ districtId: foreign.id, version: "v1", acceptedById: admin.id, acceptedByName: "X", acceptedByRole: "DISTRICT_ADMIN" })
      .returning();
    const crossDpa = await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "ferpa_school_official", dpaAcceptanceId: foreignDpa.id } });
    expect(crossDpa.statusCode).toBe(422);

    const [dpa] = await db
      .insert(dpaAcceptances)
      .values({ districtId: tenant.id, version: "v1", acceptedById: admin.id, acceptedByName: "X", acceptedByRole: "DISTRICT_ADMIN" })
      .returning();
    // A body tenantId is ignored — the JWT tenant is the only tenant.
    const put = await app.inject({
      method: "PUT",
      url: "/api/lms/student-data-consent",
      payload: { basis: "ferpa_school_official", evidenceRef: "Board minute 2026-14", dpaAcceptanceId: dpa.id, tenantId: foreign.id },
    });
    expect(put.statusCode, put.body).toBe(200);
    expect(put.json()).toMatchObject({ basis: "ferpa_school_official", evidenceRef: "Board minute 2026-14", dpaAcceptanceId: dpa.id, revokedAt: null, live: true });
    expect((await db.select().from(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, foreign.id))).length).toBe(0);
    const [stored] = await db.select().from(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, tenant.id));
    expect(stored.recordedByUserId).toBe(admin.id);

    const revoke = await app.inject({ method: "POST", url: "/api/lms/student-data-consent/revoke" });
    expect(revoke.statusCode).toBe(200);
    expect(revoke.json().live).toBe(false);
    expect(revoke.json().revokedAt).toBeTruthy();

    current = asRole("platform_admin");
    const read = await app.inject({ method: "GET", url: "/api/lms/student-data-consent" });
    expect(read.json()).toMatchObject({ basis: "ferpa_school_official", live: false });

    // Re-recording clears the revocation.
    current = asRole("district_admin");
    const rerecord = await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "district_collected_parental_consent" } });
    expect(rerecord.json()).toMatchObject({ basis: "district_collected_parental_consent", revokedAt: null, live: true, evidenceRef: null });

    current = asRole("district_admin", foreign.id, randomUUID());
    const noRow = await app.inject({ method: "POST", url: "/api/lms/student-data-consent/revoke" });
    expect(noRow.statusCode).toBe(404);
    expect(noRow.json()).toEqual({ error: "consent_not_found" });

    const audits = await db
      .select({ eventType: auditEvents.eventType, details: auditEvents.details })
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, tenant.id)));
    const types = audits.map((a) => a.eventType);
    expect(types.filter((t) => t === "LMS_STUDENT_DATA_CONSENT_RECORDED")).toHaveLength(2);
    expect(types.filter((t) => t === "LMS_STUDENT_DATA_CONSENT_REVOKED")).toHaveLength(1);
    current = null;
  });

  it("SEC-4: a self-registered district awaiting verification cannot record a school consent basis; verification flips it", async () => {
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `SEC4 pending ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT", verificationStatus: "pending" } as any)
      .returning();
    const admin = await newUser(tenant.id, "DISTRICT_ADMIN");
    current = { actorId: admin.id, actorRole: "district_admin", tenant: { tenantId: tenant.id, role: "district_admin" }, requestId: "rq" };

    const refused = await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "ferpa_school_official" } });
    expect(refused.statusCode).toBe(403);
    expect(refused.json().code).toBe("tenant_verification_pending");
    expect((await db.select().from(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, tenant.id))).length).toBe(0);

    // A rejected tenant is no consent authority either.
    await db.update(tenants).set({ verificationStatus: "rejected" } as any).where(eq(tenants.id, tenant.id));
    expect((await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "ferpa_school_official" } })).statusCode).toBe(403);

    // The platform review approves it (identity-svc writes the status): now it can.
    await db.update(tenants).set({ verificationStatus: "verified" } as any).where(eq(tenants.id, tenant.id));
    const ok = await app.inject({ method: "PUT", url: "/api/lms/student-data-consent", payload: { basis: "ferpa_school_official" } });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().live).toBe(true);
    current = null;
  });
});
