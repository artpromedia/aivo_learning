/**
 * Closed agent-tool registry (pure metadata + executor port).
 *
 * Every tool the IEP Agent can use is declared here with its purpose
 * binding, authorization requirement, timeout, retry policy, and audit
 * event. The executor implementation (service layer) runs each tool under
 * the REQUESTING USER's authority — a tool call is an authorized read/write
 * on behalf of a human, never a model privilege. Tools absent from this
 * registry do not exist: a model output naming an unknown tool is a
 * validation failure.
 *
 * Write scope is drafts, tasks, and recommendations ONLY (AGENT_WRITE_TOOLS
 * in @aivo/iep-contracts); there is no tool that mutates the legal record.
 */

import { AGENT_TOOLS, AGENT_WRITE_TOOLS } from "@aivo/iep-contracts";
import type { AgentAudience, AgentToolName } from "@aivo/iep-contracts";

export interface ToolSpec {
  name: AgentToolName;
  /** What the tool is for — bound into the purpose check of every call. */
  purpose: string;
  /** Permission the REQUESTING USER must hold on the learner. */
  permission: string;
  /** Audiences allowed to trigger the tool at all. */
  audiences: readonly AgentAudience[] | "all_staff" | "all";
  /** Whether family/student projections filter this tool's output. */
  projected: boolean;
  timeoutMs: number;
  /** Bounded retries for transient dependency failures. */
  retries: number;
  /** Audit event type written per execution. */
  auditEvent: string;
  writes: boolean;
  /** What the receipt retains — never raw child data. */
  retention: "ids_and_digests";
}

const STAFF: readonly AgentAudience[] = [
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
  "invited_specialist",
];

function read(
  name: AgentToolName,
  purpose: string,
  opts: Partial<Pick<ToolSpec, "permission" | "audiences" | "timeoutMs">> = {},
): ToolSpec {
  return {
    name,
    purpose,
    permission: opts.permission ?? "iep:read",
    audiences: opts.audiences ?? "all",
    projected: true,
    timeoutMs: opts.timeoutMs ?? 5000,
    retries: 2,
    auditEvent: `IEP_AGENT_TOOL_${name.toUpperCase()}`,
    writes: false,
    retention: "ids_and_digests",
  };
}

export const TOOL_REGISTRY: Readonly<Record<AgentToolName, ToolSpec>> = {
  read_active_iep_version: read("read_active_iep_version", "Ground answers in the current legal document"),
  read_iep_version: read("read_iep_version", "Read a selected historical version"),
  compare_iep_versions: read("compare_iep_versions", "Field-level diff between two versions"),
  read_brain_profile: read("read_brain_profile", "Approved Brain identity and profile revision", {
    audiences: STAFF,
  }),
  read_evidence_snapshot_metadata: read("read_evidence_snapshot_metadata", "Evidence snapshot identity, hash, freshness"),
  read_assessments: read("read_assessments", "Assessments and reevaluations", { audiences: STAFF }),
  read_goal_measurement_plans: read("read_goal_measurement_plans", "Exact team-approved measurement plans"),
  read_goal_observations: read("read_goal_observations", "Exactly-linked observations incl. exclusions"),
  read_progress_snapshots: read("read_progress_snapshots", "Decision-rule progress computations"),
  read_progress_reports: read("read_progress_reports", "Released periodic progress reports"),
  read_curriculum_objectives: read("read_curriculum_objectives", "Curriculum objectives and standards"),
  read_classroom_evidence: read("read_classroom_evidence", "Classroom/tutor evidence linked to an exact goal", {
    audiences: STAFF,
  }),
  read_performance_channels: read("read_performance_channels", "Independent vs supported performance, separately"),
  read_access_barrier_events: read("read_access_barrier_events", "Access-barrier events affecting interpretation"),
  read_accommodations: read("read_accommodations", "Accommodations and implementation acknowledgements"),
  read_implementation_acks: read("read_implementation_acks", "Staff acknowledgement status", { audiences: STAFF }),
  read_service_prescriptions: read("read_service_prescriptions", "Prescribed services"),
  read_service_delivery: read("read_service_delivery", "Delivered and missed sessions, make-up ledger"),
  read_team_observations: read("read_team_observations", "Team-entered observations", { audiences: STAFF }),
  read_parent_input: read("read_parent_input", "Family-entered input"),
  read_learner_preferences: read("read_learner_preferences", "Learner voice and transition interests"),
  read_meetings: read("read_meetings", "Meetings, participants, decisions"),
  read_notices: read("read_notices", "Notices and PWN state"),
  read_tasks_deadlines: read("read_tasks_deadlines", "Open tasks and timeline deadlines"),
  read_signatures: read("read_signatures", "Signature status bound to version hashes"),
  read_source_document_extracts: read("read_source_document_extracts", "Authorized evidence extracts from source documents", {
    audiences: STAFF,
    timeoutMs: 8000,
  }),
  validate_patch: {
    ...read("validate_patch", "Validate a typed patch against the exact base version"),
    audiences: STAFF,
  },
  draft_artifact: {
    name: "draft_artifact",
    purpose: "Persist a non-authoritative draft (section, goal, report narrative, agenda, summary, PWN text)",
    permission: "iep:write",
    audiences: "all",
    projected: true,
    timeoutMs: 5000,
    retries: 1,
    auditEvent: "IEP_AGENT_DRAFT_SAVED",
    writes: true,
    retention: "ids_and_digests",
  },
  create_task: {
    name: "create_task",
    purpose: "Create a deduped review/evidence task for a named human",
    permission: "iep:write",
    audiences: "all",
    projected: true,
    timeoutMs: 5000,
    retries: 1,
    auditEvent: "IEP_AGENT_TASK_CREATED",
    writes: true,
    retention: "ids_and_digests",
  },
  submit_recommendation: {
    name: "submit_recommendation",
    purpose: "Submit a typed-patch recommendation into the human decision chain",
    permission: "iep:recommend",
    audiences: STAFF,
    projected: false,
    timeoutMs: 5000,
    retries: 1,
    auditEvent: "IEP_AGENT_RECOMMENDATION_SUBMITTED",
    writes: true,
    retention: "ids_and_digests",
  },
};

/** Registry invariants, asserted at module load (fail fast at boot). */
for (const name of AGENT_TOOLS) {
  if (!TOOL_REGISTRY[name]) throw new Error(`tool registry missing spec: ${name}`);
}
for (const [name, spec] of Object.entries(TOOL_REGISTRY)) {
  const declaredWrite = (AGENT_WRITE_TOOLS as readonly string[]).includes(name);
  if (spec.writes !== declaredWrite) {
    throw new Error(`tool ${name} write flag disagrees with AGENT_WRITE_TOOLS`);
  }
}
