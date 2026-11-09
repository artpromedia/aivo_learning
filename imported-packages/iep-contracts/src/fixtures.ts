/**
 * Golden fixtures for the IEP contracts, built on one coherent FICTIONAL
 * learner case: Jordan Martinez, grade 4, Kennedy Elementary (Riverbend
 * Unified), eligibility "Specific Learning Disability" entered by the IEP
 * team. Every id is a deterministic fake UUID and every timestamp is a fixed
 * constant: fixtures must be byte-stable so contract compatibility tests are
 * deterministic.
 *
 * Honest non-success states are represented on purpose (a goal with
 * insufficient data, an excluded observation, a provider-cancelled session
 * with a make-up obligation, an invalid PWN, an uncited agent response) —
 * negative fixtures exist so the release gates can be proven to fire.
 */

import type {
  IepGoal,
  IepGoalMeasurementPlan,
  IepGoalObservation,
  IepGoalProgressSnapshot,
  IepPlan,
  IepPresentLevel,
  IepProgressReport,
  IepVersion,
} from "./domain-core.js";
import type {
  IepServiceDelivery,
  IepServicePrescription,
} from "./domain-supports.js";
import type {
  IepComplianceResult,
  IepConsent,
  IepExcusal,
  IepMeeting,
  IepMigrationReceipt,
  IepPriorWrittenNotice,
  IepRecommendation,
  IepSignature,
  IepSourceDocument,
  IepTeamMembership,
} from "./domain-process.js";
import type {
  AddGoalPatch,
  UpdateGoalTargetPatch,
  UpdateServicePrescriptionPatch,
} from "./patches.js";
import type { AgentTurnRequest, AgentTurnResponse } from "./agent.js";
import { IEP_CONTRACTS_VERSION } from "./version.js";

/* --------------------------- Deterministic ids --------------------------- */

const u = (n: number): string =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

const sha = (pair: string): string => pair.repeat(32);

const TENANT = u(0x01);
const DISTRICT = u(0x02);
const SCHOOL = u(0x03);
const LEARNER = u(0x04);
const PLAN = u(0x05);
const VERSION_ACTIVE = u(0x06);
const VERSION_DRAFT = u(0x07);
const GOAL_READING = u(0x08);
const GOAL_WRITING = u(0x09);
const GOAL_SELF_ADVOCACY = u(0x0a);
const MPLAN_READING = u(0x0b);
const MPLAN_WRITING = u(0x0c);
const MPLAN_SELF_ADVOCACY = u(0x0d);
const OBS_READING_INDEPENDENT = u(0x0e);
const OBS_READING_SUPPORTED = u(0x0f);
const OBS_EXCLUDED = u(0x10);
const OBS_ORIGINAL = u(0x11);
const OBS_CORRECTION = u(0x12);
const SNAP_READING = u(0x13);
const SNAP_WRITING = u(0x14);
const SNAP_SELF_ADVOCACY = u(0x15);
const PROGRESS_REPORT = u(0x16);
const RX_READING = u(0x17);
const RX_SPEECH = u(0x18);
const DELIVERY_DONE = u(0x19);
const DELIVERY_CANCELLED = u(0x1a);
const MEETING = u(0x1b);
const PARTICIPANT_GEN_ED = u(0x1c);
const EXCUSAL = u(0x1d);
const NOTICE_PWN = u(0x1e);
const PWN_VALID = u(0x1f);
const PWN_INVALID = u(0x20);
const CONSENT_GRANTED = u(0x21);
const CONSENT_DECLINED = u(0x22);
const SIGNATURE = u(0x23);
const MEMBERSHIP_CASE_MANAGER = u(0x24);
const MEMBERSHIP_PARENT = u(0x25);
const RECOMMENDATION = u(0x26);
const COMPLIANCE_RESULT = u(0x27);
const COMPLIANCE_PACK = u(0x28);
const COMPLIANCE_PACK_VERSION = u(0x29);
const SOURCE_DOCUMENT = u(0x2a);
const EXTRACTION_RUN = u(0x2b);
const MIGRATION_RECEIPT = u(0x2c);
const MIGRATION_RUN = u(0x2d);
const PRESENT_LEVEL = u(0x2e);
const EVIDENCE_SNAPSHOT = u(0x2f);
const CASE_MANAGER = u(0x30);
const PARENT = u(0x31);
const GEN_ED_TEACHER = u(0x32);
const SPECIAL_ED_TEACHER = u(0x33);
const SLP = u(0x34);
const PSYCHOLOGIST = u(0x35);
const DISTRICT_ADMIN = u(0x36);
const READING_SPECIALIST = u(0x37);
const AGENT_SESSION = u(0x38);
const AGENT_TURN = u(0x39);
const WRITTEN_INPUT_DOC = u(0x3a);
const PARENT_AGREEMENT_DOC = u(0x3b);
const ASSESSMENT_EVIDENCE = u(0x3c);

const HASH_V12 = sha("12");
const HASH_V13 = sha("13");
const HASH_SNAPSHOT = sha("e5");
const HASH_REPORT = sha("2e");
const HASH_SOURCE_DOC = sha("d0");
const HASH_SOURCE_ROW = sha("5d");
const HASH_EXPORT_IEPS = sha("f1");
const HASH_EXPORT_GOALS = sha("f2");
const DIGEST_TOOL_A = sha("a7");
const DIGEST_TOOL_B = sha("a8");

const NOW = "2026-05-01T09:00:00Z";

const learnerScope = {
  tenantId: TENANT,
  districtId: DISTRICT,
  schoolId: SCHOOL,
  learnerId: LEARNER,
};

const legalRecord = {
  createdAt: "2025-10-01T14:00:00Z",
  createdBy: CASE_MANAGER,
  source: "human_entry",
  dataClassification: "iep_legal_record",
  retentionClass: "legal_record_retention",
} as const;

const evidenceRecord = {
  createdAt: "2026-04-24T15:30:00Z",
  createdBy: SPECIAL_ED_TEACHER,
  source: "human_entry",
  dataClassification: "evaluation_material",
  retentionClass: "evidence_retention",
} as const;

/* ------------------------------ Plan & versions -------------------------- */

export const planFixture: IepPlan = {
  ...legalRecord,
  ...learnerScope,
  id: PLAN,
  lifecycleState: "amendment_proposed",
  activeVersionId: VERSION_ACTIVE,
  effectivePeriod: { start: "2025-10-01" },
  annualReviewDue: "2026-09-30",
  reevaluationDue: "2028-09-30",
  eligibilityDecision: {
    primaryCategory: "Specific Learning Disability",
    decidedAt: "2023-10-05",
    enteredBy: PSYCHOLOGIST,
  },
  compliancePackVersionId: COMPLIANCE_PACK_VERSION,
};

export const activeVersionFixture: IepVersion = {
  ...legalRecord,
  ...learnerScope,
  id: VERSION_ACTIVE,
  planId: PLAN,
  versionNumber: 12,
  state: "active",
  contentHash: HASH_V12,
  evidenceSnapshotId: EVIDENCE_SNAPSHOT,
  evidenceSnapshotHash: HASH_SNAPSHOT,
  effectivePeriod: { start: "2025-10-01" },
  reason: "annual_review",
  activatedAt: "2025-10-01T14:00:00Z",
};

export const draftVersionFixture: IepVersion = {
  ...legalRecord,
  ...learnerScope,
  id: VERSION_DRAFT,
  createdAt: NOW,
  planId: PLAN,
  versionNumber: 13,
  state: "draft",
  contentHash: HASH_V13,
  evidenceSnapshotId: EVIDENCE_SNAPSHOT,
  evidenceSnapshotHash: HASH_SNAPSHOT,
  amendmentOfVersionId: VERSION_ACTIVE,
  reason: "amendment",
};

/* ----------------------------- Present level ----------------------------- */

export const presentLevelFixture: IepPresentLevel = {
  ...legalRecord,
  ...learnerScope,
  id: PRESENT_LEVEL,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  area: "reading",
  narrative:
    "Jordan decodes grade-level text fluently but answers inferential comprehension questions at 45% accuracy on fall benchmark probes, well below the 4th-grade expectation.",
  generalCurriculumImpact:
    "Limited comprehension of grade-level text affects Jordan's independent access to science and social studies materials.",
  strengths: ["strong decoding and fluency", "engages readily with graphic organizers"],
  needs: ["inferential comprehension strategies", "self-monitoring while reading"],
  parentInput: "Jordan avoids reading aloud at home but enjoys audiobooks.",
  learnerInput: "I like stories but the questions are hard.",
  evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
};

/* --------------------------------- Goals --------------------------------- */

export const readingGoalFixture: IepGoal = {
  ...legalRecord,
  ...learnerScope,
  id: GOAL_READING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  statement:
    "Given a 4th-grade passage read independently, Jordan will answer literal and inferential comprehension questions with 80% accuracy across three consecutive weekly probes by the annual review date.",
  domain: "reading_comprehension",
  standardRefs: [
    {
      framework: "CCSS-ELA",
      code: "RL.4.1",
      description: "Refer to details and examples when drawing inferences from a text.",
    },
  ],
  skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "reading.comprehension.inference" }],
  baselineStatement:
    "Fall benchmark probes: 45% accuracy on comprehension questions over grade-level passages.",
  targetStatement:
    "80% accuracy on comprehension questions across three consecutive weekly probes.",
  measurementPlanId: MPLAN_READING,
  objectivesRequired: false,
  evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
};

export const writingGoalFixture: IepGoal = {
  ...legalRecord,
  ...learnerScope,
  id: GOAL_WRITING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  statement:
    "Given a narrative writing prompt and a planning template, Jordan will compose a multi-paragraph draft scoring level 5 on the district 8-level written expression rubric by the annual review date.",
  domain: "written_expression",
  standardRefs: [{ framework: "CCSS-ELA", code: "W.4.3" }],
  skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "writing.narrative.organization" }],
  baselineStatement:
    "Fall writing samples score level 2 of 8 on the district written expression rubric.",
  targetStatement: "Level 5 of 8 on the district written expression rubric.",
  measurementPlanId: MPLAN_WRITING,
  objectivesRequired: false,
  evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
};

export const selfAdvocacyGoalFixture: IepGoal = {
  ...legalRecord,
  ...learnerScope,
  id: GOAL_SELF_ADVOCACY,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  statement:
    "Across school settings, Jordan will independently request a help session, clarification, or an accommodation at least 5 times per week by the annual review date.",
  domain: "self_advocacy",
  standardRefs: [],
  skillRefs: [{ skillGraphId: "sel-graph-2026", skillId: "self_advocacy.requesting_support" }],
  baselineStatement: "Jordan independently requests support about once per week.",
  targetStatement: "At least 5 independent support requests per week.",
  measurementPlanId: MPLAN_SELF_ADVOCACY,
  objectivesRequired: false,
  evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
};

/* --------------------------- Measurement plans --------------------------- */

export const readingMeasurementPlanFixture: IepGoalMeasurementPlan = {
  ...legalRecord,
  ...learnerScope,
  id: MPLAN_READING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_READING,
  planVersion: 3,
  skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "reading.comprehension.inference" }],
  standardRefs: [{ framework: "CCSS-ELA", code: "RL.4.1" }],
  instrument: "district comprehension probe set G4-B",
  metricType: "percent_correct",
  unit: "%",
  direction: "increase",
  baseline: { value: 45, asOf: "2025-09-15", note: "fall benchmark, three probes" },
  target: { value: 80, by: "2026-09-15" },
  expectedTrajectory: [
    { at: "2026-01-15", value: 58 },
    { at: "2026-05-15", value: 70 },
  ],
  decisionRule: {
    kind: "three_consecutive_below_aimline",
    params: { consecutivePoints: 3, aimlineSource: "expected_trajectory" },
  },
  cadence: { period: "weekly", perPeriod: 2 },
  settings: ["resource room", "general education classroom"],
  responsibleCollector: { personId: SPECIAL_ED_TEACHER, role: "special_education_teacher" },
  minimumObservations: 6,
  channels: ["independent", "supported"],
  generalizationSettings: ["science class"],
  dataQualityRules: ["probe administered per script", "no rereading of questions aloud"],
  approvedByTeamAt: "2025-10-01T14:00:00Z",
  effectivePeriod: { start: "2025-10-01" },
};

export const writingMeasurementPlanFixture: IepGoalMeasurementPlan = {
  ...legalRecord,
  ...learnerScope,
  id: MPLAN_WRITING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_WRITING,
  planVersion: 1,
  skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "writing.narrative.organization" }],
  standardRefs: [{ framework: "CCSS-ELA", code: "W.4.3" }],
  instrument: "district written expression rubric (8 levels)",
  metricType: "rubric_level",
  unit: "rubric level (1-8)",
  direction: "increase",
  baseline: { value: 2, asOf: "2025-09-15" },
  target: { value: 5, by: "2026-09-15" },
  expectedTrajectory: [{ at: "2026-03-15", value: 3 }],
  decisionRule: { kind: "four_point_trend", params: { points: 4, window: "most_recent" } },
  cadence: { period: "monthly", perPeriod: 1 },
  settings: ["general education classroom"],
  responsibleCollector: { personId: GEN_ED_TEACHER, role: "general_education_teacher" },
  minimumObservations: 4,
  channels: ["independent"],
  generalizationSettings: [],
  dataQualityRules: ["double-scored by two raters each quarter"],
  approvedByTeamAt: "2025-10-01T14:00:00Z",
  effectivePeriod: { start: "2025-10-01" },
};

export const selfAdvocacyMeasurementPlanFixture: IepGoalMeasurementPlan = {
  ...legalRecord,
  ...learnerScope,
  id: MPLAN_SELF_ADVOCACY,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_SELF_ADVOCACY,
  planVersion: 2,
  skillRefs: [{ skillGraphId: "sel-graph-2026", skillId: "self_advocacy.requesting_support" }],
  standardRefs: [],
  instrument: "weekly frequency tally card",
  metricType: "frequency",
  unit: "requests/week",
  direction: "increase",
  baseline: { value: 1, asOf: "2025-09-15" },
  target: { value: 5, by: "2026-09-15" },
  expectedTrajectory: [
    { at: "2026-01-15", value: 3 },
    { at: "2026-05-15", value: 4 },
  ],
  decisionRule: { kind: "two_week_median_vs_aimline", params: { windowWeeks: 2 } },
  cadence: { period: "weekly", perPeriod: 1 },
  settings: ["all school settings"],
  responsibleCollector: { personId: CASE_MANAGER, role: "case_manager" },
  minimumObservations: 4,
  channels: ["independent"],
  generalizationSettings: ["cafeteria", "specials"],
  dataQualityRules: ["tally reviewed with Jordan each Friday"],
  approvedByTeamAt: "2025-10-01T14:00:00Z",
  effectivePeriod: { start: "2025-10-01" },
};

/* ------------------------------ Observations ----------------------------- */

const readingObservationBase = {
  ...evidenceRecord,
  ...learnerScope,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_READING,
  measurementPlanId: MPLAN_READING,
  measurementPlanVersion: 3,
  sourceKind: "probe" as const,
  instrument: "district comprehension probe set G4-B",
  skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "reading.comprehension.inference" }],
  observerId: SPECIAL_ED_TEACHER,
  observerRole: "special_education_teacher",
  setting: "resource room",
  accessBarriers: [] as string[],
  quality: "high" as const,
};

export const readingObservationFixture: IepGoalObservation = {
  ...readingObservationBase,
  id: OBS_READING_INDEPENDENT,
  channel: "independent",
  value: { raw: 62, numerator: 31, denominator: 50 },
  observedAt: "2026-04-24T15:00:00Z",
  sourceEventId: "probe:2026-04-24:g4b:jordan:independent",
};

export const readingObservationSupportedFixture: IepGoalObservation = {
  ...readingObservationBase,
  id: OBS_READING_SUPPORTED,
  channel: "supported",
  supportDetail: "graphic organizer and pre-taught vocabulary",
  value: { raw: 78, numerator: 39, denominator: 50 },
  observedAt: "2026-04-24T15:20:00Z",
  sourceEventId: "probe:2026-04-24:g4b:jordan:supported",
};

/** Excluded from computation, visible with its reason — never silently dropped. */
export const excludedObservationFixture: IepGoalObservation = {
  ...readingObservationBase,
  id: OBS_EXCLUDED,
  createdAt: "2026-04-10T15:30:00Z",
  channel: "independent",
  value: { raw: 30, numerator: 6, denominator: 20 },
  observedAt: "2026-04-10T15:00:00Z",
  sourceEventId: "probe:2026-04-10:g4b:jordan:independent",
  excluded: {
    reason: "Probe interrupted by fire drill after item 9; partial administration.",
    by: SPECIAL_ED_TEACHER,
    at: "2026-04-10T16:00:00Z",
  },
};

/** Superseded by a correction; preserved, never overwritten. */
export const originalObservationFixture: IepGoalObservation = {
  ...readingObservationBase,
  id: OBS_ORIGINAL,
  createdAt: "2026-04-17T15:30:00Z",
  channel: "independent",
  value: { raw: 48, numerator: 24, denominator: 50 },
  observedAt: "2026-04-17T15:00:00Z",
  sourceEventId: "probe:2026-04-17:g4b:jordan:independent",
  supersededById: OBS_CORRECTION,
};

/** Correction with lineage back to the row it corrects. */
export const correctionObservationFixture: IepGoalObservation = {
  ...readingObservationBase,
  id: OBS_CORRECTION,
  createdAt: "2026-04-18T09:00:00Z",
  channel: "independent",
  value: { raw: 58, numerator: 29, denominator: 50 },
  observedAt: "2026-04-17T15:00:00Z",
  sourceEventId: "probe:2026-04-17:g4b:jordan:independent:correction",
  correctionOfId: OBS_ORIGINAL,
  correctionReason: "Transcription error: probe sheet shows 29 correct, not 24.",
};

/* --------------------------- Progress snapshots -------------------------- */

const snapshotRecord = {
  createdAt: "2026-04-30T18:00:00Z",
  createdBy: CASE_MANAGER,
  source: "system",
  dataClassification: "evaluation_material",
  retentionClass: "evidence_retention",
} as const;

export const readingProgressSnapshotFixture: IepGoalProgressSnapshot = {
  ...snapshotRecord,
  ...learnerScope,
  id: SNAP_READING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_READING,
  measurementPlanId: MPLAN_READING,
  measurementPlanVersion: 3,
  computedAt: "2026-04-30T18:00:00Z",
  status: "on_track",
  currentLevel: {
    independent: { value: 62, asOf: "2026-04-24T15:00:00Z" },
    supported: { value: 78, asOf: "2026-04-24T15:20:00Z" },
  },
  trend: {
    independent: { slopePerWeek: 0.9, observationCount: 6 },
    supported: { slopePerWeek: 0.7, observationCount: 3 },
  },
  expectedValueNow: 61,
  sufficiency:
    "Nine included observations across six weeks on plan v3 — sufficient for a trend claim under the plan's decision rule.",
  observationCount: 9,
  includedObservationIds: [
    OBS_READING_INDEPENDENT,
    OBS_READING_SUPPORTED,
    OBS_CORRECTION,
    u(0x50),
    u(0x51),
    u(0x52),
    u(0x53),
    u(0x54),
    u(0x55),
  ],
  excludedObservationIds: [OBS_EXCLUDED],
  generalization: { settings: ["science class"], demonstratedIn: [] },
  dataFreshAsOf: "2026-04-24T15:20:00Z",
  decisionTrace: { rule: "three_consecutive_below_aimline", fired: [] },
};

/** Insufficient data blocks any trend claim — an honest first-class status. */
export const writingProgressSnapshotFixture: IepGoalProgressSnapshot = {
  ...snapshotRecord,
  ...learnerScope,
  id: SNAP_WRITING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_WRITING,
  measurementPlanId: MPLAN_WRITING,
  measurementPlanVersion: 1,
  computedAt: "2026-04-30T18:00:00Z",
  status: "insufficient_data",
  currentLevel: { independent: { value: 3, asOf: "2026-03-20T16:00:00Z" } },
  trend: { independent: null },
  sufficiency:
    "Two rubric-scored samples — below the plan's four-observation minimum; no trend claim is possible.",
  observationCount: 2,
  includedObservationIds: [u(0x56), u(0x57)],
  excludedObservationIds: [],
  dataFreshAsOf: "2026-03-20T16:00:00Z",
  decisionTrace: { rule: "four_point_trend", fired: ["insufficient_observations"] },
};

export const selfAdvocacyProgressSnapshotFixture: IepGoalProgressSnapshot = {
  ...snapshotRecord,
  ...learnerScope,
  id: SNAP_SELF_ADVOCACY,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  goalId: GOAL_SELF_ADVOCACY,
  measurementPlanId: MPLAN_SELF_ADVOCACY,
  measurementPlanVersion: 2,
  computedAt: "2026-04-30T18:00:00Z",
  status: "on_track",
  currentLevel: { independent: { value: 4, asOf: "2026-04-24T20:00:00Z" } },
  trend: { independent: { slopePerWeek: 0.25, observationCount: 8 } },
  expectedValueNow: 4,
  sufficiency:
    "Eight weekly tallies on plan v2 — sufficient for the two-week-median decision rule.",
  observationCount: 8,
  includedObservationIds: [u(0x58), u(0x59), u(0x5a), u(0x5b), u(0x5c), u(0x5d), u(0x5e), u(0x5f)],
  excludedObservationIds: [],
  dataFreshAsOf: "2026-04-24T20:00:00Z",
  decisionTrace: { rule: "two_week_median_vs_aimline", fired: [] },
};

/* ----------------------------- Progress report --------------------------- */

export const progressReportFixture: IepProgressReport = {
  ...legalRecord,
  ...learnerScope,
  id: PROGRESS_REPORT,
  createdAt: "2026-04-30T19:00:00Z",
  source: "system",
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  reportingPeriod: { start: "2026-03-01", end: "2026-04-30", label: "Spring interim" },
  goals: [
    {
      goalId: GOAL_READING,
      measurementPlanId: MPLAN_READING,
      measurementPlanVersion: 3,
      progressSnapshotId: SNAP_READING,
      status: "on_track",
      narrative:
        "Independent comprehension accuracy reached 62% on the 2026-04-24 probe (78% with supports), tracking the aimline toward the 80% target.",
      narrativeProvenance: "ai_summary",
      evidence: [
        { evidenceId: OBS_READING_INDEPENDENT, kind: "goal_observation" },
        { evidenceId: OBS_READING_SUPPORTED, kind: "goal_observation" },
      ],
    },
    {
      goalId: GOAL_WRITING,
      measurementPlanId: MPLAN_WRITING,
      measurementPlanVersion: 1,
      progressSnapshotId: SNAP_WRITING,
      status: "insufficient_data",
      narrative:
        "Only two rubric-scored samples were collected this period; the team will add two scored samples before any trend statement can be made.",
      narrativeProvenance: "team",
      evidence: [],
    },
    {
      goalId: GOAL_SELF_ADVOCACY,
      measurementPlanId: MPLAN_SELF_ADVOCACY,
      measurementPlanVersion: 2,
      progressSnapshotId: SNAP_SELF_ADVOCACY,
      status: "on_track",
      narrative:
        "Jordan independently requested support 4 times per week on average, up from 1 at baseline.",
      narrativeProvenance: "ai_summary",
      evidence: [{ evidenceId: u(0x58), kind: "team_observation" }],
    },
  ],
  serviceFidelityContext: [
    {
      servicePrescriptionId: RX_READING,
      prescribedMinutes: 2025,
      deliveredMinutes: 1890,
      missedSessions: 3,
      makeupOwed: 2,
    },
    {
      servicePrescriptionId: RX_SPEECH,
      prescribedMinutes: 540,
      deliveredMinutes: 540,
      missedSessions: 0,
      makeupOwed: 0,
    },
  ],
  reviewedBy: CASE_MANAGER,
  releasedBy: CASE_MANAGER,
  releasedAt: "2026-05-01T08:00:00Z",
  deliveryMethod: "family portal",
  language: "en",
  translation: "not_required",
  contentHash: HASH_REPORT,
};

/* -------------------------------- Services ------------------------------- */

export const readingServicePrescriptionFixture: IepServicePrescription = {
  ...legalRecord,
  ...learnerScope,
  id: RX_READING,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  serviceType: "specialized reading instruction",
  category: "special_education",
  providerRole: "reading_specialist",
  providerId: READING_SPECIALIST,
  frequency: { count: 5, period: "weekly" },
  sessionMinutes: 45,
  location: "resource room",
  groupSize: "small_group",
  startDate: "2025-10-01",
  endDate: "2026-09-30",
  goalIds: [GOAL_READING, GOAL_WRITING],
  evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
};

export const speechServicePrescriptionFixture: IepServicePrescription = {
  ...legalRecord,
  ...learnerScope,
  id: RX_SPEECH,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  serviceType: "speech-language therapy",
  category: "related_service",
  providerRole: "speech_language_pathologist",
  providerId: SLP,
  frequency: { count: 2, period: "weekly" },
  sessionMinutes: 30,
  location: "speech room",
  groupSize: "small_group",
  startDate: "2025-10-01",
  endDate: "2026-09-30",
  goalIds: [GOAL_SELF_ADVOCACY],
  evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
};

export const deliveredSessionFixture: IepServiceDelivery = {
  ...legalRecord,
  ...learnerScope,
  id: DELIVERY_DONE,
  createdAt: "2026-04-21T16:00:00Z",
  createdBy: READING_SPECIALIST,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  servicePrescriptionId: RX_READING,
  providerId: READING_SPECIALIST,
  scheduledFor: "2026-04-21T14:00:00Z",
  outcome: "delivered",
  deliveredMinutes: 45,
  learnerAttended: true,
  providerAttended: true,
  makeupRequired: false,
  note: "Inference strategy practice with paired passages.",
  goalIds: [GOAL_READING],
  sourceEventId: "svc:2026-04-21:rx-reading:jordan",
};

/** Provider-cancelled sessions ALWAYS create a make-up obligation. */
export const cancelledSessionFixture: IepServiceDelivery = {
  ...legalRecord,
  ...learnerScope,
  id: DELIVERY_CANCELLED,
  createdAt: "2026-04-23T16:00:00Z",
  createdBy: READING_SPECIALIST,
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  servicePrescriptionId: RX_READING,
  providerId: READING_SPECIALIST,
  scheduledFor: "2026-04-23T14:00:00Z",
  outcome: "missed_provider_cancelled",
  deliveredMinutes: 0,
  learnerAttended: false,
  providerAttended: false,
  cancellationReason: "Provider absence; no qualified substitute available.",
  makeupRequired: true,
  goalIds: [GOAL_READING],
  sourceEventId: "svc:2026-04-23:rx-reading:jordan",
};

/* -------------------------------- Meetings ------------------------------- */

export const amendmentMeetingFixture: IepMeeting = {
  ...legalRecord,
  ...learnerScope,
  id: MEETING,
  createdAt: "2026-04-10T09:00:00Z",
  planId: PLAN,
  meetingType: "amendment",
  purpose: "Consider increasing specialized reading session length based on spring progress data.",
  proposedTimes: ["2026-04-28T20:00:00Z", "2026-04-29T21:00:00Z"],
  agreedTime: "2026-04-29T21:00:00Z",
  timezone: "America/Chicago",
  location: { kind: "hybrid", detail: "Kennedy Elementary conference room B / district video link" },
  requiredRoles: [
    "parent_guardian",
    "general_education_teacher",
    "special_education_teacher",
    "lea_representative",
  ],
  interpreter: { language: "es", status: "confirmed" },
  parentLanguage: "es",
  agenda: [
    { item: "Review reading comprehension progress data", decisionNeeded: false },
    { item: "Consider 45→60 minute session change", decisionNeeded: true },
  ],
  documentIds: [SOURCE_DOCUMENT],
  decisions: [
    {
      subject: "Specialized reading session length",
      decision: "Adopt 60-minute sessions effective 2026-05-15, pending parent consent.",
      decidedAt: "2026-04-29T21:40:00Z",
      recordedBy: CASE_MANAGER,
    },
  ],
  unresolvedIssues: [],
  followUpTaskIds: [],
  noticeIds: [NOTICE_PWN],
  resultingVersionId: VERSION_DRAFT,
  pwnNoticeId: NOTICE_PWN,
  status: "held",
};

/** Excusal of a required member whose area is not discussed, with parent agreement. */
export const meetingExcusalFixture: IepExcusal = {
  ...legalRecord,
  ...learnerScope,
  id: EXCUSAL,
  createdAt: "2026-04-20T09:00:00Z",
  meetingId: MEETING,
  participantId: PARTICIPANT_GEN_ED,
  role: "general_education_teacher",
  areaDiscussed: false,
  parentAgreementDocumentId: PARENT_AGREEMENT_DOC,
  writtenInputDocumentId: WRITTEN_INPUT_DOC,
  state: "parent_agreed",
};

/* ----------------------------------- PWN ---------------------------------- */

export const validPwnFixture: IepPriorWrittenNotice = {
  ...legalRecord,
  ...learnerScope,
  id: PWN_VALID,
  createdAt: "2026-04-30T10:00:00Z",
  noticeId: NOTICE_PWN,
  planId: PLAN,
  linkedVersionId: VERSION_DRAFT,
  linkedRecommendationId: RECOMMENDATION,
  action: {
    kind: "proposed",
    description:
      "Increase specialized reading instruction from 45 to 60 minutes per session, five sessions per week, in the resource room.",
  },
  explanation:
    "Independent comprehension accuracy is rising but remains below the aimline midpoint, and three provider-cancelled sessions reduced delivered minutes this period.",
  evidenceReliedUpon: [
    { evidenceId: OBS_READING_INDEPENDENT, kind: "goal_observation" },
    { evidenceId: PROGRESS_REPORT, kind: "progress_report" },
    { evidenceId: DELIVERY_CANCELLED, kind: "service_delivery" },
  ],
  proceduralSafeguardsStatement:
    "You are protected by the procedural safeguards of IDEA; a copy of the Procedural Safeguards Notice accompanies this notice in your language.",
  assistanceResources: [
    "State Parent Training and Information Center",
    "Riverbend Unified family liaison office",
  ],
  optionsConsidered: [
    {
      option: "Keep the current 45-minute session length",
      rejectedReason: "Delivered minutes and trajectory are below the plan aimline midpoint.",
    },
    {
      option: "Add a second daily reading session",
      rejectedReason: "Would remove Jordan from core science instruction.",
    },
  ],
  effectiveDate: "2026-05-15",
  issuingAgency: "Riverbend Unified School District",
  language: "es",
  translationEvidence: { state: "human_reviewed", reviewerId: DISTRICT_ADMIN },
  narrative: {
    text: "The district proposes to increase Jordan's specialized reading instruction to 60 minutes per session…",
    provenance: "ai_summary",
    draftedAt: "2026-04-30T09:30:00Z",
  },
  authorId: CASE_MANAGER,
  reviewerId: DISTRICT_ADMIN,
  reviewerCountersignedAt: "2026-04-30T15:00:00Z",
};

/** Schema-valid but NOT issuable: optionsConsidered is empty (negative fixture). */
export const invalidPwnFixture: IepPriorWrittenNotice = {
  ...validPwnFixture,
  id: PWN_INVALID,
  optionsConsidered: [],
};

/* --------------------------------- Consent -------------------------------- */

/** Granted and declined consents carry the same structure — only state differs. */
export const grantedConsentFixture: IepConsent = {
  ...legalRecord,
  ...learnerScope,
  id: CONSENT_GRANTED,
  createdAt: "2026-04-30T16:00:00Z",
  planId: PLAN,
  versionId: VERSION_DRAFT,
  kind: "amendment",
  state: "granted",
  consentText:
    "I consent to the proposed amendment increasing specialized reading instruction to 60 minutes per session as described in the prior written notice dated 2026-04-30.",
  requestedAt: "2026-04-30T16:00:00Z",
  requestedBy: CASE_MANAGER,
  decidedByPersonId: PARENT,
  decidedAt: "2026-05-01T08:30:00Z",
  decisionMethod: "family portal",
  language: "es",
};

export const declinedConsentFixture: IepConsent = {
  ...legalRecord,
  ...learnerScope,
  id: CONSENT_DECLINED,
  createdAt: "2026-04-30T16:00:00Z",
  planId: PLAN,
  versionId: VERSION_DRAFT,
  kind: "medicaid_billing",
  state: "declined",
  consentText:
    "I consent to the district billing public benefits for covered IEP services; declining does not change the services Jordan receives.",
  requestedAt: "2026-04-30T16:00:00Z",
  requestedBy: CASE_MANAGER,
  decidedByPersonId: PARENT,
  decidedAt: "2026-05-01T08:31:00Z",
  decisionMethod: "family portal",
  language: "es",
};

/* -------------------------------- Signature ------------------------------- */

/** Binds to the EXACT immutable version by id and content hash. */
export const versionSignatureFixture: IepSignature = {
  ...legalRecord,
  ...learnerScope,
  id: SIGNATURE,
  createdAt: "2025-10-01T15:00:00Z",
  planId: PLAN,
  versionId: VERSION_ACTIVE,
  versionHash: HASH_V12,
  signerPersonId: PARENT,
  signerRole: "parent_guardian",
  authorityBasis: `guardian-relationship:${u(0x60)}`,
  intent: "agreement",
  consentEstablishing: false,
  signedText:
    "I agree with the individualized education program developed at the 2025-10-01 annual review.",
  signatureKind: "typed",
  typedName: "Alicia Martinez",
  signedAt: "2025-10-01T15:00:00Z",
  stepUpVerified: true,
  validity: "valid",
};

/* ----------------------------- Team membership ---------------------------- */

export const caseManagerMembershipFixture: IepTeamMembership = {
  ...legalRecord,
  ...learnerScope,
  id: MEMBERSHIP_CASE_MANAGER,
  planId: PLAN,
  personId: CASE_MANAGER,
  role: "case_manager",
  relationshipBasis: `staff-assignment:${u(0x61)}`,
  authority: {
    canReview: true,
    canApprove: true,
    canConsent: false,
    signatureRequired: true,
    advisory: false,
  },
  state: "active",
};

export const parentMembershipFixture: IepTeamMembership = {
  ...legalRecord,
  ...learnerScope,
  id: MEMBERSHIP_PARENT,
  planId: PLAN,
  personId: PARENT,
  role: "parent_guardian",
  relationshipBasis: `guardian-relationship:${u(0x60)}`,
  authority: {
    canReview: true,
    canApprove: false,
    canConsent: true,
    signatureRequired: true,
    advisory: false,
  },
  state: "active",
};

/* --------------------------------- Patches -------------------------------- */

export const updateGoalTargetPatchFixture: UpdateGoalTargetPatch = {
  kind: "update_goal_target",
  goalId: GOAL_READING,
  from: {
    targetStatement:
      "80% accuracy on comprehension questions across three consecutive weekly probes.",
  },
  to: {
    targetStatement:
      "85% accuracy on comprehension questions across three consecutive weekly probes.",
  },
};

export const updateServicePrescriptionPatchFixture: UpdateServicePrescriptionPatch = {
  kind: "update_service_prescription",
  servicePrescriptionId: RX_READING,
  from: { frequency: { count: 5, period: "weekly" }, sessionMinutes: 45 },
  to: {
    frequency: { count: 5, period: "weekly" },
    sessionMinutes: 60,
    location: "resource room",
    groupSize: "small_group",
  },
};

export const addGoalPatchFixture: AddGoalPatch = {
  kind: "add_goal",
  goal: {
    statement:
      "Given a nonfiction passage and an annotation guide, Jordan will identify the main idea and two supporting details with 80% accuracy across three consecutive probes.",
    domain: "reading_comprehension",
    standardRefs: [{ framework: "CCSS-ELA", code: "RI.4.2" }],
    skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "reading.comprehension.main_idea" }],
    baselineStatement: "Jordan identifies the main idea in 2 of 5 nonfiction probes.",
    targetStatement: "Main idea plus two supporting details at 80% accuracy.",
    objectivesRequired: false,
    evidence: [{ evidenceId: ASSESSMENT_EVIDENCE, kind: "assessment" }],
  },
};

/* ----------------------------- Recommendation ----------------------------- */

export const materialRecommendationFixture: IepRecommendation = {
  ...legalRecord,
  ...learnerScope,
  id: RECOMMENDATION,
  createdAt: "2026-04-30T09:00:00Z",
  source: "system",
  planId: PLAN,
  baseVersionId: VERSION_ACTIVE,
  baseVersionHash: HASH_V12,
  origin: "iep_agent",
  originAgentTurnId: AGENT_TURN,
  title: "Increase specialized reading session length to 60 minutes",
  rationale:
    "Independent accuracy is below the aimline midpoint while three provider-cancelled sessions reduced delivered minutes; longer sessions restore prescribed intensity without removing core instruction.",
  reasonCodes: ["RC-TRAJECTORY-BELOW", "RC-SERVICE-FIDELITY-GAP"],
  evidence: [
    { evidenceId: OBS_READING_INDEPENDENT, kind: "goal_observation" },
    { evidenceId: DELIVERY_CANCELLED, kind: "service_delivery" },
    { evidenceId: PROGRESS_REPORT, kind: "progress_report" },
  ],
  sufficiency:
    "Nine included observations across six weeks plus a full service-delivery log for the period.",
  materiality: "material",
  patches: [updateServicePrescriptionPatchFixture, updateGoalTargetPatchFixture],
  requiredChain: [
    { step: "amendment_meeting_or_written_agreement", satisfied: true, at: "2026-04-29T21:40:00Z" },
    { step: "prior_written_notice", satisfied: true, satisfiedBy: DISTRICT_ADMIN, at: "2026-04-30T15:00:00Z" },
    { step: "parent_consent", satisfied: false },
    { step: "authorized_signature", satisfied: false },
  ],
  impact:
    "Adds 75 prescribed minutes per week and raises the goal aimline used by progress computation.",
  expiresAt: "2026-05-30T00:00:00Z",
  state: "in_review",
  idempotencyKey: "rec:jordan-martinez:2026-04-30:reading-minutes",
};

/* ------------------------------- Compliance -------------------------------- */

export const complianceResultFixture: IepComplianceResult = {
  ...legalRecord,
  ...learnerScope,
  id: COMPLIANCE_RESULT,
  createdAt: "2026-04-30T18:30:00Z",
  source: "system",
  dataClassification: "operational_aggregate",
  retentionClass: "operational_retention",
  planId: PLAN,
  versionId: VERSION_DRAFT,
  compliancePackId: COMPLIANCE_PACK,
  compliancePackVersion: "2026.1",
  ruleId: "fed.iep.measurable-annual-goals",
  ruleLayer: "federal_baseline",
  severity: "required",
  passed: true,
  evaluatedAt: "2026-04-30T18:30:00Z",
};

/* ----------------------------- Source document ----------------------------- */

export const sourceDocumentFixture: IepSourceDocument = {
  ...legalRecord,
  ...learnerScope,
  id: SOURCE_DOCUMENT,
  createdAt: "2026-04-15T10:00:00Z",
  createdBy: DISTRICT_ADMIN,
  source: "migration",
  state: "reviewed",
  fileName: "jordan-martinez-iep-2024.pdf",
  mediaType: "application/pdf",
  storageRef: `vault://districts/${DISTRICT}/documents/${SOURCE_DOCUMENT}`,
  sha256: HASH_SOURCE_DOC,
  malwareScan: { status: "clean", scannedAt: "2026-04-15T10:01:00Z" },
  pageCount: 14,
  classifiedForm: {
    jurisdiction: "US-IL",
    formId: "isbe-34-54",
    formVersion: "2019",
    confidence: 0.94,
  },
  extractionRuns: [
    {
      runId: EXTRACTION_RUN,
      extractedAt: "2026-04-15T10:20:00Z",
      ocr: true,
      reviewState: "complete",
    },
  ],
  migration: {
    sourceSystem: "legacy-sis",
    sourceTable: "documents",
    sourceId: "DOC-88231",
    migrationRunId: MIGRATION_RUN,
    sourceDigest: HASH_SOURCE_ROW,
  },
};

/* ---------------------------- Migration receipt ---------------------------- */

export const migrationReceiptFixture: IepMigrationReceipt = {
  createdAt: "2026-04-20T22:00:00Z",
  createdBy: DISTRICT_ADMIN,
  source: "system",
  dataClassification: "operational_aggregate",
  retentionClass: "operational_retention",
  id: MIGRATION_RECEIPT,
  tenantId: TENANT,
  districtId: DISTRICT,
  runId: MIGRATION_RUN,
  runState: "applied",
  sourceSystem: "legacy-sis",
  sourceFiles: [
    { name: "ieps_export.csv", sha256: HASH_EXPORT_IEPS, rows: 412 },
    { name: "goals_export.csv", sha256: HASH_EXPORT_GOALS, rows: 1873 },
  ],
  tallies: {
    inventoried: 412,
    mapped: 409,
    imported: 405,
    rejected: 3,
    conflicts: 4,
    reconciled: 4,
  },
  conflictSummary: { duplicate_goal: 2, version_mismatch: 2 },
  dryRun: false,
  reconciliationReportRef: `vault://districts/${DISTRICT}/migrations/${MIGRATION_RUN}/reconciliation.pdf`,
  signedBy: DISTRICT_ADMIN,
  signedAt: "2026-04-20T22:30:00Z",
  rollbackRef: `snapshot:pre-apply:${MIGRATION_RUN}`,
};

/* ------------------------------- Agent turn -------------------------------- */

export const agentTurnRequestFixture: AgentTurnRequest = {
  sessionId: AGENT_SESSION,
  mode: "progress_review",
  audience: "case_manager",
  input: "How is Jordan progressing on the reading comprehension goal?",
  requestKey: "req:2026-05-01:0001",
  baseVersionId: VERSION_ACTIVE,
  language: "en",
};

const agentEnvelope = {
  ...learnerScope,
  audience: "case_manager",
  mode: "progress_review",
  planId: PLAN,
  baseVersionId: VERSION_ACTIVE,
  activeVersionId: VERSION_ACTIVE,
  evidenceSnapshotId: EVIDENCE_SNAPSHOT,
  evidenceSnapshotHash: HASH_SNAPSHOT,
  compliancePackVersionId: COMPLIANCE_PACK_VERSION,
  agentProfileVersion: "iep-agent@1.0.0",
  promptVersion: "iep-agent-turn/2026-04.2",
  model: "aivo-educore",
  modelVersion: "educore-1.2.0",
  deploymentId: "dep-iep-agent-prod-04",
  hostingMode: "hosted",
  contractsVersion: IEP_CONTRACTS_VERSION,
  dataFreshAsOf: "2026-04-30T18:00:00Z",
  correlationId: "corr:2026-05-01:0001",
} as const;

/** Every cite resolves to an id a tool receipt actually returned. */
export const validAgentTurnResponseFixture: AgentTurnResponse = {
  envelope: agentEnvelope,
  state: "done",
  action: "summarize_progress",
  answer: [
    {
      text: "Jordan's independent reading comprehension accuracy is 62% on the 2026-04-24 probe; supported accuracy is 78%.",
      label: "verified",
      cites: [
        { evidenceId: OBS_READING_INDEPENDENT, kind: "goal_observation" },
        { evidenceId: OBS_READING_SUPPORTED, kind: "goal_observation" },
      ],
      material: true,
    },
    {
      text: "The independent trend has tracked the aimline for six weeks; the written expression goal has too few scored samples for any trend claim.",
      label: "ai_summary",
      cites: [{ evidenceId: PROGRESS_REPORT, kind: "progress_report" }],
      material: true,
    },
  ],
  sufficiency:
    "Nine included reading observations across six weeks — sufficient under the plan's decision rule.",
  missing: ["Two more rubric-scored writing samples before the next reporting period."],
  conflicts: [],
  refusal: null,
  proposal: null,
  toolReceipts: [
    {
      tool: "read_goal_observations",
      inputDigest: DIGEST_TOOL_A,
      status: "ok",
      returnedEvidenceIds: [
        OBS_READING_INDEPENDENT,
        OBS_READING_SUPPORTED,
        OBS_EXCLUDED,
        OBS_CORRECTION,
      ],
      startedAt: "2026-05-01T09:00:01Z",
      durationMs: 112,
    },
    {
      tool: "read_progress_reports",
      inputDigest: DIGEST_TOOL_B,
      status: "ok",
      returnedEvidenceIds: [PROGRESS_REPORT],
      startedAt: "2026-05-01T09:00:02Z",
      durationMs: 64,
    },
  ],
  reasonCodes: ["RC-EVIDENCE-TREND", "RC-INSUFFICIENT-OBSERVATIONS"],
  createdArtifacts: [],
  deterministicFallback: false,
};

/** Schema-valid but gate-failing: the verified material segment cites nothing. */
export const invalidAgentTurnResponseFixture: AgentTurnResponse = {
  ...validAgentTurnResponseFixture,
  answer: [
    {
      text: "Jordan's independent reading comprehension accuracy is 62% on the 2026-04-24 probe.",
      label: "verified",
      cites: [],
      material: true,
    },
    validAgentTurnResponseFixture.answer[1],
  ],
};

/* -------------------------------- Registry --------------------------------- */

export const FIXTURES = {
  plan: planFixture,
  activeVersion: activeVersionFixture,
  draftVersion: draftVersionFixture,
  presentLevel: presentLevelFixture,
  readingGoal: readingGoalFixture,
  writingGoal: writingGoalFixture,
  selfAdvocacyGoal: selfAdvocacyGoalFixture,
  readingMeasurementPlan: readingMeasurementPlanFixture,
  writingMeasurementPlan: writingMeasurementPlanFixture,
  selfAdvocacyMeasurementPlan: selfAdvocacyMeasurementPlanFixture,
  readingObservation: readingObservationFixture,
  readingObservationSupported: readingObservationSupportedFixture,
  excludedObservation: excludedObservationFixture,
  originalObservation: originalObservationFixture,
  correctionObservation: correctionObservationFixture,
  readingProgressSnapshot: readingProgressSnapshotFixture,
  writingProgressSnapshot: writingProgressSnapshotFixture,
  selfAdvocacyProgressSnapshot: selfAdvocacyProgressSnapshotFixture,
  progressReport: progressReportFixture,
  readingServicePrescription: readingServicePrescriptionFixture,
  speechServicePrescription: speechServicePrescriptionFixture,
  deliveredSession: deliveredSessionFixture,
  cancelledSession: cancelledSessionFixture,
  amendmentMeeting: amendmentMeetingFixture,
  meetingExcusal: meetingExcusalFixture,
  validPwn: validPwnFixture,
  invalidPwn: invalidPwnFixture,
  grantedConsent: grantedConsentFixture,
  declinedConsent: declinedConsentFixture,
  versionSignature: versionSignatureFixture,
  caseManagerMembership: caseManagerMembershipFixture,
  parentMembership: parentMembershipFixture,
  updateGoalTargetPatch: updateGoalTargetPatchFixture,
  updateServicePrescriptionPatch: updateServicePrescriptionPatchFixture,
  addGoalPatch: addGoalPatchFixture,
  materialRecommendation: materialRecommendationFixture,
  complianceResult: complianceResultFixture,
  sourceDocument: sourceDocumentFixture,
  migrationReceipt: migrationReceiptFixture,
  agentTurnRequest: agentTurnRequestFixture,
  validAgentTurnResponse: validAgentTurnResponseFixture,
  invalidAgentTurnResponse: invalidAgentTurnResponseFixture,
} as const;
