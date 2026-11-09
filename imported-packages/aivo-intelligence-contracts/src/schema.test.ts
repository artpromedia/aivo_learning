import { describe, expect, it } from "vitest";

import { CONTRACT_SCHEMAS } from "./schema.js";
import { CONTRACT_FIXTURES } from "./fixtures.js";
import {
  accessBarrierEventSchema,
  actionCandidateSchema,
  appliedDecisionReceiptSchema,
  assessmentEvidenceSchema,
  groundingReceiptSchema,
  languageContextSchema,
  learnerInteractionEventV2Schema,
  learnerMisconceptionHypothesisSchema,
  learnerSkillMemoryStateSchema,
  misconceptionRemediationRecipeSchema,
  modelDeploymentBindingSchema,
  nextBestLearningActionDecisionSchema,
  rewardSignalSchema,
  tutorCapabilityPackSchema,
  unavailableStateEnvelopeSchema,
} from "./schema.js";
import {
  accessBarrierInteractionFixture,
  assessmentEvidenceFixture,
  actionCandidateFixture,
  appliedDecisionReceiptFixture,
  fallbackGroundingReceiptFixture,
  groundingReceiptFixture,
  ineligibleCandidateFixture,
  languageContextFixture,
  learnerInteractionEventV2Fixture,
  learnerMisconceptionHypothesisFixture,
  learnerSkillMemoryStateFixture,
  misconceptionRemediationRecipeFixture,
  modelDeploymentBindingFixture,
  modelScorecardRefFixture,
  nextBestLearningActionDecisionFixture,
  supportedEvidenceFixture,
  tutorCapabilityPackFixture,
} from "./fixtures.js";
import {
  EXCLUDED_REWARD_PROXIES,
  REWARD_SIGNAL_KINDS,
} from "./policy.js";

describe("golden fixtures validate against every contract schema", () => {
  for (const [name, schema] of Object.entries(CONTRACT_SCHEMAS)) {
    it(`${name} accepts its golden fixture`, () => {
      const fixture = CONTRACT_FIXTURES[name as keyof typeof CONTRACT_FIXTURES];
      const result = schema.safeParse(fixture);
      if (!result.success) {
        throw new Error(`${name}: ${result.error.message}`);
      }
    });
  }

  it("supported-channel evidence fixture validates", () => {
    expect(assessmentEvidenceSchema.safeParse(supportedEvidenceFixture).success).toBe(true);
  });

  it("ineligible candidate fixture validates", () => {
    expect(actionCandidateSchema.safeParse(ineligibleCandidateFixture).success).toBe(true);
  });
});

describe("invariant: access barriers are never incorrect answers", () => {
  it("rejects evidence that keeps scoring eligibility despite a barrier", () => {
    const bad = {
      ...assessmentEvidenceFixture,
      accessBarrierEventIds: ["abe_1"],
      scoringEligible: true,
    };
    expect(assessmentEvidenceSchema.safeParse(bad).success).toBe(false);
  });

  it("barrier events cannot carry score or outcome fields (strict shape)", () => {
    const bad = {
      ...CONTRACT_FIXTURES.AccessBarrierEvent,
      outcome: "incorrect",
    };
    expect(accessBarrierEventSchema.safeParse(bad).success).toBe(false);
  });
});

describe("invariant: scored items come only from reviewed banks", () => {
  it("rejects scoring-eligible scored evidence without an item pin", () => {
    const bad = { ...assessmentEvidenceFixture, itemRef: undefined };
    expect(assessmentEvidenceSchema.safeParse(bad).success).toBe(false);
  });
});

describe("invariant: supported and independent evidence stay separate", () => {
  it("rejects supported-channel evidence claiming unassisted attribution", () => {
    const bad = {
      ...supportedEvidenceFixture,
      attribution: { assisted: false },
    };
    expect(assessmentEvidenceSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects independent-channel evidence claiming assisted attribution", () => {
    const bad = {
      ...assessmentEvidenceFixture,
      attribution: { assisted: true, actorRole: "aide" },
    };
    expect(assessmentEvidenceSchema.safeParse(bad).success).toBe(false);
  });
});

describe("invariant: prohibited features cannot be smuggled into records", () => {
  it("rejects evidence carrying diagnosis/IEP fields", () => {
    for (const key of ["diagnosis", "iepStatus", "disabilityCategory", "aacUser"]) {
      const bad = { ...assessmentEvidenceFixture, [key]: "anything" };
      expect(assessmentEvidenceSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("invariant: hard constraints are hard", () => {
  it("rejects a candidate marked eligible despite a failed constraint", () => {
    const bad = { ...ineligibleCandidateFixture, eligible: true };
    expect(actionCandidateSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a decision selecting an ineligible candidate", () => {
    const bad = {
      ...nextBestLearningActionDecisionFixture,
      selectedCandidateId: ineligibleCandidateFixture.candidateId,
    };
    expect(nextBestLearningActionDecisionSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a decision selecting a candidate not in the persisted set", () => {
    const bad = {
      ...nextBestLearningActionDecisionFixture,
      selectedCandidateId: "cand_never_generated",
    };
    expect(nextBestLearningActionDecisionSchema.safeParse(bad).success).toBe(false);
  });

  it("requires propensity when a learned ranker is active", () => {
    const bad = {
      ...nextBestLearningActionDecisionFixture,
      selectionMethod: "learned-ranker-active",
    };
    expect(nextBestLearningActionDecisionSchema.safeParse(bad).success).toBe(false);
  });
});

describe("invariant: excluded reward proxies can never be reward signals", () => {
  it("keeps the reward vocabulary and the banned-proxy list disjoint", () => {
    const overlap = REWARD_SIGNAL_KINDS.filter((k) =>
      (EXCLUDED_REWARD_PROXIES as readonly string[]).includes(k),
    );
    expect(overlap).toEqual([]);
  });

  it("explainer engagement is a banned proxy and rejected as a signal", () => {
    expect(EXCLUDED_REWARD_PROXIES).toContain("explainer-engagement");
    const bad = { kind: "explainer-engagement", value: 0.5 };
    expect(rewardSignalSchema.safeParse(bad).success).toBe(false);
  });

  it("compliance-shaped proxies are all banned", () => {
    for (const proxy of [
      "compliance",
      "masking",
      "eye-contact",
      "stillness",
      "reduced-aac-use",
      "fewer-breaks",
      "reduced-accommodation",
      "caregiver-convenience",
    ]) {
      expect(EXCLUDED_REWARD_PROXIES).toContain(proxy);
      expect(rewardSignalSchema.safeParse({ kind: proxy, value: 1 }).success).toBe(false);
    }
  });
});

describe("invariant: success requires confirmed durable state", () => {
  it("rejects a receipt with confirmed=false", () => {
    const bad = { ...appliedDecisionReceiptFixture, confirmed: false };
    expect(appliedDecisionReceiptSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a receipt without a durable-state reference", () => {
    const { durableState: _omitted, ...rest } = appliedDecisionReceiptFixture;
    expect(appliedDecisionReceiptSchema.safeParse(rest).success).toBe(false);
  });
});

describe("invariant: synthetic data cannot justify production", () => {
  it("rejects a production binding with a synthetic scorecard", () => {
    const bad = {
      ...modelDeploymentBindingFixture,
      scorecard: { ...modelScorecardRefFixture, dataOrigin: "synthetic" },
    };
    expect(modelDeploymentBindingSchema.safeParse(bad).success).toBe(false);
  });

  it("allows a shadow binding with a synthetic scorecard", () => {
    const ok = {
      ...modelDeploymentBindingFixture,
      stage: "shadow",
      rollbackDeploymentId: undefined,
      scorecard: { ...modelScorecardRefFixture, dataOrigin: "synthetic" },
    };
    expect(modelDeploymentBindingSchema.safeParse(ok).success).toBe(true);
  });

  it("rejects production bindings without a rollback target", () => {
    const bad = { ...modelDeploymentBindingFixture, rollbackDeploymentId: undefined };
    expect(modelDeploymentBindingSchema.safeParse(bad).success).toBe(false);
  });
});

describe("tutor capability packs stay canonical and honest", () => {
  it("rejects a pack whose subjects deviate from the canonical mapping", () => {
    const bad = { ...tutorCapabilityPackFixture, subjects: ["executive-function"] };
    expect(tutorCapabilityPackSchema.safeParse(bad).success).toBe(false);
  });

  it("accepts non-ready capabilities (honest states are representable)", () => {
    const states = tutorCapabilityPackFixture.capabilities.map(
      (c) => c.readiness.state,
    );
    expect(states).toContain("unvalidated-modality");
    expect(tutorCapabilityPackSchema.safeParse(tutorCapabilityPackFixture).success).toBe(true);
  });

  it("unavailable envelopes cannot claim the ready state", () => {
    const bad = {
      unavailable: {
        state: "ready",
        capabilityId: "x",
        reasonCodes: ["r"],
        fallback: "none",
      },
    };
    expect(unavailableStateEnvelopeSchema.safeParse(bad).success).toBe(false);
  });
});

describe("V1.4 invariant: interaction evidence is honest and privacy-safe", () => {
  it("extra variant fixtures validate (barrier interaction, fallback receipt)", () => {
    expect(
      learnerInteractionEventV2Schema.safeParse(accessBarrierInteractionFixture).success,
    ).toBe(true);
    expect(
      groundingReceiptSchema.safeParse(fallbackGroundingReceiptFixture).success,
    ).toBe(true);
  });

  it("raw keystroke/deleted-text fields are structurally impossible", () => {
    for (const key of ["keystrokes", "keyTimings", "deletedText", "rawInput"]) {
      const bad = {
        ...learnerInteractionEventV2Fixture,
        behavior: { ...learnerInteractionEventV2Fixture.behavior, [key]: "x" },
      };
      expect(learnerInteractionEventV2Schema.safeParse(bad).success).toBe(false);
    }
  });

  it("exact latencies cannot be expressed — only closed coarse buckets", () => {
    const bad = {
      ...learnerInteractionEventV2Fixture,
      behavior: {
        ...learnerInteractionEventV2Fixture.behavior,
        activeResponseMsBucket: "31450ms",
      },
    };
    expect(learnerInteractionEventV2Schema.safeParse(bad).success).toBe(false);
  });

  it("supported success cannot masquerade as independent success", () => {
    const bad = {
      ...learnerInteractionEventV2Fixture,
      support: { ...learnerInteractionEventV2Fixture.support, supported: true },
    };
    expect(learnerInteractionEventV2Schema.safeParse(bad).success).toBe(false);
  });

  it("a barrier outcome must carry the barrier", () => {
    const bad = {
      ...accessBarrierInteractionFixture,
      accessBarrier: { present: false, kind: null },
    };
    expect(learnerInteractionEventV2Schema.safeParse(bad).success).toBe(false);
  });
});

describe("V1.4 invariant: retention is verified only by delayed independent retrieval", () => {
  it("rejects retained without a delayed probe on record", () => {
    const bad = {
      ...learnerSkillMemoryStateFixture,
      retentionStatus: "retained",
    };
    expect(learnerSkillMemoryStateSchema.safeParse(bad).success).toBe(false);
  });

  it("accepts retained once a delayed probe and independent retrieval exist", () => {
    const ok = {
      ...learnerSkillMemoryStateFixture,
      retentionStatus: "retained",
      lastDelayedProbeAt: "2026-07-18T09:05:00Z",
    };
    expect(learnerSkillMemoryStateSchema.safeParse(ok).success).toBe(true);
  });

  it("insufficient-evidence cannot carry a retention estimate (honest nulls)", () => {
    const bad = {
      ...learnerSkillMemoryStateFixture,
      retentionStatus: "insufficient-evidence",
      nextReviewAt: null,
    };
    expect(learnerSkillMemoryStateSchema.safeParse(bad).success).toBe(false);
  });
});

describe("V1.4 invariant: misconception statuses are evidence-bound", () => {
  it("rejects supported-by-evidence without supporting evidence ids", () => {
    const bad = {
      ...learnerMisconceptionHypothesisFixture,
      supportingEvidenceIds: [],
    };
    expect(learnerMisconceptionHypothesisSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects resolved without resolution evidence and timestamp", () => {
    const bad = {
      ...learnerMisconceptionHypothesisFixture,
      status: "resolved",
    };
    expect(learnerMisconceptionHypothesisSchema.safeParse(bad).success).toBe(false);
  });

  it("a recipe permitting answer leakage is unrepresentable", () => {
    const bad = {
      ...misconceptionRemediationRecipeFixture,
      forbiddenAnswerLeakage: false,
    };
    expect(misconceptionRemediationRecipeSchema.safeParse(bad).success).toBe(false);
  });

  it("recipe learner copy obeys the learner-safe rules", () => {
    const bad = {
      ...misconceptionRemediationRecipeFixture,
      learnerExplanation: "You scored 40% on fractions.",
    };
    expect(misconceptionRemediationRecipeSchema.safeParse(bad).success).toBe(false);
  });
});

describe("V1.4 invariant: language capability is a closed state, never a locale", () => {
  it("rejects a bare locale string where a capability state belongs", () => {
    const bad = { ...languageContextFixture, asrCapability: "es-US" };
    expect(languageContextSchema.safeParse(bad).success).toBe(false);
  });
});

describe("V1.4 invariant: grounding receipts prove, never assert", () => {
  it("rejects a generated receipt with a failed validator", () => {
    const bad = {
      ...groundingReceiptFixture,
      validatorVerdicts: [
        { validatorKey: "child-safety", version: "5", verdict: "fail", note: null },
      ],
    };
    expect(groundingReceiptSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a generated receipt with no validator verdicts at all", () => {
    const bad = { ...groundingReceiptFixture, validatorVerdicts: [] };
    expect(groundingReceiptSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an authored/fallback receipt fabricating model provenance", () => {
    const bad = {
      ...fallbackGroundingReceiptFixture,
      modelVersion: "hosted:claude-haiku-4-5",
      promptVersion: "socratic-hint/2026-07-04.1",
    };
    expect(groundingReceiptSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an unmarked digest (src/pins.ts grammar is mandatory)", () => {
    const bad = {
      ...groundingReceiptFixture,
      servedArtifactHash:
        "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
    };
    expect(groundingReceiptSchema.safeParse(bad).success).toBe(false);
  });
});
