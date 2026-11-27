import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LESSON_STUDIO_SYSTEM_PROMPT_SHA256,
  lessonStudioCertification,
  studioServingRefusal,
  type StudioCertificationRecord,
} from "../src/services/lesson-studio-generation.js";
import { LESSON_STUDIO_REVIEW_POLICY_VERSION } from "../src/services/lesson-studio-review.js";
import { ensureStudioAssignmentForOccurrence } from "../src/services/lesson-studio-plan.js";

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const next = (value as Record<string, unknown>)[key];
      if (next !== undefined) out[key] = sortKeys(next);
    }
    return out;
  }
  return value;
}

function signCert(unsigned: Omit<StudioCertificationRecord, "signature">, secret: string): StudioCertificationRecord {
  const digest = createHmac("sha256", secret).update(JSON.stringify(sortKeys(unsigned))).digest("hex");
  return { ...unsigned, signature: `hmac-sha256:${digest}` };
}

function makeUnsignedCert(overrides: Partial<Omit<StudioCertificationRecord, "signature">> = {}) {
  return {
    schemaVersion: "aivo.studio-certification.v1",
    status: "certified",
    promptVersion: LESSON_STUDIO_SYSTEM_PROMPT_SHA256,
    reviewPolicyVersion: LESSON_STUDIO_REVIEW_POLICY_VERSION,
    modelRoles: {
      generator: { modelId: "qwen-2.5-32b-edu", family: "qwen" },
      reviewer: { modelId: "claude-sonnet-4-5", family: "anthropic" },
    },
    ws9Calibration: { passed: true, precision: 0.94, recall: 0.92 },
    ls5Gate: { passed: true, matrixVersion: "ls5-v1" },
    sealedAt: "2026-11-20T00:00:00.000Z",
    expiresAt: "2027-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("LS1.4 — Signed studio certification verification", () => {
  const SECRET = "test-studio-certification-secret-32b";
  const PROD_ENV = {
    NODE_ENV: "production",
    AIVO_STUDIO_CERTIFICATION_SECRET: SECRET,
    AIVO_LESSON_SCRIPT_MODE: "llm_required",
  };
  const NOW = new Date("2026-11-27T12:00:00.000Z");

  it("permits fresh studio generation in production when certification record is validly signed and non-stale", () => {
    const cert = signCert(makeUnsignedCert(), SECRET);
    const res = lessonStudioCertification(PROD_ENV, { certificationRecord: cert, now: NOW });
    assert.deepEqual(res, { generate: true, servedBy: "certified" });

    const refusal = studioServingRefusal(
      { state: "llm_required", reason: "flag" } as never,
      PROD_ENV,
      { certificationRecord: cert, now: NOW },
    );
    assert.equal(refusal, null);
  });

  it("refuses fail-closed on missing, tampered, expired, mismatched prompt SHA, same-family reviewer, or failed calibration/LS5", () => {
    const missing = lessonStudioCertification(PROD_ENV, { now: NOW });
    assert.equal(missing.generate, false);
    if (!missing.generate) assert.equal(missing.detail, "certification_missing");

    const valid = signCert(makeUnsignedCert(), SECRET);
    const tampered = lessonStudioCertification(PROD_ENV, {
      certificationRecord: { ...valid, ls5Gate: { passed: true, matrixVersion: "tampered" } },
      now: NOW,
    });
    assert.equal(tampered.generate, false);
    if (!tampered.generate) assert.equal(tampered.detail, "signature_invalid");

    const expired = signCert(makeUnsignedCert({ expiresAt: "2026-11-26T00:00:00.000Z" }), SECRET);
    const expiredRes = lessonStudioCertification(PROD_ENV, { certificationRecord: expired, now: NOW });
    assert.equal(expiredRes.generate, false);
    if (!expiredRes.generate) assert.equal(expiredRes.detail, "certification_expired");

    const badPrompt = signCert(makeUnsignedCert({ promptVersion: "0".repeat(64) }), SECRET);
    const badPromptRes = lessonStudioCertification(PROD_ENV, { certificationRecord: badPrompt, now: NOW });
    assert.equal(badPromptRes.generate, false);
    if (!badPromptRes.generate) assert.equal(badPromptRes.detail, "prompt_sha_mismatch");

    const sameFamily = signCert(
      makeUnsignedCert({
        modelRoles: {
          generator: { modelId: "qwen-a", family: "qwen" },
          reviewer: { modelId: "qwen-b", family: "qwen" },
        },
      }),
      SECRET,
    );
    const sameFamilyRes = lessonStudioCertification(PROD_ENV, { certificationRecord: sameFamily, now: NOW });
    assert.equal(sameFamilyRes.generate, false);
    if (!sameFamilyRes.generate) assert.equal(sameFamilyRes.detail, "reviewer_not_independent");

    const failedWs9 = signCert(makeUnsignedCert({ ws9Calibration: { passed: false } }), SECRET);
    const failedWs9Res = lessonStudioCertification(PROD_ENV, { certificationRecord: failedWs9, now: NOW });
    assert.equal(failedWs9Res.generate, false);
    if (!failedWs9Res.generate) assert.equal(failedWs9Res.detail, "ws9_calibration_failed");

    const failedLs5 = signCert(makeUnsignedCert({ ls5Gate: { passed: false } }), SECRET);
    const failedLs5Res = lessonStudioCertification(PROD_ENV, { certificationRecord: failedLs5, now: NOW });
    assert.equal(failedLs5Res.generate, false);
    if (!failedLs5Res.generate) assert.equal(failedLs5Res.detail, "ls5_gate_failed");
  });

  it("keeps the AIVO_LESSON_SCRIPT_MODE kill switch authoritative even with a valid certification", () => {
    const cert = signCert(makeUnsignedCert(), SECRET);
    const refusal = studioServingRefusal(
      { state: "paused", reason: "kill_switch" } as never,
      PROD_ENV,
      { certificationRecord: cert, now: NOW },
    );
    assert.deepEqual(refusal, { code: "lesson_generation_paused", reason: "generation_paused" });
  });
});

describe("LS1.5 — Planner & reserve studio assignment materialization", () => {
  it("materializes an idempotent studio assignment reading subject and grade from structured curriculum records", async () => {
    const tenantId = "11111111-1111-4111-8111-111111111111";
    const learnerId = "22222222-2222-4222-8222-222222222222";
    const occurrenceId = "33333333-3333-4333-8333-333333333333";
    const objectiveId = "44444444-4444-4444-8444-444444444444";

    const storedAssignments: Record<string, unknown>[] = [];
    let selectCall = 0;

    const mockDb = {
      select: () => ({
        from: () => {
          const chain: Record<string, unknown> = {
            innerJoin: () => chain,
            where: () => ({
              limit: async () => {
                selectCall += 1;
                if (selectCall === 1) return storedAssignments.slice(0, 1);
                if (selectCall === 2) {
                  return [
                    {
                      id: occurrenceId,
                      tenantId,
                      learnerId,
                      planId: "plan-1",
                      slotKey: "math-1",
                      tutorSlug: "nova",
                      objectiveId,
                      graphSkillId: "ccss-math.7.RP.A.1",
                      contentVersion: "2",
                      assignmentId: null,
                    },
                  ];
                }
                if (selectCall === 3) {
                  return [
                    {
                      objectiveText: "Compute unit rates associated with ratios of fractions.",
                      subject: "math",
                      gradeLevel: "7",
                    },
                  ];
                }
                return storedAssignments.slice(0, 1);
              },
            }),
          };
          return chain;
        },
      }),
      insert: () => ({
        values: (vals: Record<string, unknown>) => ({
          returning: async () => {
            const row = { id: "55555555-5555-4555-8555-555555555555", ...vals };
            storedAssignments.push(row);
            return [row];
          },
        }),
      }),
      update: () => ({
        set: (vals: Record<string, unknown>) => ({
          where: () => ({
            returning: async () => {
              Object.assign(storedAssignments[0]!, vals);
              return [storedAssignments[0]];
            },
          }),
        }),
      }),
    };

    const first = await ensureStudioAssignmentForOccurrence(mockDb, {
      tenantId,
      learnerId,
      taskOccurrenceId: occurrenceId,
      createdBy: "reserve_planner",
    });

    assert.equal(first?.outcome, "created");
    assert.equal((first?.assignment.plan as { subject: string }).subject, "Mathematics");
    assert.equal((first?.assignment.plan as { targetGrade: string }).targetGrade, "7");
    assert.match((first?.assignment.objective as { text: string }).text, /unit rates/);
    assert.equal((first?.assignment.stepOccurrences as string[]).length, 4);

    // Second call returns existing row idempotently without inserting a duplicate.
    selectCall = 0;
    const second = await ensureStudioAssignmentForOccurrence(mockDb, {
      tenantId,
      learnerId,
      taskOccurrenceId: occurrenceId,
    });
    assert.equal(second?.outcome, "existing");
    assert.equal(storedAssignments.length, 1);
  });
});
