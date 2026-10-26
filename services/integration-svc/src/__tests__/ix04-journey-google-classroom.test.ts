/**
 * IX04 JOURNEY — Google Classroom API connection: a teacher assigns AIVO
 * work through the API connector, the child completes it in AIVO, and the
 * grade lands on the student's Classroom submission. One process, REAL
 * database, REAL integration-svc composition (buildApp); the stub Classroom
 * API and the tenant-svc course-link stub are reached over real HTTP through
 * the network seam in ix04-journey-stubs.ts (DNS + fetch for stub hosts).
 *
 *   the district has a live Google Classroom connection + a consent basis;
 *   classroom-sync already knows the course and its roster
 *   → the teacher POSTs /api/lms/assignments (graded tutor unit, 10 points)
 *   → AIVO creates the courseWork through the Classroom API and maps the
 *     course to an AIVO classroom (tenant-svc course-link)
 *   → the SIS enrolls the child in that classroom
 *   → lesson completed (masteryScore 0.8)
 *   → studentSubmissions.patch answers 503 once; the drain retries
 *   → the submission's assignedGrade/draftGrade = 8, exactly one patch, the
 *     body is exactly {assignedGrade, draftGrade}
 *   → a re-delivery patches nothing; homework help is completion-only and
 *     Classroom has no completion state, so nothing is sent for it.
 *
 * Skips without DATABASE_URL; fails closed under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import * as jose from "jose";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  holdPassbackDrainLock,
  installFakeInternet,
  settleStaleAttempts,
  startStubDirectory,
  startStubGoogleClassroom,
  type FakeInternet,
  type StubDirectory,
  type StubGoogleClassroom,
} from "./ix04-journey-stubs.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const TOKEN = "ix04-journey-gc-service-token";
const APP_URL = "https://app.aivo-journey.test";
const GC_ISSUER = "https://classroom.googleapis.com";
const ENV_KEYS = [
  "LTI_PRIVATE_KEY",
  "INTERNAL_SERVICE_TOKEN",
  "IDENTITY_SVC_URL",
  "TENANT_SVC_URL",
  "APP_URL",
  "AIVO_FEATURE_CLASSROOM_SYNC",
  "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS",
] as const;
const savedEnv: Record<string, string | undefined> = {};

const r = randomUUID().slice(0, 8);
const COURSE_ID = `gc-course-${r}`;
const COURSE_NAME = `Grade 5 Math ${r}`;
const GOOGLE_TEACHER = `g-teacher-${r}`;
const GOOGLE_STUDENT = `g-student-${r}`;
const STUDENT_NAME = `Riley Sentinel ${r}`;
const STUDENT_EMAIL = `riley.sentinel.${r}@district.test`;
const TEACHER_NAME = `Morgan Teacher ${r}`;
const TEACHER_EMAIL = `morgan.teacher.${r}@district.test`;

let S: any;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let releaseDrainLock: (() => Promise<void>) | null = null;
let app: FastifyInstance;
let net: FakeInternet;
let classroom: StubGoogleClassroom;
let directory: StubDirectory;
let drainLmsPassbackOnce: typeof import("../passback/worker.js").drainLmsPassbackOnce;
let findForbiddenField: typeof import("../passback/event.js").findForbiddenField;
let signJWT: (payload: Record<string, unknown>, expiresIn?: string) => Promise<string>;

const tenantId = randomUUID();
let teacherId = "";
let learnerId = "";
let connectionId = "";
let assignmentId = "";
let courseWorkId = "";
let homeworkAssignmentId = "";
let homeworkCourseWorkId = "";
let classroomId = "";
let lessonEvent: Record<string, any> | null = null;

const future = (ms: number) => new Date(Date.now() + ms);

async function postEvent(body: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/internal/lms/events",
    headers: { "x-service-token": TOKEN, "x-tenant-id": String(body.tenantId) },
    payload: body,
  });
}

async function createAssignment(payload: Record<string, unknown>) {
  const teacherToken = await signJWT({ sub: teacherId, role: "TEACHER", tenantId });
  return app.inject({
    method: "POST",
    url: "/api/lms/assignments",
    headers: { authorization: `Bearer ${teacherToken}` },
    payload,
  });
}

/**
 * One drain pass of this journey. It claims Classroom-family rows only, so it
 * never claims (or posts) the LTI journey's rows when the files share a
 * database. The default `limit` (50) could starve this row behind older rows
 * of other suites, so the pass takes the maximum.
 */
async function drain(now?: Date) {
  return drainLmsPassbackOnce(db, {
    ...(now ? { now } : {}),
    limit: 500,
    isEnabled: (f) => f === "classroomSync" || f === "classroomSyncSubmissions",
  });
}

const patchesTo = (cw: string) =>
  classroom.requests.filter((q) => q.method === "PATCH" && q.url.includes(`/courseWork/${cw}/studentSubmissions/`));

describe.skipIf(SKIP)("IX04 journey — Google Classroom: assign through the API, the grade lands on the submission", () => {
  beforeAll(async () => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
    const { privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
    process.env.LTI_PRIVATE_KEY = await jose.exportPKCS8(privateKey);
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    process.env.APP_URL = APP_URL;
    // The base configmap keeps these "false"; a district turns them on.
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "true";

    S = await import("@aivo/db");
    const security = await import("@aivo/security");
    await security.initKeys();
    signJWT = security.signJWT as typeof signJWT;
    const provisioned = await S.provisionTestDatabase();
    db = provisioned.db;
    teardown = provisioned.teardown;
    // Serialize with the other passback-draining DB suites (see the helper).
    releaseDrainLock = await holdPassbackDrainLock(db);
    ({ drainLmsPassbackOnce } = await import("../passback/worker.js"));
    ({ findForbiddenField } = await import("../passback/event.js"));
    await settleStaleAttempts(db, S);

    // ── the district as the SIS + classroom-sync left it ────────────────────
    await db.insert(S.tenants).values({ id: tenantId, name: `IX04 GC District ${r}`, type: "B2B_DISTRICT" });
    const [school] = await db.insert(S.schools).values({ tenantId, name: `Journey Elementary ${r}` }).returning();
    const [teacher] = await db
      .insert(S.users)
      .values({ tenantId, role: "TEACHER", name: TEACHER_NAME, email: TEACHER_EMAIL, schoolId: school.id })
      .returning();
    teacherId = teacher.id;
    const [parent] = await db.insert(S.users).values({ tenantId, role: "PARENT", name: `${STUDENT_NAME} Family` }).returning();
    const [learnerUser] = await db
      .insert(S.users)
      .values({ tenantId, role: "LEARNER", name: STUDENT_NAME, email: STUDENT_EMAIL, schoolId: school.id })
      .returning();
    const [learner] = await db
      .insert(S.learners)
      .values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: STUDENT_NAME, gradeLevel: "5", schoolId: school.id })
      .returning();
    learnerId = learner.id;
    await db.insert(S.tenantStudentDataConsent).values({ tenantId, basis: "district_collected_parental_consent", evidenceRef: "consent-forms-2026" });

    net = installFakeInternet();
    classroom = await startStubGoogleClassroom({ fakeInternet: net, accessToken: `gc-access-${r}` });
    classroom.students.set(COURSE_ID, new Set([GOOGLE_STUDENT]));
    directory = await startStubDirectory({ db, S, token: TOKEN });
    process.env.TENANT_SVC_URL = directory.base;
    process.env.IDENTITY_SVC_URL = directory.base;

    const [conn] = await db
      .insert(S.integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: new Date(),
        credentials: { accessToken: classroom.accessToken },
        config: { syncMode: "classwork_submissions" },
      })
      .returning();
    connectionId = conn.id;
    await db.insert(S.externalCourses).values({
      tenantId,
      connectionId,
      provider: "google_classroom",
      externalId: COURSE_ID,
      name: COURSE_NAME,
      ownerExternalId: GOOGLE_TEACHER,
    });
    await db.insert(S.integrationRosterMappings).values([
      { connectionId, externalId: GOOGLE_TEACHER, externalType: "teacher", aivoId: teacherId, aivoType: "teacher" },
      { connectionId, externalId: GOOGLE_STUDENT, externalType: "student", aivoId: learnerId, aivoType: "learner" },
    ]);

    const { buildApp } = await import("../server.js");
    app = await buildApp({ db });
    await app.ready();
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await classroom?.close();
    await directory?.close();
    net?.restore();
    await releaseDrainLock?.();
    await teardown?.();
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("1. the teacher assigns a graded AIVO tutor unit (10 points) through the Classroom API", async () => {
    const res = await createAssignment({
      connectionId,
      externalCourseId: COURSE_ID,
      activityType: "tutor_unit",
      activityId: "nova",
      title: "Nova — fractions, week 3",
      gradingMode: "graded",
      scoreMaximum: 10,
    });
    expect(res.statusCode).toBe(201);
    ({ assignmentId, externalAssignmentId: courseWorkId } = res.json());
    const cw = classroom.courseWork.get(courseWorkId)!;
    expect(cw.courseId).toBe(COURSE_ID);
    expect(cw.body).toEqual({
      title: "Nova — fractions, week 3",
      workType: "ASSIGNMENT",
      state: "PUBLISHED",
      maxPoints: 10,
      materials: [{ link: { url: `${APP_URL}/lti/activities/${assignmentId}` } }],
    });

    // tenant-svc mapped the course to an AIVO classroom taught by this teacher.
    const link = directory.calls.find((c) => c.path === "/internal/lms/course-link")!;
    expect(link.authorized).toBe(true);
    expect(link.body).toEqual({ tenantId, provider: "google_classroom", issuer: GC_ISSUER, externalCourseId: COURSE_ID, title: COURSE_NAME, teacherUserId: teacherId });
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(S.lmsAssignments).where(eq(S.lmsAssignments.id, assignmentId));
    expect(row).toMatchObject({
      tenantId,
      provider: "google_classroom",
      connectionId,
      issuer: GC_ISSUER,
      externalCourseId: COURSE_ID,
      externalAssignmentId: courseWorkId,
      activityType: "tutor_unit",
      activityId: "nova",
      gradingMode: "graded",
      scoreMaximum: 10,
      status: "active",
      createdByUserId: teacherId,
    });
    classroomId = row.classroomId;
    const [c] = await db.select().from(S.classrooms).where(eq(S.classrooms.id, classroomId));
    expect(c).toMatchObject({ tenantId, teacherId, name: COURSE_NAME });
  });

  it("2. the SIS enrolls the child in the course's AIVO classroom", async () => {
    // tenant-svc's enroll route (what the SIS enrollment upsert does).
    const res = await net.realFetch(`${directory.base}/internal/lms/enroll`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json", "x-tenant-id": tenantId },
      body: JSON.stringify({ tenantId, classroomId, learnerId }),
    });
    expect(res.status).toBe(200);
  });

  it("3. lesson completed (mastery 0.8) → Classroom answers 503 once → the retry sets the grade to 8", async () => {
    lessonEvent = {
      schema: "aivo.lms-activity-event/1",
      eventType: "learning.lesson_completed",
      sourceEventId: `lesson-session-${randomUUID()}`,
      tenantId,
      learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "nova", skillIds: ["math.fractions.add"] },
      completion: "completed",
      masteryScore: 0.8,
      skillMastery: { "math.fractions.add": 0.8 },
      masteryBasis: "bkt_p_mastery",
    };
    const res = await postEvent(lessonEvent);
    expect(res.json()).toEqual({ matched: 1, recorded: 1 });

    classroom.failNextPatches = 1;
    await drain();
    const { eq } = await import("drizzle-orm");
    const [failed] = await db.select().from(S.lmsPassbackAttempts).where(eq(S.lmsPassbackAttempts.assignmentId, assignmentId));
    expect(failed).toMatchObject({ status: "failed", attempts: 1, lastStatusCode: 503, lastError: "http_503", scoreGiven: 8, scoreMaximum: 10 });
    const sub = classroom.courseWork.get(courseWorkId)!.submissions.get(GOOGLE_STUDENT)!;
    expect(sub.assignedGrade).toBeUndefined();

    await drain(future(10 * 60_000));
    expect(sub.patches).toEqual([{ assignedGrade: 8, draftGrade: 8 }]);
    expect(sub.assignedGrade).toBe(8);
    expect(sub.draftGrade).toBe(8);
    const [posted] = await db.select().from(S.lmsPassbackAttempts).where(eq(S.lmsPassbackAttempts.assignmentId, assignmentId));
    expect(posted).toMatchObject({ status: "posted", attempts: 2, lastStatusCode: 200 });

    // The learner was addressed by the Google id classroom-sync resolved
    // (F4 roster link, written because the district has a live basis).
    const patches = patchesTo(courseWorkId);
    expect(patches).toHaveLength(2); // the 503 and the accepted patch
    expect(new URL(patches[1].url, GC_ISSUER).searchParams.get("updateMask")).toBe("assignedGrade,draftGrade");
    const list = classroom.requests.find((q) => q.method === "GET" && q.url.includes(`/courseWork/${courseWorkId}/studentSubmissions`))!;
    expect(new URL(list.url, GC_ISSUER).searchParams.get("userId")).toBe(GOOGLE_STUDENT);
    const links = await db.select().from(S.lmsUserLinks).where(eq(S.lmsUserLinks.tenantId, tenantId));
    expect(links).toEqual([expect.objectContaining({ provider: "google_classroom", issuer: GC_ISSUER, externalUserId: GOOGLE_STUDENT, aivoLearnerId: learnerId, matchedBy: "roster" })]);
  });

  it("4. a second delivery of the same event patches nothing", async () => {
    expect((await postEvent(lessonEvent!)).json()).toEqual({ matched: 1, recorded: 0 });
    await drain(future(24 * 3600_000));
    expect(patchesTo(courseWorkId)).toHaveLength(2);
  });

  it("5. homework help is completion-only: Classroom has no completion state, so nothing is sent", async () => {
    const res = await createAssignment({
      connectionId,
      externalCourseId: COURSE_ID,
      activityType: "homework",
      activityId: "tutor:nova",
      title: "Homework help with Nova",
      gradingMode: "completion",
      scoreMaximum: 10,
    });
    expect(res.statusCode).toBe(201);
    ({ assignmentId: homeworkAssignmentId, externalAssignmentId: homeworkCourseWorkId } = res.json());
    const hw = await postEvent({
      schema: "aivo.lms-activity-event/1",
      eventType: "homework.session.completed",
      sourceEventId: `homework-session-${randomUUID()}`,
      tenantId,
      learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "nova" },
      completion: "completed",
    });
    expect(hw.json()).toEqual({ matched: 1, recorded: 1 });
    await drain(future(25 * 3600_000));
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(S.lmsPassbackAttempts).where(eq(S.lmsPassbackAttempts.assignmentId, homeworkAssignmentId));
    expect(row).toMatchObject({ scoreBasis: "completion_only", scoreGiven: null, status: "skipped", lastError: "completion_unsupported_by_provider" });
    expect(classroom.requests.some((q) => q.method !== "POST" && q.url.includes(`/courseWork/${homeworkCourseWorkId}/`))).toBe(false);
  });

  it("6. work outside an assignment posts nothing", async () => {
    const before = classroom.requests.length;
    const res = await postEvent({ ...lessonEvent!, sourceEventId: `lesson-session-${randomUUID()}`, activity: { tutorSlug: "sage" } });
    expect(res.json()).toEqual({ matched: 0, recorded: 0 });
    await drain(future(26 * 3600_000));
    expect(classroom.requests.length).toBe(before);
  });

  it("7. privacy: nothing AIVO sent Classroom carries a profile field, a name or an email", () => {
    expect(classroom.requests.length).toBeGreaterThan(0);
    for (const q of classroom.requests) {
      const serialized = `${q.url} ${q.raw}`;
      for (const s of [STUDENT_NAME, STUDENT_EMAIL, TEACHER_NAME, TEACHER_EMAIL]) expect(serialized).not.toContain(s);
      if (q.body && typeof q.body === "object") expect(findForbiddenField(q.body)).toBeNull();
    }
    for (const q of classroom.requests.filter((x) => x.method === "PATCH")) {
      expect(Object.keys(q.body ?? {}).sort()).toEqual(["assignedGrade", "draftGrade"]);
    }
  });
});
