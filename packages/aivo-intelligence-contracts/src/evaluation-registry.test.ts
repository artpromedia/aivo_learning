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
      "ngram_corpus",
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

  it("names its evaluator digest method and supersedes only another version of its own suite", () => {
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, evaluatorDigestMethod: "raw bytes" })
        .success,
    ).toBe(false);
    expect(
      evaluationSuiteRefSchema.safeParse({
        ...evaluationSuiteRefFixture,
        version: "edu-eval/1.0.1",
        supersedes: "edu-eval/1.0.0",
      }).success,
    ).toBe(true);
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, supersedes: "edu-eval/1.0.0" })
        .success,
    ).toBe(false);
    expect(
      evaluationSuiteRefSchema.safeParse({ ...evaluationSuiteRefFixture, supersedes: "aivo-ali-eval/1.0.0" })
        .success,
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
        fingerprintKeyId: "AIVO_EVALUATION_FINGERPRINT_KEY_V1",
      }).success,
    ).toBe(true);
    expect(
      privateHoldoutRefSchema.safeParse({ ...privateHoldoutRefFixture, answers: ["x"] }).success,
    ).toBe(false);
  });

  it("refuses an index digest without the id of the key it is keyed under", () => {
    // An unkeyed index of holdout answers is brute-forceable: the ref must
    // name the key id (never the secret) whenever it names an index.
    expect(
      privateHoldoutRefSchema.safeParse({
        ...privateHoldoutRefFixture,
        fingerprintIndexDigest: `sha256:${"c".repeat(64)}`,
      }).success,
    ).toBe(false);
    expect(
      privateHoldoutRefSchema.safeParse({
        ...privateHoldoutRefFixture,
        fingerprintIndexDigest: `sha256:${"c".repeat(64)}`,
        fingerprintKeyId: "AIVO_TRAINING_RECEIPT_KEY_V1",
      }).success,
    ).toBe(false);
    expect(
      privateHoldoutRefSchema.safeParse({
        ...privateHoldoutRefFixture,
        fingerprintIndexDigest: `sha256:${"c".repeat(64)}`,
        fingerprintKeyId: "AIVO_EVALUATION_FINGERPRINT_KEY_V2",
      }).success,
    ).toBe(true);
  });
});
