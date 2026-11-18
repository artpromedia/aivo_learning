/**
 * IX04 — DISTRICT CONNECTS ONCE, ANY TEACHER ASSIGNS, WORK LANDS IN THE
 * GRADEBOOK, end to end against REAL services.
 *
 * Stack (utils/lms-stack/launcher.ts): the REAL identity-svc, tenant-svc and
 * integration-svc apps on one scratch Postgres 16 database, the stub LMS (an
 * LTI 1.3 platform + the Google Classroom API) as a sidecar behind the
 * network seam, learning-svc's REAL completion producer and outbox
 * deliverer, and integration-svc's REAL passback worker. Every arrow below
 * is a named serial test that FAILS when its link is missing:
 *
 *   the district admin mints a registration URL → the LMS registers AIVO
 *   (IMS Dynamic Registration) → a teacher's deep-linking launch provisions
 *   the teacher (identity-svc) and the course's classroom (tenant-svc) →
 *   the teacher picks a graded 10-point tutor unit + homework help → the
 *   platform verifies AIVO's signed response and creates the links + line
 *   items → a student launch before the district's consent basis is refused
 *   with nothing created → the district admin records the basis
 *   (tenant-svc) → the student launches (JIT learner, enrolled, assignment
 *   bound) → the lesson completes (learning-svc producer, BKT 0.8) → the
 *   outbox delivers to the intake → the platform answers 503 once → the
 *   retry posts EXACTLY ONE score of 8/10 for the student's platform sub →
 *   a re-delivery posts nothing → homework posts completion only →
 *   Google Classroom: coursework created through the API, the grade lands
 *   by studentSubmissions.patch → no name, email or profile field reached
 *   the LMS.
 *
 * Run: pnpm e2e:lms-passback (scratch cluster; e2e/lms-passback/scripts/run.sh)
 */
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { APP_URL, startLmsStack, type LmsStack, type StubLmsState } from "../utils/lms-stack/client";

const STACK_ENABLED = process.env.E2E_LMS_PASSBACK_STACK === "1";

const r = randomUUID().slice(0, 8);
const COURSE = { id: `course-${r}`, title: "Grade 7 Math — Period 2" };
const TEACHER = { sub: `lms-teacher-${r}`, email: `terry.teacher.${r}@district.test`, name: `Terry Teacher ${r}` };
const STUDENT = { sub: `lms-student-${r}`, email: `sam.sentinel.${r}@district.test`, name: `Sam Sentinel ${r}` };
const LIS_INSTRUCTOR = "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor";
const LIS_LEARNER = "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner";
const SKILLS = ["math.fractions.add", "math.fractions.compare"];

let stack: LmsStack;
const j = {
  tenantId: "",
  schoolId: "",
  adminId: randomUUID(),
  teacherUserId: "",
  classroomId: "",
  deepLinkSession: "",
  deepLinkJwt: "",
  tutorLink: null as StubLmsState["resourceLinks"][number] | null,
  homeworkLink: null as StubLmsState["resourceLinks"][number] | null,
  learnerId: "",
  sessionId: `lesson-session-${randomUUID()}`,
  lessonPayload: null as Record<string, any> | null,
};

async function form(url: string, fields: Record<string, string>) {
  return fetch(url, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
}

/** The platform's OIDC login → auth → form_post launch, over real HTTP. */
async function launch(input: Record<string, unknown>, target = `${APP_URL}/lti/launch`) {
  const state = await stack.stubState();
  const login = await fetch(
    `${stack.integrationUrl}/api/lti/login?${new URLSearchParams({
      iss: state.issuer,
      client_id: state.clientId,
      login_hint: String(input.sub),
      target_link_uri: target,
      lti_deployment_id: state.deploymentId,
    })}`,
    { redirect: "manual" },
  );
  expect(login.status).toBe(302);
  const auth = new URL(String(login.headers.get("location")));
  expect(`${auth.origin}${auth.pathname}`).toBe(`${state.issuer}/auth`);
  const idToken = await stack.signLaunch(auth.searchParams.get("nonce")!, input);
  return form(String(auth.searchParams.get("redirect_uri")).replace(APP_URL, stack.integrationUrl), {
    id_token: idToken,
    state: auth.searchParams.get("state")!,
  });
}

function decodeJwt(token: string): Record<string, any> {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
}

function launchTokens(location: string) {
  const url = new URL(location);
  return {
    session: decodeJwt(url.searchParams.get("aivo_lti_session")!),
    deepLink: url.searchParams.get("aivo_lti_deep_link"),
  };
}

async function api(method: string, url: string, token: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

test.describe("IX04 — district connects once, any teacher assigns, work lands in the gradebook", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!STACK_ENABLED, "real-service LMS passback lane — run via `pnpm e2e:lms-passback` (playwright.lms-passback.config.ts)");

  test.beforeAll(async () => {
    test.setTimeout(420_000);
    stack = await startLmsStack();
    const [tenant] = await stack.sql<{ id: string }>(
      "INSERT INTO tenants (name, type) VALUES ($1, 'B2B_DISTRICT') RETURNING id",
      [`IX04 E2E District ${r}`],
    );
    j.tenantId = tenant.id;
    const [school] = await stack.sql<{ id: string }>(
      "INSERT INTO schools (tenant_id, name, status) VALUES ($1, $2, 'active') RETURNING id",
      [j.tenantId, `E2E Middle School ${r}`],
    );
    j.schoolId = school.id;
    // The district admin is a real account. identity-svc runs in this
    // process and installs the per-request access-token authority check
    // (docs/security/access-token-authority.md), which is process-global, so
    // every verifyJWT here, integration-svc's included, refuses a
    // session-less token whose subject has no users row with the claimed
    // role and tenant.
    await stack.sql(
      "INSERT INTO users (id, tenant_id, name, role, email, email_verified) VALUES ($1, $2, $3, 'DISTRICT_ADMIN', $4, true)",
      [j.adminId, j.tenantId, `IX04 E2E District Admin ${r}`, `ix04-district-admin-${r}@e2e.aivo.test`],
    );
  });

  test.afterAll(async () => {
    if (stack) await stack.stop();
  });

  test("1. the district admin registers the LMS once (IMS Dynamic Registration)", async () => {
    const admin = await stack.signJwt({ sub: j.adminId, role: "DISTRICT_ADMIN", tenantId: j.tenantId });
    const minted = await api("POST", `${stack.integrationUrl}/api/lti/dynamic-registration/tokens`, admin, { label: "District LMS" });
    expect(minted.status).toBe(201);
    const registrationUrl = new URL(minted.json.registrationUrl);
    const state0 = await stack.stubState();
    const q = new URLSearchParams({
      aivo_registration: registrationUrl.searchParams.get("aivo_registration")!,
      openid_configuration: `${state0.issuer}/.well-known/openid-configuration`,
      registration_token: "platform-registration-token",
    });
    const page = await fetch(`${stack.integrationUrl}/api/lti/register?${q}`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("org.imslti.dr.put");
    const state = await stack.stubState();
    expect(state.registrations).toHaveLength(1);
    expect(state.registrations[0].authorization).toBe("Bearer platform-registration-token");
    const rows = await stack.sql("SELECT issuer, client_id FROM lti_platforms WHERE tenant_id = $1", [j.tenantId]);
    expect(rows).toEqual([{ issuer: state.issuer, client_id: state.clientId }]);
    const replay = await fetch(`${stack.integrationUrl}/api/lti/register?${q}`);
    expect(replay.status).toBe(409);
  });

  test("2. a teacher's deep-linking launch provisions the teacher and the course's classroom", async () => {
    const res = await launch(
      { sub: TEACHER.sub, roles: [LIS_INSTRUCTOR], messageType: "LtiDeepLinkingRequest", context: COURSE, email: TEACHER.email, name: TEACHER.name },
      `${APP_URL}/lti/deep-link`,
    );
    expect(res.status).toBe(302);
    const { session, deepLink } = launchTokens(String(res.headers.get("location")));
    expect(session.role).toBe("TEACHER");
    expect(deepLink).toBeTruthy();
    j.deepLinkSession = deepLink!;
    j.teacherUserId = session.sub;
    j.classroomId = session.lti.classroomId;
    const [teacher] = await stack.sql("SELECT tenant_id, role FROM users WHERE id = $1", [j.teacherUserId]);
    expect(teacher).toEqual({ tenant_id: j.tenantId, role: "TEACHER" });
    const [classroom] = await stack.sql("SELECT school_id, teacher_id FROM classrooms WHERE id = $1 AND tenant_id = $2", [j.classroomId, j.tenantId]);
    expect(classroom).toEqual({ school_id: j.schoolId, teacher_id: j.teacherUserId });
  });

  // The jwks_uri AIVO registers (/api/lti/jwks) serves the key AIVO signs
  // deep-linking responses and AGS client assertions with — the platform
  // verifies steps 3 and 6 against that URL only. (IX04 defect, fixed: the
  // path used to serve only the oidc_signing_keys set, empty here.)
  test("2b. the jwks_uri AIVO registered serves the key AIVO signs its LTI messages with", async () => {
    const state = await stack.stubState();
    expect(state.registeredJwksUri).toBe(`${stack.integrationUrl}/api/lti/jwks`);
    const res = await fetch(state.registeredJwksUri!);
    expect(res.status).toBe(200);
    const advertised = (await res.json()) as { keys: Array<Record<string, unknown>> };
    expect(advertised.keys.map((k) => k.kid)).toEqual(expect.arrayContaining(["aivo-lti-key-1"]));
    for (const key of advertised.keys) {
      for (const m of ["d", "p", "q", "dp", "dq", "qi"]) expect(key[m]).toBeUndefined();
    }
    const wellKnown = await (await fetch(`${stack.integrationUrl}/.well-known/jwks.json`)).json();
    expect(wellKnown).toEqual(advertised);
  });

  test("3. the teacher assigns a graded 10-point tutor unit and homework help; the platform creates the links", async () => {
    const teacher = await stack.signJwt({ sub: j.teacherUserId, role: "TEACHER", tenantId: j.tenantId });
    const catalog = await api(
      "GET",
      `${stack.integrationUrl}/api/lti/deeplinking/activities?${new URLSearchParams({ deep_link_session: j.deepLinkSession, activityType: "tutor_unit" })}`,
      teacher,
    );
    expect(catalog.status).toBe(200);
    expect(catalog.json.assignable).toBe(true);
    const select = await api("POST", `${stack.integrationUrl}/api/lti/deeplinking/select`, teacher, {
      deep_link_session: j.deepLinkSession,
      selections: [
        { activityType: "tutor_unit", activityId: "nova", title: "Nova — fractions, week 3", gradingMode: "graded", scoreMaximum: 10 },
        { activityType: "homework", activityId: "tutor:nova", title: "Homework help with Nova", scoreMaximum: 10 },
      ],
    });
    expect(select.status).toBe(200);
    j.deepLinkJwt = select.json.jwt;
    const accepted = await stack.acceptDeepLink(j.deepLinkJwt);
    expect(accepted.status, JSON.stringify(accepted.json)).toBe(200);
    [j.tutorLink, j.homeworkLink] = accepted.json.links;
    const state = await stack.stubState();
    const item = state.lineItems.find((li) => li.id === j.tutorLink!.lineItemId)!;
    expect(item).toMatchObject({ scoreMaximum: 10, tag: "aivo:tutor_unit", resourceId: j.tutorLink!.custom.aivo_assignment_id });
  });

  test("4. no consent basis: the student launch is refused and no learner is created", async () => {
    const res = await launch({ sub: STUDENT.sub, roles: [LIS_LEARNER], context: COURSE, resourceLinkId: j.tutorLink!.id, email: STUDENT.email, name: STUDENT.name });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_basis_missing" });
    expect(await stack.sql("SELECT id FROM learners WHERE tenant_id = $1", [j.tenantId])).toEqual([]);
    expect(await stack.sql("SELECT id FROM users WHERE tenant_id = $1 AND lower(email) = lower($2)", [j.tenantId, STUDENT.email])).toEqual([]);
    expect(await stack.sql("SELECT id FROM lms_user_links WHERE tenant_id = $1 AND external_user_id = $2", [j.tenantId, STUDENT.sub])).toEqual([]);
  });

  test("5. the district admin records the consent basis; the student launches, is provisioned and enrolled", async () => {
    const admin = await stack.signJwt({ sub: j.adminId, role: "DISTRICT_ADMIN", tenantId: j.tenantId });
    const put = await api("PUT", `${stack.tenantUrl}/api/lms/student-data-consent`, admin, { basis: "ferpa_school_official", evidenceRef: "DPA-E2E-2026" });
    expect(put.status, JSON.stringify(put.json)).toBe(200);
    expect(put.json.live).toBe(true);

    const res = await launch({ sub: STUDENT.sub, roles: [LIS_LEARNER], context: COURSE, resourceLinkId: j.tutorLink!.id, email: STUDENT.email, name: STUDENT.name });
    expect(res.status).toBe(302);
    const { session } = launchTokens(String(res.headers.get("location")));
    expect(session.role).toBe("LEARNER");
    expect(session.lti.classroomId).toBe(j.classroomId);
    j.learnerId = session.learnerId;
    const enrolled = await stack.sql(
      "SELECT 1 AS ok FROM classroom_enrollments WHERE classroom_id = $1 AND learner_id = $2 AND removed_at IS NULL",
      [j.classroomId, j.learnerId],
    );
    expect(enrolled).toHaveLength(1);
    const [bound] = await stack.sql<{ status: string; lineitem_url: string }>(
      "SELECT status, lineitem_url FROM lms_assignments WHERE id = $1",
      [j.tutorLink!.custom.aivo_assignment_id],
    );
    expect(bound.status).toBe("active");
    expect(bound.lineitem_url).toContain(`/line_items/${j.tutorLink!.lineItemId}`);
    const hw = await launch({ sub: STUDENT.sub, roles: [LIS_LEARNER], context: COURSE, resourceLinkId: j.homeworkLink!.id, email: STUDENT.email, name: STUDENT.name });
    expect(hw.status).toBe(302);
  });

  test("6. the lesson completes → the outbox delivers → a 503 is retried → exactly one 8/10 score at the line item", async () => {
    // The child's post-completion BKT mastery for the session's skills.
    for (const skill of SKILLS) {
      await stack.sql(
        "INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery) VALUES ($1, $2, $3, 'math', 0.8)",
        [j.learnerId, j.tenantId, skill],
      );
    }
    const emitted = await stack.completeLesson({ sessionId: j.sessionId, tenantId: j.tenantId, learnerId: j.learnerId, tutorSlug: "nova", graphSkillIds: SKILLS, mode: "lesson" });
    expect(emitted.enqueued).toBe(true);
    j.lessonPayload = emitted.payload;
    expect(emitted.payload).toMatchObject({ eventType: "learning.lesson_completed", masteryScore: 0.8, masteryBasis: "bkt_p_mastery" });
    const delivered = await stack.drainLearningOutbox();
    expect(delivered.delivered).toBeGreaterThanOrEqual(1);
    const [attempt] = await stack.sql<{ status: string; score_given: string }>(
      "SELECT status, score_given FROM lms_passback_attempts WHERE learner_id = $1 AND source_event_id = $2",
      [j.learnerId, j.sessionId],
    );
    expect(attempt.status).toBe("pending");

    await stack.stubConfig({ failNextScores: 1 });
    await stack.drainPassback();
    const [failed] = await stack.sql("SELECT status, last_error FROM lms_passback_attempts WHERE learner_id = $1 AND source_event_id = $2", [j.learnerId, j.sessionId]);
    expect(failed).toEqual({ status: "failed", last_error: "http_503" });
    await stack.drainPassback(10 * 60_000);
    const state = await stack.stubState();
    const item = state.lineItems.find((li) => li.id === j.tutorLink!.lineItemId)!;
    expect(item.scores).toHaveLength(1);
    expect(item.scores[0]).toEqual({
      userId: STUDENT.sub,
      scoreGiven: 8,
      scoreMaximum: 10,
      activityProgress: "Completed",
      gradingProgress: "FullyGraded",
      timestamp: expect.any(String),
    });
    expect(state.tokenGrants.every((g) => g.ok)).toBe(true);
  });

  test("7. a second delivery of the same completion posts nothing new", async () => {
    const replay = await fetch(`${stack.integrationUrl}/internal/lms/events`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-service-token": stack.internalToken, "x-tenant-id": j.tenantId },
      body: JSON.stringify(j.lessonPayload),
    });
    expect(await replay.json()).toEqual({ matched: 1, recorded: 0 });
    await stack.drainPassback(24 * 3600_000);
    const state = await stack.stubState();
    expect(state.lineItems.find((li) => li.id === j.tutorLink!.lineItemId)!.scores).toHaveLength(1);
  });

  test("8. homework help posts completion only — never a score", async () => {
    const emitted = await stack.completeLesson({ sessionId: `homework-session-${randomUUID()}`, tenantId: j.tenantId, learnerId: j.learnerId, tutorSlug: "nova", graphSkillIds: SKILLS, mode: "homework" });
    expect(emitted.payload).toMatchObject({ eventType: "homework.session.completed" });
    expect(emitted.payload).not.toHaveProperty("masteryScore");
    await stack.drainLearningOutbox();
    await stack.drainPassback(25 * 3600_000);
    const state = await stack.stubState();
    const hwItem = state.lineItems.find((li) => li.id === j.homeworkLink!.lineItemId)!;
    expect(hwItem.scores).toHaveLength(1);
    expect(Object.keys(hwItem.scores[0]).sort()).toEqual(["activityProgress", "gradingProgress", "timestamp", "userId"]);
  });

  test("9. Google Classroom: coursework created through the API; the grade lands by studentSubmissions.patch", async () => {
    const courseId = `gc-course-${r}`;
    const googleTeacher = `g-teacher-${r}`;
    const googleStudent = `g-student-${r}`;
    const [conn] = await stack.sql<{ id: string }>(
      `INSERT INTO integration_connections (tenant_id, connector_id, connector_name, connector_type, status, connected_at, credentials, config)
       VALUES ($1, 'google_classroom', 'Google Classroom', 'lms', 'active', now(), $2::jsonb, '{"syncMode":"classwork_submissions"}'::jsonb) RETURNING id`,
      [j.tenantId, JSON.stringify({ accessToken: "e2e-google-classroom-access-token" })],
    );
    await stack.sql(
      "INSERT INTO external_courses (tenant_id, connection_id, provider, external_id, name, owner_external_id) VALUES ($1, $2, 'google_classroom', $3, $4, $5)",
      [j.tenantId, conn.id, courseId, `Grade 7 Science ${r}`, googleTeacher],
    );
    await stack.sql(
      `INSERT INTO integration_roster_mappings (connection_id, external_id, external_type, aivo_id, aivo_type)
       VALUES ($1, $2, 'teacher', $3, 'teacher'), ($1, $4, 'student', $5, 'learner')`,
      [conn.id, googleTeacher, j.teacherUserId, googleStudent, j.learnerId],
    );
    await stack.stubConfig({ gcStudents: { [courseId]: [googleStudent] } });

    const teacher = await stack.signJwt({ sub: j.teacherUserId, role: "TEACHER", tenantId: j.tenantId });
    const created = await api("POST", `${stack.integrationUrl}/api/lms/assignments`, teacher, {
      connectionId: conn.id,
      externalCourseId: courseId,
      activityType: "tutor_unit",
      activityId: "spark",
      title: "Spark — states of matter",
      gradingMode: "graded",
      scoreMaximum: 10,
    });
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    const { assignmentId, externalAssignmentId } = created.json;
    const [row] = await stack.sql<{ classroom_id: string }>("SELECT classroom_id FROM lms_assignments WHERE id = $1", [assignmentId]);
    // The SIS enrolls the child in the course's classroom (tenant-svc).
    const enroll = await fetch(`${stack.tenantUrl}/internal/lms/enroll`, {
      method: "POST",
      headers: { authorization: `Bearer ${stack.internalToken}`, "content-type": "application/json", "x-tenant-id": j.tenantId },
      body: JSON.stringify({ tenantId: j.tenantId, classroomId: row.classroom_id, learnerId: j.learnerId }),
    });
    expect(enroll.status).toBe(200);

    await stack.sql(
      "INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery) VALUES ($1, $2, 'science.matter.states', 'science', 0.8)",
      [j.learnerId, j.tenantId],
    );
    const gcSessionId = `lesson-session-${randomUUID()}`;
    await stack.completeLesson({ sessionId: gcSessionId, tenantId: j.tenantId, learnerId: j.learnerId, tutorSlug: "spark", graphSkillIds: ["science.matter.states"], mode: "lesson" });
    await stack.drainLearningOutbox();
    const attemptRow = async () =>
      stack.sql("SELECT status, last_error, attempts FROM lms_passback_attempts WHERE assignment_id = $1 AND learner_id = $2 AND source_event_id = $3", [
        assignmentId,
        j.learnerId,
        gcSessionId,
      ]);
    await stack.stubConfig({ failNextPatches: 1 });
    await stack.drainPassback(26 * 3600_000);
    // The injected 503 really happened: the first patch was refused and the
    // row waits for its retry.
    expect(await attemptRow()).toEqual([{ status: "failed", last_error: "http_503", attempts: 1 }]);
    await stack.drainPassback(27 * 3600_000);
    expect(await attemptRow()).toEqual([{ status: "posted", last_error: null, attempts: 2 }]);
    const state = await stack.stubState();
    // Exactly two patches reached Classroom for this coursework: the 503 and
    // the accepted retry.
    const gcPatches = state.googleClassroom.requests.filter(
      (q) => q.method === "PATCH" && q.url.includes(`/courseWork/${encodeURIComponent(externalAssignmentId)}/studentSubmissions/`),
    );
    expect(gcPatches).toHaveLength(2);
    const cw = state.googleClassroom.courseWork.find((c) => c.id === externalAssignmentId)!;
    expect(cw.body).toMatchObject({ title: "Spark — states of matter", workType: "ASSIGNMENT", maxPoints: 10 });
    const sub = cw.submissions.find((s) => s.userId === googleStudent)!;
    expect(sub.patches).toEqual([{ assignedGrade: 8, draftGrade: 8 }]);
  });

  test("10. privacy: no name, email or profile field reached the LMS", async () => {
    const audit = await stack.privacyAudit([STUDENT.name, STUDENT.email, TEACHER.name, TEACHER.email]);
    expect(audit.inspected).toBeGreaterThan(0);
    expect(audit.offenders).toEqual([]);
    const payload = decodeJwt(j.deepLinkJwt);
    expect(JSON.stringify(payload)).not.toContain(STUDENT.name);
  });

  test("11. assignment resolution (/api/lti/assignments/:id) succeeds for launched learner & teacher and blocks cross-tenant callers", async () => {
    const assignmentId = j.tutorLink!.custom.aivo_assignment_id;
    const [learnerRow] = await stack.sql<{ user_id: string }>("SELECT user_id FROM learners WHERE id = $1", [j.learnerId]);
    const learnerToken = await stack.signJwt({ sub: learnerRow.user_id, role: "LEARNER", tenantId: j.tenantId });
    const teacherToken = await stack.signJwt({ sub: j.teacherUserId, role: "TEACHER", tenantId: j.tenantId });

    const learnerView = await api("GET", `${stack.integrationUrl}/api/lti/assignments/${assignmentId}`, learnerToken);
    expect(learnerView.status, JSON.stringify(learnerView.json)).toBe(200);
    expect(learnerView.json).toMatchObject({
      viewerRole: "LEARNER",
      learnerId: j.learnerId,
      assignment: {
        id: assignmentId,
        tenantId: j.tenantId,
        provider: "lti",
        activityType: "tutor_unit",
        activityId: "nova",
        gradingMode: "graded",
        scoreMaximum: 10,
        resourceLinkBound: true,
        lineitemBound: true,
      },
    });

    const teacherView = await api("GET", `${stack.integrationUrl}/api/lti/assignments/${assignmentId}`, teacherToken);
    expect(teacherView.status, JSON.stringify(teacherView.json)).toBe(200);
    expect(teacherView.json.viewerRole).toBe("TEACHER");

    // Seed Tenant B with lti13 explicitly disabled in district_settings.feature_overrides
    const [tenantB] = await stack.sql<{ id: string }>(
      "INSERT INTO tenants (name, type) VALUES ($1, 'B2B_DISTRICT') RETURNING id",
      [`IX04 Disabled District B ${r}`],
    );
    await stack.sql(
      "INSERT INTO district_settings (tenant_id, feature_overrides) VALUES ($1, '{\"lti13\":false}'::jsonb)",
      [tenantB.id],
    );
    const adminBId = randomUUID();
    const teacherBId = randomUUID();
    await stack.sql(
      `INSERT INTO users (id, tenant_id, name, role, email, email_verified) VALUES
       ($1, $2, 'Tenant B Admin', 'DISTRICT_ADMIN', $3, true),
       ($4, $2, 'Tenant B Teacher', 'TEACHER', $5, true)`,
      [adminBId, tenantB.id, `admin-b-${r}@e2e.aivo.test`, teacherBId, `teacher-b-${r}@e2e.aivo.test`],
    );
    const teacherBToken = await stack.signJwt({ sub: teacherBId, role: "TEACHER", tenantId: tenantB.id });
    const crossTenantView = await api("GET", `${stack.integrationUrl}/api/lti/assignments/${assignmentId}`, teacherBToken);
    expect(crossTenantView.status).toBe(404);
    expect(crossTenantView.json).toEqual({ error: "assignment_not_found" });

    // Tenant B with lti13: false is blocked on LTI dynamic registration while Tenant A stays active
    const adminBToken = await stack.signJwt({ sub: adminBId, role: "DISTRICT_ADMIN", tenantId: tenantB.id });
    const blockedReg = await api("POST", `${stack.integrationUrl}/api/lti/dynamic-registration/tokens`, adminBToken, {
      label: "Blocked District B LMS",
    });
    expect(blockedReg.status).toBe(409);
    expect(blockedReg.json).toMatchObject({ error: "feature_disabled", feature: "lti13" });

    const adminAToken = await stack.signJwt({ sub: j.adminId, role: "DISTRICT_ADMIN", tenantId: j.tenantId });
    const activeRegA = await api("POST", `${stack.integrationUrl}/api/lti/dynamic-registration/tokens`, adminAToken, {
      label: "Tenant A Still Active",
    });
    expect(activeRegA.status).toBe(201);
  });

  test("12. wrong role and expired/invalid deep-link session are rejected on deep-linking endpoints", async () => {
    const [learnerRow] = await stack.sql<{ user_id: string }>("SELECT user_id FROM learners WHERE id = $1", [j.learnerId]);
    const learnerToken = await stack.signJwt({ sub: learnerRow.user_id, role: "LEARNER", tenantId: j.tenantId });
    const teacherToken = await stack.signJwt({ sub: j.teacherUserId, role: "TEACHER", tenantId: j.tenantId });

    const wrongRoleSelect = await api("POST", `${stack.integrationUrl}/api/lti/deeplinking/select`, learnerToken, {
      deep_link_session: j.deepLinkSession,
      selections: [{ activityType: "tutor_unit", activityId: "nova", title: "Forbidden learner pick" }],
    });
    expect(wrongRoleSelect.status).toBe(403);

    const invalidSessionCatalog = await api(
      "GET",
      `${stack.integrationUrl}/api/lti/deeplinking/activities?deep_link_session=invalid.forged.token`,
      teacherToken,
    );
    expect([400, 401, 403]).toContain(invalidSessionCatalog.status);

    const invalidSessionSelect = await api("POST", `${stack.integrationUrl}/api/lti/deeplinking/select`, teacherToken, {
      deep_link_session: "invalid.forged.token",
      selections: [{ activityType: "tutor_unit", activityId: "nova", title: "Invalid session pick" }],
    });
    expect([400, 401, 403]).toContain(invalidSessionSelect.status);
  });

  test("13. revoking the LTI deployment blocks queued passback jobs from posting grades externally", async () => {
    const stateBefore = await stack.stubState();
    const scoresBefore = stateBefore.lineItems.find((li) => li.id === j.tutorLink!.lineItemId)!.scores.length;

    const queuedSessionId = `revoked-dep-session-${randomUUID()}`;
    await stack.completeLesson({
      sessionId: queuedSessionId,
      tenantId: j.tenantId,
      learnerId: j.learnerId,
      tutorSlug: "nova",
      graphSkillIds: SKILLS,
      mode: "lesson",
    });
    await stack.drainLearningOutbox();

    const [queued] = await stack.sql<{ status: string }>(
      "SELECT status FROM lms_passback_attempts WHERE learner_id = $1 AND source_event_id = $2",
      [j.learnerId, queuedSessionId],
    );
    expect(queued.status).toBe("pending");

    // Revoke the deployment AFTER the grade passback attempt was already queued in lms_passback_attempts
    const [plat] = await stack.sql<{ id: string }>("SELECT id FROM lti_platforms WHERE tenant_id = $1", [j.tenantId]);
    await stack.sql("UPDATE lti_deployments SET label = 'revoked' WHERE platform_id = $1", [plat.id]);
    try {
      const assignmentId = j.tutorLink!.custom.aivo_assignment_id;
      const teacherToken = await stack.signJwt({ sub: j.teacherUserId, role: "TEACHER", tenantId: j.tenantId });
      const blockedView = await api("GET", `${stack.integrationUrl}/api/lti/assignments/${assignmentId}`, teacherToken);
      expect(blockedView.status).toBe(409);
      expect(blockedView.json).toEqual({ error: "deployment_inactive" });

      await stack.drainPassback(30 * 3600_000);
      const [afterDrain] = await stack.sql<{ status: string; last_error: string }>(
        "SELECT status, last_error FROM lms_passback_attempts WHERE learner_id = $1 AND source_event_id = $2",
        [j.learnerId, queuedSessionId],
      );
      expect(afterDrain).toEqual({ status: "dead", last_error: "deployment_inactive" });

      const stateAfter = await stack.stubState();
      const scoresAfter = stateAfter.lineItems.find((li) => li.id === j.tutorLink!.lineItemId)!.scores.length;
      expect(scoresAfter).toBe(scoresBefore);
    } finally {
      await stack.sql("UPDATE lti_deployments SET label = NULL WHERE platform_id = $1", [plat.id]);
    }
  });

  test("14. read-only Classroom Sync pilot blocks coursework/submission writes, and disconnect expires push notification feeds before wiping credentials", async () => {
    // Seed a read-only pilot district (classroomSync: true, classroomSyncSubmissions: false)
    const [pilotTenant] = await stack.sql<{ id: string }>(
      "INSERT INTO tenants (name, type) VALUES ($1, 'B2B_DISTRICT') RETURNING id",
      [`IX04 Read-Only Classroom Pilot ${r}`],
    );
    await stack.sql(
      `INSERT INTO district_settings (tenant_id, feature_overrides)
       VALUES ($1, '{"classroomSync":true,"classroomSyncSubmissions":false,"classroomSyncNotifications":true}'::jsonb)`,
      [pilotTenant.id],
    );
    const pilotAdminId = randomUUID();
    const pilotTeacherId = randomUUID();
    await stack.sql(
      `INSERT INTO users (id, tenant_id, name, role, email, email_verified) VALUES
       ($1, $2, 'Pilot Admin', 'DISTRICT_ADMIN', $3, true),
       ($4, $2, 'Pilot Teacher', 'TEACHER', $5, true)`,
      [pilotAdminId, pilotTenant.id, `pilot-admin-${r}@e2e.aivo.test`, pilotTeacherId, `pilot-teacher-${r}@e2e.aivo.test`],
    );

    const pilotCourseId = `gc-pilot-course-${r}`;
    const [pilotConn] = await stack.sql<{ id: string }>(
      `INSERT INTO integration_connections (tenant_id, connector_id, connector_name, connector_type, status, connected_at, credentials, config)
       VALUES ($1, 'google_classroom', 'Google Classroom', 'lms', 'active', now(), $2::jsonb, '{"syncMode":"roster_courses"}'::jsonb) RETURNING id`,
      [pilotTenant.id, JSON.stringify({ accessToken: "e2e-google-classroom-access-token" })],
    );
    await stack.sql(
      "INSERT INTO external_courses (tenant_id, connection_id, provider, external_id, name, owner_external_id) VALUES ($1, $2, 'google_classroom', $3, $4, $5)",
      [pilotTenant.id, pilotConn.id, pilotCourseId, `Pilot Read-Only Science ${r}`, `pilot-g-teacher-${r}`],
    );
    // Register an active push notification feed row to verify disconnect cleanup
    const [notifReg] = await stack.sql<{ id: string }>(
      `INSERT INTO integration_notification_registrations
         (tenant_id, connection_id, course_key, provider_registration_id, feed_type, status, expires_at)
       VALUES ($1, $2, $3, $4, 'COURSE_WORK_CHANGES', 'ACTIVE', now() + interval '6 days')
       RETURNING id`,
      [pilotTenant.id, pilotConn.id, pilotCourseId, `gc-reg-${r}`],
    );

    // Teacher attempting coursework creation in read-only pilot MUST be refused (no coursework write capability)
    const pilotTeacherToken = await stack.signJwt({ sub: pilotTeacherId, role: "TEACHER", tenantId: pilotTenant.id });
    const blockedAssign = await api("POST", `${stack.integrationUrl}/api/lms/assignments`, pilotTeacherToken, {
      connectionId: pilotConn.id,
      externalCourseId: pilotCourseId,
      activityType: "tutor_unit",
      activityId: "spark",
      title: "Should be blocked in read-only pilot",
      gradingMode: "graded",
      scoreMaximum: 10,
    });
    expect([403, 409]).toContain(blockedAssign.status);

    // Disconnect connection as district admin -> active notification registrations expired AND credentials wiped
    const pilotAdminToken = await stack.signJwt({ sub: pilotAdminId, role: "DISTRICT_ADMIN", tenantId: pilotTenant.id });
    const disconnected = await api(
      "DELETE",
      `${stack.integrationUrl}/api/integrations/disconnect/${pilotConn.id}`,
      pilotAdminToken,
    );
    expect(disconnected.status, JSON.stringify(disconnected.json)).toBe(200);

    const [regAfter] = await stack.sql<{ status: string }>(
      "SELECT status FROM integration_notification_registrations WHERE id = $1",
      [notifReg.id],
    );
    expect(regAfter.status).toBe("EXPIRED");

    const [connAfter] = await stack.sql<{ status: string; credentials: Record<string, unknown> }>(
      "SELECT status, credentials FROM integration_connections WHERE id = $1",
      [pilotConn.id],
    );
    expect(connAfter.status).toBe("disconnected");
    expect(connAfter.credentials).toEqual({});
  });
});

