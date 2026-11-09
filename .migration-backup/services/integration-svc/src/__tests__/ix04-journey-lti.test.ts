/**
 * IX04 JOURNEY — district connects once, any teacher assigns, work lands in
 * the gradebook (LTI 1.3), end to end in one process against a REAL
 * database and the REAL integration-svc composition (buildApp).
 *
 *   district admin mints a registration URL
 *   → the LMS runs IMS Dynamic Registration against AIVO
 *   → a teacher launches a deep-linking request (JIT teacher + course link)
 *   → picks AIVO activities (graded tutor unit, 10 points; homework help)
 *   → the platform verifies AIVO's signed response and creates the links +
 *     line items
 *   → a student launches BEFORE the district recorded a consent basis:
 *     refused, nothing created
 *   → the district records its basis; the student launches (JIT learner,
 *     enrolled; the assignment binds to the line item)
 *   → lesson completed (masteryScore 0.8) at /internal/lms/events
 *   → the platform answers 503 once; the drain retries
 *   → the line item holds exactly ONE score: 8 of 10, for the student's
 *     platform sub, no profile fields; a re-delivery posts nothing new
 *   → homework posts completion only; work outside an assignment posts
 *     nothing.
 *
 * The outside world (stub LMS, identity-svc/tenant-svc directory) is in
 * ix04-journey-stubs.ts; the ONLY seam is the network (DNS + fetch for stub
 * hosts). The platform verifies AIVO's deep-linking response and AGS client
 * assertion against the jwks_uri AIVO registered, as a real LMS does.
 *
 * Skips without DATABASE_URL; fails closed under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import * as jose from "jose";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  LIS_INSTRUCTOR,
  LIS_LEARNER,
  holdPassbackDrainLock,
  installFakeInternet,
  settleStaleAttempts,
  startStubDirectory,
  startStubLtiPlatform,
  type FakeInternet,
  type LaunchInput,
  type StubDirectory,
  type StubLtiPlatform,
  type StubResourceLink,
} from "./ix04-journey-stubs.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const TOKEN = "ix04-journey-lti-service-token";
const APP_URL = "https://app.aivo-journey.test";
const ENV_KEYS = [
  "LTI_PRIVATE_KEY",
  "INTERNAL_SERVICE_TOKEN",
  "IDENTITY_SVC_URL",
  "TENANT_SVC_URL",
  "APP_URL",
  "INTEGRATION_PUBLIC_URL",
  "LTI_TARGET_ORIGIN_ALLOWLIST",
] as const;
const savedEnv: Record<string, string | undefined> = {};

// What the LMS knows about its people — the sentinels no AIVO → LMS request
// may ever carry back (the LMS supplied them; AIVO never echoes them).
const r = randomUUID().slice(0, 8);
const COURSE = { id: `course-algebra-${r}`, title: "Grade 7 Math — Period 2" };
const TEACHER = { sub: `lms-teacher-${r}`, email: `terry.teacher.${r}@district.test`, name: `Terry Teacher ${r}` };
const STUDENT = { sub: `lms-student-${r}`, email: `sam.sentinel.${r}@district.test`, name: `Sam Sentinel ${r}` };

let S: any;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let releaseDrainLock: (() => Promise<void>) | null = null;
let app: FastifyInstance;
let net: FakeInternet;
let platform: StubLtiPlatform;
let directory: StubDirectory;
let drainLmsPassbackOnce: typeof import("../passback/worker.js").drainLmsPassbackOnce;
let findForbiddenField: typeof import("../passback/event.js").findForbiddenField;
let signJWT: (payload: Record<string, unknown>, expiresIn?: string) => Promise<string>;

// Journey state carried across the serial steps.
const tenantId = randomUUID();
let schoolId = "";
let teacherUserId = "";
let classroomId = "";
let deepLinkSession = "";
let links: StubResourceLink[] = [];
let learnerId = "";
let lessonEvent: Record<string, any> | null = null;
const deepLinkResponses: string[] = [];

const future = (ms: number) => new Date(Date.now() + ms);

async function launch(input: LaunchInput, target = `${APP_URL}/lti/launch`) {
  const login = await app.inject({
    method: "GET",
    url: `/api/lti/login?${new URLSearchParams({
      iss: platform.issuer,
      client_id: platform.clientId,
      login_hint: input.sub,
      target_link_uri: target,
      lti_deployment_id: platform.deploymentId,
    }).toString()}`,
  });
  expect(login.statusCode).toBe(302);
  const auth = new URL(String(login.headers.location));
  // The platform's auth endpoint, carrying AIVO's own launch endpoint as the
  // form_post target (BX11).
  expect(`${auth.origin}${auth.pathname}`).toBe(`${platform.issuer}/auth`);
  expect(auth.searchParams.get("redirect_uri")).toBe(`${APP_URL}/api/lti/launch`);
  const idToken = await platform.signLaunch(auth.searchParams.get("nonce")!, input);
  return app.inject({
    method: "POST",
    url: "/api/lti/launch",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams({ id_token: idToken, state: auth.searchParams.get("state")! }).toString(),
  });
}

function sessionOf(location: string) {
  const url = new URL(location);
  return {
    session: jose.decodeJwt(url.searchParams.get("aivo_lti_session")!) as Record<string, any>,
    deepLink: url.searchParams.get("aivo_lti_deep_link"),
  };
}

async function postEvent(body: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/internal/lms/events",
    headers: { "x-service-token": TOKEN, "x-tenant-id": String(body.tenantId) },
    payload: body,
  });
}

/**
 * One drain pass of this journey. It claims LTI rows only, so it never claims
 * (or posts) the Google Classroom journey's rows when the files share a
 * database, and it takes the maximum `limit` so older rows of other suites
 * cannot starve this journey's row.
 */
async function drain(now?: Date) {
  return drainLmsPassbackOnce(db, { ...(now ? { now } : {}), limit: 500, isEnabled: (f) => f === "lti13" });
}

async function rows(table: any, where: any) {
  return db.select().from(table).where(where);
}

describe.skipIf(SKIP)("IX04 journey — LTI 1.3: register once, assign by deep link, score lands at the line item", () => {
  beforeAll(async () => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
    const { privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
    process.env.LTI_PRIVATE_KEY = await jose.exportPKCS8(privateKey);
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    process.env.APP_URL = APP_URL;
    process.env.LTI_TARGET_ORIGIN_ALLOWLIST = APP_URL;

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
    // Rows left pending by earlier, finished runs on this database must not
    // ride along in this journey's future-clock drains. Only stale rows: a
    // concurrently running suite's rows are left alone.
    await settleStaleAttempts(db, S);

    // The district: one tenant, one school (course-link resolves it).
    await db.insert(S.tenants).values({ id: tenantId, name: `IX04 Journey District ${r}`, type: "B2B_DISTRICT" });
    const [school] = await db.insert(S.schools).values({ tenantId, name: `Journey Middle School ${r}` }).returning();
    schoolId = school.id;

    net = installFakeInternet();
    platform = await startStubLtiPlatform({ host: `lms-${r}.journey.example`, fakeInternet: net });
    directory = await startStubDirectory({ db, S, token: TOKEN });
    process.env.IDENTITY_SVC_URL = directory.base;
    process.env.TENANT_SVC_URL = directory.base;

    const { buildApp } = await import("../server.js");
    app = await buildApp({ db });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const addr = app.server.address();
    // Where the LMS reaches AIVO's protocol endpoints (login, JWKS).
    process.env.INTEGRATION_PUBLIC_URL = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await platform?.close();
    await directory?.close();
    net?.restore();
    await releaseDrainLock?.();
    await teardown?.();
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("1. the district admin registers the LMS once (IMS Dynamic Registration)", async () => {
    const adminToken = await signJWT({ sub: randomUUID(), role: "DISTRICT_ADMIN", tenantId });
    const minted = await app.inject({
      method: "POST",
      url: "/api/lti/dynamic-registration/tokens",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { label: "District Canvas" },
    });
    expect(minted.statusCode).toBe(201);
    const registrationUrl = new URL(minted.json().registrationUrl);
    expect(registrationUrl.pathname).toBe("/api/lti/register");

    // The LMS opens the URL with its openid_configuration + registration token.
    const q = new URLSearchParams({
      aivo_registration: registrationUrl.searchParams.get("aivo_registration")!,
      openid_configuration: `${platform.issuer}/.well-known/openid-configuration`,
      registration_token: "platform-registration-token",
    });
    const page = await app.inject({ method: "GET", url: `/api/lti/register?${q.toString()}` });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("org.imslti.dr.put");

    expect(platform.registrations).toHaveLength(1);
    const [reg] = platform.registrations;
    expect(reg.authorization).toBe("Bearer platform-registration-token");
    expect(reg.body.jwks_uri).toBe(`${process.env.INTEGRATION_PUBLIC_URL}/api/lti/jwks`);
    expect(reg.body.initiate_login_uri).toBe(`${process.env.INTEGRATION_PUBLIC_URL}/api/lti/login`);
    expect(reg.body.redirect_uris).toEqual([`${APP_URL}/api/lti/launch`]);
    expect(String(reg.body.scope)).toContain("https://purl.imsglobal.org/spec/lti-ags/scope/score");

    const { eq } = await import("drizzle-orm");
    const platforms = await rows(S.ltiPlatforms, eq(S.ltiPlatforms.tenantId, tenantId));
    expect(platforms).toHaveLength(1);
    expect(platforms[0]).toMatchObject({
      issuer: platform.issuer,
      clientId: platform.clientId,
      jwksUrl: `${platform.issuer}/jwks`,
      authTokenUrl: `${platform.issuer}/token`,
      authLoginUrl: `${platform.issuer}/auth`,
    });
    const deployments = await rows(S.ltiDeployments, eq(S.ltiDeployments.platformId, platforms[0].id));
    expect(deployments.map((d: any) => d.deploymentId)).toEqual([platform.deploymentId]);

    // Single use: the same URL cannot register again.
    const replay = await app.inject({ method: "GET", url: `/api/lti/register?${q.toString()}` });
    expect(replay.statusCode).toBe(409);
    expect(platform.registrations).toHaveLength(1);
  });

  it("2. a teacher launches a deep-linking request: JIT teacher, course → AIVO classroom", async () => {
    const res = await launch(
      {
        sub: TEACHER.sub,
        roles: [LIS_INSTRUCTOR],
        messageType: "LtiDeepLinkingRequest",
        context: COURSE,
        email: TEACHER.email,
        name: TEACHER.name,
      },
      `${APP_URL}/lti/deep-link`,
    );
    expect(res.statusCode).toBe(302);
    const { session, deepLink } = sessionOf(String(res.headers.location));
    expect(deepLink).toBeTruthy();
    deepLinkSession = deepLink!;
    expect(session.role).toBe("TEACHER");
    expect(session.tenantId).toBe(tenantId);
    expect(session.lti.platformSub).toBe(TEACHER.sub);
    teacherUserId = session.sub;
    classroomId = session.lti.classroomId;
    expect(classroomId).toMatch(/^[0-9a-f-]{36}$/);

    const { and, eq } = await import("drizzle-orm");
    const [teacher] = await rows(S.users, eq(S.users.id, teacherUserId));
    expect(teacher).toMatchObject({ tenantId, role: "TEACHER", email: TEACHER.email });
    const [link] = await rows(
      S.lmsUserLinks,
      and(eq(S.lmsUserLinks.tenantId, tenantId), eq(S.lmsUserLinks.externalUserId, TEACHER.sub)),
    );
    expect(link).toMatchObject({ provider: "lti", issuer: platform.issuer, aivoUserId: teacherUserId, aivoRole: "TEACHER", matchedBy: "created" });
    const [classroom] = await rows(S.classrooms, eq(S.classrooms.id, classroomId));
    expect(classroom).toMatchObject({ tenantId, schoolId, teacherId: teacherUserId });
    const [course] = await rows(S.lmsCourseLinks, eq(S.lmsCourseLinks.classroomId, classroomId));
    expect(course).toMatchObject({ tenantId, provider: "lti", issuer: platform.issuer, externalCourseId: COURSE.id });
    expect(directory.calls.map((c) => c.path)).toEqual(["/internal/lms/link-user", "/internal/lms/course-link"]);
    expect(directory.calls.every((c) => c.authorized)).toBe(true);
  });

  // Registration advertises jwks_uri = <base>/api/lti/jwks. It must serve
  // the key AIVO signs deep-linking responses and AGS client assertions with
  // (LTI_PRIVATE_KEY), or a dynamically registered LMS verifies neither:
  // nothing is assigned and no score posts. (IX04 defect: the secured
  // registrar used to claim the path and serve only oidc_signing_keys —
  // empty here.) Steps 3 and 6 then verify against this URL, never another.
  it("2b. the jwks_uri AIVO registers serves the key AIVO signs LTI messages with", async () => {
    const registered = platform.registeredJwksUri();
    expect(registered).toBe(`${process.env.INTEGRATION_PUBLIC_URL}/api/lti/jwks`);
    const res = await net.realFetch(registered!);
    expect(res.status).toBe(200);
    const advertised = (await res.json()) as { keys: Array<Record<string, unknown>> };
    expect(advertised.keys.map((k) => k.kid)).toEqual(expect.arrayContaining(["aivo-lti-key-1"]));
    for (const key of advertised.keys) {
      for (const m of ["d", "p", "q", "dp", "dq", "qi"]) expect(key[m]).toBeUndefined();
    }
    const wellKnown = (await app.inject({ method: "GET", url: "/.well-known/jwks.json" })).json() as { keys: unknown[] };
    expect(wellKnown).toEqual(advertised);
  });

  it("3. the teacher assigns AIVO work: graded tutor unit (10 points) + homework help", async () => {
    const teacherToken = await signJWT({ sub: teacherUserId, role: "TEACHER", tenantId });
    const catalog = await app.inject({
      method: "GET",
      url: `/api/lti/deeplinking/activities?${new URLSearchParams({ deep_link_session: deepLinkSession, activityType: "tutor_unit" })}`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    expect(catalog.statusCode).toBe(200);
    expect(catalog.json()).toMatchObject({ assignable: true, classroomId });
    expect(catalog.json().activities.map((a: any) => a.activityId)).toContain("nova");

    const select = await app.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      headers: { authorization: `Bearer ${teacherToken}` },
      payload: {
        deep_link_session: deepLinkSession,
        selections: [
          { activityType: "tutor_unit", activityId: "nova", title: "Nova — fractions, week 3", gradingMode: "graded", scoreMaximum: 10 },
          { activityType: "homework", activityId: "tutor:nova", title: "Homework help with Nova", gradingMode: "graded", scoreMaximum: 10 },
        ],
      },
    });
    expect(select.statusCode).toBe(200);
    const { jwt, return_url } = select.json();
    expect(return_url).toBe(`${platform.issuer}/deep_link_return`);
    deepLinkResponses.push(jwt);

    // The platform verifies the response against AIVO's REGISTERED jwks_uri
    // and creates the resource links + line items it describes.
    links = await platform.acceptDeepLinkingResponse(jwt);
    expect(links).toHaveLength(2);
    const [tutorLink, homeworkLink] = links;
    const tutorItem = platform.lineItems.get(tutorLink.lineItemId!)!;
    expect(tutorItem).toMatchObject({ scoreMaximum: 10, label: "Nova — fractions, week 3", tag: "aivo:tutor_unit" });
    expect(tutorItem.resourceId).toBe(tutorLink.custom.aivo_assignment_id);
    expect(tutorLink.custom).toMatchObject({
      aivo_activity_type: "tutor_unit",
      aivo_activity_id: "nova",
      aivo_grading_mode: "graded",
      aivo_score_maximum: "10",
    });
    // Homework help is completion-only whatever the picker sent.
    expect(homeworkLink.custom).toMatchObject({ aivo_activity_type: "homework", aivo_grading_mode: "completion" });

    const { eq } = await import("drizzle-orm");
    const assignments = await rows(S.lmsAssignments, eq(S.lmsAssignments.tenantId, tenantId));
    expect(assignments).toHaveLength(2);
    const tutorRow = assignments.find((a: any) => a.id === tutorLink.custom.aivo_assignment_id);
    expect(tutorRow).toMatchObject({
      provider: "lti",
      issuer: platform.issuer,
      externalCourseId: COURSE.id,
      classroomId,
      activityType: "tutor_unit",
      activityId: "nova",
      gradingMode: "graded",
      scoreMaximum: 10,
      createdByUserId: teacherUserId,
      status: "pending_link",
    });
  });

  it("4. consent basis missing → the student launch is refused and no learner is created", async () => {
    const before = directory.calls.length;
    const res = await launch({ sub: STUDENT.sub, roles: [LIS_LEARNER], context: COURSE, resourceLink: links[0], email: STUDENT.email, name: STUDENT.name });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "consent_basis_missing" });
    expect(res.headers.location).toBeUndefined();
    // No identity/tenant call was made, and nothing about the child exists.
    expect(directory.calls.length).toBe(before);
    const { and, eq, sql } = await import("drizzle-orm");
    expect(await rows(S.lmsUserLinks, and(eq(S.lmsUserLinks.tenantId, tenantId), eq(S.lmsUserLinks.externalUserId, STUDENT.sub)))).toEqual([]);
    expect(await rows(S.users, and(eq(S.users.tenantId, tenantId), sql`lower(${S.users.email}) = lower(${STUDENT.email})`))).toEqual([]);
    expect(await rows(S.learners, eq(S.learners.tenantId, tenantId))).toEqual([]);
    // The assignment stays unbound (no line item recorded from a refused launch).
    const [row] = await rows(S.lmsAssignments, eq(S.lmsAssignments.id, links[0].custom.aivo_assignment_id));
    expect(row).toMatchObject({ status: "pending_link", resourceLinkId: null, lineitemUrl: null });
  });

  it("5. with the district's consent basis recorded, the student launches: JIT learner, enrolled, assignment bound", async () => {
    // What tenant-svc PUT /api/lms/student-data-consent writes (the e2e lane
    // drives the real route).
    await db.insert(S.tenantStudentDataConsent).values({ tenantId, basis: "ferpa_school_official", evidenceRef: "DPA-2026-117" });

    const before = directory.calls.length;
    const res = await launch({ sub: STUDENT.sub, roles: [LIS_LEARNER], context: COURSE, resourceLink: links[0], email: STUDENT.email, name: STUDENT.name });
    expect(res.statusCode).toBe(302);
    const { session } = sessionOf(String(res.headers.location));
    expect(session.role).toBe("LEARNER");
    expect(session.lti.platformSub).toBe(STUDENT.sub);
    expect(session.lti.classroomId).toBe(classroomId);
    expect(session.lti.assignmentId).toBe(links[0].custom.aivo_assignment_id);
    learnerId = session.learnerId;
    expect(learnerId).toMatch(/^[0-9a-f-]{36}$/);
    expect(directory.calls.slice(before).map((c) => c.path)).toEqual([
      "/internal/lms/course-link",
      "/internal/lms/link-user",
      "/internal/lms/enroll",
    ]);

    const { and, eq, isNull } = await import("drizzle-orm");
    const [learner] = await rows(S.learners, eq(S.learners.id, learnerId));
    expect(learner).toMatchObject({ tenantId, schoolId });
    const [enrolment] = await rows(
      S.classroomEnrollments,
      and(eq(S.classroomEnrollments.classroomId, classroomId), eq(S.classroomEnrollments.learnerId, learnerId), isNull(S.classroomEnrollments.removedAt)),
    );
    expect(enrolment).toBeTruthy();
    const [link] = await rows(S.lmsUserLinks, and(eq(S.lmsUserLinks.tenantId, tenantId), eq(S.lmsUserLinks.externalUserId, STUDENT.sub)));
    expect(link).toMatchObject({ aivoLearnerId: learnerId, aivoRole: "LEARNER", issuer: platform.issuer });
    const [bound] = await rows(S.lmsAssignments, eq(S.lmsAssignments.id, links[0].custom.aivo_assignment_id));
    expect(bound).toMatchObject({ status: "active", lineitemUrl: platform.lineItems.get(links[0].lineItemId!)!.url, classroomId });
    expect(bound.resourceLinkId).toMatch(/^[0-9a-f-]{36}$/);

    // The student opens the homework link too (binds that assignment).
    const hw = await launch({ sub: STUDENT.sub, roles: [LIS_LEARNER], context: COURSE, resourceLink: links[1], email: STUDENT.email, name: STUDENT.name });
    expect(hw.statusCode).toBe(302);
    const [hwRow] = await rows(S.lmsAssignments, eq(S.lmsAssignments.id, links[1].custom.aivo_assignment_id));
    expect(hwRow).toMatchObject({ status: "active", gradingMode: "completion" });
  });

  it("6. lesson completed (mastery 0.8) → the platform answers 503 once → the retry posts 8 of 10 at the line item", async () => {
    lessonEvent = {
      schema: "aivo.lms-activity-event/1",
      eventType: "learning.lesson_completed",
      sourceEventId: `lesson-session-${randomUUID()}`,
      tenantId,
      learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "nova", unitId: "fractions-week-3", skillIds: ["math.fractions.add", "math.fractions.compare"] },
      completion: "completed",
      masteryScore: 0.8,
      skillMastery: { "math.fractions.add": 0.9, "math.fractions.compare": 0.7 },
      masteryBasis: "bkt_p_mastery",
    };
    const res = await postEvent(lessonEvent);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ matched: 1, recorded: 1 });

    const item = platform.lineItems.get(links[0].lineItemId!)!;
    platform.failNextScores = 1;
    await drain();
    expect(item.scores).toHaveLength(0);
    const { eq } = await import("drizzle-orm");
    const [failed] = await rows(S.lmsPassbackAttempts, eq(S.lmsPassbackAttempts.learnerId, learnerId));
    expect(failed).toMatchObject({ status: "failed", attempts: 1, lastStatusCode: 503, lastError: "http_503", scoreBasis: "mastery", scoreGiven: 8, scoreMaximum: 10 });

    await drain(future(10 * 60_000));
    expect(item.scores).toHaveLength(1);
    expect(item.scores[0]).toEqual({
      userId: STUDENT.sub,
      scoreGiven: 8,
      scoreMaximum: 10,
      activityProgress: "Completed",
      gradingProgress: "FullyGraded",
      timestamp: lessonEvent.occurredAt,
    });
    const [posted] = await rows(S.lmsPassbackAttempts, eq(S.lmsPassbackAttempts.learnerId, learnerId));
    expect(posted).toMatchObject({ status: "posted", attempts: 2, lastStatusCode: 200, lastError: null });
    // The platform minted the AGS bearer only after verifying AIVO's client
    // assertion against the jwks_uri AIVO registered.
    expect(platform.tokenGrants.length).toBeGreaterThan(0);
    expect(platform.tokenGrants.every((g) => g.ok)).toBe(true);
    expect(platform.tokenGrants[0].scope).toBe("https://purl.imsglobal.org/spec/lti-ags/scope/score");
  });

  it("7. a second delivery of the same event posts nothing new", async () => {
    const replay = await postEvent(lessonEvent!);
    expect(replay.json()).toEqual({ matched: 1, recorded: 0 });
    await drain(future(24 * 3600_000));
    expect(platform.lineItems.get(links[0].lineItemId!)!.scores).toHaveLength(1);
    const scorePosts = platform.requests.filter((q) => q.method === "POST" && q.url.endsWith("/scores"));
    expect(scorePosts).toHaveLength(2); // the 503 and the one accepted post
  });

  it("8. homework help posts completion only — never a score", async () => {
    const res = await postEvent({
      schema: "aivo.lms-activity-event/1",
      eventType: "homework.session.completed",
      sourceEventId: `homework-session-${randomUUID()}`,
      tenantId,
      learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "nova" },
      completion: "completed",
    });
    expect(res.json()).toEqual({ matched: 1, recorded: 1 });
    await drain(future(25 * 3600_000));
    const hwItem = platform.lineItems.get(links[1].lineItemId!)!;
    expect(hwItem.scores).toHaveLength(1);
    expect(Object.keys(hwItem.scores[0]).sort()).toEqual(["activityProgress", "gradingProgress", "timestamp", "userId"]);
    expect(hwItem.scores[0]).toMatchObject({ userId: STUDENT.sub, activityProgress: "Completed", gradingProgress: "PendingManual" });
    // A homework event carrying a correctness score is refused at intake.
    const scored = await postEvent({
      schema: "aivo.lms-activity-event/1",
      eventType: "homework.session.completed",
      sourceEventId: `homework-session-${randomUUID()}`,
      tenantId,
      learnerId,
      occurredAt: new Date().toISOString(),
      activity: { tutorSlug: "nova" },
      completion: "completed",
      masteryScore: 1,
    });
    expect(scored.statusCode).toBe(400);
  });

  it("9. work outside an assignment, and any profile field, posts nothing", async () => {
    const { eq } = await import("drizzle-orm");
    const before = (await rows(S.lmsPassbackAttempts, eq(S.lmsPassbackAttempts.learnerId, learnerId))).length;
    const outside = await postEvent({ ...lessonEvent!, sourceEventId: `lesson-session-${randomUUID()}`, activity: { tutorSlug: "sage" } });
    expect(outside.json()).toEqual({ matched: 0, recorded: 0 });
    const profile = await postEvent({ ...lessonEvent!, sourceEventId: `lesson-session-${randomUUID()}`, accommodations: ["extended_time"] });
    expect(profile.statusCode).toBe(422);
    expect(profile.json()).toMatchObject({ error: "forbidden_field" });
    await drain(future(26 * 3600_000));
    expect((await rows(S.lmsPassbackAttempts, eq(S.lmsPassbackAttempts.learnerId, learnerId))).length).toBe(before);
    expect(platform.lineItems.get(links[0].lineItemId!)!.scores).toHaveLength(1);
  });

  it("10. privacy: nothing AIVO sent the platform carries a profile field, a name or an email", () => {
    const outbound = platform.requests.filter((q) => q.url !== "/jwks" && !q.url.startsWith("/.well-known"));
    expect(outbound.length).toBeGreaterThan(0);
    for (const q of outbound) {
      const serialized = `${q.url} ${q.raw}`;
      for (const s of [STUDENT.name, STUDENT.email, TEACHER.name, TEACHER.email]) expect(serialized).not.toContain(s);
      if (q.body && typeof q.body === "object") expect(findForbiddenField(q.body)).toBeNull();
    }
    // Every score body is exactly the AGS allowlist.
    for (const item of platform.lineItems.values()) {
      for (const s of item.scores) {
        for (const k of Object.keys(s)) {
          expect(["userId", "scoreGiven", "scoreMaximum", "activityProgress", "gradingProgress", "timestamp"]).toContain(k);
        }
      }
    }
    // The signed deep-linking response carries content items only.
    for (const jwt of deepLinkResponses) {
      const payload = jose.decodeJwt(jwt);
      expect(findForbiddenField(payload)).toBeNull();
      expect(JSON.stringify(payload)).not.toContain(STUDENT.name);
    }
  });
});
