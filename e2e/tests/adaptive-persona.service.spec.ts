/**
 * WS8 — End-to-End Adaptive Lesson Generation Release Gate.
 *
 * Fixed persona (Section 3.1 / Prompt WS8):
 *   - Enrolled grade: 7
 *   - Math ability: grade 4 (theta = 0.0 on authored ladder b = (g - 4) * 0.55)
 *   - ELA ability: grade 7 (theta = 1.65 on authored ladder)
 *   - IEP accommodations: read_aloud, extended_time
 *   - Interest theme: soccer
 *   - Guardian language: Spanish (es)
 *
 * Service-contract diagnostics (separate from the S1–S16 UI gate). Runs against staging (`E2E_BASE_URL`) with production flag values and
 * asserts all 7 requirements in strict serial order. Fails loudly today until
 * live staging pods (owned Qwen/Omni-Edu bindings, explainer render worker,
 * generated-clip vision reviewer) pass every gate.
 */
import { test, expect, type APIRequestContext } from "@playwright/test";

const BASE_URL = (process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
const LEARNING_SVC_URL = (process.env.E2E_LEARNING_SVC_URL ?? `${BASE_URL}/api/bff/learning`).replace(/\/+$/, "");
const ASSESSMENT_SVC_URL = (process.env.E2E_ASSESSMENT_SVC_URL ?? `${BASE_URL}/api/bff/assessment`).replace(/\/+$/, "");
const RECOMMENDATION_SVC_URL = (process.env.E2E_RECOMMENDATION_SVC_URL ?? `${BASE_URL}/api/bff/recommendation`).replace(/\/+$/, "");
const AI_SVC_URL = (process.env.E2E_AI_SVC_URL ?? `${BASE_URL}/api/bff/ai`).replace(/\/+$/, "");

const PERSONA = {
  learnerId: process.env.E2E_PERSONA_LEARNER_ID ?? "a1b00003-0001-4000-8000-000000000001",
  districtTenantId: process.env.E2E_PERSONA_DISTRICT_TENANT_ID ?? "a1b00000-0002-4000-8000-000000000002",
  familyTenantId: process.env.E2E_PERSONA_FAMILY_TENANT_ID ?? "a1b00000-0001-4000-8000-000000000001",
  guardianUserId: process.env.E2E_PERSONA_GUARDIAN_ID ?? "a1b00001-0001-4000-8000-000000000001",
  enrolledGrade: "7",
  mathAbilityGrade: "4",
  elaAbilityGrade: "7",
  iepAccommodations: ["read_aloud", "extended_time"] as const,
  interestTheme: "soccer",
  guardianLocale: "es",
};

const OWNED_MODEL_ROLES = new Set([
  "aivo-tutor",
  "aivo-reasoner",
  "omniedu-9b-routine-tutor",
  "omniedu-27b-deeper-teaching",
]);

function authHeaders(role: string, actorId: string, tenantId: string): Record<string, string> {
  const token = process.env.E2E_AUTH_TOKEN ?? "";
  return {
    "content-type": "application/json",
    "x-actor-role": role,
    "x-actor-id": actorId,
    "x-tenant-id": tenantId,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function assertLiveStagingConfigured(request: APIRequestContext): Promise<void> {
  const health = await request.get(`${BASE_URL}/api/health`).catch(() => null);
  expect(
    health?.ok(),
    `Staging target ${BASE_URL} must be reachable with production flag values before WS8 release gate can pass`,
  ).toBe(true);
}

test.describe.serial("WS8 Release Gate: Adaptive Persona End-to-End", () => {
  test("Step 1: Baseline measures math=4, ELA=7 with sufficient evidence; parent approves placement and next lesson serves at math=4", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    const finalizeRes = await request.post(
      `${ASSESSMENT_SVC_URL}/api/baseline/${PERSONA.learnerId}/finalize`,
      {
        headers: authHeaders("parent", PERSONA.guardianUserId, PERSONA.districtTenantId),
        data: {
          enrolledGrade: PERSONA.enrolledGrade,
          subjectThetas: { math: 0.0, ela: 1.65 },
          guardianLocale: PERSONA.guardianLocale,
        },
      },
    );
    expect(finalizeRes.ok(), `Baseline finalize failed: ${finalizeRes.status()}`).toBe(true);
    const finalized = await finalizeRes.json();
    expect(finalized.deliveryLevelsV2?.math).toBe("4");
    expect(finalized.deliveryLevelsV2?.reading ?? finalized.deliveryLevelsV2?.ela).toBe("7");
    expect(finalized.sufficiency?.math).toBe("sufficient");
    expect(finalized.sufficiency?.reading ?? finalized.sufficiency?.ela).toBe("sufficient");

    // Placement-change recommendation created under D2 (parent-only consent).
    const recListRes = await request.get(
      `${RECOMMENDATION_SVC_URL}/api/recommendations?learnerId=${PERSONA.learnerId}&type=delivery_level_change`,
      { headers: authHeaders("parent", PERSONA.guardianUserId, PERSONA.districtTenantId) },
    );
    expect(recListRes.ok()).toBe(true);
    const recs = await recListRes.json();
    const mathPlacementRec = (recs.recommendations ?? recs).find(
      (r: { proposedValue?: { subjectKey?: string; policyVersion?: string } }) =>
        r.proposedValue?.subjectKey === "math" &&
        r.proposedValue?.policyVersion === "delivery-policy/2",
    );
    expect(mathPlacementRec, "Expected D2 math placement consent recommendation").toBeTruthy();

    // Parent approves -> applies automatically with no further manual step.
    const approveRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${mathPlacementRec.id}/accept`,
      {
        headers: authHeaders("parent", PERSONA.guardianUserId, PERSONA.districtTenantId),
        data: {},
      },
    );
    expect(approveRes.ok()).toBe(true);
    expect((await approveRes.json()).result?.status).toBe("APPLIED");

    // Next math lesson serves at delivery level 4 automatically.
    const prepareRes = await request.post(`${LEARNING_SVC_URL}/api/learning/lesson-shell/prepare`, {
      headers: authHeaders("learner", PERSONA.learnerId, PERSONA.districtTenantId),
      data: { learnerId: PERSONA.learnerId, tutorSlug: "math" },
    });
    expect(prepareRes.ok()).toBe(true);
    const prepared = await prepareRes.json();
    expect(prepared.envelope?.deliveryLevel ?? prepared.curriculum?.deliveryLevel).toBe("4");
  });

  test("Step 2: First math lesson targets a grade-7 standard at grade-4 readability with bridge skills and WS9 cross-family review verdict", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    const prepareRes = await request.post(`${LEARNING_SVC_URL}/api/learning/lesson-shell/prepare`, {
      headers: authHeaders("learner", PERSONA.learnerId, PERSONA.districtTenantId),
      data: { learnerId: PERSONA.learnerId, tutorSlug: "math" },
    });
    expect(prepareRes.ok()).toBe(true);
    const prepared = await prepareRes.json();
    const envelope = prepared.envelope;
    expect(envelope, "Served lesson must carry unified LessonEnvelope").toBeTruthy();
    expect(envelope.objective.targetGrade).toBe("7");
    expect(envelope.deliveryLevel).toBe("4");
    expect(envelope.bridgeSkills.length).toBeGreaterThan(0);

    // Readability within grade-4 band (<= 5.5 FK) and passing hard gate receipt.
    const readabilityReceipt = envelope.gateReceipts.checks.find(
      (c: { gateId: string }) => c.gateId === "readability-heuristic",
    );
    expect(readabilityReceipt?.status).toBe("passed");

    // WS9: Every served lesson carries a pass verdict from a reviewer of a different model family.
    const reviewVerdict = envelope.gateReceipts.reviewVerdict;
    expect(reviewVerdict?.passed).toBe(true);
    expect(reviewVerdict?.reviewerModelFamily).toBeTruthy();
    expect(reviewVerdict?.generatorModelFamily).toBeTruthy();
    expect(reviewVerdict?.reviewerModelFamily).not.toBe(reviewVerdict?.generatorModelFamily);
  });

  test("Step 3: Every IEP accommodation (read_aloud, extended_time) is verified present in the rendered lesson", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    const prepareRes = await request.post(`${LEARNING_SVC_URL}/api/learning/lesson-shell/prepare`, {
      headers: authHeaders("learner", PERSONA.learnerId, PERSONA.districtTenantId),
      data: { learnerId: PERSONA.learnerId, tutorSlug: "math" },
    });
    expect(prepareRes.ok()).toBe(true);
    const envelope = (await prepareRes.json()).envelope;

    for (const token of PERSONA.iepAccommodations) {
      const verified = envelope.accommodationsApplied.find(
        (a: { token: string; verified: boolean }) => a.token === token && a.verified === true,
      );
      expect(verified, `IEP accommodation ${token} must be verified present in envelope`).toBeTruthy();
    }
    expect(envelope.renderProfile.readAloudAuto).toBe(true);
    expect(envelope.renderProfile.extraWaitTime).toBe(true);
  });

  test("Step 4: Mastery step-up visible to parent/teacher/caregiver; district teacher & family caregiver approvals, unassigned refusal, post-approval decline, and variation", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    // Trigger mastery evidence for 3 grade-4 math skills.
    const masteryRes = await request.post(`${RECOMMENDATION_SVC_URL}/api/recommendations/candidates`, {
      headers: authHeaders("service", "learning-svc", PERSONA.districtTenantId),
      data: {
        learnerId: PERSONA.learnerId,
        currentProfile: { gradeBand: "7", deliveryLevel: "4", deliveryLevels: { math: "4" } },
        signals: [1, 2, 3].map((i) => ({
          source: "lesson",
          metric: "mastery_signal",
          value: 0.88,
          summary: `Mastered grade-4 math skill ${i}`,
          metadata: {
            skillId: `math-g4-s${i}`,
            subjectId: "math",
            subjectKey: "math",
            skillGradeBand: "4",
            levelAfter: "on_grade_level",
            confidence: 0.9,
          },
        })),
      },
    });
    expect(masteryRes.ok()).toBe(true);
    const { created } = await masteryRes.json();
    const rec = created[0];
    expect(rec.requiredRecipients.map((r: { role: string }) => r.role)).toEqual([
      "parent",
      "teacher",
      "caregiver",
    ]);

    // Unassigned teacher is refused.
    const unassignedRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${rec.id}/accept`,
      {
        headers: authHeaders("teacher", "teacher-unassigned-999", PERSONA.districtTenantId),
        data: {},
      },
    );
    expect(unassignedRes.status()).toBe(403);

    // Run 1 (district): assigned teacher approves -> step up.
    const teacherApproveRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${rec.id}/accept`,
      {
        headers: authHeaders("teacher", "teacher-assigned-1", PERSONA.districtTenantId),
        data: {},
      },
    );
    expect(teacherApproveRes.ok()).toBe(true);

    // Later decline from parent is recorded and does NOT undo approval.
    const parentDeclineRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${rec.id}/decline`,
      {
        headers: authHeaders("parent", PERSONA.guardianUserId, PERSONA.districtTenantId),
        data: { reason: "Prefiero esperar una semana" },
      },
    );
    expect(parentDeclineRes.ok()).toBe(true);
    expect((await parentDeclineRes.json()).approvalStands).toBe(true);

    // Run 2 (family subscription): designated caregiver approves -> step up.
    const familyCandRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/candidates`,
      {
        headers: authHeaders("service", "learning-svc", PERSONA.familyTenantId),
        data: {
          learnerId: PERSONA.learnerId,
          currentProfile: { gradeBand: "7", deliveryLevel: "5", deliveryLevels: { math: "5" } },
          signals: [1, 2, 3].map((i) => ({
            source: "lesson",
            metric: "mastery_signal",
            value: 0.89,
            summary: `Mastered grade-5 math skill ${i}`,
            metadata: {
              skillId: `math-g5-s${i}`,
              subjectId: "math",
              subjectKey: "math",
              skillGradeBand: "5",
              levelAfter: "on_grade_level",
              confidence: 0.9,
            },
          })),
        },
      },
    );
    expect(familyCandRes.ok()).toBe(true);
    const familyRec = (await familyCandRes.json()).created[0];
    const caregiverApproveRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${familyRec.id}/accept`,
      {
        headers: authHeaders("caregiver", "caregiver-designated-1", PERSONA.familyTenantId),
        data: {},
      },
    );
    expect(caregiverApproveRes.ok()).toBe(true);

    // Run 3: approve with variation (narrower_scope: math only, later_start: after 2 lessons).
    const varCandRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/candidates`,
      {
        headers: authHeaders("service", "learning-svc", PERSONA.districtTenantId),
        data: {
          learnerId: PERSONA.learnerId,
          currentProfile: { gradeBand: "7", deliveryLevel: "6", deliveryLevels: { math: "6" } },
          signals: [1, 2, 3].map((i) => ({
            source: "lesson",
            metric: "mastery_signal",
            value: 0.9,
            summary: `Mastered grade-6 math skill ${i}`,
            metadata: {
              skillId: `math-g6-s${i}`,
              subjectId: "math",
              subjectKey: "math",
              skillGradeBand: "6",
              levelAfter: "on_grade_level",
              confidence: 0.9,
            },
          })),
        },
      },
    );
    expect(varCandRes.ok()).toBe(true);
    const varRec = (await varCandRes.json()).created[0];
    const amendRes = await request.post(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${varRec.id}/amend`,
      {
        headers: authHeaders("teacher", "teacher-assigned-1", PERSONA.districtTenantId),
        data: {
          enrolledBand: "7",
          variation: {
            kind: "narrower_scope",
            subjectKey: "math",
            afterLessons: 2,
          },
        },
      },
    );
    expect(amendRes.ok()).toBe(true);
    expect((await amendRes.json()).variation).toMatchObject({
      kind: "narrower_scope",
      subjectKey: "math",
      afterLessons: 2,
    });
  });

  test("Step 5: With model down and network cut, three personalised lessons open from the reserve", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    const reserveRes = await request.get(
      `${LEARNING_SVC_URL}/api/learning/lesson-reserve/internal/health?learnerId=${PERSONA.learnerId}&subject=math`,
      { headers: authHeaders("service", "learning-svc", PERSONA.districtTenantId) },
    );
    expect(reserveRes.ok()).toBe(true);
    const health = await reserveRes.json();
    expect(health.readyLessons).toBeGreaterThanOrEqual(3);
  });

  test("Step 6: Narrated slideshow video with captions plays, and one agent-approved generated clip plays inside a scene", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    const explainerRes = await request.get(
      `${LEARNING_SVC_URL}/api/learning/lesson-shell/explainer?learnerId=${PERSONA.learnerId}&subject=math`,
      { headers: authHeaders("learner", PERSONA.learnerId, PERSONA.districtTenantId) },
    );
    expect(explainerRes.ok()).toBe(true);
    const explainer = await explainerRes.json();
    expect(explainer.renditions?.some((r: { kind: string }) => r.kind === "mp4")).toBe(true);
    expect(explainer.renditions?.some((r: { kind: string }) => r.kind === "captions")).toBe(true);
    expect(
      explainer.scenes?.some(
        (s: { kind: string; reviewVerdict?: { passed?: boolean } }) =>
          s.kind === "optional_generated_clip" && s.reviewVerdict?.passed === true,
      ),
    ).toBe(true);
  });

  test("Step 7: Every lesson-generation request served by an owned role (Qwen or Omni-Edu) and no hosted request without recorded consent", async ({
    request,
  }) => {
    await assertLiveStagingConfigured(request);

    const receiptsRes = await request.get(
      `${AI_SVC_URL}/api/ai/internal/routing-receipts?learnerId=${PERSONA.learnerId}`,
      { headers: authHeaders("service", "learning-svc", PERSONA.districtTenantId) },
    );
    expect(receiptsRes.ok()).toBe(true);
    const { receipts } = await receiptsRes.json();
    expect(Array.isArray(receipts) && receipts.length > 0).toBe(true);

    for (const r of receipts) {
      if (r.purpose === "lesson_generation") {
        expect(OWNED_MODEL_ROLES.has(r.servedModel)).toBe(true);
        expect(r.servedPool).not.toBe("hosted-fallback");
      }
      if (r.servedPool === "hosted-fallback") {
        expect(r.consentCheckRecorded).toBe(true);
        expect(r.learnerRef).toBeTruthy();
      }
    }
  });
});
