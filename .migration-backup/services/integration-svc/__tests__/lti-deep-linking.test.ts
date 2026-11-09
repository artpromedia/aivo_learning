/**
 * IX04 §G5 — teachers assign AIVO work from the LMS, end to end against a
 * stub LTI platform:
 *
 *   dynamic registration → teacher deep-link launch → activity picker →
 *   select (assignments + signed content items with a lineItem) → the
 *   platform creates the link + line item → student launch carrying the
 *   AIVO custom params and the AGS line item → the assignment is active,
 *   bound to that resource link + line item, and the learner's session
 *   names it.
 *
 * Plus the select/activities refusal matrix (identity, tenant, catalogue,
 * vocabularies) and the BX11 pins that must not regress.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import * as jose from "jose";
import { signJWT } from "@aivo/security";
import { registerLtiOidcRoutes, registerLtiRoutes } from "../src/routes/lti.js";
import { createMemoryLtiStore, type MemoryLtiStore } from "../src/lti/store.js";
import { createMemoryJitProvisioner, type MemoryJitProvisioner } from "../src/lti/jit-memory.js";
import { _resetJwksCache } from "../src/lti/jwks-cache.js";
import { _resetLtiKeyCache } from "../src/lti/keys.js";
import { SKILL_CHECK_PREFIX } from "../src/lti/activity-catalog.js";
import {
  LIS_INSTRUCTOR,
  LIS_LEARNER,
  PUBLIC_LOOKUP,
  STUB_ISSUER,
  launch,
  launchTokens,
  startStubPlatform,
  type StubPlatform,
} from "./fixtures/lti/stub-platform.js";

const TENANT = "00000000-0000-4000-8000-0000000000e1";
const DEPLOYMENT = "stub-deployment-1";
const CLIENT = "stub-client-1";
const AGS = "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint";
const CUSTOM = "https://purl.imsglobal.org/spec/lti/claim/custom";
const DL_SETTINGS = "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings";
const CONTENT_ITEMS = "https://purl.imsglobal.org/spec/lti-dl/claim/content_items";

let platform: StubPlatform;
let tool: FastifyInstance;
let store: MemoryLtiStore;
let jit: MemoryJitProvisioner;
let deepLink: string;
let teacherUserId: string;
let teacherClassroomId: string;

async function teacherBearer(over: Record<string, unknown> = {}): Promise<string> {
  return `Bearer ${await signJWT({ sub: teacherUserId, tenantId: TENANT, role: "TEACHER", ...over })}`;
}

beforeAll(async () => {
  _resetJwksCache();
  _resetLtiKeyCache();
  process.env.APP_URL = "https://app.aivo.example";
  const toolKey = await jose.generateKeyPair("RS256", { extractable: true });
  process.env.LTI_PRIVATE_KEY = await jose.exportPKCS8(toolKey.privateKey as jose.CryptoKey);
  process.env.LTI_KID = "aivo-ix04-key";

  platform = await startStubPlatform();
  store = createMemoryLtiStore();
  store.setStudentDataConsent(TENANT);
  jit = createMemoryJitProvisioner();
  tool = Fastify();
  registerLtiOidcRoutes(tool, undefined, { store, fetchImpl: platform.fetchImpl, outboundLookup: PUBLIC_LOOKUP });
  registerLtiRoutes(tool, undefined, { store, jit, outboundLookup: PUBLIC_LOOKUP });
  await tool.ready();

  // ── 1. the district admin registers the LMS once (Dynamic Registration) ─
  const admin = `Bearer ${await signJWT({ sub: "00000000-0000-4000-8000-0000000000ad", tenantId: TENANT, role: "DISTRICT_ADMIN" })}`;
  const minted = await tool.inject({
    method: "POST",
    url: "/api/lti/dynamic-registration/tokens",
    headers: { authorization: admin },
    payload: {},
  });
  expect(minted.statusCode).toBe(201);
  const regToken = new URL(minted.json().registrationUrl).searchParams.get("aivo_registration")!;
  const reg = await tool.inject({
    method: "GET",
    url: `/api/lti/register?${new URLSearchParams({
      aivo_registration: regToken,
      openid_configuration: `${STUB_ISSUER}/.well-known/openid-configuration`,
    })}`,
  });
  expect(reg.statusCode).toBe(200);

  // ── 2. a teacher opens the deep-linking picker from a course ───────────
  const res = await launch(tool, platform, CLIENT, {
    sub: "lms-teacher-7",
    roles: [LIS_INSTRUCTOR],
    deploymentId: DEPLOYMENT,
    messageType: "LtiDeepLinkingRequest",
    resourceLink: null,
    context: { id: "course-42", title: "Period 3 Math" },
    extra: { [DL_SETTINGS]: { deep_link_return_url: "https://lms.stub.example/deep_link_return", data: "dl-opaque-1" } },
  });
  expect(res.statusCode).toBe(302);
  const tokens = launchTokens(String(res.headers.location));
  deepLink = tokens.deepLink!;
  teacherUserId = tokens.session.sub!;
  teacherClassroomId = tokens.session.lti.classroomId;
});

afterAll(async () => {
  delete process.env.APP_URL;
  delete process.env.LTI_PRIVATE_KEY;
  delete process.env.LTI_KID;
  _resetLtiKeyCache();
  await tool.close();
  await platform.close();
});

describe("deep-link session (teacher launch)", () => {
  it("names the tenant, platform, LTI context, AIVO classroom and AIVO teacher", async () => {
    const claims = jose.decodeJwt(deepLink);
    const [registered] = await store.findPlatforms({ issuer: STUB_ISSUER, clientId: CLIENT });
    expect(claims).toMatchObject({
      use: "lti_deep_link",
      platform_iss: STUB_ISSUER,
      client_id: CLIENT,
      deployment_id: DEPLOYMENT,
      return_url: "https://lms.stub.example/deep_link_return",
      dl_data: "dl-opaque-1",
      tenant_id: TENANT,
      platform_id: registered.id,
      context_id: "course-42",
      classroom_id: teacherClassroomId,
      aivo_user_id: teacherUserId,
    });
    expect(typeof claims.context_db_id).toBe("string");
  });
});

describe("GET /api/lti/deeplinking/activities", () => {
  const url = (q = "") => `/api/lti/deeplinking/activities?deep_link_session=${encodeURIComponent(deepLink)}${q}`;

  it("lists bounded, filterable AIVO activities for the session's teacher", async () => {
    const res = await tool.inject({ method: "GET", url: url("&activityType=tutor_unit"), headers: { authorization: await teacherBearer() } });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { activities: Array<Record<string, unknown>>; total: number; classroomId: string };
    expect(body.total).toBe(14);
    expect(body.classroomId).toBe(teacherClassroomId);
    expect(body).toMatchObject({ assignable: true });
    expect(body.activities[0]).toMatchObject({ activityType: "tutor_unit", activityId: "nova", defaultScoreMaximum: 100 });
    const all = await tool.inject({ method: "GET", url: url("&limit=9999"), headers: { authorization: await teacherBearer() } });
    expect((all.json() as { activities: unknown[] }).activities.length).toBeLessThanOrEqual(200);
  });

  it("offers no skill-check assessment: nothing could post a grade to one yet", async () => {
    const res = await tool.inject({ method: "GET", url: url("&activityType=assessment"), headers: { authorization: await teacherBearer() } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ activities: [], total: 0 });
    // A text search cannot surface one either. The search is a substring match,
    // so it may return ordinary practice activities whose ids merely contain
    // "skill-check" (e.g. aivo.physical-education.10.first-aid-skill-checks,
    // a skill_practice activity); what must never appear is an assessment or a
    // skill-check:<subject> activity.
    const search = await tool.inject({ method: "GET", url: url("&q=skill-check"), headers: { authorization: await teacherBearer() } });
    expect(search.statusCode).toBe(200);
    const body = search.json() as { activities: Array<{ activityType: string; activityId: string }> };
    expect(body.activities).toEqual(expect.arrayContaining([
      expect.objectContaining({
        activityType: "skill_practice",
        activityId: "aivo.physical-education.10.first-aid-skill-checks",
      }),
    ]));
    expect(body.activities.every((activity) =>
      activity.activityType !== "assessment" && !activity.activityId.startsWith(SKILL_CHECK_PREFIX),
    )).toBe(true);
  });

  it("requires the session's AIVO teacher in the session's tenant", async () => {
    const none = await tool.inject({ method: "GET", url: url() });
    expect(none.statusCode).toBe(401);
    const otherUser = await tool.inject({ method: "GET", url: url(), headers: { authorization: await teacherBearer({ sub: "00000000-0000-4000-8000-00000000beef" }) } });
    expect(otherUser.statusCode).toBe(403);
    expect(otherUser.json()).toEqual({ error: "deep_link_session_mismatch" });
    const otherTenant = await tool.inject({ method: "GET", url: url(), headers: { authorization: await teacherBearer({ tenantId: "00000000-0000-4000-8000-0000000000e9" }) } });
    expect(otherTenant.statusCode).toBe(403);
    const bogus = await tool.inject({ method: "GET", url: "/api/lti/deeplinking/activities?deep_link_session=forged", headers: { authorization: await teacherBearer() } });
    expect(bogus.statusCode).toBe(401);
    const badType = await tool.inject({ method: "GET", url: url("&activityType=quiz"), headers: { authorization: await teacherBearer() } });
    expect(badType.statusCode).toBe(400);
  });
});

describe("POST /api/lti/deeplinking/select with AIVO selections", () => {
  async function select(body: Record<string, unknown>, auth?: string) {
    return tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      headers: { authorization: auth ?? (await teacherBearer()) },
      payload: { deep_link_session: deepLink, ...body },
    });
  }

  it("refuses invalid selections without creating anything", async () => {
    const before = store.debugAssignments().length;
    const bad: Array<[unknown, string | undefined]> = [
      [[], "selections"],
      [Array.from({ length: 21 }, () => ({ activityType: "tutor_unit", activityId: "nova" })), "selections"],
      [[{ activityType: "quiz", activityId: "nova" }], "activityType"],
      [[{ activityType: "tutor_unit", activityId: "not-a-tutor" }], "activityId"],
      [[{ activityType: "skill_practice", activityId: "made.up" }], "activityId"],
      [[{ activityType: "assessment", activityId: "skill-check:math" }], "activityId"],
      [[{ activityType: "tutor_unit", activityId: "nova", gradingMode: "pass_fail" }], "gradingMode"],
      [[{ activityType: "tutor_unit", activityId: "nova", scoreMaximum: 0 }], "scoreMaximum"],
      [[{ activityType: "tutor_unit", activityId: "nova", scoreMaximum: 1e9 }], "scoreMaximum"],
      [[{ activityType: "tutor_unit", activityId: "nova", title: "x".repeat(501) }], "title"],
      [[{ activityType: "tutor_unit", activityId: "nova", url: "https://evil.example" , title: 5 }], "title"],
    ];
    for (const [selections, field] of bad) {
      const res = await select({ selections });
      expect(res.statusCode, JSON.stringify(selections).slice(0, 80)).toBe(400);
      expect((res.json() as { field?: string }).field).toBe(field);
    }
    // A skill check is refused with its typed reason, even next to a valid pick.
    const skillCheck = await select({
      selections: [
        { activityType: "tutor_unit", activityId: "nova" },
        { activityType: "assessment", activityId: "skill-check:math", gradingMode: "graded" },
      ],
    });
    expect(skillCheck.statusCode).toBe(400);
    expect(skillCheck.json()).toEqual({ error: "invalid_selection", index: 1, field: "activityId", reason: "skill_check_not_server_scored" });
    const both = await select({ selections: [{ activityType: "tutor_unit", activityId: "nova" }], content_items: [] });
    expect(both.statusCode).toBe(400);
    expect(both.json()).toMatchObject({ error: "ambiguous_selection" });
    const wrongTeacher = await select(
      { selections: [{ activityType: "tutor_unit", activityId: "nova" }] },
      await teacherBearer({ sub: "00000000-0000-4000-8000-00000000beef" }),
    );
    expect(wrongTeacher.statusCode).toBe(403);
    const pinned = await select({ selections: [{ activityType: "tutor_unit", activityId: "nova" }], issuer: STUB_ISSUER });
    expect(pinned.statusCode).toBe(400);
    expect(pinned.json()).toMatchObject({ error: "platform_pinning_in_body" });
    expect(store.debugAssignments().length).toBe(before);
  });

  it("a pre-IX04 deep-link session (no AIVO identity) cannot create assignments", async () => {
    const legacy = await new jose.SignJWT({
      use: "lti_deep_link",
      platform_iss: STUB_ISSUER,
      client_id: CLIENT,
      deployment_id: DEPLOYMENT,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("lti-launch-dev-secret"));
    const res = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      headers: { authorization: await teacherBearer() },
      payload: { deep_link_session: legacy, selections: [{ activityType: "tutor_unit", activityId: "nova" }] },
    });
    expect(res.statusCode).toBe(401);
    // …but the BX11 raw content-item path still signs AIVO URLs for it.
    const raw = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      payload: { deep_link_session: legacy, content_items: [{ type: "ltiResourceLink", url: "https://app.aivo.example/learn/x" }] },
    });
    expect(raw.statusCode).toBe(200);
    const notALink = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      payload: { deep_link_session: legacy, content_items: [{ type: "html", html: "<b>x</b>" }] },
    });
    expect(notALink.statusCode).toBe(400);
  });

  // The pre-IX04 content_items leg (routes/lti.ts) also refuses a skill check:
  // signed WITH a lineItem it would reach the LMS, which creates a graded
  // column nothing can post to (a launch of it upserts no assignment).
  it("the raw content_items leg refuses a skill-check item", async () => {
    const res = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      payload: {
        deep_link_session: deepLink,
        content_items: [
          {
            type: "ltiResourceLink",
            title: "Math skill check",
            url: "https://app.aivo.example/lti/activities/x",
            lineItem: { scoreMaximum: 100, label: "Math skill check" },
            custom: { aivo_activity_type: "assessment", aivo_activity_id: "skill-check:math", aivo_grading_mode: "graded" },
          },
        ],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "invalid_content_item", reason: "skill_check_not_server_scored" });
  });

  it("assign → link → student launch: the assignment becomes active on the platform's line item", async () => {
    const res = await select({
      selections: [
        { activityType: "tutor_unit", activityId: "nova", title: "Nova — fractions week", gradingMode: "graded", scoreMaximum: 50 },
        { activityType: "homework", activityId: "tutor:sage", gradingMode: "graded" },
      ],
    });
    expect(res.statusCode).toBe(200);
    const { jwt, return_url } = res.json() as { jwt: string; return_url: string };
    expect(return_url).toBe("https://lms.stub.example/deep_link_return");

    // The response verifies against AIVO's published JWKS and is addressed to
    // the platform the SESSION names.
    const jwks = jose.createLocalJWKSet((await tool.inject({ method: "GET", url: "/api/lti/jwks" })).json());
    const { payload } = await jose.jwtVerify(jwt, jwks, { issuer: CLIENT, audience: STUB_ISSUER });
    expect(payload["https://purl.imsglobal.org/spec/lti-dl/claim/data"]).toBe("dl-opaque-1");
    const items = payload[CONTENT_ITEMS] as Array<Record<string, any>>;
    expect(items).toHaveLength(2);

    const rows = store.debugAssignments();
    const tutorRow = rows.find((r) => r.activityId === "nova")!;
    const homeworkRow = rows.find((r) => r.activityId === "tutor:sage")!;
    expect(tutorRow).toMatchObject({
      tenantId: TENANT,
      provider: "lti",
      issuer: STUB_ISSUER,
      externalCourseId: "course-42",
      classroomId: teacherClassroomId,
      activityType: "tutor_unit",
      title: "Nova — fractions week",
      gradingMode: "graded",
      scoreMaximum: 50,
      createdByUserId: teacherUserId,
      status: "pending_link",
      resourceLinkId: null,
      lineitemUrl: null,
    });
    // Homework help posts completion only, whatever was asked.
    expect(homeworkRow).toMatchObject({ gradingMode: "completion", status: "pending_link" });

    expect(items[0]).toEqual({
      type: "ltiResourceLink",
      title: "Nova — fractions week",
      url: `https://app.aivo.example/lti/activities/${tutorRow.id}`,
      lineItem: { scoreMaximum: 50, label: "Nova — fractions week", resourceId: tutorRow.id, tag: "aivo:tutor_unit" },
      custom: {
        aivo_assignment_id: tutorRow.id,
        aivo_activity_type: "tutor_unit",
        aivo_activity_id: "nova",
        aivo_grading_mode: "graded",
        aivo_score_maximum: "50",
      },
    });
    expect(items[1].custom).toMatchObject({ aivo_activity_type: "homework", aivo_grading_mode: "completion" });

    // The platform creates the resource link + line item from the content
    // item, then the STUDENT launches it.
    const lineitem = "https://lms.stub.example/api/lti/courses/42/line_items/9";
    const student = await launch(tool, platform, CLIENT, {
      sub: "lms-student-3",
      roles: [LIS_LEARNER],
      deploymentId: DEPLOYMENT,
      context: { id: "course-42", title: "Period 3 Math" },
      resourceLink: { id: "rl-from-dl-1", title: "Nova — fractions week" },
      extra: {
        [AGS]: { scope: ["https://purl.imsglobal.org/spec/lti-ags/scope/score"], lineitem },
        [CUSTOM]: items[0].custom,
      },
    });
    expect(student.statusCode).toBe(302);
    const { session } = launchTokens(String(student.headers.location));
    const bound = store.debugAssignments().find((r) => r.id === tutorRow.id)!;
    expect(bound).toMatchObject({
      status: "active",
      lineitemUrl: lineitem,
      resourceLinkId: session.lti.resourceLinkDbId,
      classroomId: teacherClassroomId,
    });
    expect(session.role).toBe("LEARNER");
    expect(session.learnerId).toBe(jit.linked(TENANT, STUB_ISSUER, "lms-student-3")!.learnerId);
    expect(session.lti.assignmentId).toBe(tutorRow.id);
    expect(session.lti.classroomId).toBe(teacherClassroomId);
    // The learner was enrolled in the teacher's classroom.
    expect(jit.calls.filter((c) => c.op === "enroll").map((c) => c.input)).toContainEqual({
      tenantId: TENANT,
      classroomId: teacherClassroomId,
      learnerId: session.learnerId,
    });

    // A copied link in ANOTHER course carrying the same custom id never
    // re-targets the assignment: the copy gets its own row (course copy at
    // term rollover keeps posting) and the original stays where it was.
    const copied = await launch(tool, platform, CLIENT, {
      sub: "lms-student-4",
      roles: [LIS_LEARNER],
      deploymentId: DEPLOYMENT,
      context: { id: "course-99", title: "Copied course" },
      resourceLink: { id: "rl-copied", title: "copy" },
      extra: {
        [AGS]: { lineitem: "https://lms.stub.example/api/lti/courses/99/line_items/1" },
        [CUSTOM]: items[0].custom,
      },
    });
    expect(copied.statusCode).toBe(302);
    const copiedSession = launchTokens(String(copied.headers.location)).session;
    expect(copiedSession.lti.assignmentId).toBeDefined();
    expect(copiedSession.lti.assignmentId).not.toBe(tutorRow.id);
    expect(store.debugAssignments().find((r) => r.id === copiedSession.lti.assignmentId)).toMatchObject({
      externalCourseId: "course-99",
      resourceLinkId: copiedSession.lti.resourceLinkDbId,
      lineitemUrl: "https://lms.stub.example/api/lti/courses/99/line_items/1",
      activityType: tutorRow.activityType,
      activityId: tutorRow.activityId,
      status: "active",
    });
    const original = store.debugAssignments().find((r) => r.id === tutorRow.id)!;
    expect(original.lineitemUrl).toBe(lineitem);
    expect(original.externalCourseId).toBe(tutorRow.externalCourseId);
    expect(original.resourceLinkId).not.toBe(copiedSession.lti.resourceLinkDbId);
  });
});
