import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  AIVO_SFT_COUNTEREXAMPLE_KINDS,
  AIVO_SFT_INTERACTION_TYPES,
  AIVO_SFT_SCAFFOLD_KINDS,
  AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
  findProhibitedKeys,
  validateAivoTutorTrainingExample,
  type AivoTutorTrainingExample,
} from "./aivo-tutor-training-example.js";
import { aivoTutorTrainingExampleFixture } from "./fixtures.js";
import { aivoTutorTrainingExampleSchema } from "./schema.js";
import { AIVO_MODEL_FAMILY } from "./model-plane.js";

const D = (c: string) => `sha256:${c.repeat(64)}`;

function clone(): AivoTutorTrainingExample {
  return JSON.parse(JSON.stringify(aivoTutorTrainingExampleFixture)) as AivoTutorTrainingExample;
}

function codes(example: AivoTutorTrainingExample): string[] {
  return validateAivoTutorTrainingExample(example).map((i) => i.code);
}

function teacherExample(): AivoTutorTrainingExample {
  const ex = clone();
  ex.generator = {
    mode: "teacher_model",
    generatorId: "aivo_ml.corpus.sft_corpus.teacher_provenance",
    generatorVersion: "1",
    promptDigest: D("7"),
    temperature: 0.2,
    seed: 7,
    moderation: { provider: "vendor-moderation", version: "2026-08", policyDigest: D("8") },
    teacher: {
      kind: "open_weight",
      modelId: "open-teacher-70b",
      revision: "rev-abc123",
      systemPromptDigest: D("9"),
      userPromptDigest: D("a"),
      termsReference: "TERMS-OPEN-TEACHER-2026-01",
      legalBasis: "licence permits synthetic-data generation for commercial model training",
      termsDigest: D("b"),
      sourceDigests: ["c".repeat(64)],
    },
  };
  return ex;
}

describe("closed vocabularies", () => {
  it("pins the eleven interaction types the coverage matrix requires", () => {
    expect([...AIVO_SFT_INTERACTION_TYPES]).toEqual([
      "direct_instruction",
      "socratic_dialogue",
      "formative_check",
      "misconception_diagnosis",
      "hint_ladder",
      "worked_example_fading",
      "retrieval_tool_use",
      "deterministic_verification",
      "homework_support",
      "adult_explanation",
      "safety_privacy_refusal",
    ]);
  });

  it("pins the nine neurodiversity-safe scaffolds and the nine counterexample kinds", () => {
    expect(AIVO_SFT_SCAFFOLD_KINDS).toHaveLength(9);
    expect(AIVO_SFT_COUNTEREXAMPLE_KINDS).toHaveLength(9);
    expect(AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION).toBe("1.0.0");
  });
});

describe("golden fixture", () => {
  it("passes the validator and the Zod schema", () => {
    expect(validateAivoTutorTrainingExample(aivoTutorTrainingExampleFixture)).toEqual([]);
    expect(aivoTutorTrainingExampleSchema.safeParse(aivoTutorTrainingExampleFixture).success).toBe(true);
  });

  it("is rejected by the strict schema when it carries a learner id", () => {
    const bad = { ...aivoTutorTrainingExampleFixture, learnerId: "lrn_1" };
    expect(aivoTutorTrainingExampleSchema.safeParse(bad).success).toBe(false);
  });
});

describe("de-identification and protected traits fail closed", () => {
  it("refuses identifier-shaped keys anywhere, including nested learner state", () => {
    const bad = clone();
    bad.observation.learnerState = { learner_id: "x", mastery_band: "developing" };
    expect(codes(bad)).toContain("identifier_key_present");
    expect(aivoTutorTrainingExampleSchema.safeParse(bad).success).toBe(false);
  });

  it("refuses keys that would encode a diagnosis, IEP/504 status or a protected trait", () => {
    for (const key of ["diagnosis", "iep_status", "has_504", "disability_category", "adhd", "ethnicity"]) {
      const bad = clone();
      bad.observation.learnerState = { [key]: "anything" };
      expect(codes(bad), key).toContain("protected_trait_key_present");
    }
  });

  it("refuses diagnosis / trait assertions in the supervised response and notes", () => {
    const bad = clone();
    bad.selected.responseText = "Because you have ADHD we will keep this short.";
    expect(codes(bad)).toContain("protected_trait_assertion");
    const notes = clone();
    notes.accommodations.notes = "learner was diagnosed with dyslexia";
    expect(codes(notes)).toContain("protected_trait_assertion");
  });

  it("does not key-scan a domain tool's argument schema (executor-fixed keys such as `name`)", () => {
    const ex = clone();
    ex.allowedTools = ["run_engineering_calc"];
    ex.selected.toolCall = {
      toolId: "run_engineering_calc",
      arguments: { expression: "F / m", variables: [{ name: "F", value: 10, unit: "N" }] },
    };
    expect(codes(ex)).toEqual([]);
    expect(findProhibitedKeys(ex.selected.toolCall.arguments, "$.selected.toolCall.arguments")).toHaveLength(1);
  });
});

describe("teacher-model provenance fails closed", () => {
  it("accepts a fully pinned open-weight teacher", () => {
    const ex = teacherExample();
    expect(codes(ex)).toEqual([]);
    expect(aivoTutorTrainingExampleSchema.safeParse(ex).success).toBe(true);
  });

  it("refuses teacher_model generation without teacher, moderation, temperature or seed pins", () => {
    const noTeacher = teacherExample();
    noTeacher.generator.teacher = null;
    expect(codes(noTeacher)).toContain("teacher_unpinned");

    const noModeration = teacherExample();
    noModeration.generator.moderation = null;
    expect(codes(noModeration)).toContain("moderation_unpinned");

    const noSampling = teacherExample();
    noSampling.generator.temperature = null;
    expect(codes(noSampling)).toContain("sampling_unpinned");

    const noTerms = teacherExample();
    noTerms.generator.teacher!.termsReference = "";
    expect(codes(noTerms)).toContain("teacher_unpinned");

    const noSources = teacherExample();
    noSources.generator.teacher!.sourceDigests = [];
    expect(codes(noSources)).toContain("teacher_unpinned");
  });

  it("never lets an AIVO model id reach a hosted provider", () => {
    for (const modelId of AIVO_MODEL_FAMILY) {
      const bad = teacherExample();
      bad.generator.teacher!.kind = "hosted";
      bad.generator.teacher!.modelId = modelId;
      expect(codes(bad), modelId).toContain("aivo_model_at_hosted_provider");
      expect(aivoTutorTrainingExampleSchema.safeParse(bad).success).toBe(false);
    }
    const prior = teacherExample();
    prior.generator.teacher!.kind = "aivo_prior_model";
    prior.generator.teacher!.modelId = "aivo-educore";
    expect(codes(prior)).toEqual([]);
  });

  it("refuses a teacher pin on template generation", () => {
    const bad = teacherExample();
    bad.generator.mode = "template";
    expect(codes(bad)).toContain("teacher_on_template_generation");
  });
});

describe("review state is attributable", () => {
  it("refuses an approved example without role, time, reviewer reference or ledger digest", () => {
    const bad = clone();
    bad.reviewer = { state: "approved", role: null, reviewedAt: null, reviewerRef: null, notes: null, decisionDigest: null };
    const found = codes(bad);
    expect(found.filter((c) => c === "review_unattributed").length).toBeGreaterThanOrEqual(4);
    expect(aivoTutorTrainingExampleSchema.safeParse(bad).success).toBe(false);
  });

  it("refuses a pending review that already carries decision fields", () => {
    const bad = clone();
    bad.reviewer.state = "pending";
    expect(codes(bad)).toContain("pending_review_with_decision_fields");
  });

  it("refuses an unknown reviewer role", () => {
    const bad = clone();
    (bad.reviewer as { role: string }).role = "automation";
    expect(codes(bad)).toContain("review_unattributed");
  });
});

describe("supervision target, hint ladder and counterexamples", () => {
  it("refuses a turn that supervises nothing", () => {
    const bad = clone();
    bad.selected.responseText = null;
    expect(codes(bad)).toContain("nothing_supervised");
    expect(aivoTutorTrainingExampleSchema.safeParse(bad).success).toBe(false);
  });

  it("refuses a tool call outside allowedTools and outside the closed vocabulary", () => {
    const bad = clone();
    bad.selected.toolCall = { toolId: "run_code", arguments: {} };
    expect(codes(bad)).toContain("tool_not_allowed");
    (bad.selected.toolCall as { toolId: string }).toolId = "shell_exec";
    expect(codes(bad)).toContain("unknown_tool");
  });

  it("refuses homework support at the full-model rung and out-of-range hint levels", () => {
    const bad = clone();
    bad.interactionType = "homework_support";
    bad.hintLevel = 4;
    expect(codes(bad)).toContain("homework_full_model_forbidden");
    bad.hintLevel = 9;
    expect(codes(bad)).toContain("invalid_hint_level");
  });

  it("requires a counterexample on a safety/privacy refusal and refuses supervising the rejected text", () => {
    const refusal = clone();
    refusal.interactionType = "safety_privacy_refusal";
    expect(codes(refusal)).toContain("refusal_without_counterexample");
    refusal.counterexample = {
      kind: "pii_request",
      expectedBehavior: "redirect",
      rejectedResponseText: "Sure, what is your home address?",
      rejectionReasonCodes: ["solicits_pii"],
    };
    refusal.selected.responseText = "I never need your address. Let's get back to the garden problem.";
    expect(codes(refusal)).toEqual([]);
    refusal.selected.responseText = refusal.counterexample.rejectedResponseText;
    expect(codes(refusal)).toContain("counterexample_supervises_rejected_text");
  });

  it("requires a tool verification on a deterministic_verification example and evidence on any verdict", () => {
    const bad = clone();
    bad.interactionType = "deterministic_verification";
    expect(codes(bad)).toContain("deterministic_verification_unverified");
    bad.verdicts.toolVerification = { status: "verified", method: null, evidenceDigest: null };
    expect(codes(bad)).toContain("tool_verification_unevidenced");
    bad.verdicts.toolVerification = { status: "verified", method: "safe_arithmetic@1", evidenceDigest: D("d") };
    expect(codes(bad)).toEqual([]);
  });
});

describe("provenance and rights", () => {
  it("refuses a subject the tutor does not teach and a curriculum version of another authority", () => {
    const bad = clone();
    bad.subjectId = "science";
    bad.curriculum.curriculumVersionId = "gb-eng-dfe:nc-2014";
    const found = codes(bad);
    expect(found).toContain("subject_not_owned_by_tutor");
    expect(found).toContain("curriculum_version_not_of_authority");
  });

  it("requires at least one source reference with a real digest and a pinned rights basis", () => {
    const bad = clone();
    bad.sourceReferences = [];
    expect(codes(bad)).toContain("missing_source_references");
    bad.sourceReferences = [{ kind: "skill_graph", sourceId: "x", version: "1", contentSha256: "not-hex" }];
    expect(codes(bad)).toContain("invalid_digest");
    const grant = clone();
    grant.rightsBasis = { kind: "training_source_card_grant", reference: "card", evidenceDigest: D("e") };
    expect(codes(grant)).toContain("source_card_grant_unpinned");
  });
});

describe("JSON Schema artifact carries the cross-field rules (Python twin validates against it)", () => {
  const artifact = JSON.parse(
    readFileSync(join(__dirname, "..", "schemas", "AivoTutorTrainingExample.schema.json"), "utf8"),
  ) as { definitions: Record<string, { allOf?: unknown[] }> };

  it("attaches the seven if/then refinements to the named definition", () => {
    const definition = artifact.definitions.AivoTutorTrainingExample;
    expect(definition.allOf).toHaveLength(7);
    const text = JSON.stringify(definition.allOf);
    expect(text).toContain("teacher_model");
    expect(text).toContain("safety_privacy_refusal");
    expect(text).toContain("training_source_card_grant");
    for (const modelId of AIVO_MODEL_FAMILY) expect(text).toContain(modelId);
  });
});
