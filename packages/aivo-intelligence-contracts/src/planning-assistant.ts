/**
 * Planning Assistant contracts (AIVO Planning Assistant program).
 *
 * The frozen machine vocabulary between the adult planning-assistant
 * orchestrator (family-svc), the bounded planning turn (ai-svc
 * `planning/`), and the product plane (web/mobile assistant surfaces).
 *
 * Invariants enforced by shape:
 * - TWO workflows only, strictly role-separated: `teacher_syllabus`
 *   (teacher) and `parent_holiday_learning` (parent). A turn is bound to
 *   exactly one.
 * - Action vocabularies are CLOSED per workflow and restated in lockstep
 *   with ai-svc `planning/actions.py` (TEACHER_ACTION_KINDS /
 *   PARENT_ACTION_KINDS); the vocabulary test pins them against drift.
 *   The learner tutor vocabulary (advance/remediate/…) is deliberately
 *   NOT reused — adult planning speaks its own language.
 * - Tool classes are CLOSED: read | draft_write | approval_required |
 *   prohibited. Publication, approval, activation, completion marking,
 *   mastery/grade/diagnosis mutation and LMS writes are PROHIBITED by
 *   vocabulary — no registry may carry them (the release gate asserts
 *   this structurally).
 * - The turn response is VISIBLE-ONLY by shape: `displayMessage`,
 *   structured action payloads, decision codes, warnings. There is no
 *   field for hidden chain-of-thought, and the ai-svc loop never emits
 *   one.
 * - Serving honesty follows the tutor-agent contract: self-hosted only
 *   with gateway attribution; a turn that never reached a model is a
 *   deterministic fallback.
 */

/* -------------------------- Contract identity ------------------------- */

export const PLANNING_ASSISTANT_CONTRACT_VERSION = "1.0.0" as const;

/** Wire schema version stamped on every turn request/response. */
export const PLANNING_ASSISTANT_SCHEMA_VERSION = 1 as const;

/* ------------------------------ Workflows ----------------------------- */

export const PLANNING_WORKFLOWS = [
  "teacher_syllabus",
  "parent_holiday_learning",
] as const;
export type PlanningWorkflow = (typeof PLANNING_WORKFLOWS)[number];

/* --------------------------- Session status --------------------------- */

export const PLANNING_ASSISTANT_SESSION_STATUSES = [
  "CREATED",
  "COLLECTING_CONTEXT",
  "PROCESSING_SOURCE",
  "NEEDS_INPUT",
  "TOOL_RUNNING",
  "PROPOSAL_READY",
  "VALIDATING",
  "READY_FOR_REVIEW",
  "READY_FOR_APPROVAL",
  "APPLIED",
  "ACTIVE",
  "PAUSED",
  "COMPLETED",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
] as const;
export type PlanningAssistantSessionStatus =
  (typeof PLANNING_ASSISTANT_SESSION_STATUSES)[number];

/** Statuses in which an assistant session still accepts turns. */
export const PLANNING_ASSISTANT_OPEN_STATUSES = [
  "CREATED",
  "COLLECTING_CONTEXT",
  "PROCESSING_SOURCE",
  "NEEDS_INPUT",
  "TOOL_RUNNING",
  "PROPOSAL_READY",
  "VALIDATING",
  "READY_FOR_REVIEW",
  "READY_FOR_APPROVAL",
] as const satisfies readonly PlanningAssistantSessionStatus[];

/* ------------------------------ Turn kinds ---------------------------- */

export const PLANNING_ASSISTANT_TURN_KINDS = [
  "action",
  "tool_request",
  "fallback",
] as const;
export type PlanningAssistantTurnKind =
  (typeof PLANNING_ASSISTANT_TURN_KINDS)[number];

/* ------------------------------ Tool classes -------------------------- */

export const PLANNING_ASSISTANT_TOOL_CLASSES = [
  "read",
  "draft_write",
  "approval_required",
  "prohibited",
] as const;
export type PlanningAssistantToolClass =
  (typeof PLANNING_ASSISTANT_TOOL_CLASSES)[number];

/**
 * Operations that may NEVER appear in any assistant tool registry, under
 * any name that maps to them. The release gate greps registries against
 * this list; the orchestrator refuses them defensively as well.
 */
export const PLANNING_ASSISTANT_PROHIBITED_OPERATIONS = [
  "publish_curriculum",
  "archive_curriculum",
  "end_assignment",
  "change_teacher_relationship",
  "change_tenant",
  "write_to_lms",
  "approve_holiday_plan",
  "activate_holiday_plan",
  "mark_activity_complete",
  "change_mastery",
  "change_curriculum_published_state",
  "alter_due_assignment",
  "submit_to_lms",
  "change_grade",
  "change_diagnosis",
  "change_iep",
  "change_schooling_mode",
  "set_education_context",
  "confirm_affiliation",
] as const;

/* --------------------------- Action vocabularies ----------------------- */

/** CLOSED teacher action kinds — lockstep with ai-svc planning/actions.py. */
export const TEACHER_PLANNING_ACTION_KINDS = [
  "ask_question",
  "present_source_summary",
  "present_missing_information",
  "present_curriculum_proposal",
  "present_version_diff",
  "present_standard_validation",
  "present_pacing_preview",
  "present_teaching_preview",
  "present_ready_for_review",
  "say",
] as const;
export type TeacherPlanningActionKind =
  (typeof TEACHER_PLANNING_ACTION_KINDS)[number];

/** CLOSED parent action kinds — lockstep with ai-svc planning/actions.py. */
export const PARENT_PLANNING_ACTION_KINDS = [
  "ask_preference",
  "present_break",
  "present_learning_priorities",
  "present_holiday_plan",
  "present_workload_warning",
  "present_plan_diff",
  "present_ready_for_approval",
  "present_active_plan_summary",
  "say",
] as const;
export type ParentPlanningActionKind =
  (typeof PARENT_PLANNING_ACTION_KINDS)[number];

export const PLANNING_ACTION_KINDS_BY_WORKFLOW = {
  teacher_syllabus: TEACHER_PLANNING_ACTION_KINDS,
  parent_holiday_learning: PARENT_PLANNING_ACTION_KINDS,
} as const satisfies Record<PlanningWorkflow, readonly string[]>;

/* ------------------------------ Wire types ----------------------------- */

/** Tool schema surfaced to the model (server-owned; names are the law). */
export interface PlanningToolSchema {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface PlanningToolResult {
  name: string;
  /** Redacted, digest-stable result payload. */
  result: Record<string, unknown>;
}

export interface PlanningTokenEnvelope {
  limit: number;
  promptTokensUsed: number;
  completionTokensUsed: number;
}

/**
 * One stateless planning turn request (family-svc → ai-svc). The
 * orchestrator owns session state and tool execution; ai-svc owns the
 * bounded model turn.
 */
export interface PlanningAssistantTurnRequest {
  schemaVersion: typeof PLANNING_ASSISTANT_SCHEMA_VERSION;
  workflow: PlanningWorkflow;
  sessionId: string;
  tenantId: string;
  actorId: string;
  actorRole: string;
  locale: string | null;
  currentState: PlanningAssistantSessionStatus;
  /** Minimized, privacy-filtered context summary — never raw narrative. */
  contextSummary: string;
  userMessage: string | null;
  visibleHistoryDigest: string;
  allowedActions: readonly string[];
  allowedTools: readonly PlanningToolSchema[];
  toolResults: readonly PlanningToolResult[];
  roundtrip: number;
  tokenEnvelope: PlanningTokenEnvelope;
  modelTier: "plan";
}

export interface PlanningToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface PlanningServingReceipt {
  mode:
    | "aivo_self_hosted"
    | "hosted_fallback"
    | "deterministic_fallback";
  model: string;
  deploymentId: string | null;
  artifactDigest: string | null;
  servingStage: string | null;
  promptVersion: string;
}

export interface PlanningTurnUsage {
  promptTokens: number;
  completionTokens: number;
  model: string;
}

/**
 * One planning turn response. VISIBLE-ONLY by shape: user-facing copy,
 * a structured action, tool requests, decision codes — never hidden
 * model reasoning.
 */
export interface PlanningAssistantTurnResponse {
  schemaVersion: typeof PLANNING_ASSISTANT_SCHEMA_VERSION;
  kind: PlanningAssistantTurnKind;
  /** Concise user-facing explanation (quality-gated in ai-svc). */
  displayMessage: string | null;
  /** The structured action payload (discriminated by `kind` inside). */
  action: Record<string, unknown> | null;
  toolCalls: readonly PlanningToolCall[] | null;
  /** Proposal patch the orchestrator persists as a DRAFT proposal row. */
  proposalPatch: Record<string, unknown> | null;
  /** Requested session-state transition (validated server-side). */
  stateTransition: PlanningAssistantSessionStatus | null;
  warnings: readonly string[];
  fallbackReason: string | null;
  usage: PlanningTurnUsage;
  servingReceipt: PlanningServingReceipt;
}

/* --------------------------- Proposal lifecycle ------------------------ */

export const PLANNING_PROPOSAL_STATUSES = [
  "DRAFT",
  "ACCEPTED",
  "REJECTED",
  "APPLIED",
  "SUPERSEDED",
] as const;
export type PlanningProposalStatus =
  (typeof PLANNING_PROPOSAL_STATUSES)[number];

/* ------------------------------- Guards -------------------------------- */

export function isPlanningWorkflow(v: unknown): v is PlanningWorkflow {
  return (
    typeof v === "string" &&
    (PLANNING_WORKFLOWS as readonly string[]).includes(v)
  );
}

export function planningActionKindsFor(
  workflow: PlanningWorkflow,
): readonly string[] {
  return PLANNING_ACTION_KINDS_BY_WORKFLOW[workflow];
}

export function isPlanningSessionOpen(
  status: PlanningAssistantSessionStatus,
): boolean {
  return (PLANNING_ASSISTANT_OPEN_STATUSES as readonly string[]).includes(
    status,
  );
}
