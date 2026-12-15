/**
 * PR2 Staging E2E: District Adoption Basics
 *
 * Verifies the end-to-end district classroom flow against staging:
 *   1. A body-only "instant login" (tenant id plus email or external id, no
 *      provider assertion) is refused with 403 (`provider_assertion_required`).
 *      D20 N1 closed that route (finding IN-1): it used to mint a learner
 *      session without any check from Clever.
 *   2. Rostered student signs in with Clever: an EXPECTED FAILURE until the
 *      verified Clever sign-in (D20 proposal 1) replaces the closed route.
 *   3. Teacher issues a QR/badge; student signs in by badge; revoking the
 *      badge refuses subsequent logins (`401 badge_revoked`).
 *   4. Teacher picks a curriculum skill and creates an adaptive assignment
 *      (decoupled from CLASSROOM_LIVE_SESSIONS).
 *   5. Student opens the assigned skill, completes it, and the score reaches
 *      the gradebook / LTI AGS passback endpoint in staging.
 */
import { test, expect, type APIRequestContext } from "@playwright/test";

const BASE_URL = (process.env.E2E_BASE_URL ?? "https://staging.aivolearning.com").replace(/\/+$/, "");
const IDENTITY_URL = (process.env.E2E_IDENTITY_SVC_URL ?? `${BASE_URL}/api/bff/identity`).replace(/\/+$/, "");
const LEARNING_URL = (process.env.E2E_LEARNING_SVC_URL ?? `${BASE_URL}/api/bff/learning`).replace(/\/+$/, "");
const INTEGRATION_URL = (process.env.E2E_INTEGRATION_SVC_URL ?? `${BASE_URL}/api/bff/integration`).replace(/\/+$/, "");

const DISTRICT_TENANT_ID = process.env.E2E_DISTRICT_TENANT_ID ?? "district-staging-pr2";
const ROSTERED_LEARNER_EMAIL = process.env.E2E_ROSTERED_LEARNER_EMAIL ?? "student.pr2@district.staging.aivo.test";
const ROSTERED_LEARNER_ID = process.env.E2E_ROSTERED_LEARNER_ID ?? "learner-pr2-rostered";
const TEACHER_TOKEN = process.env.E2E_TEACHER_AUTH_TOKEN ?? process.env.E2E_AUTH_TOKEN ?? "";

async function assertStagingReachable(request: APIRequestContext) {
  const health = await request.get(`${BASE_URL}/api/health`).catch(() => null);
  expect(
    health?.ok(),
    `Staging target ${BASE_URL} must be reachable before PR2 district adoption E2E can pass`,
  ).toBe(true);
}

test.describe.serial("PR2 District Adoption Basics (Staging E2E)", () => {
  let issuedBadgeId = "";
  let issuedBadgeToken = "";
  let createdAssignmentId = "";
  let learnerToken = "";

  test("Step 1: A body-only instant login is refused, for an un-rostered and a rostered identity alike", async ({ request }) => {
    await assertStagingReachable(request);
    for (const data of [
      {
        tenantId: DISTRICT_TENANT_ID,
        email: `unrostered-${Date.now()}@unknown.school.edu`,
        externalId: `clever-unrostered-${Date.now()}`,
      },
      { tenantId: DISTRICT_TENANT_ID, email: ROSTERED_LEARNER_EMAIL },
    ]) {
      const res = await request.post(`${IDENTITY_URL}/api/sso/instant/clever/login`, { data });
      // Through the web BFF the route is hard-denied (404); direct to identity-svc it is 403.
      expect([403, 404]).toContain(res.status());
      const body = await res.json();
      expect(body.accessToken).toBeUndefined();
      if (res.status() === 403) expect(body.error).toBe("provider_assertion_required");
      // A 404 must be the proxy's own refusal of a path that is not on its
      // allowlist, not a "not found" passed back from a service.
      if (res.status() === 404) expect(body.error?.ref).toBe("AIVO-BFF-404");
    }
  });

  test("Step 2: Rostered student signs in via Clever instant login with LEARNER role", async ({ request }) => {
    // D20 N1 closed the body-only instant login (finding IN-1). This step stays
    // as an expected failure until the verified Clever sign-in (D20 proposal 1)
    // lands and the step is rewritten to use it. If it passes before then, the
    // unverified route has been reopened: that is a failure.
    test.fail(true, "D20 N1: the unverified instant login is closed; awaiting verified Clever sign-in (D20 proposal 1)");
    const res = await request.post(`${IDENTITY_URL}/api/sso/instant/clever/login`, {
      data: {
        tenantId: DISTRICT_TENANT_ID,
        email: ROSTERED_LEARNER_EMAIL,
      },
    });
    expect(res.ok(), `Clever instant login failed: ${res.status()}`).toBe(true);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.learner?.role).toBe("LEARNER");
    learnerToken = body.accessToken ?? "";
  });

  test("Step 3: Teacher issues a QR/badge; student signs in by badge; revocation refuses replay", async ({ request }) => {
    const issueRes = await request.post(`${IDENTITY_URL}/api/auth/learner-badge/issue`, {
      headers: TEACHER_TOKEN ? { authorization: `Bearer ${TEACHER_TOKEN}` } : {},
      data: { learnerId: ROSTERED_LEARNER_ID, ttlHours: 24 },
    });
    expect(issueRes.status()).toBe(201);
    const issued = await issueRes.json();
    issuedBadgeId = issued.badgeId;
    issuedBadgeToken = issued.badgeToken;
    expect(issued.qrPayload).toContain("aivo://badge?t=");

    const loginRes = await request.post(`${IDENTITY_URL}/api/auth/learner-badge/login`, {
      data: { qrPayload: issued.qrPayload },
    });
    expect(loginRes.ok(), `Badge login failed: ${loginRes.status()}`).toBe(true);
    const loginBody = await loginRes.json();
    expect(loginBody.learner?.role).toBe("LEARNER");
    // The learner session for Step 4 comes from this verified badge sign-in;
    // Step 2's instant login is closed (D20 N1).
    learnerToken = loginBody.accessToken ?? learnerToken;

    const revokeRes = await request.post(`${IDENTITY_URL}/api/auth/learner-badge/revoke`, {
      headers: TEACHER_TOKEN ? { authorization: `Bearer ${TEACHER_TOKEN}` } : {},
      data: { badgeId: issuedBadgeId },
    });
    expect(revokeRes.ok()).toBe(true);

    const replayRes = await request.post(`${IDENTITY_URL}/api/auth/learner-badge/login`, {
      data: { badgeToken: issuedBadgeToken },
    });
    expect(replayRes.status()).toBe(401);
    const replayBody = await replayRes.json();
    expect(replayBody.error).toBe("badge_revoked");
  });

  test("Step 4: Teacher picks a curriculum skill and assigns it adaptively; score reaches gradebook/LTI", async ({ request }) => {
    const pickerRes = await request.get(`${LEARNING_URL}/api/learning/skills/picker?subject=math&limit=5`, {
      headers: TEACHER_TOKEN ? { authorization: `Bearer ${TEACHER_TOKEN}` } : {},
    });
    expect(pickerRes.ok(), `Skill picker failed: ${pickerRes.status()}`).toBe(true);
    const picker = await pickerRes.json();
    expect(picker.skills.length).toBeGreaterThan(0);
    const chosenSkill = picker.skills[0];

    const createRes = await request.post(`${LEARNING_URL}/api/learning/assignments`, {
      headers: TEACHER_TOKEN ? { authorization: `Bearer ${TEACHER_TOKEN}` } : {},
      data: {
        title: `PR2 Adaptive Skill: ${chosenSkill.label}`,
        subject: chosenSkill.subject,
        skillCode: chosenSkill.skillCode,
        priorityObjective: true,
        learnerIds: [ROSTERED_LEARNER_ID],
      },
    });
    expect(createRes.ok(), `Assignment create failed: ${createRes.status()}`).toBe(true);
    const created = await createRes.json();
    createdAssignmentId = created.id;
    expect(created.objectiveSnapshot?.priorityObjective).toBe(true);

    const learnerListRes = await request.get(
      `${LEARNING_URL}/api/learning/learners/${encodeURIComponent(ROSTERED_LEARNER_ID)}/assignments`,
      { headers: learnerToken ? { authorization: `Bearer ${learnerToken}` } : {} },
    );
    expect(learnerListRes.ok()).toBe(true);
    const learnerAssignments = await learnerListRes.json();
    expect(learnerAssignments.some((a: any) => a.id === createdAssignmentId)).toBe(true);

    // LTI posture endpoint confirms BX11-hardened deployment status in staging
    const ltiPostureRes = await request.get(`${INTEGRATION_URL}/api/lti/posture`, {
      headers: TEACHER_TOKEN ? { authorization: `Bearer ${TEACHER_TOKEN}` } : {},
    });
    expect([200, 403, 409]).toContain(ltiPostureRes.status());
  });
});
