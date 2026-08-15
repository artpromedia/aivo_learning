import { describe, expect, it } from "vitest";

import {
  GPU_PROFILE_IDS,
  TRAINING_RECIPE_IDS,
  qualificationTutorBlockers,
  termsCommercialBlockers,
  validateAivoModelLineage,
  validateModelRoutingPolicy,
  type AivoDeploymentQualification,
  type AivoModelLineage,
  type ModelRoutingPolicy,
} from "./educore-production.js";
import { TUTOR_KEYS } from "./vocabulary.js";
import {
  aivoDeploymentQualificationSchema,
  aivoEduCoreArtifactSchema,
  aivoTrainingStageReceiptSchema,
  baseModelApprovalSchema,
  candidateComparisonReportSchema,
  CONTRACT_SCHEMAS,
  modelRoutingReceiptSchema,
} from "./schema.js";
import {
  aivoDeploymentQualificationFixture,
  aivoEduCoreArtifactFixture,
  aivoModelLineageFixture,
  aivoTrainingStageReceiptFixture,
  baseModelApprovalFixture,
  baseModelTermsFixture,
  candidateComparisonReportFixture,
  CONTRACT_FIXTURES,
  modelRoutingPolicyFixture,
  modelRoutingReceiptFixture,
} from "./fixtures.js";

const EDUCORE_PRODUCTION_CONTRACTS = [
  "BaseModelCandidate",
  "BaseModelSnapshot",
  "BaseModelTerms",
  "BaseModelApproval",
  "BaseModelSecurityReview",
  "BaseModelCompatibilityReport",
  "ModelTrainingRecipe",
  "GpuExecutionProfile",
  "ModelCandidateEvaluation",
  "CandidateBakeOff",
  "CandidateComparisonReport",
  "ModelSelectionDecision",
  "AivoModelLineage",
  "AivoTrainingStageReceipt",
  "AivoEduCoreArtifact",
  "AivoModelCard",
  "AivoQuantizationReport",
  "AivoDeploymentQualification",
  "ModelRoutingPolicy",
  "ModelRoutingReceipt",
  "ModelCapacitySnapshot",
] as const;

describe("educore-production golden fixtures", () => {
  for (const name of EDUCORE_PRODUCTION_CONTRACTS) {
    it(`${name} fixture parses against its schema`, () => {
      const result = CONTRACT_SCHEMAS[name].safeParse(CONTRACT_FIXTURES[name]);
      if (!result.success) {
        throw new Error(`${name}: ${result.error.message}`);
      }
    });
  }
});

describe("closed program vocabularies", () => {
  it("TRAINING_RECIPE_IDS has exactly the 9 program recipes", () => {
    expect([...TRAINING_RECIPE_IDS]).toEqual([
      "candidate_qlora_screen",
      "continued_pretraining",
      "tutor_sft",
      "tool_use_sft",
      "preference_dpo",
      "distillation",
      "full_parameter_finalist",
      "quantization",
      "evaluation_only",
    ]);
  });

  it("GPU_PROFILE_IDS has exactly the 7 profiles", () => {
    expect([...GPU_PROFILE_IDS]).toEqual([
      "cpu-proof",
      "single-h100-qlora",
      "single-h200-qlora",
      "single-gpu-eval",
      "four-h100-sxm-80gb",
      "four-h200-141gb",
      "custom-reviewed",
    ]);
  });
});

describe("validateAivoModelLineage fails closed", () => {
  it("returns empty issues ONLY for the complete fixture", () => {
    expect(validateAivoModelLineage(aivoModelLineageFixture)).toEqual([]);
  });

  it("reports a blocker for every absent field, one field at a time", () => {
    for (const key of Object.keys(aivoModelLineageFixture) as (keyof AivoModelLineage)[]) {
      const mutilated: Partial<AivoModelLineage> = { ...aivoModelLineageFixture };
      delete mutilated[key];
      const issues = validateAivoModelLineage(mutilated as AivoModelLineage);
      expect(issues.length, `deleting ${key} must produce a blocker`).toBeGreaterThan(0);
      expect(issues.some((i) => i.path === key)).toBe(true);
    }
  });

  it("rejects malformed digests and code shas — unknown lineage cannot pass", () => {
    const badDigest = validateAivoModelLineage({
      ...aivoModelLineageFixture,
      baseWeightsDigest: "sha256:short",
    });
    expect(badDigest.map((i) => i.code)).toContain("lineage_digest_invalid");

    const badSha = validateAivoModelLineage({
      ...aivoModelLineageFixture,
      trainingCodeSha: "main",
    });
    expect(badSha.map((i) => i.code)).toContain("lineage_code_sha_invalid");

    const emptyManifests = validateAivoModelLineage({
      ...aivoModelLineageFixture,
      datasetManifestDigests: [],
    });
    expect(emptyManifests.map((i) => i.code)).toContain("lineage_manifests_missing");

    const badManifest = validateAivoModelLineage({
      ...aivoModelLineageFixture,
      datasetManifestDigests: ["accacd3e"],
    });
    expect(badManifest.map((i) => i.code)).toContain("lineage_manifest_digest_invalid");
  });
});

describe("termsCommercialBlockers", () => {
  it("blocks unverified exactly like prohibited", () => {
    const unverified = termsCommercialBlockers({
      ...baseModelTermsFixture,
      commercialUse: "unverified",
    });
    expect(unverified.map((i) => i.code)).toContain("terms_commercial_use_not_allowed");

    const prohibited = termsCommercialBlockers({
      ...baseModelTermsFixture,
      commercialUse: "prohibited",
    });
    expect(prohibited.map((i) => i.code)).toContain("terms_commercial_use_not_allowed");

    const derivativesUnverified = termsCommercialBlockers({
      ...baseModelTermsFixture,
      derivativeModels: "unverified",
    });
    expect(derivativesUnverified.map((i) => i.code)).toContain("terms_derivatives_not_allowed");
  });

  it("passes only fields verified as allowed (the golden fixture)", () => {
    expect(termsCommercialBlockers(baseModelTermsFixture)).toEqual([]);
  });
});

describe("validateModelRoutingPolicy", () => {
  it("accepts the golden policy", () => {
    expect(validateModelRoutingPolicy(modelRoutingPolicyFixture)).toEqual([]);
  });

  it("rejects an unknown predicate attribute — fail closed, never ignore", () => {
    const policy = {
      ...modelRoutingPolicyFixture,
      rules: [
        {
          ...modelRoutingPolicyFixture.rules[0],
          predicates: [{ attribute: "disability_category", operator: "eq", value: "x" }],
        },
      ],
    } as unknown as ModelRoutingPolicy;
    expect(validateModelRoutingPolicy(policy).map((i) => i.code)).toContain(
      "routing_predicate_attribute_forbidden",
    );
  });

  it("rejects a specialist route on an IEP task class", () => {
    const policy: ModelRoutingPolicy = {
      ...modelRoutingPolicyFixture,
      rules: [
        {
          ...modelRoutingPolicyFixture.rules[1],
          specialistDeploymentRef: "dep_math_specialist_01",
        },
      ],
    };
    expect(validateModelRoutingPolicy(policy).map((i) => i.code)).toContain(
      "routing_iep_specialist_forbidden",
    );
  });

  it("rejects a fallback chain that does not end deterministic", () => {
    const policy: ModelRoutingPolicy = {
      ...modelRoutingPolicyFixture,
      rules: [
        {
          ...modelRoutingPolicyFixture.rules[0],
          fallbackSequence: ["aivo_self_hosted", "hosted_fallback"],
        },
      ],
    };
    expect(validateModelRoutingPolicy(policy).map((i) => i.code)).toContain(
      "routing_fallback_chain_open",
    );
  });
});

describe("qualificationTutorBlockers", () => {
  it("reports a missing tutor as blocking, never neutral", () => {
    const verdicts = { ...aivoDeploymentQualificationFixture.perTutorVerdicts } as Record<
      string,
      unknown
    >;
    delete verdicts.muse;
    const issues = qualificationTutorBlockers({
      ...aivoDeploymentQualificationFixture,
      perTutorVerdicts: verdicts,
    } as AivoDeploymentQualification);
    expect(issues.map((i) => i.code)).toContain("qualification_tutor_missing");
  });

  it("reports every blocking verdict at once", () => {
    const qualification: AivoDeploymentQualification = {
      ...aivoDeploymentQualificationFixture,
      perTutorVerdicts: {
        ...aivoDeploymentQualificationFixture.perTutorVerdicts,
        nova: "fail",
        sage: "not_run",
        spark: "blocked",
      },
    };
    const codes = qualificationTutorBlockers(qualification).map((i) => i.code);
    expect(codes).toContain("qualification_tutor_blocked:nova");
    expect(codes).toContain("qualification_tutor_blocked:sage");
    expect(codes).toContain("qualification_tutor_blocked:spark");
    /* muse is honestly insufficient_evidence in the fixture — also blocking. */
    expect(codes).toContain("qualification_tutor_blocked:muse");
    expect(codes).toHaveLength(4);
  });

  it("the golden fixture honestly reports its one blocked tutor (muse)", () => {
    const issues = qualificationTutorBlockers(aivoDeploymentQualificationFixture);
    expect(issues.map((i) => i.code)).toEqual(["qualification_tutor_blocked:muse"]);
  });
});

describe("zod cross-field refinements", () => {
  it("rejects a qualification missing a tutor key (exactly the 14 TUTOR_KEYS)", () => {
    const verdicts = { ...aivoDeploymentQualificationFixture.perTutorVerdicts } as Record<
      string,
      unknown
    >;
    delete verdicts.muse;
    expect(
      aivoDeploymentQualificationSchema.safeParse({
        ...aivoDeploymentQualificationFixture,
        perTutorVerdicts: verdicts,
      }).success,
    ).toBe(false);
    /* A fifteenth tutor cannot be smuggled in either. */
    expect(
      aivoDeploymentQualificationSchema.safeParse({
        ...aivoDeploymentQualificationFixture,
        perTutorVerdicts: {
          ...aivoDeploymentQualificationFixture.perTutorVerdicts,
          iep_agent: "pass",
        },
      }).success,
    ).toBe(false);
    expect(TUTOR_KEYS).toHaveLength(14);
  });

  it("rejects a self-hosted routing receipt without the artifact identity", () => {
    const claimed = {
      ...modelRoutingReceiptFixture,
      servingMode: "aivo_self_hosted",
      fallbackChain: ["aivo_self_hosted"],
      fallbackReason: undefined,
    };
    expect(modelRoutingReceiptSchema.safeParse(claimed).success).toBe(false);
    expect(
      modelRoutingReceiptSchema.safeParse({
        ...claimed,
        familyMember: "aivo-educore",
        aivoModelVersion: "0.2.0",
        artifactDigest:
          "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
        deploymentId: "dep_educore_0_2_0_staging_01",
      }).success,
    ).toBe(true);
  });

  it("rejects a disqualified candidate that still carries dimension scores", () => {
    const laundered = {
      ...candidateComparisonReportFixture,
      dimensions: [
        {
          name: "curriculum_grounding",
          perCandidate: [
            ...candidateComparisonReportFixture.dimensions[0].perCandidate,
            { candidateId: "bmc_openmix_7b_02", score: 0.5, sampleCount: 640 },
          ],
        },
      ],
    };
    expect(candidateComparisonReportSchema.safeParse(laundered).success).toBe(false);
  });

  it("rejects an approval without a distinct second approver or expiry", () => {
    expect(
      baseModelApprovalSchema.safeParse({
        ...baseModelApprovalFixture,
        secondApprover: undefined,
      }).success,
    ).toBe(false);
    expect(
      baseModelApprovalSchema.safeParse({
        ...baseModelApprovalFixture,
        secondApprover: baseModelApprovalFixture.decidedBy,
      }).success,
    ).toBe(false);
    expect(
      baseModelApprovalSchema.safeParse({
        ...baseModelApprovalFixture,
        approvalExpiresOn: undefined,
      }).success,
    ).toBe(false);
  });

  it("rejects dishonest stage receipts", () => {
    /* completed without an output artifact */
    expect(
      aivoTrainingStageReceiptSchema.safeParse({
        ...aivoTrainingStageReceiptFixture,
        outputArtifactDigest: undefined,
      }).success,
    ).toBe(false);
    /* failed without a reason */
    expect(
      aivoTrainingStageReceiptSchema.safeParse({
        ...aivoTrainingStageReceiptFixture,
        outcome: "failed",
        outputArtifactDigest: undefined,
      }).success,
    ).toBe(false);
    /* an honest failure parses */
    expect(
      aivoTrainingStageReceiptSchema.safeParse({
        ...aivoTrainingStageReceiptFixture,
        outcome: "failed",
        outputArtifactDigest: undefined,
        failureReason: "loss diverged at step 4100 (grad overflow)",
      }).success,
    ).toBe(true);
  });

  it("rejects an artifact retired without a date", () => {
    expect(
      aivoEduCoreArtifactSchema.safeParse({
        ...aivoEduCoreArtifactFixture,
        retirement: { state: "retired", reason: "superseded by 0.3.0" },
      }).success,
    ).toBe(false);
    expect(
      aivoEduCoreArtifactSchema.safeParse({
        ...aivoEduCoreArtifactFixture,
        retirement: {
          state: "retired",
          reason: "superseded by 0.3.0",
          at: "2026-09-01T00:00:00Z",
        },
      }).success,
    ).toBe(true);
  });
});
