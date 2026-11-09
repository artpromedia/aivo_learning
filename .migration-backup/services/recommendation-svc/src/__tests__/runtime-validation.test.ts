/**
 * GL-A7-6 — runtime request validation + shared-contract consumption.
 *
 * The write bodies are checked field by field at runtime (TypeScript types
 * stopped at compile time); failures leave as the contracts ApiErrorEnvelope
 * shape; and the policy ids this service stamps on rows are asserted against
 * the frozen POLICY_VERSION_REGISTRY at boot.
 */
import { describe, expect, it } from "vitest";
import { CANDIDATE_POLICY_VERSION } from "../services/progression-candidates.js";
import {
  PROFILE_RECOMMENDATION_TYPES,
  assertRegisteredPolicyVersion,
  validateCandidatesBody,
  validateProposeBody,
  validationFailedEnvelope,
} from "../services/runtime-validation.js";

const goodSignal = {
  source: "teacher_observation",
  metric: "teacher_reports_engagement_drop",
  summary: "engagement dropped in class",
  value: true,
  weight: 0.8,
};

describe("validateCandidatesBody", () => {
  it("accepts a well-formed batch", () => {
    expect(
      validateCandidatesBody({ learnerId: "l-1", signals: [goodSignal] }),
    ).toEqual([]);
  });

  it("reports every field issue, not just the first", () => {
    const issues = validateCandidatesBody({
      signals: [{ metric: 42, weight: 3 }],
    });
    expect(issues).toContain("learnerId: required string");
    expect(issues.some((i) => i.includes("signals[0].source"))).toBe(true);
    expect(issues.some((i) => i.includes("signals[0].metric"))).toBe(true);
    expect(issues.some((i) => i.includes("signals[0].weight"))).toBe(true);
  });

  it("rejects empty and oversized batches", () => {
    expect(validateCandidatesBody({ learnerId: "l", signals: [] })).toContain(
      "signals: must not be empty",
    );
    const big = Array.from({ length: 501 }, () => goodSignal);
    expect(validateCandidatesBody({ learnerId: "l", signals: big })).toContain(
      "signals: batch too large (max 500)",
    );
  });

  it("rejects non-object bodies", () => {
    expect(validateCandidatesBody(null)).toEqual(["body: not an object"]);
    expect(validateCandidatesBody("x")).toEqual(["body: not an object"]);
  });
});

describe("validateProposeBody", () => {
  it("accepts a well-formed proposal", () => {
    expect(
      validateProposeBody({
        learnerId: "l-1",
        tutorKey: "math-tutor",
        type: "tutor_strategy_change",
        confidence: 0.7,
      }),
    ).toEqual([]);
  });

  it("rejects unknown recommendation types by the twin vocabulary", () => {
    const issues = validateProposeBody({
      learnerId: "l-1",
      tutorKey: "t",
      type: "become_admin",
    });
    expect(issues.some((i) => i.includes('unknown recommendation type "become_admin"'))).toBe(
      true,
    );
    expect(PROFILE_RECOMMENDATION_TYPES).toContain("tutor_strategy_change");
  });

  it("bounds confidence to [0,1]", () => {
    const issues = validateProposeBody({
      learnerId: "l",
      tutorKey: "t",
      type: "tutor_strategy_change",
      confidence: 1.5,
    });
    expect(issues).toContain("confidence: must be a number in [0,1]");
  });
});

describe("contract consumption at runtime", () => {
  it("the stamped candidate policy id is registered in the frozen contract", () => {
    expect(() => assertRegisteredPolicyVersion(CANDIDATE_POLICY_VERSION)).not.toThrow();
  });

  it("an unregistered policy id fails loudly at boot", () => {
    expect(() => assertRegisteredPolicyVersion("rogue-policy-v9")).toThrow(
      /not in POLICY_VERSION_REGISTRY/,
    );
  });

  it("failures leave as the ApiErrorEnvelope shape", () => {
    const envelope = validationFailedEnvelope(["learnerId: required string"]);
    expect(envelope.error.code).toBe("validation-failed");
    expect(envelope.error.retryable).toBe(false);
    expect(envelope.error.details.issues).toEqual(["learnerId: required string"]);
  });
});
