/**
 * Golden fixtures for the V1.6 four-area Discovery contracts. One synthetic
 * Grade-7 learner (no real learner data): Math evidenced at a provisional
 * policy band 5, ELA reading band 4 with writing insufficient, SEL from
 * learner tasks plus adult observation. The profile fixtures show the
 * finished bundle after a governed Speech assessment arrived; the
 * instructional-context fixture is the golden corpus's `g7-math-band5` case,
 * taken before it (Speech not yet assessed).
 *
 * Honest by construction: no production calibration artifact exists, so no
 * fixture renders a point; the one point-precision placement lives in the
 * tests and is marked test-only. Timestamps are fixed historical values so
 * fixtures stay byte-stable.
 */

import type { DiscoveryBundleCoverage, PlacementAreas } from "./discovery.js";
import type {
  FamilyAcademicPlacementV2,
  FamilyLearningProfileViewV2,
  FamilyLearningProfileViewV2_1,
  RoleScopedPlacementSummary,
} from "./family-profile.js";
import {
  computeInstructionalContextFingerprint,
  type SubjectInstructionalContext,
} from "./instructional-context.js";
import type {
  CommunicationProfile,
  ReportedCommunication,
  SelProfile,
} from "./learner-profile-sections.js";
import type { MeasurementClaim, SubjectMeasurement } from "./subject-measurement.js";

const LEARNER_ID = "lrn_01j8g7fourarea";
const REVISION_ID = "6f1d3c2b-8a4e-4b7f-9c0d-1e2f3a4b5c6d";
const BUNDLE_ID = "0b9e8d7c-6a5f-4e3d-8c2b-1a0f9e8d7c6b";
const BLUEPRINT_HASH = "sha256:4c3b2a19f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c5b4a3928170605f4e";
const ASSESSED_AT = "2026-09-20T15:05:00Z";

/* ------------------------------ Coverage ------------------------------- */

/** Mid-bundle: paused after a break, writing still below its minimum. */
export const discoveryBundleCoverageFixture: DiscoveryBundleCoverage = {
  bundleId: BUNDLE_ID,
  coverageBlueprintVersion: "discovery-coverage/1",
  coverageBlueprintHash: BLUEPRINT_HASH,
  status: "paused",
  resumable: true,
  breaksTaken: 1,
  pausedAfterSection: 2,
  basis: "persisted",
  areas: [
    { key: "math", state: "provisional", reason: "stopped_stable", itemsIndependent: 6, itemsNeeded: 4 },
    {
      key: "ela",
      state: "assessing",
      reason: "paused_below_minimum",
      itemsIndependent: 7,
      itemsNeeded: 8,
      subdomains: [
        { key: "reading", state: "sufficient", reason: "stopped_precise", itemsIndependent: 5, itemsNeeded: 4 },
        { key: "writing", state: "assessing", reason: "paused_below_minimum", itemsIndependent: 2, itemsNeeded: 4 },
      ],
    },
    { key: "speech", state: "deferred", reason: "awaiting_external_evidence", itemsIndependent: 0, itemsNeeded: 0 },
    { key: "sel", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
  ],
  evaluatedAt: "2026-09-20T14:52:00Z",
};

/** The finished bundle the family view below reports. */
export const completeDiscoveryBundleCoverageFixture: DiscoveryBundleCoverage = {
  bundleId: BUNDLE_ID,
  coverageBlueprintVersion: "discovery-coverage/1",
  coverageBlueprintHash: BLUEPRINT_HASH,
  status: "complete",
  resumable: false,
  breaksTaken: 2,
  basis: "persisted",
  areas: [
    { key: "math", state: "provisional", reason: "stopped_stable", itemsIndependent: 6, itemsNeeded: 4 },
    {
      key: "ela",
      state: "insufficient",
      reason: "finalized_early",
      itemsIndependent: 8,
      itemsNeeded: 8,
      subdomains: [
        { key: "reading", state: "sufficient", reason: "stopped_precise", itemsIndependent: 5, itemsNeeded: 4 },
        { key: "writing", state: "insufficient", reason: "finalized_early", itemsIndependent: 3, itemsNeeded: 4 },
      ],
    },
    { key: "speech", state: "provisional", reason: "external_evidence_governed", itemsIndependent: 0, itemsNeeded: 0 },
    { key: "sel", state: "sufficient", reason: "learner_and_adult_evidence", itemsIndependent: 4, itemsNeeded: 4 },
  ],
  evaluatedAt: ASSESSED_AT,
};

/* ----------------------------- Measurement ----------------------------- */

/** No artifact ships, so the honest claim is a policy band — no numbers. */
export const measurementClaimFixture: MeasurementClaim = {
  kind: "policy_band",
  value: null,
  lower: null,
  upper: null,
  resolution: null,
  unit: null,
  bandLabel: "4-6",
  storedPolicyLevel: null,
  reason: "no_artifact",
  artifact: null,
};

export const subjectMeasurementFixture: SubjectMeasurement = {
  subjectKey: "math",
  area: "math",
  basis: "estimated",
  mode: "sgd",
  theta: -0.42,
  standardError: 0.71,
  information: 1.98,
  independentCount: 6,
  supportedCount: 2,
  distinctSkills: 3,
  floorBound: false,
  ceilingBound: false,
  converged: true,
  sufficiency: { level: "provisional", reasons: ["se_above_threshold"], version: "evidence-sufficiency/1" },
  claim: measurementClaimFixture,
  operational: {
    band: "5",
    policyVersion: "delivery-policy/1",
    clampedAtTarget: false,
    clampedAtFloor: false,
    shadow: { policyVersion: "delivery-policy/2", band: "5" },
  },
  supportedEvidence: {
    attempted: 2,
    helped: 1,
    promptTypes: ["visual_model"],
    conditionKeys: ["visual_model_shown"],
  },
  lineage: {
    kernelVersion: "aivo-irt-kernel/1.0.0",
    estimatorVersion: "elo-sgd-3pl/1.0.0",
    sufficiencyVersion: "evidence-sufficiency/1",
    bankId: "baseline-core",
    bankVersion: "v2.0.0",
    bankContentHash: "sha256:9a8b7c6d5e4f30211203f4e5d6c7b8a99a8b7c6d5e4f30211203f4e5d6c7b8a9",
    seed: 0,
    seedSource: "none",
  },
};

/* --------------------------- Speech / SEL ------------------------------ */

export const communicationProfileFixture: CommunicationProfile = {
  measure: { id: "aivo-slp-classroom-communication", version: "1.0.0", kind: "external_assessment" },
  dimensions: [
    { key: "receptive", level: "follows_multi_step_directions_with_visuals", independent: true },
    { key: "expressive", level: "short_sentences", note: "Uses AAC for new vocabulary", independent: false },
    { key: "classroom_demands", level: "needs_processing_time", independent: true },
  ],
  accessMode: "speech_with_aac_backup",
  supports: ["Visual directions", "Extra processing time"],
  evidence: { taskCount: 0, sources: ["slp"], assessedAt: "2026-09-18T14:00:00Z" },
};

export const selProfileFixture: SelProfile = {
  strengths: ["Names feelings with a visual scale"],
  skills: [
    {
      key: "emotional_awareness",
      description: "Notices frustration early when prompted with the feelings scale",
      sources: [
        { role: "learner", setting: "discovery", observedAt: ASSESSED_AT },
        { role: "caregiver", setting: "home", observedAt: "2026-09-12T18:00:00Z" },
      ],
    },
    {
      key: "regulation",
      description: "Uses a movement break to reset",
      sources: [
        { role: "teacher", setting: "class", observedAt: "2026-09-15T10:00:00Z" },
        { role: "caregiver", setting: "home", observedAt: "2026-09-12T18:00:00Z" },
      ],
      conflict: {
        entries: [
          { role: "teacher", setting: "class", description: "Takes a break after an adult prompt" },
          { role: "caregiver", setting: "home", description: "Asks for a break independently" },
        ],
      },
    },
    { key: "social_interaction", description: null, sources: [] },
  ],
  supports: ["Movement break every 15 minutes", "Advance warning before transitions"],
  observedAt: "2026-09-15T10:00:00Z",
  learnerTaskEvidence: { tasksResponded: 4, bySkill: { emotional_awareness: 2, regulation: 2 } },
};

export const reportedCommunicationFixture: ReportedCommunication = {
  expressiveForms: ["spoken", "aac"],
  aacAvailable: true,
  bySetting: [
    { setting: "home", forms: ["spoken"], sourceRole: "parent" },
    { setting: "classroom", forms: ["spoken", "aac"], sourceRole: "teacher" },
  ],
};

/* --------------------------- Family view 2.0 ---------------------------- */

const policyBand = (bandLabel: string): MeasurementClaim => ({ ...measurementClaimFixture, bandLabel });

export const familyMathPlacementFixture: FamilyAcademicPlacementV2 = {
  subjectKey: "math",
  targetGrade: "7",
  currentIndependentLevel: "5",
  currentSupportedLevel: "5",
  currentInstructionalLevel: "5",
  confidence: null,
  evidenceSources: ["baseline"],
  calibration: "band",
  bandLabel: "4-6",
  exactGradeEquivalent: null,
  precisionReason: "no_validated_cut_scores",
  lastUpdatedAt: "2026-09-20T15:05:00.000Z",
  precision: policyBand("4-6"),
  estimate: { independentCount: 6, supportedCount: 2, evidenceCount: 8 },
  calibrationArtifact: null,
  evidence: { assessedAt: ASSESSED_AT, stale: false, staleSince: null, sufficiency: "provisional" },
  supportedEvidence: { conditionKeys: ["visual_model_shown"] },
  baselineArea: "math",
  source: "baseline",
  baselineScope: "in_blueprint",
};

export const familyReadingPlacementFixture: FamilyAcademicPlacementV2 = {
  subjectKey: "reading",
  targetGrade: "7",
  currentIndependentLevel: "4",
  currentSupportedLevel: "4",
  currentInstructionalLevel: "4",
  confidence: null,
  evidenceSources: ["baseline"],
  calibration: "band",
  bandLabel: "4",
  exactGradeEquivalent: null,
  precisionReason: "no_validated_cut_scores",
  lastUpdatedAt: "2026-09-20T15:05:00.000Z",
  precision: policyBand("4"),
  estimate: { independentCount: 5, supportedCount: 0, evidenceCount: 5 },
  calibrationArtifact: null,
  evidence: { assessedAt: ASSESSED_AT, stale: false, staleSince: null, sufficiency: "sufficient" },
  supportedEvidence: null,
  baselineArea: "ela",
  subdomain: "reading",
  source: "baseline",
  baselineScope: "in_blueprint",
};

/** A carried-forward legacy science placement: out of blueprint, never counted. */
export const familyLegacySciencePlacementFixture: FamilyAcademicPlacementV2 = {
  subjectKey: "science",
  targetGrade: "7",
  currentIndependentLevel: "6",
  currentSupportedLevel: "7",
  currentInstructionalLevel: "6",
  confidence: 0.75,
  evidenceSources: ["baseline"],
  calibration: "band",
  bandLabel: null,
  exactGradeEquivalent: null,
  precisionReason: "legacy_revision",
  lastUpdatedAt: "2026-05-02T09:00:00.000Z",
  precision: {
    kind: "legacy_uncalibrated",
    value: null,
    lower: null,
    upper: null,
    resolution: null,
    unit: null,
    bandLabel: null,
    storedPolicyLevel: "6",
    reason: "legacy_revision",
    artifact: null,
  },
  estimate: { independentCount: 0, supportedCount: 0, evidenceCount: 0 },
  calibrationArtifact: null,
  evidence: { assessedAt: null, stale: true, staleSince: "2026-07-31T09:00:00Z", sufficiency: "provisional" },
  supportedEvidence: null,
  baselineArea: null,
  source: "legacy",
  baselineScope: "out_of_blueprint",
};

export const familyLearningProfileViewV2Fixture: FamilyLearningProfileViewV2 = {
  familyViewVersion: "family-learning-profile/2.0",
  learnerId: LEARNER_ID,
  revisionId: REVISION_ID,
  profileVersion: 7,
  revisionReason: "baseline",
  exactEnrolledGrade: "7",
  normalizedAssessmentBand: "7",
  targetCurriculumGrade: "7",
  curriculumFramework: "AIVO",
  assessmentMethod: "adaptive-baseline-2pl/elo-sgd-3pl/1.0.0",
  calibrationVersion: "baseline-core@v2.0.0",
  academicPlacements: [familyMathPlacementFixture, familyReadingPlacementFixture, familyLegacySciencePlacementFixture],
  accessProfile: { readingAccessLevel: "4", responseMode: "touch", audioSupportRequired: true },
  accommodations: [],
  prerequisiteGaps: [],
  communicationProfile: communicationProfileFixture,
  reportedCommunication: reportedCommunicationFixture,
  selProfile: selProfileFixture,
  regulationSupports: ["Movement break every 15 minutes"],
  strengths: ["Pattern spotting"],
  interestsAndMotivators: ["Trains"],
  evidenceSufficiency: [],
  contradictions: [],
  missingEvidence: [],
  fieldProvenanceSummary: {},
  evidenceProvenance: [],
  createdAt: "2026-09-20T15:05:00.000Z",
  effectiveAt: "2026-09-20T15:05:00.000Z",
  guardianReviewStatus: "pending",
  guardianAcknowledgement: null,
  professionalReviewStatus: "not_required",
  newerPendingRevision: null,
  assessment: { assessedAt: ASSESSED_AT, startedAt: "2026-09-20T14:30:00Z" },
  discovery: completeDiscoveryBundleCoverageFixture,
  newerRevisions: { newestPending: null, newerNonGoverningCount: 0 },
  authorization: { audience: "guardian", fingerprint: "a3f19c07d2b845e6" },
};

/* --------------------------- Placement areas --------------------------- */

/**
 * The 2.1 rows for the family view above, served from baseline-core@v2.0.0
 * (math, reading, writing, science, social_studies, sel): the five Discovery
 * subjects from the complete coverage (reading and writing each from its own
 * subdomain), science from its own placement, social studies reported with
 * no placement yet. No other subject has a row (no items, no placement).
 */
export const placementAreasFixture: PlacementAreas = {
  version: "placement-areas/1",
  servedBank: { bankId: "baseline-core", bankVersion: "v2.0.0" },
  areas: [
    { subject: "math", discoveryArea: "math", state: "provisional", reason: "stopped_stable", placementSubjectKey: "math" },
    {
      subject: "reading",
      discoveryArea: "ela",
      subdomain: "reading",
      state: "sufficient",
      reason: "stopped_precise",
      placementSubjectKey: "reading",
    },
    {
      subject: "writing",
      discoveryArea: "ela",
      subdomain: "writing",
      state: "insufficient",
      reason: "finalized_early",
      placementSubjectKey: null,
    },
    { subject: "science", discoveryArea: null, state: "provisional", reason: "placement_evidence", placementSubjectKey: "science" },
    { subject: "social-studies", discoveryArea: null, state: "not_started", reason: "no_placement_yet", placementSubjectKey: null },
    { subject: "speech", discoveryArea: "speech", state: "provisional", reason: "external_evidence_governed", placementSubjectKey: null },
    { subject: "social", discoveryArea: "sel", state: "sufficient", reason: "learner_and_adult_evidence", placementSubjectKey: null },
  ],
};

/** The same view as a 2.1 server serves it: every 2.0 field unchanged, plus `placementAreas`. */
export const familyLearningProfileViewV2_1Fixture: FamilyLearningProfileViewV2_1 = {
  ...familyLearningProfileViewV2Fixture,
  familyViewVersion: "family-learning-profile/2.1",
  placementAreas: placementAreasFixture,
};

/* ---------------------------- Care-team view ---------------------------- */

/** Teacher: class target + instructional start; ELA start withheld because writing is insufficient. */
export const roleScopedPlacementSummaryFixture: RoleScopedPlacementSummary = {
  role: "teacher",
  learnerLabel: "Sam",
  revisionId: REVISION_ID,
  profileVersion: 7,
  approvedAt: "2026-09-20T15:05:00Z",
  areas: [
    {
      key: "math",
      classTarget: "7",
      instructionalStart: "5",
      supports: ["Visual models"],
      evidence: { assessedAt: ASSESSED_AT, state: "provisional" },
    },
    {
      key: "ela",
      classTarget: "7",
      instructionalStart: null,
      supports: ["Directions read aloud"],
      evidence: { assessedAt: ASSESSED_AT, state: "insufficient" },
    },
    {
      key: "speech",
      classTarget: null,
      instructionalStart: null,
      supports: ["Extra processing time"],
      evidence: { assessedAt: "2026-09-18T14:00:00Z", state: "provisional" },
    },
    {
      key: "sel",
      classTarget: null,
      instructionalStart: null,
      supports: ["Movement break every 15 minutes"],
      evidence: { assessedAt: "2026-09-15T10:00:00Z", state: "sufficient" },
    },
  ],
  communication: {
    dimensions: [
      { key: "receptive", level: "follows_multi_step_directions_with_visuals" },
      { key: "classroom_demands", level: "needs_processing_time" },
    ],
    accessMode: "speech_with_aac_backup",
    measureId: "aivo-slp-classroom-communication",
  },
  sel: { supports: ["Movement break every 15 minutes"], strengths: ["Names feelings with a visual scale"] },
  readingDemand: "4",
  omitted: ["independent_vs_supported", "guardian_notes", "evidence_provenance"],
  authorization: { audience: "teacher", fingerprint: "5be0cd19a3f19c07" },
};

/** Caregiver: supports-only in v1 — academic levels omitted and absent. */
export const caregiverPlacementSummaryFixture: RoleScopedPlacementSummary = {
  ...roleScopedPlacementSummaryFixture,
  role: "caregiver",
  areas: roleScopedPlacementSummaryFixture.areas.map((a) => ({
    ...a,
    classTarget: null,
    instructionalStart: null,
  })),
  communication: null,
  sel: { supports: ["Movement break every 15 minutes"], strengths: null },
  readingDemand: null,
  omitted: [
    "academic_levels",
    "independent_vs_supported",
    "guardian_notes",
    "evidence_provenance",
    "sel_skills",
    "communication_dimensions",
    "clinical_supports",
  ],
  authorization: { audience: "caregiver", fingerprint: "0e5c7b19d2a4f683" },
};

/* ------------------------- Instructional context ------------------------ */

const grade7MathContextBody: Omit<SubjectInstructionalContext, "fingerprint"> = {
  contractVersion: "instructional-context/1",
  governedProfileRevisionId: REVISION_ID,
  profileVersion: 7,
  subjectRequested: "math",
  subjectCanonical: "math",
  area: "math",
  subdomain: null,
  classObjective: { enrolledGrade: "7", targetCurriculumGrade: "7", curriculumFramework: "AIVO" },
  academic: {
    state: "provisional",
    independentBand: "5",
    supportedBand: "5",
    instructionalBand: "5",
    claimKind: "policy_band",
    assessedAt: ASSESSED_AT,
    sufficiency: "provisional",
  },
  operational: {
    deliveryBand: "5",
    deliveryBandSource: "subject_placement",
    readingDemandBand: "4",
    languageComplexity: "5",
    policyVersion: "delivery-policy/1",
  },
  access: {
    supports: ["directions_read_aloud", "visual_models"],
    responseModes: ["touch"],
    audioSupport: true,
    accessPlan: {
      languageComplexity: "5",
      readingDemand: "4",
      visualSupport: "moderate",
      audioSupport: true,
      responseMode: "touch",
      choiceCount: 3,
      stepSize: "small",
      examplesRequired: 2,
      hintPolicy: "after_first_error",
      promptHierarchy: ["visual_model", "worked_example"],
      breakPolicy: "standard",
      estimatedSessionLengthMinutes: 15,
      scaffoldLevel: "moderate",
    },
  },
  communication: { state: "not_assessed", accessMode: null, supports: [] },
  sel: {
    state: "evidenced",
    supports: ["Movement break every 15 minutes", "Advance warning before transitions"],
    strengths: ["Names feelings with a visual scale"],
  },
  missingEvidence: ["ela.writing", "speech"],
};

/**
 * Grade-7 learner, Math at a provisional policy band 5 (class objective stays
 * 7; reading demand 4). Byte-equal to the `g7-math-band5` golden case.
 */
const { contractVersion: grade7MathContractVersion, ...grade7MathContextFields } = grade7MathContextBody;
export const subjectInstructionalContextFixture: SubjectInstructionalContext = {
  contractVersion: grade7MathContractVersion,
  fingerprint: computeInstructionalContextFingerprint(grade7MathContextBody),
  ...grade7MathContextFields,
};
