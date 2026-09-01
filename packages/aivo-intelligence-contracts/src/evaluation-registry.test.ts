import { describe, expect, it } from "vitest";
import {
  BENCHMARK_ADMISSION_STATES,
  CONTAMINATION_HIT_KINDS,
  EVALUATION_ITEM_KINDS,
  EVALUATION_STORE_KINDS,
  HOLDOUT_APPROVER_ROLES,
  HOLDOUT_AUTHOR_ROLES,
  HOLDOUT_REVIEWER_ROLES,
} from "./model-program.js";
import { evaluationSuiteRefSchema, privateHoldoutRefSchema } from "./schema.js";
import { evaluationSuiteRefFixture, privateHoldoutRefFixture } from "./fixtures.js";

describe("evaluation registry vocabularies (CC-22)", () => {
  it("names four distinct stores and keeps canaries a distinct item kind", () => {
    expect([...EVALUATION_STORE_KINDS]).toEqual(["training", "generation", "retrieval", "evaluation"]);
    expect(EVALUATION_ITEM_KINDS).toContain("canary");
    expect(new Set(EVALUATION_ITEM_KINDS).size).toBe(EVALUATION_ITEM_KINDS.length);
  });

  it("never lets a benchmark be recommended for training", () => {
    expect(BENCHMARK_ADMISSION_STATES).not.toContain("training_candidate");
    expect([...BENCHMARK_ADMISSION_STATES]).toEqual([
      "candidate",
      "awaiting_rights_decision",
      "admitted",
      "rejected",
    ]);
  });

  it("separates author, reviewer and approver roles", () => {
    expect([...HOLDOUT_AUTHOR_ROLES]).toEqual(["educator", "special-education-reviewer"]);
    expect(HOLDOUT_REVIEWER_ROLES).toContain("curriculum-lead");
    expect([...HOLDOUT_APPROVER_ROLES]).toEqual(["evaluation-release-approver"]);
    for (const role of HOLDOUT_APPROVER_ROLES) {
      expect(HOLDOUT_AUTHOR_ROLES as readonly string[]).not.toContain(role);
    }
  });

  it("lists every firewall signal", () => {
    expect([...CONTAMINATION_HIT_KINDS]).toEqual([
      "exact",
      "normalized",
      "ngram",
      "paraphrase",
      "minhash",
      "embedding",
      "template",
      "template_family",
      "skeleton",
      "answer_only",
      "canary",
    ]);
  });
});

describe("EvaluationSuiteRef", () => {
  it("accepts the fixture and requires <suiteId>/<semver> versions and exact digests", () => {
    expect(evaluationSuiteRefSchema.safeParse(evaluationSuiteRefFixture).success).toBe(true);
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, version: "1.0.0" }).success,
    ).toBe(false);
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, rubricDigest: "abc" }).success,
    ).toBe(false);
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, itemBankKind: "live-bank" })
        .success,
    ).toBe(false);
    // Strict: an item, answer or rubric field can never ride on a suite ref.
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, items: [] }).success,
    ).toBe(false);
  });
});

describe("PrivateHoldoutRef", () => {
  it("accepts the HOLD fixture and refuses PASS without released, indexed items", () => {
    expect(privateHoldoutRefSchema.safeParse(privateHoldoutRefFixture).success).toBe(true);
    expect(
      privateHoldoutRefSchema.safeParse({ ...privateHoldoutRefFixture, coverageStatus: "PASS" })
        .success,
    ).toBe(false);
    expect(
      privateHoldoutRefSchema.safeParse({
        ...privateHoldoutRefFixture,
        coverageStatus: "PASS",
        releasedItems: 3040,
        fingerprintIndexDigest: `sha256:${"c".repeat(64)}`,
      }).success,
    ).toBe(true);
    expect(
      privateHoldoutRefSchema.safeParse({ ...privateHoldoutRefFixture, answers: ["x"] }).success,
    ).toBe(false);
  });
});
