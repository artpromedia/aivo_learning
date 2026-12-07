import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  agentTurnRequestSchema,
  agentTurnResponseSchema,
  evidenceRefSchema,
  iepComplianceResultSchema,
  iepConsentSchema,
  iepExcusalSchema,
  iepGoalMeasurementPlanSchema,
  iepMeasurementPlanDraftSchema,
  iepGoalObservationSchema,
  iepGoalProgressSnapshotSchema,
  iepGoalSchema,
  iepMeetingSchema,
  iepMigrationReceiptSchema,
  iepPatchSchema,
  iepPlanSchema,
  iepPresentLevelSchema,
  iepPriorWrittenNoticeSchema,
  iepProgressReportSchema,
  iepRecommendationSchema,
  iepServiceDeliverySchema,
  iepServicePrescriptionSchema,
  iepSignatureSchema,
  iepSourceDocumentSchema,
  iepTeamMembershipSchema,
  iepVersionSchema,
  modelTurnResultSchema,
  validateAgentTurnResponse,
  validateEnvelopeBinding,
  validateMeasurementPlan,
  validatePwnReadyForIssuance,
  validateRecommendation,
} from "./schema.js";
import { FIXTURES, invalidAgentTurnResponseFixture, invalidPwnFixture, materialRecommendationFixture, progressReportFixture, readingMeasurementPlanFixture, validAgentTurnResponseFixture, validPwnFixture } from "./fixtures.js";
import type { IepPriorWrittenNotice, IepRecommendation } from "./domain-process.js";

/* ------------------------- Fixture round-trips -------------------------- */

const CASES: ReadonlyArray<[string, z.ZodTypeAny, unknown]> = [
  ["plan", iepPlanSchema, FIXTURES.plan],
  ["activeVersion", iepVersionSchema, FIXTURES.activeVersion],
  ["draftVersion", iepVersionSchema, FIXTURES.draftVersion],
  ["presentLevel", iepPresentLevelSchema, FIXTURES.presentLevel],
  ["readingGoal", iepGoalSchema, FIXTURES.readingGoal],
  ["writingGoal", iepGoalSchema, FIXTURES.writingGoal],
  ["selfAdvocacyGoal", iepGoalSchema, FIXTURES.selfAdvocacyGoal],
  ["readingMeasurementPlan", iepGoalMeasurementPlanSchema, FIXTURES.readingMeasurementPlan],
  ["writingMeasurementPlan", iepGoalMeasurementPlanSchema, FIXTURES.writingMeasurementPlan],
  [
    "selfAdvocacyMeasurementPlan",
    iepGoalMeasurementPlanSchema,
    FIXTURES.selfAdvocacyMeasurementPlan,
  ],
  ["readingObservation", iepGoalObservationSchema, FIXTURES.readingObservation],
  [
    "readingObservationSupported",
    iepGoalObservationSchema,
    FIXTURES.readingObservationSupported,
  ],
  ["excludedObservation", iepGoalObservationSchema, FIXTURES.excludedObservation],
  ["originalObservation", iepGoalObservationSchema, FIXTURES.originalObservation],
  ["correctionObservation", iepGoalObservationSchema, FIXTURES.correctionObservation],
  ["readingProgressSnapshot", iepGoalProgressSnapshotSchema, FIXTURES.readingProgressSnapshot],
  ["writingProgressSnapshot", iepGoalProgressSnapshotSchema, FIXTURES.writingProgressSnapshot],
  [
    "selfAdvocacyProgressSnapshot",
    iepGoalProgressSnapshotSchema,
    FIXTURES.selfAdvocacyProgressSnapshot,
  ],
  ["progressReport", iepProgressReportSchema, FIXTURES.progressReport],
  [
    "readingServicePrescription",
    iepServicePrescriptionSchema,
    FIXTURES.readingServicePrescription,
  ],
  ["speechServicePrescription", iepServicePrescriptionSchema, FIXTURES.speechServicePrescription],
  ["deliveredSession", iepServiceDeliverySchema, FIXTURES.deliveredSession],
  ["cancelledSession", iepServiceDeliverySchema, FIXTURES.cancelledSession],
  ["amendmentMeeting", iepMeetingSchema, FIXTURES.amendmentMeeting],
  ["meetingExcusal", iepExcusalSchema, FIXTURES.meetingExcusal],
  ["validPwn", iepPriorWrittenNoticeSchema, FIXTURES.validPwn],
  ["invalidPwn (schema-valid, gate-invalid)", iepPriorWrittenNoticeSchema, FIXTURES.invalidPwn],
  ["grantedConsent", iepConsentSchema, FIXTURES.grantedConsent],
  ["declinedConsent", iepConsentSchema, FIXTURES.declinedConsent],
  ["versionSignature", iepSignatureSchema, FIXTURES.versionSignature],
  ["caseManagerMembership", iepTeamMembershipSchema, FIXTURES.caseManagerMembership],
  ["parentMembership", iepTeamMembershipSchema, FIXTURES.parentMembership],
  ["updateGoalTargetPatch", iepPatchSchema, FIXTURES.updateGoalTargetPatch],
  ["updateServicePrescriptionPatch", iepPatchSchema, FIXTURES.updateServicePrescriptionPatch],
  ["addGoalPatch", iepPatchSchema, FIXTURES.addGoalPatch],
  ["materialRecommendation", iepRecommendationSchema, FIXTURES.materialRecommendation],
  ["complianceResult", iepComplianceResultSchema, FIXTURES.complianceResult],
  ["sourceDocument", iepSourceDocumentSchema, FIXTURES.sourceDocument],
  ["migrationReceipt", iepMigrationReceiptSchema, FIXTURES.migrationReceipt],
  ["agentTurnRequest", agentTurnRequestSchema, FIXTURES.agentTurnRequest],
  ["validAgentTurnResponse", agentTurnResponseSchema, FIXTURES.validAgentTurnResponse],
  [
    "invalidAgentTurnResponse (schema-valid, gate-invalid)",
    agentTurnResponseSchema,
    FIXTURES.invalidAgentTurnResponse,
  ],
];

describe("golden fixtures validate against their schemas", () => {
  it("every fixture is covered by a round-trip case", () => {
    expect(CASES).toHaveLength(Object.keys(FIXTURES).length);
  });

  for (const [name, schema, fixture] of CASES) {
    it(`${name} accepts its golden fixture`, () => {
      const result = schema.safeParse(fixture);
      if (!result.success) {
        throw new Error(`${name}: ${result.error.message}`);
      }
      /* Strict schemas + JSON round-trip: parsing returns the same content. */
      expect(result.data).toEqual(JSON.parse(JSON.stringify(fixture)));
    });
  }
});

describe("strict shapes reject smuggled fields", () => {
  it("rejects a signature carrying an inline consent flag field", () => {
    const bad = { ...FIXTURES.versionSignature, impliesConsent: true };
    expect(iepSignatureSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a plan carrying an AI-written eligibility narrative", () => {
    const bad = { ...FIXTURES.plan, eligibilityNarrative: "model text" };
    expect(iepPlanSchema.safeParse(bad).success).toBe(false);
  });
});

/* -------------------- observation unknown-value shape -------------------- */

describe("observation value honesty", () => {
  it("accepts an EXPLICIT unknown measurement (raw: null) distinct from a measured zero", () => {
    const unknown = {
      ...FIXTURES.readingObservation,
      value: { raw: null },
    };
    const parsed = iepGoalObservationSchema.safeParse(unknown);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      // The unknown survives the round trip as null — it never becomes 0.
      expect((parsed.data as typeof unknown).value.raw).toBeNull();
    }
    const zero = { ...FIXTURES.readingObservation, value: { raw: 0 } };
    expect(iepGoalObservationSchema.safeParse(zero).success).toBe(true);
  });

  it("still rejects a missing value object outright", () => {
    const { value: _value, ...rest } = FIXTURES.readingObservation;
    expect(iepGoalObservationSchema.safeParse(rest).success).toBe(false);
  });
});

/* -------------------- model wire: null anchors survive ------------------- */

describe("modelTurnResultSchema accepts ai-svc's pydantic wire", () => {
  const EVIDENCE_ID = "7f3b2a10-9c4d-4e2f-8a1b-3c5d7e9f0a2b";
  const wireResult = (anchor: string | null | undefined) => ({
    action: "propose_patch",
    answer: [
      {
        text: "Probe data shows a steady fluency trend.",
        label: "ai_summary",
        cites: [
          anchor === undefined
            ? { evidenceId: EVIDENCE_ID, kind: "goal_observation" }
            : { evidenceId: EVIDENCE_ID, kind: "goal_observation", anchor },
        ],
        material: true,
      },
    ],
    sufficiency: "Grounded in returned evidence.",
    missing: [],
    conflicts: [],
    refusal: null,
    proposal: {
      title: "Raise fluency target",
      materiality: "minor",
      current: "62 wcpm",
      proposed: "70 wcpm",
      reasonCodes: [],
      cites: [{ evidenceId: EVIDENCE_ID, kind: "goal_observation", anchor }],
      impact: "None on cadence.",
      patches: [{ kind: "update_goal_target" }],
    },
    reasonCodes: [],
    model: "served-model-x",
    modelVersion: "sha256:abc123",
    promptVersion: "iep-agent-turn@2",
    deploymentId: "dep-42",
    hostingMode: "self_hosted",
  });

  it('parses `"anchor": null` (pydantic `str | None = None` serialized without exclude_none) with the citation surviving', () => {
    const parsed = modelTurnResultSchema.safeParse(wireResult(null));
    expect(parsed.success, parsed.success ? "" : parsed.error.message).toBe(true);
    if (parsed.success) {
      const cite = parsed.data.answer[0]!.cites[0]!;
      expect(cite.evidenceId).toBe(EVIDENCE_ID);
      expect(cite.kind).toBe("goal_observation");
      // Normalized to the canonical key-omitted absence — downstream domain
      // schemas and content hashes never see a null.
      expect(cite.anchor).toBeUndefined();
      expect(parsed.data.proposal!.cites[0]!.anchor).toBeUndefined();
      expect(JSON.stringify(parsed.data)).not.toContain('"anchor"');
    }
  });

  it("parses the key-omitted absence identically, and a real anchor survives verbatim", () => {
    const omitted = modelTurnResultSchema.safeParse(wireResult(undefined));
    expect(omitted.success).toBe(true);
    const anchored = modelTurnResultSchema.safeParse(wireResult("p. 4, probe 2"));
    expect(anchored.success).toBe(true);
    if (anchored.success) {
      expect(anchored.data.answer[0]!.cites[0]!.anchor).toBe("p. 4, probe 2");
      expect(anchored.data.proposal!.cites[0]!.anchor).toBe("p. 4, probe 2");
    }
  });

  it("the canonical persisted evidenceRefSchema stays key-omitted (null is a wire-only spelling)", () => {
    expect(evidenceRefSchema.safeParse({ evidenceId: EVIDENCE_ID, kind: "goal_observation" }).success).toBe(true);
    expect(evidenceRefSchema.safeParse({ evidenceId: EVIDENCE_ID, kind: "goal_observation", anchor: null }).success).toBe(false);
  });
});

/* --------------------- validateAgentTurnResponse ------------------------ */

describe("validateAgentTurnResponse", () => {
  it("passes the valid golden response", () => {
    expect(validateAgentTurnResponse(validAgentTurnResponseFixture)).toEqual([]);
  });

  it("returns parse issues for a non-conforming value", () => {
    const issues = validateAgentTurnResponse({});
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((issue) => issue.startsWith("parse:"))).toBe(true);
  });

  it("flags exactly the uncited material segment in the negative fixture", () => {
    expect(validateAgentTurnResponse(invalidAgentTurnResponseFixture)).toEqual([
      "uncited-material-segment:0",
    ]);
  });

  it("flags cites that no tool receipt returned", () => {
    const bad = {
      ...validAgentTurnResponseFixture,
      toolReceipts: [validAgentTurnResponseFixture.toolReceipts[0]],
    };
    expect(validateAgentTurnResponse(bad)).toEqual([
      `cite-not-in-tool-receipts:${progressReportFixture.id}`,
    ]);
  });

  it("policy_refusal requires a refusal payload and the abstain action", () => {
    const bad = { ...validAgentTurnResponseFixture, state: "policy_refusal" };
    const issues = validateAgentTurnResponse(bad);
    expect(issues).toContain("policy-refusal-requires-refusal");
    expect(issues).toContain("policy-refusal-requires-abstain");
  });

  it("a proposal requires the propose_patch action and non-empty patches", () => {
    const bad = {
      ...validAgentTurnResponseFixture,
      proposal: {
        title: "Increase reading minutes",
        materiality: "material",
        current: "45 minutes per session",
        proposed: "60 minutes per session",
        reasonCodes: ["RC-TRAJECTORY-BELOW"],
        cites: [],
        impact: "Adds 75 minutes weekly.",
        patches: [],
      },
    };
    const issues = validateAgentTurnResponse(bad);
    expect(issues).toContain("proposal-requires-propose-patch-action");
    expect(issues).toContain("proposal-patches-empty");
  });

  it("a proposal carrying a non-vocabulary patch is invalid", () => {
    const bad = {
      ...validAgentTurnResponseFixture,
      action: "propose_patch",
      proposal: {
        title: "Change placement",
        materiality: "material",
        current: "resource room",
        proposed: "separate classroom",
        reasonCodes: [],
        cites: [],
        impact: "n/a",
        patches: [{ kind: "update_placement", to: { placementDescription: "separate" } }],
      },
    };
    expect(validateAgentTurnResponse(bad)).toContain("proposal-patch-invalid:0");
  });

  it("deterministic fallback may not carry ai_summary segments", () => {
    const bad = { ...validAgentTurnResponseFixture, deterministicFallback: true };
    expect(validateAgentTurnResponse(bad)).toEqual(["deterministic-fallback-label:1"]);
  });
});

/* --------------------- validatePwnReadyForIssuance ----------------------- */

describe("validatePwnReadyForIssuance", () => {
  it("passes the complete golden PWN", () => {
    expect(validatePwnReadyForIssuance(validPwnFixture)).toEqual([]);
  });

  it("blocks the negative fixture on its missing options", () => {
    expect(validatePwnReadyForIssuance(invalidPwnFixture)).toEqual([
      "pwn-missing:optionsConsidered",
    ]);
  });

  const blankings: ReadonlyArray<[string, Partial<IepPriorWrittenNotice>]> = [
    ["pwn-missing:action.description", { action: { kind: "proposed", description: "" } }],
    ["pwn-missing:explanation", { explanation: "" }],
    ["pwn-missing:evidenceReliedUpon", { evidenceReliedUpon: [] }],
    ["pwn-missing:proceduralSafeguardsStatement", { proceduralSafeguardsStatement: "" }],
    ["pwn-missing:assistanceResources", { assistanceResources: [] }],
    ["pwn-missing:optionsConsidered", { optionsConsidered: [] }],
    ["pwn-missing:issuingAgency", { issuingAgency: "" }],
    ["pwn-missing:language", { language: "" }],
    ["pwn-missing:authorId", { authorId: "" }],
    ["pwn-missing:reviewerId", { reviewerId: undefined }],
    ["pwn-missing:reviewerCountersignedAt", { reviewerCountersignedAt: undefined }],
  ];

  for (const [issue, blanked] of blankings) {
    it(`blocks individually on ${issue}`, () => {
      const pwn = { ...validPwnFixture, ...blanked };
      expect(validatePwnReadyForIssuance(pwn)).toEqual([issue]);
    });
  }

  it("blocks an option entry missing its rejected reason", () => {
    const pwn = {
      ...validPwnFixture,
      optionsConsidered: [{ option: "Keep current services", rejectedReason: "" }],
    };
    expect(validatePwnReadyForIssuance(pwn)).toEqual([
      "pwn-missing:optionsConsidered[0].rejectedReason",
    ]);
  });

  it("blocks an option entry missing its option text", () => {
    const pwn = {
      ...validPwnFixture,
      optionsConsidered: [{ option: "", rejectedReason: "not viable" }],
    };
    expect(validatePwnReadyForIssuance(pwn)).toEqual(["pwn-missing:optionsConsidered[0].option"]);
  });

  it("whitespace-only assistance resources do not count", () => {
    const pwn = { ...validPwnFixture, assistanceResources: ["   "] };
    expect(validatePwnReadyForIssuance(pwn)).toEqual(["pwn-missing:assistanceResources"]);
  });
});

/* ------------------------ validateMeasurementPlan ------------------------ */

describe("validateMeasurementPlan", () => {
  it("passes all three golden plans", () => {
    expect(validateMeasurementPlan(FIXTURES.readingMeasurementPlan)).toEqual([]);
    expect(validateMeasurementPlan(FIXTURES.writingMeasurementPlan)).toEqual([]);
    expect(validateMeasurementPlan(FIXTURES.selfAdvocacyMeasurementPlan)).toEqual([]);
  });

  it("percent_correct requires the % unit", () => {
    const bad = { ...readingMeasurementPlanFixture, unit: "points" };
    expect(validateMeasurementPlan(bad)).toEqual(["plan:unit-not-percent"]);
  });

  it("trials_correct with an empty unit is flagged", () => {
    const bad = { ...readingMeasurementPlanFixture, metricType: "trials_correct", unit: "" } as const;
    expect(validateMeasurementPlan(bad)).toEqual(["plan:unit-empty"]);
  });

  it("requires at least one observation as the minimum", () => {
    const bad = { ...readingMeasurementPlanFixture, minimumObservations: 0 };
    expect(validateMeasurementPlan(bad)).toEqual(["plan:minimum-observations"]);
  });

  it("baseline date may not follow the target date", () => {
    const bad = {
      ...readingMeasurementPlanFixture,
      baseline: { value: 45, asOf: "2026-10-01" },
    };
    expect(validateMeasurementPlan(bad)).toContain("plan:baseline-after-target");
  });

  it("requires at least one channel", () => {
    const bad = { ...readingMeasurementPlanFixture, channels: [] };
    expect(validateMeasurementPlan(bad)).toEqual(["plan:channels-empty"]);
  });

  it("requires a decision rule kind", () => {
    const bad = {
      ...readingMeasurementPlanFixture,
      decisionRule: { kind: "", params: {} },
    };
    expect(validateMeasurementPlan(bad)).toEqual(["plan:decision-rule-kind-empty"]);
  });

  it("trajectory checkpoints must lie between baseline and target", () => {
    const bad = {
      ...readingMeasurementPlanFixture,
      expectedTrajectory: [{ at: "2027-01-01", value: 90 }],
    };
    expect(validateMeasurementPlan(bad)).toEqual(["plan:trajectory-out-of-range:0"]);
  });
});

/* ------------------------- validateRecommendation ------------------------ */

describe("validateRecommendation", () => {
  it("passes the golden material recommendation", () => {
    expect(validateRecommendation(materialRecommendationFixture)).toEqual([]);
  });

  it("requires non-empty patches", () => {
    const bad = { ...materialRecommendationFixture, patches: [] };
    expect(validateRecommendation(bad)).toEqual(["rec:patches-empty"]);
  });

  it("rejects a patch outside the closed vocabulary", () => {
    const bad = {
      ...materialRecommendationFixture,
      patches: [{ kind: "update_placement", to: { placementDescription: "separate" } }],
    };
    expect(validateRecommendation(bad)).toEqual(["rec:patch-invalid:0"]);
  });

  it("requires the base version hash binding", () => {
    const bad = { ...materialRecommendationFixture, baseVersionHash: "" };
    expect(validateRecommendation(bad)).toEqual(["rec:base-version-hash-empty"]);
  });

  it("requires at least one evidence ref", () => {
    const bad = { ...materialRecommendationFixture, evidence: [] };
    expect(validateRecommendation(bad)).toEqual(["rec:evidence-empty"]);
  });

  it("requires a worded sufficiency", () => {
    const bad = { ...materialRecommendationFixture, sufficiency: "" };
    expect(validateRecommendation(bad)).toEqual(["rec:sufficiency-empty"]);
  });

  it("material changes require a policy chain; minor ones do not", () => {
    const material = { ...materialRecommendationFixture, requiredChain: [] };
    expect(validateRecommendation(material)).toEqual(["rec:required-chain-empty"]);
    const minor: IepRecommendation = {
      ...materialRecommendationFixture,
      materiality: "minor",
      requiredChain: [],
    };
    expect(validateRecommendation(minor)).toEqual([]);
  });
});

/* ------------------------- validateEnvelopeBinding ----------------------- */

describe("validateEnvelopeBinding", () => {
  it("passes the golden envelope", () => {
    expect(validateEnvelopeBinding(validAgentTurnResponseFixture.envelope)).toEqual([]);
  });

  it("flags every blank required binding", () => {
    const bad = {
      ...validAgentTurnResponseFixture.envelope,
      correlationId: "",
      modelVersion: "  ",
    };
    expect(validateEnvelopeBinding(bad)).toEqual([
      "envelope-missing:modelVersion",
      "envelope-missing:correlationId",
    ]);
  });
});

describe("closed decision-rule vocabulary (DV2 / TM1)", () => {
  it.each(["consecutive_vs_aimline", "trend_vs_aimline", "mastery_criterion", "gas_scale"])(
    "a new plan may use %s",
    (kind) => {
      const plan = { ...FIXTURES.readingMeasurementPlan, decisionRule: { kind, params: {} } };
      expect(validateMeasurementPlan(plan)).toEqual([]);
    },
  );

  it.each(["three_consecutive_below_aimline", "four_point_trend", "custom"])(
    "a new plan may not use the legacy name %s",
    (kind) => {
      const plan = { ...FIXTURES.readingMeasurementPlan, decisionRule: { kind, params: {} } };
      expect(validateMeasurementPlan(plan)).toEqual([`plan:decision-rule-legacy:${kind}`]);
    },
  );

  it("rejects any other name", () => {
    const plan = { ...FIXTURES.readingMeasurementPlan, decisionRule: { kind: "fifty_eighty_percent", params: {} } };
    expect(validateMeasurementPlan(plan)).toEqual(["plan:decision-rule-unknown:fifty_eighty_percent"]);
    expect(iepGoalMeasurementPlanSchema.safeParse(plan).success).toBe(false);
  });

  it("stored plans may keep a legacy name, the draft schema may not", () => {
    const legacy = { ...FIXTURES.readingMeasurementPlan, decisionRule: { kind: "four_point_trend", params: {} } };
    expect(iepGoalMeasurementPlanSchema.safeParse(legacy).success).toBe(true);
    const { id: _id, tenantId: _t, districtId: _d, schoolId: _s, learnerId: _l, planId: _p, versionId: _v, goalId: _g, planVersion: _pv, ...content } =
      legacy as Record<string, unknown>;
    const draft = iepMeasurementPlanDraftSchema.safeParse(content);
    expect(draft.success).toBe(false);
  });
});
