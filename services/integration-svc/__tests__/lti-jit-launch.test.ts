/**
 * IX04 §G2 / §G4 — a verified LTI launch becomes an AIVO account in the
 * district tenant, and a launch carrying AIVO custom params + an AGS line
 * item becomes a gradable LMS assignment.
 *
 * Real protocol order (login → signed launch against the stub platform's
 * registered JWKS), memory store, and a memory JIT provisioner standing in
 * for identity-svc link-user + tenant-svc course-link/enroll. The HTTP
 * provisioner's wire behaviour is pinned at the bottom.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { signJWT } from "@aivo/security";
import { registerLtiOidcRoutes, registerLtiRoutes } from "../src/routes/lti.js";
import { createMemoryLtiStore, type MemoryLtiStore } from "../src/lti/store.js";
import { createMemoryJitProvisioner, type MemoryJitProvisioner } from "../src/lti/jit-memory.js";
import { createHttpJitProvisioner, type LtiJitProvisioner } from "../src/lti/jit.js";
import { _resetJwksCache } from "../src/lti/jwks-cache.js";
import {
  LIS_INSTRUCTOR,
  LIS_LEARNER,
  LIS_MENTOR,
  PUBLIC_LOOKUP,
  launch,
  launchTokens,
  startStubPlatform,
  type LaunchClaimsInput,
  type StubPlatform,
} from "./fixtures/lti/stub-platform.js";

const TENANT = "00000000-0000-4000-8000-0000000000a1";
const CLIENT = "aivo-client-jit";
const DEPLOYMENT = "dep-jit-1";
const AGS = "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint";
const CUSTOM = "https://purl.imsglobal.org/spec/lti/claim/custom";

let platform: StubPlatform;

beforeAll(async () => {
  _resetJwksCache();
  platform = await startStubPlatform();
});
afterAll(async () => {
  await platform.close();
});

async function buildTool(jit: LtiJitProvisioner): Promise<{ tool: FastifyInstance; store: MemoryLtiStore }> {
  const store = createMemoryLtiStore();
  store.registerPlatform({
    issuer: platform.issuer,
    clientId: CLIENT,
    jwksUrl: `${platform.base}/jwks`,
    authTokenUrl: `${platform.base}/token`,
    authLoginUrl: `${platform.base}/auth`,
    tenantId: TENANT,
    deployments: [DEPLOYMENT],
  });
  const tool = Fastify();
  registerLtiOidcRoutes(tool, undefined, { store });
  registerLtiRoutes(tool, undefined, { store, jit, outboundLookup: PUBLIC_LOOKUP });
  await tool.ready();
  return { tool, store };
}

const teacher = (over: Partial<LaunchClaimsInput> = {}): LaunchClaimsInput => ({
  sub: "lms-teacher-1",
  roles: [LIS_INSTRUCTOR],
  deploymentId: DEPLOYMENT,
  email: "teacher@district.example",
  name: "Terry Teacher",
  ...over,
});
const learner = (over: Partial<LaunchClaimsInput> = {}): LaunchClaimsInput => ({
  sub: "lms-learner-1",
  roles: [LIS_LEARNER],
  deploymentId: DEPLOYMENT,
  name: "Lee Learner",
  ...over,
});

describe("IX04 launch-time JIT accounts", () => {
  let tool: FastifyInstance;
  let store: MemoryLtiStore;
  let jit: MemoryJitProvisioner;

  beforeEach(async () => {
    jit = createMemoryJitProvisioner();
    ({ tool, store } = await buildTool(jit));
  });

  it("teacher: link-user (roster id, email, name) → course-link; session sub is the AIVO user", async () => {
    const res = await launch(tool, platform, CLIENT, teacher({
      extra: { "https://purl.imsglobal.org/spec/lti/claim/lis": { person_sourcedid: "sis-t-77" } },
    }));
    expect(res.statusCode).toBe(302);
    const { session } = launchTokens(String(res.headers.location));
    const [link, course] = jit.calls;
    expect(link).toMatchObject({
      op: "linkUser",
      input: {
        tenantId: TENANT,
        provider: "lti",
        issuer: platform.issuer,
        externalUserId: "lms-teacher-1",
        role: "TEACHER",
        email: "teacher@district.example",
        name: "Terry Teacher",
        rosterSourcedId: "sis-t-77",
      },
    });
    const linked = jit.linked(TENANT, platform.issuer, "lms-teacher-1")!;
    expect(course).toMatchObject({
      op: "courseLink",
      input: {
        tenantId: TENANT,
        provider: "lti",
        issuer: platform.issuer,
        externalCourseId: "course-1",
        title: "Grade 4 Math",
        teacherUserId: linked.userId,
      },
    });
    expect((course.input as { ltiContextId?: string }).ltiContextId).toBe(session.lti.contextDbId);
    expect(jit.calls.map((c) => c.op)).toEqual(["linkUser", "courseLink"]);
    expect(session.sub).toBe(linked.userId);
    expect(session.role).toBe("TEACHER");
    expect(session.tenantId).toBe(TENANT);
    expect(session.learnerId).toBeUndefined();
    expect(session.lti.platformSub).toBe("lms-teacher-1");
    expect(session.lti.classroomId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("learner with a live consent basis: course-link → link-user (classroom's school) → enroll", async () => {
    store.setStudentDataConsent(TENANT);
    // Pin the classroom id so the school lookup is observable.
    const classroomId = "00000000-0000-4000-8000-00000000c1a5";
    store.setClassroomSchool(TENANT, classroomId, "00000000-0000-4000-8000-0000000005c4");
    const pinned: LtiJitProvisioner = {
      ...jit,
      linkUser: (i) => jit.linkUser(i),
      enroll: (i) => jit.enroll(i),
      courseLink: async (i) => {
        await jit.courseLink(i);
        return { ok: true, data: { classroomId, created: true } };
      },
    };
    ({ tool, store } = await buildTool(pinned));
    store.setStudentDataConsent(TENANT);
    store.setClassroomSchool(TENANT, classroomId, "00000000-0000-4000-8000-0000000005c4");
    const res = await launch(tool, platform, CLIENT, learner());
    expect(res.statusCode).toBe(302);
    expect(jit.calls.map((c) => c.op)).toEqual(["courseLink", "linkUser", "enroll"]);
    expect(jit.calls[0].input).not.toHaveProperty("teacherUserId");
    expect(jit.calls[1].input).toMatchObject({ role: "LEARNER", schoolId: "00000000-0000-4000-8000-0000000005c4" });
    const linked = jit.linked(TENANT, platform.issuer, "lms-learner-1")!;
    expect(jit.calls[2].input).toEqual({ tenantId: TENANT, classroomId, learnerId: linked.learnerId });
    const { session } = launchTokens(String(res.headers.location));
    expect(session.sub).toBe(linked.userId);
    expect(session.learnerId).toBe(linked.learnerId);
    expect(session.role).toBe("LEARNER");
    expect(session.lti.classroomId).toBe(classroomId);
  });

  it("learner WITHOUT a consent basis is refused before any account, roster row or session exists", async () => {
    const res = await launch(tool, platform, CLIENT, learner());
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "consent_basis_missing" });
    expect(jit.calls).toEqual([]);
    expect(res.headers.location).toBeUndefined();
    // persistLaunch never ran: no context, so no NRPS roster row for the child.
    expect(store.debugContexts()).toEqual([]);
  });

  it("a revoked consent basis refuses learners too; teachers still launch", async () => {
    store.setStudentDataConsent(TENANT, false);
    const refused = await launch(tool, platform, CLIENT, learner());
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual({ error: "consent_basis_missing" });
    const ok = await launch(tool, platform, CLIENT, teacher());
    expect(ok.statusCode).toBe(302);
  });

  it("identity-svc's own consent refusal (defence in depth) fails the launch closed", async () => {
    store.setStudentDataConsent(TENANT);
    jit.failNext("linkUser", { status: 403, error: "consent_basis_missing" });
    const res = await launch(tool, platform, CLIENT, learner());
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "consent_basis_missing" });
    expect(jit.calls.map((c) => c.op)).toEqual(["courseLink", "linkUser"]);
  });

  it("identity/tenant failures fail closed with typed codes and no session", async () => {
    jit.failNext("linkUser", { status: 409, error: "email_in_other_tenant" });
    const conflict = await launch(tool, platform, CLIENT, teacher());
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "email_in_other_tenant" });
    expect(conflict.headers.location).toBeUndefined();

    jit.failNext("courseLink", { status: 503, error: "jit_provisioning_unavailable" });
    const down = await launch(tool, platform, CLIENT, teacher());
    expect(down.statusCode).toBe(503);
    expect(down.json()).toEqual({ error: "jit_provisioning_unavailable" });

    store.setStudentDataConsent(TENANT);
    jit.failNext("enroll", { status: 503, error: "jit_provisioning_unavailable" });
    const noEnroll = await launch(tool, platform, CLIENT, learner());
    expect(noEnroll.statusCode).toBe(503);
  });

  it("caregiver roles are not provisioned from an LMS; deep linking is teacher-only; anonymous launches refused", async () => {
    const mentor = await launch(tool, platform, CLIENT, learner({ roles: [LIS_MENTOR] }));
    expect(mentor.statusCode).toBe(403);
    expect(mentor.json()).toEqual({ error: "role_not_supported" });

    store.setStudentDataConsent(TENANT);
    const dl = await launch(tool, platform, CLIENT, learner({ messageType: "LtiDeepLinkingRequest" }));
    expect(dl.statusCode).toBe(403);
    expect(dl.json()).toEqual({ error: "deep_linking_requires_teacher" });

    const anon = await launch(tool, platform, CLIENT, teacher({ sub: "" }));
    expect(anon.statusCode).toBe(400);
    expect(anon.json()).toEqual({ error: "missing_subject" });
    expect(jit.calls).toEqual([]);
  });

  it("a launch without a context links the user but creates no classroom", async () => {
    const res = await launch(tool, platform, CLIENT, teacher({ context: null, resourceLink: null }));
    expect(res.statusCode).toBe(302);
    expect(jit.calls.map((c) => c.op)).toEqual(["linkUser"]);
    expect(launchTokens(String(res.headers.location)).session.lti.classroomId).toBeNull();
  });
});

describe("IX04 assignment upsert at launch (§G4)", () => {
  let tool: FastifyInstance;
  let store: MemoryLtiStore;
  const LINEITEM = `${"https://lms.stub.example"}/api/lti/courses/1/line_items/7`;

  beforeEach(async () => {
    ({ tool, store } = await buildTool(createMemoryJitProvisioner()));
    store.setStudentDataConsent(TENANT);
  });

  const claims = (custom: Record<string, string> | null, lineitem: string | null = LINEITEM) => ({
    ...(lineitem ? { [AGS]: { scope: ["https://purl.imsglobal.org/spec/lti-ags/scope/score"], lineitem } } : {}),
    ...(custom ? { [CUSTOM]: custom } : {}),
  });

  it("AIVO custom params + a line item on the registration's origin create an active assignment", async () => {
    const res = await launch(tool, platform, CLIENT, teacher({
      extra: claims({ aivo_activity_type: "skill_practice", aivo_activity_id: "actfl.communities.12", aivo_grading_mode: "completion", aivo_score_maximum: "20" }),
    }));
    expect(res.statusCode).toBe(302);
    const { session } = launchTokens(String(res.headers.location));
    const [row] = store.debugAssignments();
    expect(row).toMatchObject({
      tenantId: TENANT,
      provider: "lti",
      issuer: platform.issuer,
      externalCourseId: "course-1",
      resourceLinkId: session.lti.resourceLinkDbId,
      lineitemUrl: LINEITEM,
      classroomId: session.lti.classroomId,
      activityType: "skill_practice",
      activityId: "actfl.communities.12",
      gradingMode: "completion",
      scoreMaximum: 20,
      title: "Fractions",
      status: "active",
    });
    expect(session.lti.assignmentId).toBe(row.id);
    expect(store.trackedLineitems).toEqual([
      { resourceLinkRowId: session.lti.resourceLinkDbId, lineitemUrl: LINEITEM, scoreMaximum: 20, label: "Fractions" },
    ]);

    // A learner launching the same link reuses the row (keyed by resource link).
    const again = await launch(tool, platform, CLIENT, learner({ extra: claims({ aivo_activity_type: "skill_practice", aivo_activity_id: "actfl.communities.12" }) }));
    expect(launchTokens(String(again.headers.location)).session.lti.assignmentId).toBe(row.id);
    expect(store.debugAssignments()).toHaveLength(1);
  });

  it("homework is always completion-mode", async () => {
    await launch(tool, platform, CLIENT, teacher({
      extra: claims({ aivo_activity_type: "homework", aivo_activity_id: "tutor:sage", aivo_grading_mode: "graded" }),
    }));
    expect(store.debugAssignments()[0]).toMatchObject({ activityType: "homework", gradingMode: "completion" });
  });

  it("creates nothing without AIVO custom params, for unknown activities, or a foreign line item", async () => {
    await launch(tool, platform, CLIENT, teacher({ extra: claims(null) }));
    await launch(tool, platform, CLIENT, teacher({ extra: claims({ aivo_activity_type: "tutor_unit", aivo_activity_id: "not-a-tutor" }) }));
    await launch(tool, platform, CLIENT, teacher({ extra: claims({ aivo_activity_type: "quiz", aivo_activity_id: "nova" }) }));
    const foreign = await launch(tool, platform, CLIENT, teacher({
      extra: claims({ aivo_activity_type: "tutor_unit", aivo_activity_id: "nova" }, "https://attacker.example/lineitems/1"),
    }));
    await launch(tool, platform, CLIENT, teacher({ extra: claims({ aivo_activity_type: "tutor_unit", aivo_activity_id: "nova" }, null) }));
    expect(store.debugAssignments()).toEqual([]);
    // The platform's own line item is tracked (lti_ags_lineitems) but never
    // becomes an assignment; a foreign-origin line item is not even tracked.
    expect(store.trackedLineitems.map((l) => l.lineitemUrl)).toEqual([LINEITEM]);
    expect(launchTokens(String(foreign.headers.location)).session.lti.assignmentId).toBeUndefined();
  });
});

describe("IX04 §G4 — a copied course or a duplicated link gets its own assignment", () => {
  let tool: FastifyInstance;
  let store: MemoryLtiStore;
  const LINEITEM = "https://lms.stub.example/api/lti/courses/1/line_items/7";
  const COPY_LINEITEM = "https://lms.stub.example/api/lti/courses/2/line_items/9";
  const DUP_LINEITEM = "https://lms.stub.example/api/lti/courses/1/line_items/8";

  beforeEach(async () => {
    ({ tool, store } = await buildTool(createMemoryJitProvisioner()));
    store.setStudentDataConsent(TENANT);
  });

  /** The custom params every AIVO deep-link content item carries (§G5). */
  const aivoItem = (assignmentId: string, over: Record<string, string> = {}) => ({
    aivo_assignment_id: assignmentId,
    aivo_activity_type: "skill_practice",
    aivo_activity_id: "actfl.communities.12",
    aivo_grading_mode: "completion",
    aivo_score_maximum: "40",
    ...over,
  });
  const withAgs = (custom: Record<string, string>, lineitem: string | null) => ({
    ...(lineitem ? { [AGS]: { scope: ["https://purl.imsglobal.org/spec/lti-ags/scope/score"], lineitem } } : {}),
    [CUSTOM]: custom,
  });

  async function original() {
    const first = await launch(tool, platform, CLIENT, teacher({
      extra: withAgs({ aivo_activity_type: "skill_practice", aivo_activity_id: "actfl.communities.12", aivo_grading_mode: "graded", aivo_score_maximum: "50" }, LINEITEM),
    }));
    expect(first.statusCode).toBe(302);
    const [row] = store.debugAssignments();
    expect(row).toMatchObject({ externalCourseId: "course-1", lineitemUrl: LINEITEM, status: "active" });
    return { ...row };
  }

  it("course copy (term rollover): the new course's link gets its own active row; the original is untouched", async () => {
    const orig = await original();
    const res = await launch(tool, platform, CLIENT, learner({
      context: { id: "course-2", title: "Grade 4 Math (Spring)" },
      resourceLink: { id: "rl-copy", title: "Fractions" },
      extra: withAgs(aivoItem(orig.id), COPY_LINEITEM),
    }));
    expect(res.statusCode).toBe(302);
    const { session } = launchTokens(String(res.headers.location));
    const rows = store.debugAssignments();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === orig.id)).toEqual(orig);
    const copy = rows.find((r) => r.id !== orig.id)!;
    expect(copy).toMatchObject({
      tenantId: TENANT,
      externalCourseId: "course-2",
      resourceLinkId: session.lti.resourceLinkDbId,
      lineitemUrl: COPY_LINEITEM,
      classroomId: session.lti.classroomId,
      activityType: "skill_practice",
      activityId: "actfl.communities.12",
      gradingMode: "completion",
      scoreMaximum: 40,
      status: "active",
    });
    expect(copy.classroomId).not.toBe(orig.classroomId);
    expect(session.lti.assignmentId).toBe(copy.id);
  });

  it("a duplicated link in the same course gets its own row; homework stays completion-only", async () => {
    const orig = await original();
    const res = await launch(tool, platform, CLIENT, teacher({
      resourceLink: { id: "rl-dup", title: "Fractions (copy)" },
      extra: withAgs(aivoItem(orig.id, { aivo_activity_type: "homework", aivo_activity_id: "tutor:sage", aivo_grading_mode: "graded" }), DUP_LINEITEM),
    }));
    const { session } = launchTokens(String(res.headers.location));
    const rows = store.debugAssignments();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === orig.id)).toEqual(orig);
    const dup = rows.find((r) => r.id !== orig.id)!;
    expect(dup).toMatchObject({
      externalCourseId: "course-1",
      resourceLinkId: session.lti.resourceLinkDbId,
      lineitemUrl: DUP_LINEITEM,
      activityType: "homework",
      gradingMode: "completion",
      status: "active",
    });
    expect(dup.resourceLinkId).not.toBe(orig.resourceLinkId);
    expect(session.lti.assignmentId).toBe(dup.id);

    // Relaunching the duplicate reuses its row (keyed by resource link).
    const again = await launch(tool, platform, CLIENT, learner({
      resourceLink: { id: "rl-dup", title: "Fractions (copy)" },
      extra: withAgs(aivoItem(orig.id), DUP_LINEITEM),
    }));
    expect(launchTokens(String(again.headers.location)).session.lti.assignmentId).toBe(dup.id);
    expect(store.debugAssignments()).toHaveLength(2);
  });

  it("no fallback without a usable line item or catalogue activity", async () => {
    const orig = await original();
    await launch(tool, platform, CLIENT, teacher({
      context: { id: "course-3" },
      resourceLink: { id: "rl-no-li" },
      extra: withAgs(aivoItem(orig.id), null),
    }));
    await launch(tool, platform, CLIENT, teacher({
      context: { id: "course-3" },
      resourceLink: { id: "rl-foreign" },
      extra: withAgs(aivoItem(orig.id), "https://attacker.example/lineitems/1"),
    }));
    await launch(tool, platform, CLIENT, teacher({
      context: { id: "course-3" },
      resourceLink: { id: "rl-bad-activity" },
      extra: withAgs(aivoItem(orig.id, { aivo_activity_id: "not-in-catalogue" }), COPY_LINEITEM),
    }));
    expect(store.debugAssignments()).toEqual([orig]);
  });
});

describe("IX04 — a multi-school district with unrostered teachers (tenant-svc school_unresolved)", () => {
  const SCHOOL_A = "00000000-0000-4000-8000-00000000a5c1";
  const SCHOOL_B = "00000000-0000-4000-8000-00000000a5c2";
  let tool: FastifyInstance;
  let store: MemoryLtiStore;
  let jit: MemoryJitProvisioner;

  beforeEach(async () => {
    jit = createMemoryJitProvisioner({ schoolsFor: () => [SCHOOL_A, SCHOOL_B] });
    ({ tool, store } = await buildTool(jit));
    store.setStudentDataConsent(TENANT);
  });

  it("the teacher still launches (no classroom, typed warning); deep-link select answers classroom_unresolved", async () => {
    const res = await launch(tool, platform, CLIENT, teacher({
      messageType: "LtiDeepLinkingRequest",
      resourceLink: null,
      extra: { "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings": { deep_link_return_url: "https://lms.stub.example/dl_return" } },
    }));
    expect(res.statusCode).toBe(302);
    expect(jit.calls.map((c) => c.op)).toEqual(["linkUser", "courseLink"]);
    expect(jit.calls[1].input).not.toHaveProperty("defaultSchoolId");
    const { session, deepLink } = launchTokens(String(res.headers.location));
    const linked = jit.linked(TENANT, platform.issuer, "lms-teacher-1")!;
    expect(session.sub).toBe(linked.userId);
    expect(session.lti.classroomId).toBeNull();
    expect(session.lti.warnings).toEqual(["classroom_unresolved"]);

    const bearer = `Bearer ${await signJWT({ sub: linked.userId, tenantId: TENANT, role: "TEACHER" })}`;
    const activities = await tool.inject({
      method: "GET",
      url: `/api/lti/deeplinking/activities?deep_link_session=${encodeURIComponent(deepLink!)}&limit=1`,
      headers: { authorization: bearer },
    });
    expect(activities.statusCode).toBe(200);
    expect(activities.json()).toMatchObject({ classroomId: null, assignable: false, reason: "classroom_unresolved" });
    const selected = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      headers: { authorization: bearer },
      payload: { deep_link_session: deepLink, selections: [{ activityType: "tutor_unit", activityId: "nova" }] },
    });
    expect(selected.statusCode).toBe(409);
    expect(selected.json()).toEqual({ error: "classroom_unresolved" });
    expect(store.debugAssignments()).toEqual([]);
  });

  it("a learner of an unlinked course launches unenrolled; once a rostered teacher links it, learners enrol", async () => {
    const early = await launch(tool, platform, CLIENT, learner());
    expect(early.statusCode).toBe(302);
    expect(jit.calls.map((c) => c.op)).toEqual(["courseLink", "linkUser"]);
    expect(jit.calls[1].input).not.toHaveProperty("schoolId");
    const earlySession = launchTokens(String(early.headers.location)).session;
    expect(earlySession.lti.classroomId).toBeNull();
    expect(earlySession.lti.warnings).toEqual(["classroom_unresolved"]);

    // An SIS sync gives the teacher a school → their launch links the course.
    await launch(tool, platform, CLIENT, teacher());
    jit.setUserSchool(jit.linked(TENANT, platform.issuer, "lms-teacher-1")!.userId, SCHOOL_A);
    jit.calls.length = 0;
    const linkedLaunch = await launch(tool, platform, CLIENT, teacher());
    const teacherSession = launchTokens(String(linkedLaunch.headers.location)).session;
    expect(teacherSession.lti.classroomId).toMatch(/^[0-9a-f-]{36}$/);
    expect(teacherSession.lti.warnings).toBeUndefined();

    jit.calls.length = 0;
    const later = await launch(tool, platform, CLIENT, learner());
    expect(jit.calls.map((c) => c.op)).toEqual(["courseLink", "linkUser", "enroll"]);
    expect(launchTokens(String(later.headers.location)).session.lti.classroomId).toBe(teacherSession.lti.classroomId);
  });

  it("any other course-link 409 still fails the launch closed", async () => {
    jit.failNext("courseLink", { status: 409, error: "teacher_conflict" });
    const res = await launch(tool, platform, CLIENT, teacher());
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: "teacher_conflict" });
    expect(res.headers.location).toBeUndefined();
  });
});

describe("HTTP JIT provisioner (identity-svc / tenant-svc wire)", () => {
  function fakeFetch(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
    const seen: Array<{ url: string; init: RequestInit }> = [];
    const impl = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return respond(url, init);
    }) as unknown as typeof fetch;
    return { impl, seen };
  }
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const req = {
    tenantId: TENANT,
    provider: "lti" as const,
    issuer: "https://lms.example",
    externalUserId: "u-1",
    role: "LEARNER" as const,
  };

  it("posts the contract body with the service bearer + x-tenant-id and validates the response", async () => {
    const f = fakeFetch(() => json(200, { userId: "00000000-0000-4000-8000-000000000001", learnerId: "00000000-0000-4000-8000-000000000002", matchedBy: "roster", created: false }));
    const p = createHttpJitProvisioner({ identityUrl: "http://identity:3001/", tenantUrl: "http://tenant:3067", serviceToken: "svc-tok", fetchImpl: f.impl });
    const r = await p.linkUser(req);
    expect(r).toEqual({ ok: true, data: { userId: "00000000-0000-4000-8000-000000000001", learnerId: "00000000-0000-4000-8000-000000000002", matchedBy: "roster", created: false } });
    expect(f.seen[0].url).toBe("http://identity:3001/internal/lms/link-user");
    const headers = f.seen[0].init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer svc-tok");
    expect(headers["x-tenant-id"]).toBe(TENANT);
    expect(f.seen[0].init.redirect).toBe("error");
    expect(JSON.parse(String(f.seen[0].init.body))).toEqual(req);

    const c = fakeFetch(() => json(200, { classroomId: "00000000-0000-4000-8000-000000000003", created: true }));
    const cp = createHttpJitProvisioner({ identityUrl: "x", tenantUrl: "http://tenant:3067", serviceToken: "svc-tok", fetchImpl: c.impl });
    await cp.courseLink({ tenantId: TENANT, provider: "lti", issuer: "i", externalCourseId: "c", title: "t" });
    expect(c.seen[0].url).toBe("http://tenant:3067/internal/lms/course-link");
    await cp.enroll({ tenantId: TENANT, classroomId: "00000000-0000-4000-8000-000000000003", learnerId: "00000000-0000-4000-8000-000000000002" });
    expect(c.seen[1].url).toBe("http://tenant:3067/internal/lms/enroll");
  });

  it("relays 403/409 machine codes and maps everything else to 503 jit_provisioning_unavailable", async () => {
    const cases: Array<[() => Response | Promise<Response>, unknown]> = [
      [() => json(403, { error: "consent_basis_missing" }), { ok: false, status: 403, error: "consent_basis_missing" }],
      [() => json(409, { error: "role_conflict" }), { ok: false, status: 409, error: "role_conflict" }],
      [() => json(409, { error: "Some <b>html</b> from upstream" }), { ok: false, status: 409, error: "jit_provisioning_conflict" }],
      [() => json(404, { error: "tenant_not_found" }), { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
      [() => json(422, { error: "school_not_in_tenant" }), { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
      [() => json(500, { error: "boom" }), { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
      [() => new Response("not json", { status: 200 }), { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
      [() => json(200, { userId: "not-a-uuid" }), { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
      // A LEARNER link without a learner row is unusable.
      [() => json(200, { userId: "00000000-0000-4000-8000-000000000001", learnerId: null }), { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
      [() => { throw new Error("ECONNREFUSED"); }, { ok: false, status: 503, error: "jit_provisioning_unavailable" }],
    ];
    for (const [respond, expected] of cases) {
      const f = fakeFetch(respond);
      const p = createHttpJitProvisioner({ identityUrl: "http://identity", tenantUrl: "http://tenant", serviceToken: "t", fetchImpl: f.impl });
      expect(await p.linkUser(req)).toEqual(expected);
    }
  });

  it("an unconfigured URL or token never calls out", async () => {
    const f = fakeFetch(() => json(200, {}));
    for (const cfg of [
      { identityUrl: "", tenantUrl: "http://tenant", serviceToken: "t" },
      { identityUrl: "http://identity", tenantUrl: "http://tenant", serviceToken: "" },
    ]) {
      const p = createHttpJitProvisioner({ ...cfg, fetchImpl: f.impl });
      expect(await p.linkUser(req)).toEqual({ ok: false, status: 503, error: "jit_provisioning_unavailable" });
    }
    expect(f.seen).toEqual([]);
  });
});

describe("registered JWKS URL guard", () => {
  it("a registration whose JWKS URL is not a public https address never verifies a launch", async () => {
    const store = createMemoryLtiStore();
    store.registerPlatform({
      issuer: platform.issuer,
      clientId: "guarded-client",
      jwksUrl: "https://169.254.169.254/latest/meta-data/jwks",
      authTokenUrl: `${platform.base}/token`,
      authLoginUrl: `${platform.base}/auth`,
      tenantId: TENANT,
    });
    const jit = createMemoryJitProvisioner();
    const tool = Fastify();
    registerLtiOidcRoutes(tool, undefined, { store });
    registerLtiRoutes(tool, undefined, { store, jit, outboundLookup: PUBLIC_LOOKUP });
    await tool.ready();
    const res = await launch(tool, platform, "guarded-client", teacher());
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "invalid_id_token" });
    expect(jit.calls).toEqual([]);
    await tool.close();
  });
});
