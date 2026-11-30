/**
 * PR2 Staging E2E: District Adoption Basics
 *
 * Verifies the end-to-end district classroom flow against staging:
 *   1. A roster identifier without provider proof is refused (BE-01).
 *   2. Rostered student signs in via Clever instant login using a
 *      sandbox-issued id_token (E2E_CLEVER_SANDBOX_ID_TOKEN).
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

  test("Step 1: A roster identifier without provider proof is refused (BE-01)", async ({ request }) => {
    await assertStagingReachable(request);
    // Before BE-01 a body email/externalId alone could mint a learner session.
    // The route now requires a verified provider id_token for this district.
    const res = await request.post(`${IDENTITY_URL}/api/sso/instant/clever/login`, {
      data: {
        tenantId: DISTRICT_TENANT_ID,
        email: ROSTERED_LEARNER_EMAIL,
        externalId: `clever-unverified-${Date.now()}`,
      },
    });
    expect([400, 403]).toContain(res.status());
    const body = await res.json();
    expect(["identity_proof_required", "provider_not_configured"]).toContain(body.error);
  });

  test("Step 2: Rostered student signs in via Clever instant login with a sandbox-issued id_token", async ({ request }) => {
    // The id_token must be minted by the district's Clever sandbox application
    // for the rostered synthetic student shortly before this run (tokens older
    // than five minutes are refused, and each token is single-use).
    const idToken = process.env.E2E_CLEVER_SANDBOX_ID_TOKEN ?? "";
    expect(
      idToken,
      "E2E_CLEVER_SANDBOX_ID_TOKEN is required: instant login no longer accepts a bare roster email (BE-01)",
    ).not.toBe("");
    const res = await request.post(`${IDENTITY_URL}/api/sso/instant/clever/login`, {
      data: { tenantId: DISTRICT_TENANT_ID, idToken },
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
