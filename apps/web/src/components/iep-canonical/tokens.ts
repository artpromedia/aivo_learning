/**
 * Visual vocabulary for the canonical IEP screens — design_handoff_iep_agent
 * `03-agent-spec.md` "Provenance labels" + `04-components.md` "Token
 * mapping". Every entry is glyph + text + color; color never carries a
 * state alone (06-accessibility-localization.md "No color-only states").
 * Hexes are copied verbatim from the handoff's audited-at-AA token table —
 * this is the EXISTING AIVO palette, nothing new.
 */
import type { CompliancePackState, DecisionRuleKind, EvidenceState, MigrationConflictKind, MigrationRunState, ProvenanceLabel, ServiceSessionOutcome } from "@aivo/iep-contracts";
import type { LucideIcon } from "lucide-react";
import type { CanonicalPlanType } from "@/lib/iep/accommodationMapping";

export interface StateVisual {
  glyph: string;
  label: string;
  text: string;
  bg: string;
  dashed?: boolean;
  Icon?: LucideIcon;
  iconName?: string;
}

export const PROVENANCE_META: Record<ProvenanceLabel, StateVisual> = {
  verified: { glyph: "✓", label: "Verified record", text: "#047857", bg: "#ECFDF5" },
  team: { glyph: "◆", label: "Team-entered", text: "#075985", bg: "#E0F2FE" },
  family: { glyph: "◆", label: "Family-entered", text: "#BE185D", bg: "#FDF2F8" },
  learner: { glyph: "◆", label: "Learner-entered", text: "#C2410C", bg: "#FFF7ED" },
  ai_summary: { glyph: "✦", label: "AI summary", text: "#234F45", bg: "#EAF2EE", dashed: true },
  ai_proposal: { glyph: "✦", label: "AI proposal", text: "#234F45", bg: "#EAF2EE" },
};

export const UNCITED_WARNING: StateVisual = { glyph: "◌", label: "uncited — verify", text: "#B45309", bg: "#FEF7E6" };
export const MISSING_META: StateVisual = { glyph: "◌", label: "Missing", text: "#B45309", bg: "#FEF7E6" };
export const CONFLICTING_META: StateVisual = { glyph: "⚡", label: "Conflicting", text: "#B91C1C", bg: "#FEECEB" };
export const STALE_META: StateVisual = { glyph: "◷", label: "Stale", text: "#475569", bg: "#F1F5F9" };

/** Version-banner chrome — CURRENT ACTIVE never renders on a draft, scheduled, or lapsed version; a historical version always names its successor. */
export const VERSION_BANNER_META: Record<string, StateVisual> = {
  active: { glyph: "●", label: "CURRENT ACTIVE", text: "#234F45", bg: "#EAF2EE" },
  scheduled: { glyph: "◔", label: "SCHEDULED", text: "#075985", bg: "#E0F2FE" },
  lapsed: { glyph: "◷", label: "LAPSED", text: "#B45309", bg: "#FEF7E6" },
  draft: { glyph: "◑", label: "DRAFT AMENDMENT", text: "#B45309", bg: "#FEF7E6" },
  historical: { glyph: "▣", label: "HISTORICAL", text: "#475569", bg: "#F1F5F9" },
  superseded: { glyph: "▣", label: "SUPERSEDED", text: "#475569", bg: "#F1F5F9" },
  voided: { glyph: "▣", label: "VOIDED", text: "#475569", bg: "#F1F5F9" },
};

/**
 * ADR 0010 canonical 15-state lifecycle vocabulary
 * (`@aivo/iep-contracts` `IEP_LIFECYCLE_STATES`) for `LifecycleStateChip` —
 * glyph + text + color, always all three. This is the repo's ONE lifecycle
 * vocabulary; a state string not in this map is never coerced into one that
 * is — `LifecycleStateChip` falls back to a neutral chip that renders the
 * raw state verbatim.
 */
export const LIFECYCLE_STATE_META: Record<string, StateVisual> = {
  evidence_collecting: { glyph: "◔", label: "Evidence collecting", text: "#B45309", bg: "#FEF7E6" },
  ready_for_generation: { glyph: "◔", label: "Ready for generation", text: "#075985", bg: "#E0F2FE" },
  generating: { glyph: "◐", label: "Generating", text: "#234F45", bg: "#EAF2EE" },
  generation_failed: { glyph: "⚠", label: "Generation failed", text: "#B91C1C", bg: "#FEECEB" },
  draft: { glyph: "◑", label: "Draft", text: "#B45309", bg: "#FEF7E6" },
  team_review: { glyph: "◕", label: "Team review", text: "#234F45", bg: "#EAF2EE" },
  changes_requested: { glyph: "✎", label: "Changes requested", text: "#B45309", bg: "#FEF7E6" },
  approval_pending: { glyph: "◕", label: "Approval pending", text: "#234F45", bg: "#EAF2EE" },
  signature_pending: { glyph: "✍", label: "Signature pending", text: "#075985", bg: "#E0F2FE" },
  approved: { glyph: "✓✓", label: "Approved", text: "#047857", bg: "#ECFDF5" },
  active: { glyph: "●", label: "Active", text: "#234F45", bg: "#EAF2EE" },
  amendment_proposed: { glyph: "✎", label: "Amendment proposed", text: "#075985", bg: "#E0F2FE" },
  amendment_review: { glyph: "◕", label: "Amendment review", text: "#234F45", bg: "#EAF2EE" },
  superseded: { glyph: "▣", label: "Superseded", text: "#475569", bg: "#F1F5F9" },
  archived: { glyph: "▣", label: "Archived", text: "#475569", bg: "#F1F5F9" },
};

/** Worded goal-progress statuses (@aivo/iep-contracts GoalProgressStatus) — never a bare number. */
export const GOAL_PROGRESS_META: Record<string, StateVisual> = {
  insufficient_data: { glyph: "◌", label: "Insufficient data", text: "#B45309", bg: "#FEF7E6" },
  on_track: { glyph: "✓", label: "On track", text: "#047857", bg: "#ECFDF5" },
  accelerating: { glyph: "✓", label: "Accelerating", text: "#047857", bg: "#ECFDF5" },
  monitor: { glyph: "◑", label: "Monitor", text: "#B45309", bg: "#FEF7E6" },
  below_expected: { glyph: "⚠", label: "Below expected", text: "#B91C1C", bg: "#FEECEB" },
  regressing: { glyph: "⚠", label: "Regressing", text: "#B91C1C", bg: "#FEECEB" },
  mastered: { glyph: "✓", label: "Mastered", text: "#047857", bg: "#ECFDF5" },
  maintaining: { glyph: "✓", label: "Maintaining", text: "#047857", bg: "#ECFDF5" },
  access_barrier: { glyph: "⚠", label: "Access barrier", text: "#B91C1C", bg: "#FEECEB" },
  measurement_plan_invalid: { glyph: "◌", label: "Measurement plan invalid", text: "#B45309", bg: "#FEF7E6" },
};

/** Agent turn states (03-agent-spec.md "Action & state matrix"). */
export const AGENT_STATE_META: Record<string, StateVisual> = {
  preparing: { glyph: "◔", label: "Preparing", text: "#475569", bg: "#F1F5F9" },
  retrieving_evidence: { glyph: "◔", label: "Retrieving evidence", text: "#475569", bg: "#F1F5F9" },
  done: { glyph: "✓", label: "Done", text: "#047857", bg: "#ECFDF5" },
  insufficient_evidence: { glyph: "◌", label: "Insufficient evidence", text: "#B45309", bg: "#FEF7E6" },
  conflicting_evidence: { glyph: "⚡", label: "Conflicting evidence", text: "#B91C1C", bg: "#FEECEB" },
  tool_unavailable: { glyph: "◷", label: "Tool unavailable", text: "#B45309", bg: "#FEF7E6" },
  model_unavailable: { glyph: "▤", label: "Model unavailable — deterministic mode", text: "#475569", bg: "#F1F5F9" },
  deterministic_fallback: { glyph: "▤", label: "Deterministic fallback", text: "#475569", bg: "#F1F5F9" },
  policy_refusal: { glyph: "⛔", label: "Policy refusal", text: "#B91C1C", bg: "#FEECEB" },
  access_denied: { glyph: "🔒", label: "Access denied", text: "#B91C1C", bg: "#FEECEB" },
  stale_base_version: { glyph: "◷", label: "Stale base version", text: "#B45309", bg: "#FEF7E6" },
  recommendation_submitted: { glyph: "✓", label: "Recommendation submitted", text: "#047857", bg: "#ECFDF5" },
  human_review_required: { glyph: "◑", label: "Human review required", text: "#075985", bg: "#E0F2FE" },
};

/** Consent states (@aivo/iep-contracts ConsentState). */
export const CONSENT_STATE_META: Record<string, StateVisual> = {
  pending: { glyph: "◑", label: "Pending", text: "#B45309", bg: "#FEF7E6" },
  granted: { glyph: "✓", label: "Granted", text: "#047857", bg: "#ECFDF5" },
  declined: { glyph: "✕", label: "Declined", text: "#475569", bg: "#F1F5F9" },
  revoked: { glyph: "↺", label: "Revoked", text: "#B91C1C", bg: "#FEECEB" },
  expired: { glyph: "◷", label: "Expired", text: "#475569", bg: "#F1F5F9" },
};

/**
 * D03 §2 (A08) — the amendment-decision matrix for a consent BOUND to one
 * recommendation. Nine states, each glyph + text + color (never color-only),
 * all decided in `deriveAmendmentDecision` (AmendmentChangeCard) from a real
 * wire field — never a prop or a client guess.
 *
 * WHERE THE RECOMMENDATION STATE COMES FROM: every recommendation read is
 * `requireStaffOnLearner` (iep-svc routes/recommendations.ts), so the family
 * surface cannot fetch it — instead iep-svc serializes the bound
 * recommendation onto the consent row itself (`ConsentWire.boundChange`,
 * routes/consents.ts `attachBoundChanges`), which is what both surfaces
 * derive `waiting` / `applied` / `stale` from. A consent whose service omits
 * `boundChange` (older service, unbound consent) renders only the
 * consent-level states.
 *
 *   requested / granted / declined / expired / revoked
 *                        ← `sped_consents.state` (`ConsentWire.state`). Both surfaces.
 *   stale ("Plan changed")
 *                        ← `ConsentWire.versionId` (`sped_consents.version_id`) no
 *                          longer equals the plan's current active version
 *                          (`sped_iep_plans.active_version_id` — staff read it from
 *                          `CanonicalPlanWire.activeVersionId`, guardians from the
 *                          family overview's `version.id`, which the service resolves
 *                          from that same column). Both surfaces.
 *   waiting              ← consent granted AND the bound recommendation is not yet
 *                          applied: `RecommendationDetailWire.state`
 *                          (`sped_recommendations.state`) is `open`/`in_review`/
 *                          `decided`. STAFF ONLY.
 *   applied              ← `RecommendationDetailWire.state === "applied"`. STAFF ONLY.
 *   failed ("Apply failed")
 *                        ← NOTHING today, on either surface. The only apply/saga
 *                          state the client can see is
 *                          `RecommendationDecisionResultWire.saga`, which is the
 *                          RESPONSE body of `POST /recommendations/:id/decision`,
 *                          not a read; `RecommendationDetailWire.state` has no
 *                          failed-apply member. `deriveAmendmentDecision` never
 *                          returns it — the entry exists so the vocabulary is
 *                          complete the day a read exposes one.
 */
export type AmendmentDecisionState =
  | "requested"
  | "granted"
  | "declined"
  | "expired"
  | "revoked"
  | "stale"
  | "waiting"
  | "failed"
  | "applied";

export const AMENDMENT_DECISION_META: Record<AmendmentDecisionState, StateVisual> = {
  requested: { glyph: "◑", label: "Consent requested", text: "#B45309", bg: "#FEF7E6" },
  granted: { glyph: "✓", label: "Consent granted", text: "#047857", bg: "#ECFDF5" },
  declined: { glyph: "✕", label: "Consent declined", text: "#475569", bg: "#F1F5F9" },
  expired: { glyph: "◷", label: "Request expired", text: "#475569", bg: "#F1F5F9" },
  revoked: { glyph: "↺", label: "Consent revoked", text: "#B91C1C", bg: "#FEECEB" },
  stale: { glyph: "◷", label: "Plan changed", text: "#B45309", bg: "#FEF7E6" },
  waiting: { glyph: "◔", label: "Waiting on prerequisite", text: "#075985", bg: "#E0F2FE" },
  failed: { glyph: "⚠", label: "Apply failed", text: "#B91C1C", bg: "#FEECEB" },
  applied: { glyph: "✓✓", label: "Amendment applied", text: "#047857", bg: "#ECFDF5" },
};

/** Notice delivery states (@aivo/iep-contracts DeliveryState). */
export const DELIVERY_STATE_META: Record<string, StateVisual> = {
  draft: { glyph: "◑", label: "Draft", text: "#475569", bg: "#F1F5F9" },
  issued: { glyph: "◑", label: "Issued", text: "#075985", bg: "#E0F2FE" },
  delivered: { glyph: "✓", label: "Delivered", text: "#047857", bg: "#ECFDF5" },
  viewed: { glyph: "✓", label: "Viewed", text: "#047857", bg: "#ECFDF5" },
  acknowledged: { glyph: "✓", label: "Acknowledged", text: "#047857", bg: "#ECFDF5" },
  delivery_failed: { glyph: "⚠", label: "Delivery failed", text: "#B91C1C", bg: "#FEECEB" },
};

/** Human-readable mode labels for the agent mode selector (staff modes only). */
export const AGENT_MODE_LABELS: Record<string, string> = {
  learner_summary: "Summarize learner",
  progress_review: "Review progress",
  missing_evidence_review: "Find missing evidence",
  iep_section_drafting: "Build IEP",
  goal_drafting: "Draft a goal",
  meeting_preparation: "Prepare meeting",
  parent_explanation: "Explain to family",
  progress_report_drafting: "Draft progress report",
  recommendation_review: "Review recommendation",
  amendment_drafting: "Draft amendment",
  pwn_drafting: "Draft PWN",
  compliance_check: "Review compliance",
  provider_implementation_summary: "Provider implementation summary",
  transition_planning: "Transition planning",
  migration_review: "Migration review",
};

export const REFUSAL_DECIDING_BODY_FALLBACK = "the IEP team at a properly convened meeting";

/** TEAM_ROLES (@aivo/iep-contracts) — human labels for required-role readiness and participant/excusal UI. */
export const TEAM_ROLE_LABELS: Record<string, string> = {
  parent_guardian: "Parent / guardian",
  eligible_student: "Eligible student",
  general_education_teacher: "General education teacher",
  special_education_teacher: "Special education teacher",
  lea_representative: "LEA representative",
  evaluation_interpreter: "Evaluation results interpreter",
  related_service_provider: "Related service provider",
  case_manager: "Case manager",
  school_psychologist: "School psychologist",
  invited_specialist: "Invited specialist",
  transition_agency_representative: "Transition agency representative",
  part_c_representative: "Part C representative",
};

/** MEETING_TYPES (@aivo/iep-contracts). */
export const MEETING_TYPE_LABELS: Record<string, string> = {
  initial_iep: "Initial IEP",
  annual_review: "Annual review",
  reevaluation: "Reevaluation",
  amendment: "Amendment",
  eligibility: "Eligibility",
  transition: "Transition",
  manifestation_determination: "Manifestation determination",
  parent_requested: "Parent-requested",
  team_requested: "Team-requested",
};

/** ATTENDANCE_STATUSES (@aivo/iep-contracts). */
export const ATTENDANCE_META: Record<string, StateVisual> = {
  invited: { glyph: "◌", label: "Invited", text: "#475569", bg: "#F1F5F9" },
  confirmed: { glyph: "◑", label: "Confirmed", text: "#075985", bg: "#E0F2FE" },
  declined: { glyph: "✕", label: "Declined", text: "#B91C1C", bg: "#FEECEB" },
  attended: { glyph: "✓", label: "Attended", text: "#047857", bg: "#ECFDF5" },
  absent: { glyph: "⚠", label: "Absent", text: "#B91C1C", bg: "#FEECEB" },
  excused: { glyph: "✓", label: "Excused", text: "#047857", bg: "#ECFDF5" },
};

/** Excusal state machine (`requested -> parent_agreed | denied | withdrawn`). */
export const EXCUSAL_STATE_META: Record<string, StateVisual> = {
  requested: { glyph: "◑", label: "Excusal requested", text: "#B45309", bg: "#FEF7E6" },
  parent_agreed: { glyph: "✓", label: "Parent agreed (written)", text: "#047857", bg: "#ECFDF5" },
  denied: { glyph: "✕", label: "Excusal denied", text: "#B91C1C", bg: "#FEECEB" },
  withdrawn: { glyph: "↺", label: "Excusal withdrawn", text: "#475569", bg: "#F1F5F9" },
};

/** NOTICE_TYPES (@aivo/iep-contracts). */
export const NOTICE_TYPE_LABELS: Record<string, string> = {
  meeting_notice: "Meeting notice",
  prior_written_notice: "Prior Written Notice (PWN)",
  procedural_safeguards: "Procedural safeguards",
  age_of_majority: "Age-of-majority notice",
  progress_report_delivery: "Progress report delivery",
  records_delivery: "Records delivery",
};

/** Recommendation required-chain step labels (`services/iep-svc/src/domain/recommendations.ts`). */
export const CHAIN_STEP_LABELS: Record<string, string> = {
  staff_approval: "Staff approval",
  amendment_meeting_or_written_agreement: "Amendment meeting or written team agreement",
  prior_written_notice: "Prior Written Notice issued",
  parent_consent: "Parent consent",
  authorized_signature: "Authorized signature on the resulting version",
  parent_notification: "Parent notification",
};

/** IEP_PATCH_KINDS (@aivo/iep-contracts) — human labels for the Recommendation Review diff. */
export const PATCH_KIND_LABELS: Record<string, string> = {
  update_goal_target: "Update goal target",
  update_goal_statement: "Update goal statement",
  add_goal: "Add goal",
  retire_goal: "Retire goal",
  update_measurement_plan: "Update measurement plan",
  update_present_level: "Update present level",
  add_accommodation: "Add accommodation",
  remove_accommodation: "Remove accommodation",
  update_accommodation: "Update accommodation",
  add_modification: "Add modification",
  remove_modification: "Remove modification",
  add_supplementary_aid: "Add supplementary aid",
  remove_supplementary_aid: "Remove supplementary aid",
  add_assistive_technology: "Add assistive technology",
  remove_assistive_technology: "Remove assistive technology",
  update_service_prescription: "Update service prescription",
  add_service_prescription: "Add service prescription",
  end_service_prescription: "End service prescription",
  update_assessment_participation: "Update assessment participation",
  update_transition_plan: "Update transition plan",
  update_behavior_support: "Update behavior support",
  update_esy_decision: "Update extended school year decision",
  update_transportation: "Update transportation",
  set_effective_start: "Set the date the amendment takes effect",
};

/** METRIC_TYPES (@aivo/iep-contracts) — human labels for the measurement-plan builder. */
export const METRIC_TYPE_LABELS: Record<string, string> = {
  percent_correct: "Percent correct",
  trials_correct: "Trials correct",
  frequency: "Frequency (count)",
  duration: "Duration",
  latency: "Latency",
  rate: "Rate",
  rubric_level: "Rubric level",
  cbm_score: "CBM score",
  words_correct_per_minute: "Words correct per minute",
  prompt_level: "Prompt level",
  independence_level: "Independence level",
  task_analysis_steps: "Task-analysis steps",
  interval_recording: "Interval recording",
  goal_attainment_scaling: "Goal attainment scaling",
  ordinal_rubric: "Ordinal rubric",
};

/** Canonical decision-rule kinds (DECISION_RULE_KINDS, @aivo/iep-contracts, DV2/AG8). */
export const DECISION_RULE_LABELS: Record<DecisionRuleKind, string> = {
  consecutive_vs_aimline: "Consecutive points vs. aim line",
  trend_vs_aimline: "Trend slope vs. aim line",
  mastery_criterion: "Mastery criterion",
  gas_scale: "Goal attainment scaling (GAS)",
};

export const DECISION_RULE_DEFAULT_PARAMS: Record<DecisionRuleKind, ReadonlyArray<{ key: string; value: string }>> = {
  consecutive_vs_aimline: [{ key: "consecutive", value: "3" }],
  trend_vs_aimline: [{ key: "slopeTolerance", value: "0" }],
  mastery_criterion: [{ key: "consecutive", value: "3" }],
  gas_scale: [],
};

/** D9 canonical plan types (`sped_iep_plans.plan_type`, DB-09/AG8). */
export const PLAN_TYPE_META: Record<CanonicalPlanType, StateVisual> = {
  iep: { glyph: "◆", label: "IEP", text: "#234F45", bg: "#EAF2EE" },
  section_504: { glyph: "◆", label: "Section 504", text: "#075985", bg: "#E0F2FE" },
  mtss_tier2: { glyph: "◑", label: "MTSS Tier 2", text: "#B45309", bg: "#FEF7E6" },
  mtss_tier3: { glyph: "◕", label: "MTSS Tier 3", text: "#B45309", bg: "#FEF7E6" },
};

/** Measurement-plan validation issue codes (`validateMeasurementPlan`, @aivo/iep-contracts/schema) — human text + the field id each links to in the error summary. */
export const MEASUREMENT_PLAN_ISSUE_TEXT: Record<string, { message: string; fieldId: string }> = {
  "plan:unit-empty": { message: "Native unit is required.", fieldId: "mp-unit" },
  "plan:unit-not-percent": { message: "Percent-correct metrics must use \"%\" as the unit.", fieldId: "mp-unit" },
  "plan:minimum-observations": { message: "Minimum observations must be at least 1.", fieldId: "mp-min-observations" },
  "plan:baseline-after-target": { message: "Baseline date is after the target date.", fieldId: "mp-baseline-asof" },
  "plan:channels-empty": { message: "At least one channel (independent or supported) is required.", fieldId: "mp-channels" },
  "plan:decision-rule-kind-empty": { message: "A decision-rule kind is required — this goal is not measurable without one.", fieldId: "mp-decision-rule-kind" },
  "plan:decision-rule-legacy": { message: "This legacy decision rule is no longer accepted on new plans — choose one of the canonical decision rules.", fieldId: "mp-decision-rule-kind" },
  "plan:decision-rule-unknown": { message: "Choose a canonical decision rule from the list.", fieldId: "mp-decision-rule-kind" },
};

/** Resolve an issue code that may carry a `:index` or `:legacyKind` suffix. */
export function lookupMeasurementPlanIssue(code: string): { message: string; fieldId: string } | undefined {
  if (MEASUREMENT_PLAN_ISSUE_TEXT[code]) return MEASUREMENT_PLAN_ISSUE_TEXT[code];
  const base = code.replace(/:[^:]+$/, "");
  return MEASUREMENT_PLAN_ISSUE_TEXT[base];
}

/**
 * `EvidenceState` (`@aivo/iep-contracts` `EVIDENCE_STATES`) — the closed
 * seven-state vocabulary for the Evidence Map's citation/goal chips: glyph +
 * text + color, always all three, per 06-accessibility-localization.md.
 * `denied` intentionally carries NO detail beyond the glyph/label — the
 * screen that uses this meta renders id+existence only for a denied source,
 * never content, matching the state's own definition.
 */
export const EVIDENCE_STATE_META: Record<EvidenceState, StateVisual> = {
  ok: { glyph: "✓", label: "OK", text: "#047857", bg: "#ECFDF5" },
  missing: { glyph: "◌", label: "Missing", text: "#B45309", bg: "#FEF7E6" },
  conflicting: { glyph: "⚡", label: "Conflicting", text: "#B91C1C", bg: "#FEECEB" },
  stale: { glyph: "◷", label: "Stale", text: "#475569", bg: "#F1F5F9" },
  waived: { glyph: "◑", label: "Waived", text: "#075985", bg: "#E0F2FE" },
  excluded: { glyph: "▧", label: "Excluded", text: "#475569", bg: "#F1F5F9", dashed: true },
  denied: { glyph: "🔒", label: "Access denied", text: "#B91C1C", bg: "#FEECEB" },
};

/** `MigrationRunState` (`@aivo/iep-contracts`) — `MigrationStepper` state chips. */
export const MIGRATION_RUN_STATE_META: Record<MigrationRunState, StateVisual> = {
  created: { glyph: "◔", label: "Created", text: "#475569", bg: "#F1F5F9" },
  inventory: { glyph: "◔", label: "Inventory", text: "#075985", bg: "#E0F2FE" },
  dry_run: { glyph: "◐", label: "Dry run", text: "#075985", bg: "#E0F2FE" },
  conflicts_pending: { glyph: "⚡", label: "Conflicts pending", text: "#B91C1C", bg: "#FEECEB" },
  ready_to_apply: { glyph: "◕", label: "Ready to apply", text: "#B45309", bg: "#FEF7E6" },
  applying: { glyph: "◐", label: "Applying", text: "#234F45", bg: "#EAF2EE" },
  applied: { glyph: "✓", label: "Applied", text: "#047857", bg: "#ECFDF5" },
  rolled_back: { glyph: "↺", label: "Rolled back", text: "#475569", bg: "#F1F5F9" },
  failed: { glyph: "⚠", label: "Failed", text: "#B91C1C", bg: "#FEECEB" },
  cancelled: { glyph: "✕", label: "Cancelled", text: "#475569", bg: "#F1F5F9" },
};

/** `MigrationConflictKind` (`@aivo/iep-contracts`) — human labels for the conflict queue. */
export const MIGRATION_CONFLICT_KIND_LABELS: Record<MigrationConflictKind, string> = {
  conflicting_active_plans: "Conflicting active plans",
  duplicate_goal: "Duplicate goal",
  version_mismatch: "Version mismatch",
  orphaned_progress: "Orphaned progress record",
  inconsistent_lifecycle: "Inconsistent lifecycle state",
  duplicate_learner_mapping: "Duplicate learner mapping",
  missing_reference: "Missing reference",
  unmapped_field: "Unmapped field",
};

/** `CompliancePackState` (`@aivo/iep-contracts`) — the pack lifecycle chip. */
export const COMPLIANCE_PACK_STATE_META: Record<CompliancePackState, StateVisual> = {
  draft: { glyph: "◑", label: "Draft", text: "#475569", bg: "#F1F5F9" },
  legal_review: { glyph: "◕", label: "Legal review", text: "#234F45", bg: "#EAF2EE" },
  approved: { glyph: "✓✓", label: "Approved", text: "#047857", bg: "#ECFDF5" },
  scheduled: { glyph: "◔", label: "Scheduled", text: "#075985", bg: "#E0F2FE" },
  active: { glyph: "●", label: "Active", text: "#234F45", bg: "#EAF2EE" },
  rolled_back: { glyph: "↺", label: "Rolled back", text: "#B45309", bg: "#FEF7E6" },
  retired: { glyph: "▣", label: "Retired", text: "#475569", bg: "#F1F5F9" },
};

/** `ServiceSessionOutcome` (`@aivo/iep-contracts`) — Provider Workspace session-log chips; absence vs cancellation stay visually distinct. */
export const SERVICE_SESSION_OUTCOME_META: Record<ServiceSessionOutcome, StateVisual> = {
  delivered: { glyph: "✓", label: "Delivered", text: "#047857", bg: "#ECFDF5" },
  partial: { glyph: "◐", label: "Partially delivered", text: "#B45309", bg: "#FEF7E6" },
  missed_learner_absent: { glyph: "⚠", label: "Missed — learner absent", text: "#B45309", bg: "#FEF7E6" },
  missed_provider_cancelled: { glyph: "⚠", label: "Missed — provider cancelled", text: "#B91C1C", bg: "#FEECEB" },
  missed_school_closed: { glyph: "⚠", label: "Missed — school closed", text: "#475569", bg: "#F1F5F9" },
  missed_other: { glyph: "⚠", label: "Missed — other reason", text: "#475569", bg: "#F1F5F9" },
};

/** `pwn-missing:*` codes (`services/iep-svc/src/domain/compliance/pwn.ts`) — human text + the field id each links to. */
export const PWN_ISSUE_TEXT: Record<string, { message: string; fieldId: string }> = {
  "pwn-missing:action.description": { message: "Action description is required.", fieldId: "pwn-action-description" },
  "pwn-missing:explanation": { message: "Explanation is required.", fieldId: "pwn-explanation" },
  "pwn-missing:evidenceReliedUpon": { message: "At least one piece of evidence relied upon is required.", fieldId: "pwn-evidence" },
  "pwn-missing:proceduralSafeguardsStatement": { message: "Procedural safeguards statement is required.", fieldId: "pwn-safeguards" },
  "pwn-missing:assistanceResources": { message: "At least one assistance resource is required.", fieldId: "pwn-resources" },
  "pwn-missing:optionsConsidered": { message: "Every option considered needs both the option and its rejection reason.", fieldId: "pwn-options" },
  "pwn-missing:issuingAgency": { message: "Issuing agency is required.", fieldId: "pwn-agency" },
  "pwn-missing:language": { message: "Language is required.", fieldId: "pwn-language" },
  "pwn-missing:authorId": { message: "PWN has no recorded author.", fieldId: "pwn-narrative" },
  "pwn-missing:reviewerId": { message: "Reviewer countersign is required before issuance.", fieldId: "pwn-countersign" },
  "pwn-missing:reviewerCountersignedAt": { message: "Reviewer countersign is required before issuance.", fieldId: "pwn-countersign" },
  "pwn-missing:pwn_record": { message: "No PWN record exists for this notice yet.", fieldId: "pwn-action-description" },
};
