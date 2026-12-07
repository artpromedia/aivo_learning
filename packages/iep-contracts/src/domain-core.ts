/**
 * Core IEP legal-record entities: the IDEA timeline, the plan head, immutable
 * versions, present levels, goals, objectives, measurement plans,
 * observations, progress snapshots, and progress reports.
 *
 * Design rules:
 * - The active legal document is NOT one mutable JSON blob: typed entities
 *   compose an immutable, content-addressed version snapshot.
 * - Goal progress is measurement-grade: every observation binds to an exact
 *   goal/objective/measurement-plan and keeps its native unit and channel.
 *   Subject-substring matching and universal percentage blending are retired.
 */

import type {
  CanonicalRecord,
  EffectivePeriod,
  EvidenceRef,
  IepScope,
  IsoDate,
  IsoDateTime,
  LearnerScope,
  MigrationProvenance,
  Uuid,
} from "./scoping.js";
import type {
  GoalProgressStatus,
  IdeaEventType,
  IepLifecycleState,
  IepVersionState,
  MeasurementDirection,
  MetricType,
  ObservationChannel,
  TranslationState,
} from "./vocabulary.js";

/* ---------------------------- IDEA timeline ---------------------------- */

/** A discrete IDEA process event with its policy-computed deadline chain. */
export interface IdeaEvent extends CanonicalRecord, LearnerScope {
  planId?: Uuid;
  eventType: IdeaEventType;
  occurredAt: IsoDateTime;
  /** Deadline this event starts (compliance-pack timeline rule id + due date). */
  startsDeadline?: { timelineRuleId: string; dueDate: IsoDate };
  /** Deadline this event satisfies. */
  satisfiesDeadline?: { timelineRuleId: string; ideaEventId: Uuid };
  /** Human actor context (who recorded it) lives in AuditFields. */
  note?: string;
  compliancePackVersionId?: Uuid;
  migration?: MigrationProvenance;
}

/* ------------------------------ Plan head ------------------------------ */

/** The one plan head per learner per effective period; versions are immutable. */
export interface IepPlan extends CanonicalRecord, LearnerScope {
  lifecycleState: IepLifecycleState;
  /** The immutable version currently representing the live legal document. */
  activeVersionId?: Uuid;
  effectivePeriod?: EffectivePeriod;
  annualReviewDue?: IsoDate;
  reevaluationDue?: IsoDate;
  /** Eligibility as ENTERED BY THE AUTHORIZED HUMAN TEAM — never AI-derived. */
  eligibilityDecision?: {
    primaryCategory: string;
    secondaryCategory?: string;
    decidedAt: IsoDate;
    decidedByMeetingId?: Uuid;
    enteredBy: Uuid;
  };
  compliancePackVersionId?: Uuid;
  migration?: MigrationProvenance;
}

/** Immutable, content-addressed version snapshot of the full legal document. */
export interface IepVersion extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  /** Monotonic version number within the plan (v0 = first AI/team draft). */
  versionNumber: number;
  state: IepVersionState;
  /** SHA-256 over the normalized typed content — what signatures bind to. */
  contentHash: string;
  /** Evidence snapshot the version was drafted against. */
  evidenceSnapshotId?: Uuid;
  evidenceSnapshotHash?: string;
  effectivePeriod?: EffectivePeriod;
  /** Amendment lineage: which version this one amends/supersedes is in Lineage. */
  amendmentOfVersionId?: Uuid;
  /** Why this version exists (initial | annual_review | amendment | correction | migration). */
  reason: "initial" | "annual_review" | "reevaluation" | "amendment" | "correction" | "migration";
  activatedAt?: IsoDateTime;
  supersededAt?: IsoDateTime;
  migration?: MigrationProvenance;
}

/* --------------------------- Present levels ---------------------------- */

/** PLAAFP — one row per area, every claim carrying evidence refs. */
export interface IepPresentLevel extends CanonicalRecord, IepScope {
  area: string;
  narrative: string;
  /** How the disability affects involvement/progress in the general curriculum. */
  generalCurriculumImpact?: string;
  strengths: string[];
  needs: string[];
  parentInput?: string;
  learnerInput?: string;
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

/* -------------------------------- Goals -------------------------------- */

export interface IepGoal extends CanonicalRecord, IepScope {
  /** Annual measurable goal statement (condition, behavior, criterion, timeframe). */
  statement: string;
  domain: string;
  /** Explicit standard/skill links — the ONLY sanctioned mapping mechanism. */
  standardRefs: { framework: string; code: string; description?: string }[];
  skillRefs: { skillGraphId: string; skillId: string }[];
  baselineStatement: string;
  targetStatement: string;
  /** Current team-approved measurement plan. */
  measurementPlanId?: Uuid;
  /** Whether benchmarks/short-term objectives are policy-required for this learner. */
  objectivesRequired: boolean;
  evidence: EvidenceRef[];
  migration?: MigrationProvenance;
}

export interface IepObjective extends CanonicalRecord, IepScope {
  goalId: Uuid;
  statement: string;
  sequence: number;
  criterion: string;
  standardRefs?: IepGoal["standardRefs"];
  skillRefs?: IepGoal["skillRefs"];
  targetDate?: IsoDate;
  migration?: MigrationProvenance;
}

/* ------------------------- Measurement plans --------------------------- */

/**
 * Team-approved, versioned measurement plan. The decision rule is the ONLY
 * pathway to a progress status; there are no universal thresholds.
 */
export interface IepGoalMeasurementPlan extends CanonicalRecord, IepScope {
  goalId: Uuid;
  objectiveId?: Uuid;
  planVersion: number;
  skillRefs: { skillGraphId: string; skillId: string }[];
  standardRefs: { framework: string; code: string }[];
  instrument: string;
  metricType: MetricType;
  unit: string;
  direction: MeasurementDirection;
  baseline: { value: number; asOf: IsoDate; note?: string };
  target: { value: number; by: IsoDate; note?: string };
  /** Expected trajectory checkpoints between baseline and target. */
  expectedTrajectory: { at: IsoDate; value: number }[];
  decisionRule: {
    /** A `DECISION_RULE_KINDS` name; stored signed plans may hold a legacy alias. */
    kind: string;
    /** Rule parameters (window sizes, consecutive counts, bands) — validated per kind. */
    params: Record<string, number | string | boolean>;
  };
  cadence: { period: "daily" | "weekly" | "biweekly" | "monthly" | "quarterly"; perPeriod: number };
  settings: string[];
  responsibleCollector: { personId?: Uuid; role: string };
  minimumObservations: number;
  /** Channels collected — independent/supported are never merged. */
  channels: ObservationChannel[];
  generalizationSettings: string[];
  maintenanceIntervalDays?: number;
  dataQualityRules: string[];
  approvedByTeamAt?: IsoDateTime;
  effectivePeriod: EffectivePeriod;
  migration?: MigrationProvenance;
}

/* ----------------------------- Observations ---------------------------- */

/** One measurement event, exactly linked. Corrections append; nothing is lost. */
export interface IepGoalObservation extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  versionId: Uuid;
  goalId: Uuid;
  objectiveId?: Uuid;
  measurementPlanId: Uuid;
  measurementPlanVersion: number;
  /** Producing source (probe, tutor session, teacher entry, mastery evidence…). */
  sourceKind:
    | "probe"
    | "teacher_entry"
    | "provider_entry"
    | "tutor_session"
    | "mastery_evidence"
    | "cbm"
    | "work_sample"
    | "external_assessment";
  instrument: string;
  skillRefs: { skillGraphId: string; skillId: string }[];
  observerId?: Uuid;
  observerRole: string;
  setting: string;
  channel: ObservationChannel;
  /** Prompt/support level detail when channel is `supported`. */
  supportDetail?: string;
  accessBarriers: string[];
  /**
   * Raw value in the plan's native unit; numerator/denominator when
   * applicable. `raw: null` is an EXPLICIT unknown — the producing source
   * reported no measurement — and is never coerced to 0: a real measured
   * zero and "not reported" must stay distinguishable, and an unknown value
   * never enters progress computation.
   */
  value: { raw: number | null; numerator?: number; denominator?: number };
  /** Normalized value ONLY where mathematically valid for the metric type. */
  normalizedValue?: number;
  quality: "high" | "medium" | "low";
  observedAt: IsoDateTime;
  /** Underlying artifact (work sample, session id, probe sheet). */
  evidenceArtifact?: EvidenceRef;
  /** Producer event id — the idempotency anchor for durable consumption. */
  sourceEventId: string;
  /** Excluded-from-computation marker; excluded rows stay visible with reasons. */
  excluded?: { reason: string; by: Uuid; at: IsoDateTime };
  migration?: MigrationProvenance;
}

/* ------------------------- Progress computation ------------------------ */

/** Deterministic decision-rule output for one goal at one point in time. */
export interface IepGoalProgressSnapshot extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  versionId: Uuid;
  goalId: Uuid;
  objectiveId?: Uuid;
  measurementPlanId: Uuid;
  measurementPlanVersion: number;
  computedAt: IsoDateTime;
  status: GoalProgressStatus;
  /** Channel-separated levels — never merged into one number. */
  currentLevel: Partial<Record<ObservationChannel, { value: number; asOf: IsoDateTime }>>;
  trend: Partial<
    Record<ObservationChannel, { slopePerWeek: number; observationCount: number } | null>
  >;
  expectedValueNow?: number;
  /** Worded sufficiency, never a bare score. */
  sufficiency: string;
  observationCount: number;
  includedObservationIds: Uuid[];
  excludedObservationIds: Uuid[];
  maintenance?: { lastCheckAt: IsoDateTime; maintained: boolean };
  generalization?: { settings: string[]; demonstratedIn: string[] };
  dataFreshAsOf: IsoDateTime;
  interventionPhase?: string;
  /** Decision-rule evaluation trace (rule kind + fired conditions), auditable. */
  decisionTrace: { rule: string; fired: string[] };
}

/* --------------------------- Progress reports -------------------------- */

/** Immutable periodic progress report; drafted by AI, RELEASED only by a human. */
export interface IepProgressReport extends CanonicalRecord, LearnerScope {
  planId: Uuid;
  versionId: Uuid;
  reportingPeriod: { start: IsoDate; end: IsoDate; label: string };
  /** Per-goal snapshot bindings (plan versions + included/excluded observations). */
  goals: {
    goalId: Uuid;
    measurementPlanId: Uuid;
    measurementPlanVersion: number;
    progressSnapshotId: Uuid;
    status: GoalProgressStatus;
    narrative: string;
    narrativeProvenance: "ai_summary" | "team";
    evidence: EvidenceRef[];
  }[];
  serviceFidelityContext: {
    servicePrescriptionId: Uuid;
    prescribedMinutes: number;
    deliveredMinutes: number;
    missedSessions: number;
    makeupOwed: number;
  }[];
  reviewedBy?: Uuid;
  releasedBy?: Uuid;
  releasedAt?: IsoDateTime;
  deliveryMethod?: string;
  deliveredAt?: IsoDateTime;
  acknowledgedBy?: Uuid;
  acknowledgedAt?: IsoDateTime;
  language: string;
  translation: TranslationState;
  contentHash: string;
  migration?: MigrationProvenance;
}
