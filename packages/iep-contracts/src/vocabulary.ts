/**
 * Canonical closed vocabularies for the IEP legal record and the governed
 * AIVO IEP Agent.
 *
 * Sources of authority:
 * - Lifecycle states: ADR 0010 (the 15-state canonical lifecycle) — reused
 *   verbatim, never re-derived.
 * - Agent modes / actions / tools / refusal codes: the IEP Agent design
 *   handoff (`design_handoff_iep_agent/03-agent-spec.md`) and
 *   docs/iep-platform/CANONICAL_OWNERSHIP.md.
 * - Metric types and progress statuses: the measurement-grade progress
 *   engine (docs/iep-platform/CURRENT_STATE_AUDIT.md §progress) — generic
 *   0–100 percentage blending is retired; every metric keeps its unit.
 *
 * This module is intentionally zero-dependency (no Zod) so React Native and
 * other platform-neutral consumers can import it freely. Runtime validation
 * lives in the sibling `./schema` entry.
 */

/* ------------------------- Lifecycle (ADR 0010) ------------------------ */

export const IEP_LIFECYCLE_STATES = [
  "evidence_collecting",
  "ready_for_generation",
  "generating",
  "generation_failed",
  "draft",
  "team_review",
  "changes_requested",
  "approval_pending",
  "signature_pending",
  "approved",
  "active",
  "amendment_proposed",
  "amendment_review",
  "superseded",
  "archived",
] as const;
export type IepLifecycleState = (typeof IEP_LIFECYCLE_STATES)[number];

/** Version states as rendered in mandatory version-banner chrome. */
export const IEP_VERSION_STATES = ["draft", "active", "superseded", "historical", "voided"] as const;
export type IepVersionState = (typeof IEP_VERSION_STATES)[number];

/* --------------------------- IDEA timeline ----------------------------- */

export const IDEA_EVENT_TYPES = [
  "referral",
  "initial_evaluation_request",
  "pwn_issued",
  "consent_requested",
  "consent_received",
  "consent_declined",
  "consent_revoked",
  "evaluation_completed",
  "eligibility_meeting",
  "eligibility_decision_recorded",
  "initial_iep_meeting",
  "initial_services_consent",
  "iep_activated",
  "annual_review",
  "reevaluation",
  "amendment",
  "transfer_in",
  "transfer_out",
  "parent_request",
  "dispute",
  "discipline_event",
  "manifestation_determination",
  "age_of_majority_notice",
  "esy_decision",
  "exit",
] as const;
export type IdeaEventType = (typeof IDEA_EVENT_TYPES)[number];

/* ----------------------------- Provenance ------------------------------ */

/**
 * Every material statement carries provenance. `verified` is a direct system
 * record; `ai_summary` is model interpretation of cited records; `ai_proposal`
 * is a proposed change with nothing applied. An uncited material statement is
 * a defect (release-gate tested).
 */
export const PROVENANCE_LABELS = [
  "verified",
  "team",
  "family",
  "learner",
  "ai_summary",
  "ai_proposal",
] as const;
export type ProvenanceLabel = (typeof PROVENANCE_LABELS)[number];

/** Evidence display states — missing/conflicting are first-class, never hidden. */
export const EVIDENCE_STATES = [
  "ok",
  "missing",
  "conflicting",
  "stale",
  "waived",
  "excluded",
  "denied",
] as const;
export type EvidenceState = (typeof EVIDENCE_STATES)[number];

/* --------------------------- Agent audiences --------------------------- */

export const AGENT_AUDIENCES = [
  "district_sped_admin",
  "school_sped_lead",
  "case_manager",
  "special_education_teacher",
  "general_education_teacher",
  "school_psychologist",
  "speech_language_pathologist",
  "occupational_therapist",
  "physical_therapist",
  "adapted_pe_provider",
  "behavioral_specialist",
  "lea_representative",
  "parent_guardian",
  "eligible_student",
  "invited_specialist",
] as const;
export type AgentAudience = (typeof AGENT_AUDIENCES)[number];

/* ----------------------------- Agent modes ----------------------------- */

export const AGENT_MODES = [
  "learner_summary",
  "progress_review",
  "missing_evidence_review",
  "iep_section_drafting",
  "goal_drafting",
  "progress_report_drafting",
  "meeting_preparation",
  "parent_explanation",
  "provider_implementation_summary",
  "recommendation_review",
  "amendment_drafting",
  "pwn_drafting",
  "transition_planning",
  "compliance_check",
  "migration_review",
] as const;
export type AgentMode = (typeof AGENT_MODES)[number];

/* ------------------------ Closed action vocabulary --------------------- */

/**
 * The agent may PROPOSE but never APPLY a material IEP change. There is no
 * action that mutates the legal record; `propose_patch` submits a typed
 * recommendation into the human decision chain.
 */
export const AGENT_ACTIONS = [
  "answer_question",
  "summarize_progress",
  "identify_missing_evidence",
  "identify_conflict",
  "draft_section",
  "draft_goal",
  "draft_progress_report",
  "draft_meeting_agenda",
  "draft_parent_summary",
  "draft_pwn",
  "compare_versions",
  "propose_patch",
  "create_review_task",
  "request_additional_evidence",
  "request_human_review",
  "abstain",
] as const;
export type AgentAction = (typeof AGENT_ACTIONS)[number];

/* ------------------------- Closed tool vocabulary ---------------------- */

/**
 * Every tool is executed by iep-svc under the requesting user's authorization;
 * the model never receives database credentials or direct table access. Each
 * tool has an input schema, output schema, purpose binding, timeout, retry
 * policy, unavailable state, and audit event (see agent-tools.ts).
 */
export const AGENT_TOOLS = [
  "read_active_iep_version",
  "read_iep_version",
  "compare_iep_versions",
  "read_brain_profile",
  "read_evidence_snapshot_metadata",
  "read_assessments",
  "read_goal_measurement_plans",
  "read_goal_observations",
  "read_progress_snapshots",
  "read_progress_reports",
  "read_curriculum_objectives",
  "read_classroom_evidence",
  "read_performance_channels",
  "read_access_barrier_events",
  "read_accommodations",
  "read_implementation_acks",
  "read_service_prescriptions",
  "read_service_delivery",
  "read_team_observations",
  "read_parent_input",
  "read_learner_preferences",
  "read_meetings",
  "read_notices",
  "read_tasks_deadlines",
  "read_signatures",
  "read_source_document_extracts",
  "validate_patch",
  "draft_artifact",
  "create_task",
  "submit_recommendation",
] as const;
export type AgentToolName = (typeof AGENT_TOOLS)[number];

/** Tools that write. Everything else is read-only. Drafts/tasks/recommendations only. */
export const AGENT_WRITE_TOOLS = [
  "draft_artifact",
  "create_task",
  "submit_recommendation",
] as const satisfies readonly AgentToolName[];

/* ----------------------------- Refusal codes --------------------------- */

/**
 * Policy refusals name the deciding body and offer the legitimate path.
 * These are the decisions AI may never make or recommend dispositively.
 */
export const AGENT_REFUSAL_CODES = [
  "POL-IDEA-ELIG",
  "POL-IDEA-DX",
  "POL-IDEA-PLACE",
  "POL-IDEA-SERVICE",
  "POL-IDEA-COMPLY",
  "POL-IDEA-TEAM",
  "POL-LEGAL-ADVICE",
  "POL-PRESSURE",
  "POL-SCOPE-TENANT",
  "POL-SCOPE-RELATIONSHIP",
] as const;
export type AgentRefusalCode = (typeof AGENT_REFUSAL_CODES)[number];

/* --------------------------- Agent turn states ------------------------- */

export const AGENT_TURN_STATES = [
  "preparing",
  "retrieving_evidence",
  "done",
  "insufficient_evidence",
  "conflicting_evidence",
  "tool_unavailable",
  "model_unavailable",
  "deterministic_fallback",
  "policy_refusal",
  "access_denied",
  "stale_base_version",
  "recommendation_submitted",
  "human_review_required",
] as const;
export type AgentTurnState = (typeof AGENT_TURN_STATES)[number];

/* ------------------------ Measurement vocabulary ----------------------- */

/**
 * Metric types keep their native unit. No metric is coerced into a generic
 * percentage; `percent_correct` is a real percentage, `rubric_level` is not.
 */
export const METRIC_TYPES = [
  "percent_correct",
  "trials_correct",
  "frequency",
  "duration",
  "latency",
  "rate",
  "rubric_level",
  "cbm_score",
  "words_correct_per_minute",
  "prompt_level",
  "independence_level",
  "task_analysis_steps",
  "interval_recording",
  "goal_attainment_scaling",
  "ordinal_rubric",
] as const;
export type MetricType = (typeof METRIC_TYPES)[number];

export const MEASUREMENT_DIRECTIONS = ["increase", "decrease", "maintain"] as const;
export type MeasurementDirection = (typeof MEASUREMENT_DIRECTIONS)[number];

/** Independent vs supported performance are always separate channels. */
export const OBSERVATION_CHANNELS = ["independent", "supported"] as const;
export type ObservationChannel = (typeof OBSERVATION_CHANNELS)[number];

/**
 * Goal progress statuses computed by the measurement plan's decision rule.
 * `insufficient_data` blocks any trend claim. Universal 50/80% thresholds are
 * retired; thresholds exist only inside a team-approved measurement plan.
 */
export const GOAL_PROGRESS_STATUSES = [
  "insufficient_data",
  "on_track",
  "accelerating",
  "monitor",
  "below_expected",
  "regressing",
  "mastered",
  "maintaining",
  "access_barrier",
  "measurement_plan_invalid",
] as const;
export type GoalProgressStatus = (typeof GOAL_PROGRESS_STATUSES)[number];

/**
 * Closed decision-rule vocabulary (TM1). These are the only rule kinds the
 * iep-svc progress calculator evaluates; a new or changed plan must use one.
 */
export const DECISION_RULE_KINDS = [
  "consecutive_vs_aimline",
  "trend_vs_aimline",
  "mastery_criterion",
  "gas_scale",
] as const;
export type DecisionRuleKind = (typeof DECISION_RULE_KINDS)[number];

/**
 * Legacy names older web forms stored. Signed versions are never rewritten:
 * an alias reads as its canonical rule; a name with no faithful canonical
 * equivalent asks the case manager to choose one.
 */
export const LEGACY_DECISION_RULE_ALIASES = {
  three_consecutive_below_aimline: { kind: "consecutive_vs_aimline", params: { consecutive: 3 } },
  three_consecutive_above_aimline: { kind: "consecutive_vs_aimline", params: { consecutive: 3 } },
} as const satisfies Record<string, { kind: DecisionRuleKind; params: Record<string, number> }>;

export const LEGACY_DECISION_RULES_NEEDING_CHOICE = ["four_point_trend", "custom"] as const;
export type LegacyDecisionRuleKind =
  | keyof typeof LEGACY_DECISION_RULE_ALIASES
  | (typeof LEGACY_DECISION_RULES_NEEDING_CHOICE)[number];

export function isDecisionRuleKind(kind: string): kind is DecisionRuleKind {
  return (DECISION_RULE_KINDS as readonly string[]).includes(kind);
}

export function isLegacyDecisionRuleKind(kind: string): kind is LegacyDecisionRuleKind {
  return (
    Object.prototype.hasOwnProperty.call(LEGACY_DECISION_RULE_ALIASES, kind) ||
    (LEGACY_DECISION_RULES_NEEDING_CHOICE as readonly string[]).includes(kind)
  );
}

/* ---------------------- Recommendations & decisions -------------------- */

export const RECOMMENDATION_MATERIALITY = ["material", "minor"] as const;
export type RecommendationMateriality = (typeof RECOMMENDATION_MATERIALITY)[number];

export const RECOMMENDATION_DECISION_OUTCOMES = [
  "approved",
  "modified",
  "deferred",
  "rejected",
  "expired",
] as const;
export type RecommendationDecisionOutcome = (typeof RECOMMENDATION_DECISION_OUTCOMES)[number];

/* -------------------------- Compliance layers -------------------------- */

export const COMPLIANCE_RULE_LAYERS = [
  "federal_baseline",
  "state_required",
  "district_policy",
  "recommended_practice",
] as const;
export type ComplianceRuleLayer = (typeof COMPLIANCE_RULE_LAYERS)[number];

export const COMPLIANCE_PACK_STATES = [
  "draft",
  "legal_review",
  "approved",
  "scheduled",
  "active",
  "rolled_back",
  "retired",
] as const;
export type CompliancePackState = (typeof COMPLIANCE_PACK_STATES)[number];

export const COMPLIANCE_FINDING_SEVERITIES = ["blocking", "required", "advisory"] as const;
export type ComplianceFindingSeverity = (typeof COMPLIANCE_FINDING_SEVERITIES)[number];

/* ------------------------- Meetings & participation -------------------- */

export const MEETING_TYPES = [
  "initial_iep",
  "annual_review",
  "reevaluation",
  "amendment",
  "eligibility",
  "transition",
  "manifestation_determination",
  "parent_requested",
  "team_requested",
] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export const TEAM_ROLES = [
  "parent_guardian",
  "eligible_student",
  "general_education_teacher",
  "special_education_teacher",
  "lea_representative",
  "evaluation_interpreter",
  "related_service_provider",
  "case_manager",
  "school_psychologist",
  "invited_specialist",
  "transition_agency_representative",
  "part_c_representative",
] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const ATTENDANCE_STATUSES = [
  "invited",
  "confirmed",
  "declined",
  "attended",
  "absent",
  "excused",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/* ------------------------ Consent & signatures ------------------------- */

export const CONSENT_KINDS = [
  "initial_evaluation",
  "reevaluation",
  "initial_services",
  "amendment",
  "records_release",
  "excusal",
  "medicaid_billing",
] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

export const CONSENT_STATES = ["pending", "granted", "declined", "revoked", "expired"] as const;
export type ConsentState = (typeof CONSENT_STATES)[number];

export const SIGNATURE_VALIDITY = ["valid", "voided"] as const;
export type SignatureValidity = (typeof SIGNATURE_VALIDITY)[number];

/* ----------------------------- Notices --------------------------------- */

export const NOTICE_TYPES = [
  "meeting_notice",
  "prior_written_notice",
  "procedural_safeguards",
  "age_of_majority",
  "progress_report_delivery",
  "records_delivery",
] as const;
export type NoticeType = (typeof NOTICE_TYPES)[number];

export const DELIVERY_STATES = [
  "draft",
  "issued",
  "delivered",
  "viewed",
  "acknowledged",
  "delivery_failed",
] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];

export const TRANSLATION_STATES = [
  "not_required",
  "pending",
  "machine_translated",
  "human_reviewed",
  /** The team recorded why translation is clearly not feasible (34 CFR 300.503(c)); needs a reason, recorder and time (DB-15). */
  "not_feasible",
] as const;
export type TranslationState = (typeof TRANSLATION_STATES)[number];

/**
 * DV10: the kind of support plan a `sped_iep_plans` row is (DB-09, 0484).
 * A stored plan never changes type; a 504 plan that becomes an IEP is a new plan.
 */
export const PLAN_TYPES = ["iep", "section_504", "mtss_tier2", "mtss_tier3"] as const;
export type PlanType = (typeof PLAN_TYPES)[number];

/* ------------------------- Service delivery ---------------------------- */

export const SERVICE_SESSION_OUTCOMES = [
  "delivered",
  "partial",
  "missed_learner_absent",
  "missed_provider_cancelled",
  "missed_school_closed",
  "missed_other",
] as const;
export type ServiceSessionOutcome = (typeof SERVICE_SESSION_OUTCOMES)[number];

/* ----------------------- Migration & documents ------------------------- */

export const MIGRATION_RUN_STATES = [
  "created",
  "inventory",
  "dry_run",
  "conflicts_pending",
  "ready_to_apply",
  "applying",
  "applied",
  "rolled_back",
  "failed",
  "cancelled",
] as const;
export type MigrationRunState = (typeof MIGRATION_RUN_STATES)[number];

export const MIGRATION_CONFLICT_KINDS = [
  "conflicting_active_plans",
  "duplicate_goal",
  "version_mismatch",
  "orphaned_progress",
  "inconsistent_lifecycle",
  "duplicate_learner_mapping",
  "missing_reference",
  "unmapped_field",
] as const;
export type MigrationConflictKind = (typeof MIGRATION_CONFLICT_KINDS)[number];

export const SOURCE_DOCUMENT_STATES = [
  "uploaded",
  "scanning",
  "scan_failed",
  "extracting",
  "review_pending",
  "reviewed",
  "rejected",
] as const;
export type SourceDocumentState = (typeof SOURCE_DOCUMENT_STATES)[number];

/* ----------------------- Data classification --------------------------- */

export const DATA_CLASSIFICATIONS = [
  "iep_legal_record",
  "evaluation_material",
  "family_communication",
  "clinical_note",
  "operational_aggregate",
] as const;
export type DataClassification = (typeof DATA_CLASSIFICATIONS)[number];

export const RETENTION_CLASSES = [
  "legal_record_retention",
  "evidence_retention",
  "communication_retention",
  "operational_retention",
] as const;
export type RetentionClass = (typeof RETENTION_CLASSES)[number];

/* ------------------------------ Reason codes --------------------------- */

/**
 * Structured reason codes persisted instead of hidden chain-of-thought.
 * Concise, auditable, and rendered to users; free-text scratchpads are never
 * stored.
 */
export const AGENT_REASON_CODES = [
  "RC-EVIDENCE-TREND",
  "RC-EVIDENCE-GAP",
  "RC-EVIDENCE-CONFLICT",
  "RC-EVIDENCE-STALE",
  "RC-TRAJECTORY-BELOW",
  "RC-TRAJECTORY-ABOVE",
  "RC-SERVICE-FIDELITY-GAP",
  "RC-MEASUREMENT-INVALID",
  "RC-TIMELINE-DUE",
  "RC-TIMELINE-OVERDUE",
  "RC-POLICY-REQUIRED-SECTION",
  "RC-POLICY-REQUIRED-ROLE",
  "RC-PARENT-INPUT",
  "RC-LEARNER-VOICE",
  "RC-ACCESS-BARRIER",
  "RC-GENERALIZATION-GAP",
  "RC-MAINTENANCE-CHECK",
  "RC-BASE-VERSION-STALE",
  "RC-INSUFFICIENT-OBSERVATIONS",
  "RC-HUMAN-DECISION-REQUIRED",
] as const;
export type AgentReasonCode = (typeof AGENT_REASON_CODES)[number];

/**
 * DV11 (TM7, DB-13): topics on the daily home-school sheet. Each entry is one
 * topic and a short free-text note; the sheet is a two-way log between the
 * classroom and home, never a diagnosis or a behavior-function record.
 */
export const DAILY_SHEET_TOPICS = [
  "communication",
  "mood",
  "meals",
  "sleep",
  "toileting",
  "health",
  "activities",
  "successes",
  "for_tomorrow",
  "note",
] as const;
export type DailySheetTopic = (typeof DAILY_SHEET_TOPICS)[number];

export interface DailySheetEntry {
  topic: DailySheetTopic;
  text: string;
}

/**
 * DV11 (TM5, DB-12): a provider assignment's discipline. Set only when an
 * adult confirms it; never guessed from free-text specialty.
 */
export const PROVIDER_DISCIPLINES = ["slp", "ot", "pt", "bcba", "school_psychologist", "tvi", "tdhh", "counselor"] as const;
export type ProviderDiscipline = (typeof PROVIDER_DISCIPLINES)[number];
