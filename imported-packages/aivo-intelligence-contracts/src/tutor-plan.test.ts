import { describe, expect, it } from "vitest";

import {
  TUTOR_MASTERY_INSUFFICIENT_SIGNALS,
  TUTOR_PLAN_CONTRACT_VERSION,
  TUTOR_PLAN_PHASES,
  TUTOR_PLAN_PHASE_STAGE,
  TUTOR_PLAN_REQUIRED_PHASES,
  isAdaptiveFieldStale,
  isLearnerSafeExplanation,
  transferSatisfiesMastery,
  validateTutorAdaptiveStateV2,
  validateTutorLearningPlanV2,
  validateTutorOutcomeRecordV1,
  validateTutorPlanRevision,
  type TutorAdaptiveStateV2,
  type TutorLearningPlanV2,
  type TutorOutcomeRecordV1,
  type TutorPlanRevision,
  type TutorPlanSegment,
  type TutorReplanRequest,
  type TutorTransferEvidence,
} from "./tutor-plan.js";
import {
  TUTOR_AGE_RESPECT_BANDS,
  TUTOR_PEDAGOGY_CONTRACT_VERSION,
  validateTutorPedagogyPack,
  type TutorPedagogyPack,
} from "./tutor-pedagogy.js";

/* ------------------------------ Fixtures ------------------------------ */

function segment(overrides: Partial<TutorPlanSegment> & { segmentId: string; phase: TutorPlanSegment["phase"] }): TutorPlanSegment {
  const phase = overrides.phase;
  return {
    skillId: "ccss-math.3.NF.A.1",
    stage: TUTOR_PLAN_PHASE_STAGE[phase],
    representation: "pictorial",
    activityRefs: ["nova-3-act-01"],
    responseMethodOptions: ["selection", "pointing"],
    supports: [],
    evidenceChannel:
      phase === "independent_practice" || phase === "transfer" || phase === "application"
        ? "independent"
        : "supported",
    ...(phase === "transfer" ? { novelContextDescriptor: "sharing snacks fairly on a trip" } : {}),
    ...overrides,
  };
}

function validPlan(): TutorLearningPlanV2 {
  const segments: TutorPlanSegment[] = [
    segment({ segmentId: "s1", phase: "prerequisite_check" }),
    segment({ segmentId: "s2", phase: "concept" }),
    segment({ segmentId: "s3", phase: "context" }),
    segment({ segmentId: "s4", phase: "worked_example" }),
    segment({ segmentId: "s5", phase: "guided_practice" }),
    segment({ segmentId: "s6", phase: "independent_practice" }),
    segment({ segmentId: "s7", phase: "application" }),
    segment({ segmentId: "s8", phase: "transfer" }),
    segment({ segmentId: "s9", phase: "reflection" }),
  ];
  return {
    planId: "plan-1",
    planVersion: 1,
    contractVersion: TUTOR_PLAN_CONTRACT_VERSION,
    tutorKey: "nova",
    tenantId: "tenant-1",
    learnerId: "learner-1",
    functioningLevel: "STANDARD",
    objective: {
      objectiveId: "obj-1",
      statement: "Understand a fraction as one part of a whole split into equal parts.",
      subjectId: "math",
      gradeBand: "3",
      skillIds: ["ccss-math.3.NF.A.1"],
      standardRefs: [{ framework: "CCSS-Math", code: "3.NF.A.1" }],
    },
    provenance: {
      skillGraphRefs: ["ccss-math-1-8@1.0.0"],
      contentPackRefs: [{ packId: "nova-math-3", version: "1.0.0", contentDigest: "sha256:" + "a".repeat(64) }],
      curriculumPolicyId: "assignment-first@1",
      pedagogyPackVersion: "1.0.0",
      plannerVersion: "tutor-learning-planner@2.0.0",
      adaptiveStateDigest: "b".repeat(64),
      tutorProfileVersion: "1.0.0",
    },
    prerequisiteProbes: [{ probeId: "p1", skillId: "ccss-math.2.G.A.3", onGapSegmentId: "s2" }],
    misconceptionHypotheses: [
      { misconceptionId: "nova.fraction_whole_reference", skillId: "ccss-math.3.NF.A.1", priorLikelihood: "medium", checkSegmentId: "s5" },
    ],
    representationLadder: ["concrete", "pictorial", "abstract"],
    contextAnchor: { label: "sharing pizzas at a picnic" },
    segments,
    plannedAdaptations: [
      {
        adaptationId: "a1",
        kind: "extra_processing_time",
        reason: "More thinking time helps you show what you know.",
        sourceField: "processingPattern.extraThinkingTimeMs",
        segmentIds: ["s5", "s6"],
      },
    ],
    safetyRequirements: ["age-appropriate contexts only"],
    masteryCriteria: {
      independentSuccessesRequired: 2,
      representationsRequired: 2,
      transferRequired: true,
      explanationRequired: true,
      retrievalRequired: true,
    },
    transferCriteria: { requiresNovelContext: true, minTransferItems: 1, contextFamilies: ["food sharing", "travel"] },
    retentionSchedule: { scheduleVersion: "spaced-v1", intervals: [{ afterDays: 2, skillIds: ["ccss-math.3.NF.A.1"] }, { afterDays: 7, skillIds: ["ccss-math.3.NF.A.1"] }] },
    fallback: {
      kind: "deterministic_lesson",
      contentPackRef: { packId: "nova-math-3", version: "1.0.0" },
      learnerNote: "We'll keep going with the planned activities.",
    },
    whyThis: {
      learnerExplanation: "You like picnics, so today's fractions are about sharing food fairly.",
      adultExplanation: "Pictorial-first per effective-scaffold history; extra processing time per profile.",
    },
    createdAt: "2026-09-01T00:00:00Z",
  };
}

function validState(): TutorAdaptiveStateV2 {
  return {
    stateVersion: 2,
    policyId: "adaptive-state-v2@1",
    builtAt: "2026-09-01T00:00:00Z",
    consent: { aiPersonalization: true },
    instructionalGradeBand: "3",
    enrolledGradeBand: "4",
    functioningLevel: "SUPPORTED",
    skillMastery: { "ccss-math.3.NF.A.1": 0.35 },
    prerequisiteGaps: ["ccss-math.2.G.A.3"],
    languageProfile: { instructionLanguage: "en-US" },
    responseMethods: ["selection", "pointing", "drawing"],
    accommodations: ["extra thinking time"],
    sensoryNeeds: ["reduced_motion"],
    processingPattern: { extraThinkingTimeMs: 5000, promptDependence: "emerging" },
    interests: [{ label: "picnics", provenance: "learner-stated 2026-08-20" }],
    recentMisconceptions: [
      { misconceptionId: "nova.fraction_whole_reference", skillId: "ccss-math.3.NF.A.1", lastObservedAt: "2026-08-28T00:00:00Z" },
    ],
    scaffoldHistory: { effective: ["worked example first"], ineffective: ["verbal-only prompt"] },
    goalRefs: [{ goalId: "goal-1", kind: "iep_aligned", label: "Grow fraction understanding" }],
    fieldProvenance: {
      skillMastery: { source: "brain-svc", capturedAt: "2026-09-01T00:00:00Z", staleAfter: "2026-09-08T00:00:00Z" },
    },
  };
}

/* ------------------------------- Plans -------------------------------- */

describe("validateTutorLearningPlanV2", () => {
  it("accepts a complete-loop plan", () => {
    expect(validateTutorLearningPlanV2(validPlan())).toEqual([]);
  });

  it("PF03/Q06: refuses segments whose skill is not the objective (unless an explicit bridge/probe)", () => {
    const plan = validPlan();
    plan.objective.skillIds = ["science.cell"];
    for (const s of plan.segments) s.skillId = "science.other";
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("segment_objective_mismatch");
    expect(codes.filter((c) => c === "segment_objective_mismatch").length).toBe(plan.segments.length);
  });

  it("PF03: a prerequisite bridge teaches its own skill, returns to a real segment, never earns independent credit", () => {
    const plan = validPlan();
    plan.segments.splice(2, 0, segment({
      segmentId: "b1", phase: "concept", skillId: "ccss-math.2.G.A.3",
      objectiveRole: "prerequisite_bridge", returnToSegmentId: "s3",
    }));
    expect(validateTutorLearningPlanV2(plan)).toEqual([]);
    plan.segments[2] = { ...plan.segments[2]!, returnToSegmentId: "nowhere" };
    expect(validateTutorLearningPlanV2(plan).map((i) => i.code)).toContain("bridge_without_return");
    plan.segments[2] = { ...plan.segments[2]!, returnToSegmentId: "s3", skillId: "ccss-math.3.NF.A.1" };
    expect(validateTutorLearningPlanV2(plan).map((i) => i.code)).toContain("bridge_on_objective_skill");
  });

  it("refuses a plan that skips required loop phases", () => {
    const plan = validPlan();
    plan.segments = plan.segments.filter((s) => s.phase !== "transfer" && s.phase !== "context");
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("incomplete_instructional_loop");
  });

  it("refuses supported-channel evidence on independent phases", () => {
    const plan = validPlan();
    plan.segments = plan.segments.map((s) =>
      s.segmentId === "s6" ? { ...s, evidenceChannel: "supported" as const } : s,
    );
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("evidence_channel_mismatch");
  });

  it("refuses transfer segments without a novel-context descriptor", () => {
    const plan = validPlan();
    plan.segments = plan.segments.map((s) =>
      s.phase === "transfer" ? { ...s, novelContextDescriptor: undefined } : s,
    );
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("transfer_without_novel_context");
  });

  it("refuses mastery criteria without transfer", () => {
    const plan = validPlan();
    (plan.masteryCriteria as { transferRequired: boolean }).transferRequired = false;
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("mastery_without_transfer");
  });

  it("refuses clinical language in the learner-facing rationale", () => {
    const plan = validPlan();
    plan.whyThis.learnerExplanation = "Because of your ADHD diagnosis we slowed things down.";
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("clinical_language_in_rationale");
  });

  it("refuses misconception hypotheses outside the tutor's taxonomy", () => {
    const plan = validPlan();
    plan.misconceptionHypotheses = [
      { misconceptionId: "sage.decoding_gap", skillId: "x", priorLikelihood: "low" },
    ];
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("misconception_outside_taxonomy");
  });

  it("refuses a plan without provenance pins", () => {
    const plan = validPlan();
    plan.provenance.contentPackRefs = [];
    plan.provenance.adaptiveStateDigest = "";
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("missing_provenance");
  });

  it("accepts an optional, well-formed draft-supplement pin and refuses a malformed one", () => {
    const plan = validPlan();
    // Absent → valid (every plan written before drafts existed).
    expect(validateTutorLearningPlanV2(plan)).toEqual([]);
    plan.provenance.contentPackRefs[0]!.draftSupplement = {
      digest: "sha256:" + "b".repeat(64),
      activityIds: ["draft-nova-1"],
      status: "draft_pending_review",
    };
    expect(validateTutorLearningPlanV2(plan)).toEqual([]);
    plan.provenance.contentPackRefs[0]!.draftSupplement = {
      digest: "b".repeat(64),
      activityIds: [],
      status: "reviewed" as never,
    };
    const issues = validateTutorLearningPlanV2(plan).filter((i) => i.code === "invalid_draft_provenance");
    expect(issues.length).toBe(3);
  });

  it("refuses dangling segment references and non-increasing retention", () => {
    const plan = validPlan();
    plan.prerequisiteProbes = [{ probeId: "p1", skillId: "x", onGapSegmentId: "nope" }];
    plan.retentionSchedule.intervals = [
      { afterDays: 7, skillIds: ["a"] },
      { afterDays: 2, skillIds: ["a"] },
    ];
    const codes = validateTutorLearningPlanV2(plan).map((i) => i.code);
    expect(codes).toContain("dangling_segment_ref");
    expect(codes).toContain("invalid_retention_interval");
  });

  it("pins every phase to its learner-visible stage", () => {
    for (const phase of TUTOR_PLAN_PHASES) {
      expect(TUTOR_PLAN_PHASE_STAGE[phase]).toBeTruthy();
    }
    expect(TUTOR_PLAN_REQUIRED_PHASES).toContain("transfer");
    expect(TUTOR_PLAN_REQUIRED_PHASES).toContain("prerequisite_check");
  });
});

/* --------------------------- Adaptive state --------------------------- */

describe("validateTutorAdaptiveStateV2", () => {
  it("accepts a purpose-limited state", () => {
    expect(validateTutorAdaptiveStateV2(validState())).toEqual([]);
  });

  it("refuses clinical/identity material anywhere in the payload", () => {
    const state = validState() as TutorAdaptiveStateV2 & Record<string, unknown>;
    (state as Record<string, unknown>).diagnosis_summary = "ASD level 2";
    (state.processingPattern as Record<string, unknown>).clinical_notes = "…";
    const codes = validateTutorAdaptiveStateV2(state).map((i) => i.code);
    expect(codes.filter((c) => c === "forbidden_adaptive_state_field").length).toBeGreaterThanOrEqual(2);
  });

  it("refuses personalization fields without consent", () => {
    const state = validState();
    state.consent = { aiPersonalization: false };
    const codes = validateTutorAdaptiveStateV2(state).map((i) => i.code);
    expect(codes.filter((c) => c === "consent_violation").length).toBe(3);
  });

  it("refuses out-of-range mastery and unknown vocabulary members", () => {
    const state = validState();
    state.skillMastery = { bad: 1.5 };
    state.responseMethods = ["telepathy" as never];
    state.sensoryNeeds = ["dark_mode" as never];
    const codes = validateTutorAdaptiveStateV2(state).map((i) => i.code);
    expect(codes).toContain("invalid_mastery_value");
    expect(codes).toContain("unknown_response_method");
    expect(codes).toContain("unknown_sensory_need");
  });

  it("flags stale provenance-tracked fields", () => {
    const state = validState();
    expect(isAdaptiveFieldStale(state.fieldProvenance.skillMastery, "2026-09-09T00:00:00Z")).toBe(true);
    expect(isAdaptiveFieldStale(state.fieldProvenance.skillMastery, "2026-09-02T00:00:00Z")).toBe(false);
  });

  it("keeps goal labels learner-safe", () => {
    const state = validState();
    state.goalRefs = [{ goalId: "g", kind: "iep_aligned", label: "IEP speech therapy goal" }];
    const codes = validateTutorAdaptiveStateV2(state).map((i) => i.code);
    expect(codes).toContain("clinical_language_in_goal_label");
  });
});

/* ------------------------------ Revisions ------------------------------ */

describe("validateTutorPlanRevision", () => {
  const request: TutorReplanRequest = {
    requestId: "req-1",
    planId: "plan-1",
    basePlanVersion: 1,
    targetSegmentId: "s5",
    reason: "misconception_confirmed",
    misconceptionId: "nova.fraction_whole_reference",
    requestedBy: "turn_agent",
  };

  it("accepts a version-bumping replacement with a cursor", () => {
    const revision: TutorPlanRevision = {
      requestId: "req-1",
      planId: "plan-1",
      newPlanVersion: 2,
      disposition: "replaced",
      newSegments: [segment({ segmentId: "s5b", phase: "concept" })],
      cursorSegmentId: "s5b",
      appliedAt: "2026-09-01T00:10:00Z",
    };
    expect(validateTutorPlanRevision(revision, request)).toEqual([]);
  });

  it("refuses an applied revision without segments or with a stale version", () => {
    const revision: TutorPlanRevision = {
      requestId: "req-1",
      planId: "plan-1",
      newPlanVersion: 1,
      disposition: "inserted",
      newSegments: [],
      cursorSegmentId: "s5",
      appliedAt: "2026-09-01T00:10:00Z",
    };
    const codes = validateTutorPlanRevision(revision, request).map((i) => i.code);
    expect(codes).toContain("revision_without_segments");
    expect(codes).toContain("invalid_plan_version");
  });

  it("requires refusals to be honest and segment-free", () => {
    const revision: TutorPlanRevision = {
      requestId: "req-1",
      planId: "plan-1",
      newPlanVersion: 1,
      disposition: "refused",
      cursorSegmentId: "s5",
      appliedAt: "2026-09-01T00:10:00Z",
    };
    const codes = validateTutorPlanRevision(revision, request).map((i) => i.code);
    expect(codes).toContain("refusal_without_reason");
  });
});

/* ------------------------------- Outcomes ------------------------------ */

describe("validateTutorOutcomeRecordV1", () => {
  function record(): TutorOutcomeRecordV1 {
    return {
      outcomeRecordId: "out-1",
      tenantId: "tenant-1",
      learnerId: "learner-1",
      sessionId: "session-1",
      tutorKey: "nova",
      planId: "plan-1",
      planVersion: 1,
      masteryEvidence: [
        {
          evidenceId: "ev-1",
          skillId: "ccss-math.3.NF.A.1",
          planId: "plan-1",
          planVersion: 1,
          segmentId: "s6",
          phase: "independent_practice",
          evidenceChannel: "independent",
          representation: "pictorial",
          responseMethod: "selection",
          result: "demonstrated",
          score: 1,
          signalSources: ["scored_item", "strategy_observed"],
          observedAt: "2026-09-01T00:20:00Z",
        },
      ],
      misconceptionEvidence: [
        {
          evidenceId: "mev-1",
          misconceptionId: "nova.fraction_whole_reference",
          misconceptionClass: "conceptual",
          skillId: "ccss-math.3.NF.A.1",
          planId: "plan-1",
          planVersion: 1,
          segmentId: "s5",
          observationDigest: "abc123",
          confidence: 0.8,
          status: "remediated",
          observedAt: "2026-09-01T00:15:00Z",
        },
      ],
      transferEvidence: [],
      modalityEffectiveness: [
        { representation: "pictorial", responseMethod: "selection", effect: "helped" },
      ],
      supportsUsed: ["worked example first"],
      retentionSchedule: {
        scheduleVersion: "spaced-v1",
        intervals: [{ afterDays: 2, skillIds: ["ccss-math.3.NF.A.1"] }],
        anchoredAt: "2026-09-01T00:25:00Z",
      },
      adultRecommendations: [
        {
          proposalId: "prop-1",
          kind: "support_change",
          summary: "Keep worked-example-first for new fraction ideas.",
          requiresHumanApproval: true,
        },
      ],
      computedAt: "2026-09-01T00:25:00Z",
    };
  }

  it("accepts a well-formed outcome record", () => {
    expect(validateTutorOutcomeRecordV1(record())).toEqual([]);
  });

  it("refuses mastery evidence resting only on insufficient signals", () => {
    const r = record();
    r.masteryEvidence[0]!.signalSources = [...TUTOR_MASTERY_INSUFFICIENT_SIGNALS];
    const codes = validateTutorOutcomeRecordV1(r).map((i) => i.code);
    expect(codes).toContain("insufficient_mastery_signal");
  });

  it("refuses a deterministic_scorer label that cites no receipt (F13)", () => {
    const r = record();
    r.masteryEvidence[0]!.signalSources = ["deterministic_scorer"];
    const codes = validateTutorOutcomeRecordV1(r).map((i) => i.code);
    expect(codes).toContain("scorer_label_without_receipt");
  });

  it("accepts deterministic_scorer evidence backed by a receipt: source", () => {
    const r = record();
    r.masteryEvidence[0]!.signalSources = ["deterministic_scorer", "receipt:r1"];
    expect(validateTutorOutcomeRecordV1(r)).toEqual([]);
  });

  it("adult observations and model hypotheses never certify mastery alone", () => {
    for (const source of ["adult_observation", "model_hypothesis"]) {
      const r = record();
      r.masteryEvidence[0]!.signalSources = [source];
      const codes = validateTutorOutcomeRecordV1(r).map((i) => i.code);
      expect(codes).toContain("insufficient_mastery_signal");
    }
  });

  it("refuses recommendations that are not human-gated", () => {
    const r = record();
    (r.adultRecommendations[0] as { requiresHumanApproval: boolean }).requiresHumanApproval = false;
    const codes = validateTutorOutcomeRecordV1(r).map((i) => i.code);
    expect(codes).toContain("recommendation_not_human_gated");
  });

  it("counts transfer toward mastery only when independent, demonstrated, and novel", () => {
    const base: TutorTransferEvidence = {
      evidenceId: "t-1",
      skillId: "s",
      planId: "plan-1",
      planVersion: 1,
      segmentId: "s8",
      sourceContextFamily: "food sharing",
      novelContextFamily: "travel",
      evidenceChannel: "independent",
      result: "demonstrated",
      responseMethod: "selection",
      observedAt: "2026-09-01T00:22:00Z",
      linkage: { linkStatus: "verified", unverifiedReasons: [], supportRecord: "server_recorded", answerExposed: false },
      novelty: { verified: true, basis: "context_family_unexposed" },
    };
    expect(transferSatisfiesMastery(base)).toBe(true);
    expect(transferSatisfiesMastery({ ...base, evidenceChannel: "supported" })).toBe(false);
    expect(transferSatisfiesMastery({ ...base, result: "partial" })).toBe(false);
    expect(transferSatisfiesMastery({ ...base, novelContextFamily: "food sharing" })).toBe(false);
  });

  it("PF05/Q07: different context strings alone never establish transfer", () => {
    const labelsOnly: TutorTransferEvidence = {
      evidenceId: "t-2",
      skillId: "s",
      planId: "plan-1",
      planVersion: 1,
      segmentId: "s8",
      sourceContextFamily: "food sharing",
      novelContextFamily: "travel",
      evidenceChannel: "independent",
      result: "demonstrated",
      responseMethod: "selection",
      observedAt: "2026-09-01T00:22:00Z",
    };
    expect(transferSatisfiesMastery(labelsOnly)).toBe(false);
    const linked = {
      ...labelsOnly,
      linkage: { linkStatus: "verified" as const, unverifiedReasons: [], supportRecord: "server_recorded" as const, answerExposed: false },
    };
    expect(transferSatisfiesMastery({ ...linked, novelty: { verified: false, basis: "activity_previously_exposed" } })).toBe(false);
    expect(transferSatisfiesMastery({ ...linked, novelty: { verified: true, basis: "context_family_unexposed" } })).toBe(true);
    expect(
      transferSatisfiesMastery({
        ...linked,
        novelty: { verified: true, basis: "context_family_unexposed" },
        linkage: { ...linked.linkage, supportRecord: "unrecorded" },
      }),
    ).toBe(false);
  });
});

/* ---------------------------- Pedagogy packs --------------------------- */

describe("validateTutorPedagogyPack", () => {
  const BANDS = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

  function pack(): TutorPedagogyPack {
    const ladder = Object.fromEntries(
      BANDS.map((band) => [
        band,
        {
          register: Number(band) >= 9 || band === "9" ? "technical, collegial" : "short concrete sentences",
          exampleDomains: ["everyday objects", "games"],
          autonomy: "learner picks the practice context",
          ageRespectNote: TUTOR_AGE_RESPECT_BANDS.includes(band)
            ? "Adolescent register and imagery even at earlier instructional levels."
            : undefined,
          representationEmphasis: ["concrete", "pictorial"] as const,
        },
      ]),
    ) as TutorPedagogyPack["gradeBandLadder"];
    return {
      tutorKey: "nova",
      packVersion: "1.0.0",
      contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
      domainScope: "mathematics",
      teachingCycle: [
        "prerequisite_check",
        "concept",
        "context",
        "worked_example",
        "guided_practice",
        "independent_practice",
        "application",
        "transfer",
        "reflection",
      ],
      representationLadder: [
        { kind: "concrete", description: "physical/manipulative models", whenToUse: "new concepts" },
        { kind: "pictorial", description: "diagrams and number lines", whenToUse: "bridging" },
        { kind: "abstract", description: "symbols and equations", whenToUse: "after readiness" },
      ],
      misconceptionTaxonomy: [
        {
          id: "nova.place_value_alignment",
          label: "Place-value misalignment",
          class: "procedural",
          description: "Digits aligned left regardless of place value.",
          signals: ["adds tens to ones column"],
          remediation: {
            representation: "concrete",
            scaffold: "rebuild both numbers with base-ten blocks before re-adding",
            replacementPhase: "concept",
          },
          skillAreas: ["ccss-math.2.NBT"],
        },
      ],
      toolPolicy: {
        preferredTools: ["read_math_work"],
        rules: [{ toolId: "read_math_work", rule: "never silently score low-confidence handwriting" }],
      },
      transferRules: {
        contextFamilies: ["food sharing", "travel", "sports data"],
        minNovelFamilies: 1,
        novelty: "different quantities, objects, and surface story from the taught family",
      },
      gradeBandLadder: ladder,
      safetyBoundaries: [
        { id: "nova.age_appropriate", rule: "contexts stay age-appropriate", hardGate: false },
      ],
      fallbackBehavior: {
        onModelUnavailable: "deterministic lesson engine continues the planned segments",
        onToolUnavailable: "score from typed steps; ask the learner to confirm work",
        onContentUnavailable: "offer the nearest authored objective and tell the adult honestly",
      },
    };
  }

  it("accepts a complete pedagogy pack over the declared bands", () => {
    expect(validateTutorPedagogyPack(pack(), BANDS)).toEqual([]);
  });

  it("refuses a ladder that does not cover a declared band", () => {
    const p = pack();
    delete p.gradeBandLadder["11"];
    const codes = validateTutorPedagogyPack(p, BANDS).map((i) => i.code);
    expect(codes).toContain("grade_band_not_covered");
  });

  it("requires age-respect notes at grade 6 and above", () => {
    const p = pack();
    p.gradeBandLadder["9"] = { ...p.gradeBandLadder["9"]!, ageRespectNote: undefined };
    const codes = validateTutorPedagogyPack(p, BANDS).map((i) => i.code);
    expect(codes).toContain("missing_age_respect_note");
  });

  it("refuses an incomplete or out-of-order teaching cycle", () => {
    const p = pack();
    p.teachingCycle = ["concept", "prerequisite_check", "context", "guided_practice", "independent_practice", "transfer", "reflection"];
    const codes = validateTutorPedagogyPack(p, BANDS).map((i) => i.code);
    expect(codes).toContain("teaching_cycle_out_of_order");
    p.teachingCycle = ["prerequisite_check", "concept", "context", "guided_practice"];
    const codes2 = validateTutorPedagogyPack(p, BANDS).map((i) => i.code);
    expect(codes2).toContain("incomplete_teaching_cycle");
  });

  it("refuses out-of-namespace or unremediable misconceptions", () => {
    const p = pack();
    p.misconceptionTaxonomy = [
      {
        ...p.misconceptionTaxonomy[0]!,
        id: "sage.other_domain",
      },
      {
        ...p.misconceptionTaxonomy[0]!,
        id: "nova.no_remedy",
        remediation: { scaffold: "", replacementPhase: "concept" },
        signals: [],
      },
    ];
    const codes = validateTutorPedagogyPack(p, BANDS).map((i) => i.code);
    expect(codes).toContain("misconception_outside_taxonomy");
    expect(codes).toContain("misconception_without_remediation");
    expect(codes).toContain("misconception_without_signals");
  });

  it("requires escalation on hard-gated safety boundaries", () => {
    const p = pack();
    p.safetyBoundaries = [{ id: "nova.hard", rule: "…", hardGate: true }];
    const codes = validateTutorPedagogyPack(p, BANDS).map((i) => i.code);
    expect(codes).toContain("hard_gate_without_escalation");
  });
});

/* --------------------------- Guard utilities --------------------------- */

describe("isLearnerSafeExplanation", () => {
  it("passes warm plain-language rationale", () => {
    expect(isLearnerSafeExplanation("We picked pictures first because they helped last time.")).toBe(true);
  });
  it("rejects clinical labels", () => {
    for (const text of [
      "Adjusted for your autism profile",
      "Your ADHD plan says…",
      "per the dyslexia intervention plan",
      "because of your IEP goals",
    ]) {
      expect(isLearnerSafeExplanation(text)).toBe(false);
    }
  });
});
