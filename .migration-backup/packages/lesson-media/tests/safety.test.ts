import { describe, expect, it } from "vitest";
import {
  assertLearnerSafeStrings,
  assertNoForbiddenIdentityKeys,
  auditIdentityKeys,
  auditLearnerVisibleStrings,
  ExplainerSafetyError,
} from "../src/safety.js";

describe("learner-safe copy audit", () => {
  it("passes clean learner copy", () => {
    expect(
      auditLearnerVisibleStrings({
        cues: ["You're ready. Let's try it together!", "More pieces means smaller pieces!"],
      }),
    ).toEqual([]);
  });

  it("flags clinical/internal vocabulary anywhere in a payload", () => {
    for (const bad of [
      "Because your IEP says so",
      "Your ADHD makes this hard",
      "You are below grade level",
      "This accommodation helps your deficit",
      "diagnosed with dyslexia",
      "Your 504 plan",
      "functioning level: moderate",
    ]) {
      const findings = auditLearnerVisibleStrings({ deep: { nested: [bad] } });
      expect(findings.length, bad).toBeGreaterThan(0);
    }
  });

  it("assertLearnerSafeStrings throws a typed error", () => {
    expect(() => assertLearnerSafeStrings({ a: "your diagnosis" })).toThrowError(ExplainerSafetyError);
  });
});

describe("identity-key audit", () => {
  it("passes safe cache/queue payloads", () => {
    expect(
      auditIdentityKeys({
        cacheKey: "abc",
        profileFingerprint: "fp",
        tutorSlug: "nova",
        locale: "en",
        pacing: "slow",
      }),
    ).toEqual([]);
  });

  it("flags learner identity keys at any depth", () => {
    for (const key of ["learnerId", "learner_name", "email", "diagnosisCode", "iepId", "assessmentId", "schoolId", "tenantName", "brainStateSnapshot"]) {
      const findings = auditIdentityKeys({ outer: { [key]: "x" } });
      expect(findings.length, key).toBeGreaterThan(0);
    }
  });

  it("assertNoForbiddenIdentityKeys throws a typed error", () => {
    expect(() => assertNoForbiddenIdentityKeys({ learnerId: "l1" })).toThrowError(ExplainerSafetyError);
  });
});
