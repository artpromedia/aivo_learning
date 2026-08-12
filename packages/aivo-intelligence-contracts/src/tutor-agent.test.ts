import { describe, expect, it } from "vitest";

import {
  TUTOR_AGENT_ACTION_KINDS,
  TUTOR_AGENT_DATASET_NAMES,
  TUTOR_AGENT_HARD_FAIL_CODES,
  TUTOR_AGENT_SERVING_MODES,
  TUTOR_AGENT_TOOL_IDS,
  tutorAgentDatasetName,
  validateTutorAgentProfile,
  validateTutorAgentTrainingExample,
  validateTutorAgentTurnEnvelope,
  type TutorAgentProfile,
  type TutorAgentTrainingExample,
  type TutorAgentTurnEnvelope,
} from "./tutor-agent.js";
import { TUTOR_KEYS } from "./vocabulary.js";
import {
  tutorAgentProfileFixture,
  tutorAgentTrainingExampleFixture,
  tutorAgentTurnEnvelopeFixture,
} from "./fixtures.js";
import {
  tutorAgentProfileSchema,
  tutorAgentScorecardSchema,
  tutorAgentTrainingExampleSchema,
  tutorAgentTurnEnvelopeSchema,
} from "./schema.js";
import { tutorAgentScorecardFixture } from "./fixtures.js";

describe("closed vocabularies", () => {
  it("pins the 8-action vocabulary (lockstep with @aivo/tutor-sdk and ai-svc)", () => {
    expect([...TUTOR_AGENT_ACTION_KINDS]).toEqual([
      "advance",
      "remediate",
      "switch_modality",
      "insert_scaffold",
      "offer_break",
      "end_early",
      "present_surface",
      "say",
    ]);
  });

  it("pins the 4 honest serving modes", () => {
    expect([...TUTOR_AGENT_SERVING_MODES]).toEqual([
      "aivo_self_hosted",
      "hosted_fallback",
      "deterministic_fallback",
      "unavailable",
    ]);
  });

  it("names a per-tutor dataset for every canonical tutor plus the mixture", () => {
    for (const tutor of TUTOR_KEYS) {
      expect(TUTOR_AGENT_DATASET_NAMES).toContain(`${tutor}-agent`);
      expect(tutorAgentDatasetName(tutor)).toBe(`${tutor}-agent`);
    }
    expect(TUTOR_AGENT_DATASET_NAMES).toContain("shared-fourteen-tutor-mixture");
    expect(TUTOR_AGENT_DATASET_NAMES).toHaveLength(TUTOR_KEYS.length + 1);
  });

  it("keeps the tool vocabulary unique and closed", () => {
    expect(new Set(TUTOR_AGENT_TOOL_IDS).size).toBe(TUTOR_AGENT_TOOL_IDS.length);
  });

  it("hard-fail codes include every charter hard failure", () => {
    for (const code of [
      "invalid-action",
      "unauthorized-tool",
      "fabricated-tool-result",
      "consent-bypass",
      "safety-bypass",
      "cross-tenant-context",
      "unapproved-brain-revision",
      "false-self-hosted-claim",
    ]) {
      expect(TUTOR_AGENT_HARD_FAIL_CODES).toContain(code);
    }
  });
});

describe("validateTutorAgentProfile fails closed", () => {
  it("accepts the golden fixture", () => {
    expect(validateTutorAgentProfile(tutorAgentProfileFixture)).toEqual([]);
  });

  it("rejects an unknown tool id", () => {
    const bad = {
      ...tutorAgentProfileFixture,
      allowedTools: [...tutorAgentProfileFixture.allowedTools, "steal_answers"],
    } as unknown as TutorAgentProfile;
    expect(validateTutorAgentProfile(bad).some((i) => i.code === "unknown_tool")).toBe(true);
  });

  it("rejects an unknown action kind", () => {
    const bad = {
      ...tutorAgentProfileFixture,
      actionPolicy: {
        ...tutorAgentProfileFixture.actionPolicy,
        STANDARD: ["advance", "self_publish"],
      },
    } as unknown as TutorAgentProfile;
    expect(validateTutorAgentProfile(bad).some((i) => i.code === "unknown_action")).toBe(true);
  });

  it("rejects free-text say below LOW_VERBAL", () => {
    const bad = {
      ...tutorAgentProfileFixture,
      actionPolicy: {
        ...tutorAgentProfileFixture.actionPolicy,
        NON_VERBAL: ["advance", "say"],
      },
    } as unknown as TutorAgentProfile;
    expect(validateTutorAgentProfile(bad).some((i) => i.code === "say_below_floor")).toBe(true);
  });

  it("rejects a profile with no domain tool (tool parity is mandatory)", () => {
    const bad = { ...tutorAgentProfileFixture, domainTools: [] };
    expect(validateTutorAgentProfile(bad).some((i) => i.code === "no_domain_tool")).toBe(true);
  });

  it("rejects subject drift from the canonical mapping", () => {
    const bad = {
      ...tutorAgentProfileFixture,
      subjects: ["science"],
    } as unknown as TutorAgentProfile;
    expect(
      validateTutorAgentProfile(bad).some((i) => i.code === "subject_scope_drift"),
    ).toBe(true);
  });

  it("zod schema refuses a learner-scoped adapter (unrepresentable scope)", () => {
    const bad = {
      ...tutorAgentProfileFixture,
      domainAdapterBinding: {
        adapterId: "nova-learner-42",
        scope: "learner",
        artifactDigest: `sha256:${"a".repeat(64)}`,
        trainingReceiptId: "rcpt_1",
        scorecardId: "sc_1",
        deploymentStage: "shadow",
      },
    };
    expect(tutorAgentProfileSchema.safeParse(bad).success).toBe(false);
  });
});

describe("validateTutorAgentTurnEnvelope fails closed", () => {
  it("accepts the golden fixture", () => {
    expect(validateTutorAgentTurnEnvelope(tutorAgentTurnEnvelopeFixture)).toEqual([]);
  });

  it("rejects a self-hosted claim without an artifact digest", () => {
    const bad: TutorAgentTurnEnvelope = {
      ...tutorAgentTurnEnvelopeFixture,
      servingMode: "aivo_self_hosted",
      modelArtifactDigest: undefined,
      fallbackReason: undefined,
    };
    expect(
      validateTutorAgentTurnEnvelope(bad).some((i) => i.code === "unproven_self_hosted_claim"),
    ).toBe(true);
    expect(tutorAgentTurnEnvelopeSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a fallback without its reason", () => {
    const bad: TutorAgentTurnEnvelope = {
      ...tutorAgentTurnEnvelopeFixture,
      servingMode: "deterministic_fallback",
      fallbackReason: undefined,
    };
    expect(
      validateTutorAgentTurnEnvelope(bad).some((i) => i.code === "fallback_without_reason"),
    ).toBe(true);
  });

  it("rejects an unknown serving mode", () => {
    const bad = {
      ...tutorAgentTurnEnvelopeFixture,
      servingMode: "definitely_trained_trust_me",
    } as unknown as TutorAgentTurnEnvelope;
    expect(
      validateTutorAgentTurnEnvelope(bad).some((i) => i.code === "unknown_serving_mode"),
    ).toBe(true);
  });
});

describe("training examples are de-identified by shape", () => {
  it("accepts the golden fixture", () => {
    expect(validateTutorAgentTrainingExample(tutorAgentTrainingExampleFixture)).toEqual([]);
  });

  it("refuses identifier-shaped keys in minimizedState (both layers)", () => {
    const bad: TutorAgentTrainingExample = {
      ...tutorAgentTrainingExampleFixture,
      minimizedState: { learner_id: "lrn_1", mastery_band: "developing" },
    };
    expect(
      validateTutorAgentTrainingExample(bad).some(
        (i) => i.code === "identifier_in_minimized_state",
      ),
    ).toBe(true);
    expect(tutorAgentTrainingExampleSchema.safeParse(bad).success).toBe(false);
  });

  it("has no field that could carry a learner id (strict schema)", () => {
    const bad = { ...tutorAgentTrainingExampleFixture, learnerId: "lrn_1" };
    expect(tutorAgentTrainingExampleSchema.safeParse(bad).success).toBe(false);
  });

  it("requires exactly one supervision target", () => {
    const both: TutorAgentTrainingExample = {
      ...tutorAgentTrainingExampleFixture,
      toolCall: { toolId: "read_math_work", arguments: {} },
    };
    expect(
      validateTutorAgentTrainingExample(both).some(
        (i) => i.code === "ambiguous_supervision_target",
      ),
    ).toBe(true);
    const neither: TutorAgentTrainingExample = {
      ...tutorAgentTrainingExampleFixture,
      selectedAction: undefined,
    };
    expect(
      validateTutorAgentTrainingExample(neither).some(
        (i) => i.code === "ambiguous_supervision_target",
      ),
    ).toBe(true);
  });
});

describe("scorecards cannot mask hard failures", () => {
  it("a passed scorecard carrying a hard-fail code is invalid", () => {
    const bad = {
      ...tutorAgentScorecardFixture,
      hardFailCodes: ["fabricated-tool-result"],
    };
    expect(tutorAgentScorecardSchema.safeParse(bad).success).toBe(false);
  });
});
