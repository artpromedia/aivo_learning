/**
 * iep-svc audit helper.
 *
 * Wraps `appendAudit` (@aivo/db) so every canonical-record write and every
 * child-level (learner-scoped) read lands in the hash-chained `audit_events`
 * table with a consistent shape — the IEP legal record is FERPA/IDEA
 * protected and every touch must be traceable to a row here. Mirrors
 * assessment-svc's `lib/audit.ts` enumerated event-type union pattern.
 *
 * Audit-write failures must NEVER break the request: they log a warn-level
 * breadcrumb and return.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { iepRouteLog } from "./route-log.js";

export type IepAuditEventType =
  // Plan lifecycle
  | "IEP_PLAN_CREATED"
  | "IEP_PLAN_READ"
  // DV9 trial data
  | "IEP_TRIALS_RECORDED"
  | "IEP_TRIALS_READ"
  | "IEP_TASK_ANALYSIS_CREATED"
  | "IEP_TASK_ANALYSIS_RETIRED"
  | "IEP_TASK_ANALYSES_READ"
  | "IEP_BEHAVIOR_PLAN_CREATED"
  | "IEP_BEHAVIOR_RECORDED"
  | "IEP_BEHAVIOR_READ"
  | "IEP_DAILY_SHEET_WRITTEN"
  | "IEP_DAILY_SHEETS_READ"
  | "IEP_CONTENT_EXCLUSION_SET"
  | "IEP_CONTENT_EXCLUSION_CLEARED"
  | "IEP_CONTENT_EXCLUSIONS_READ"
  | "IEP_LIFECYCLE_TRANSITIONED"
  // Versions
  | "IEP_VERSION_CREATED"
  | "IEP_VERSION_READ"
  | "IEP_VERSION_ACTIVATED"
  | "IEP_VERSION_ACTIVATION_BLOCKED"
  | "IEP_VERSION_SUPERSEDED"
  // Goals / objectives / measurement plans
  | "IEP_GOAL_CREATED"
  | "IEP_GOAL_UPDATED"
  | "IEP_GOAL_LESSON_CONTEXT_READ"
  | "IEP_OBJECTIVE_CREATED"
  | "IEP_SKILL_REFS_RESOLVED"
  | "IEP_OBJECTIVE_UPDATED"
  | "IEP_MEASUREMENT_PLAN_CREATED"
  | "IEP_MEASUREMENT_PLAN_SUPERSEDED"
  // Observations
  | "IEP_OBSERVATION_RECORDED"
  | "IEP_OBSERVATION_UNLINKED"
  | "IEP_OBSERVATION_EXCLUDED"
  | "IEP_OBSERVATION_CORRECTED"
  | "IEP_OBSERVATION_OWNERSHIP_DENIED"
  // C06 — a reused sourceEventId carried a different observation payload (409, nothing written)
  | "IEP_OBSERVATION_REPLAY_CONFLICT"
  // Progress
  | "IEP_GOAL_PROGRESS_COMPUTED"
  | "IEP_PROGRESS_REPORT_CREATED"
  | "IEP_PROGRESS_REPORT_RELEASED"
  | "IEP_PROGRESS_REPORT_FAMILY_READ"
  | "IEP_SUPPORT_SECTION_CREATED"
  | "IEP_SUPPORT_SECTION_UPDATED"
  | "IEP_SUPPORT_SECTION_REMOVED"
  | "IEP_DRAFT_RESUMED"
  | "IEP_PROVIDER_CONTRIBUTION_CREATED"
  | "IEP_PROVIDER_CONTRIBUTION_SUBMITTED"
  | "IEP_PROVIDER_CONTRIBUTION_DECIDED"
  | "IEP_VERSION_SECTION_SAVED"
  | "IEP_DRAFT_SUBMITTED"
  | "IEP_DRAFT_REOPENED"
  | "IEP_IMPORT_MATERIALIZED"
  | "IEP_PROGRESS_REPORT_ACKNOWLEDGED"
  // Access / drilldown
  | "IEP_DRILLDOWN_READ"
  | "IEP_ACCESS_DENIED"
  // Internal event ingestion
  | "IEP_INTERNAL_EVENT_INGESTED"
  | "IEP_UNLINKED_EVIDENCE_TASK_CREATED"
  // Wave 2 — Meetings
  | "IEP_MEETING_CREATED"
  | "IEP_MEETING_UPDATED"
  | "IEP_MEETING_PARTICIPANT_ADDED"
  | "IEP_MEETING_PARTICIPANT_UPDATED"
  | "IEP_EXCUSAL_REQUESTED"
  | "IEP_EXCUSAL_DECIDED"
  | "IEP_PARENT_PARTICIPATION_ATTEMPT_RECORDED"
  | "IEP_MEETING_DECISION_RECORDED"
  | "IEP_MEETING_READINESS_READ"
  // Wave 2 — Notices / PWN
  | "IEP_FAMILY_NOTICE_RECEIPT"
  | "IEP_NOTICE_CREATED"
  | "IEP_NOTICE_ISSUED"
  | "IEP_NOTICE_ISSUANCE_BLOCKED"
  | "IEP_PARENT_NOTICE_LANGUAGE_SET"
  | "IEP_NOTICE_DELIVERED"
  | "IEP_PWN_CREATED"
  | "IEP_PWN_UPDATED"
  | "IEP_PWN_NARRATIVE_DRAFTED"
  | "IEP_PWN_NARRATIVE_BLOCKED"
  | "IEP_PWN_COUNTERSIGNED"
  | "IEP_PWN_REVIEW_INVALIDATED"
  // Wave 2 — Consent
  | "IEP_CONSENT_REQUESTED"
  | "IEP_CONSENT_DECIDED"
  | "IEP_CONSENT_REVOKED"
  // Wave 2 — Signatures
  | "IEP_SIGNATURE_CREATED"
  | "IEP_SIGNATURE_REJECTED"
  | "IEP_SIGNATURES_VOIDED"
  // B06 — family requests (ids/enums in details, never the family's words)
  | "IEP_FAMILY_REQUEST_CREATED"
  | "IEP_FAMILY_REQUEST_TRANSITIONED"
  // Private plan-less family drafts & suggestion-only writing assistance (never free text)
  | "IEP_FAMILY_DRAFT_SAVED"
  | "IEP_FAMILY_DRAFT_DELETED"
  | "IEP_FAMILY_DRAFT_SHARED"
  | "IEP_WRITING_ASSIST_GENERATED"
  // Wave 2 — Recommendations / decisions / apply saga
  | "IEP_RECOMMENDATION_CREATED"
  | "IEP_RECOMMENDATION_DECIDED"
  | "IEP_APPLY_SAGA_STARTED"
  | "IEP_APPLY_SAGA_STEP_COMPLETED"
  | "IEP_APPLY_SAGA_COMPLETED"
  | "IEP_APPLY_SAGA_COMPENSATED"
  | "IEP_APPLY_SAGA_RESUMED"
  // F11 — an approved decision whose apply saga failed to run is a durable,
  // auditable fact, never only a log line.
  | "IEP_APPLY_SAGA_FAILED"
  // Wave 2 — Agent sessions
  | "IEP_AGENT_SESSION_CREATED"
  | "IEP_AGENT_TURN_COMPLETED"
  | "IEP_AGENT_REFUSAL_RECORDED"
  // F09 — typed agent artifact actions (registry audit events)
  | "IEP_AGENT_DRAFT_SAVED"
  | "IEP_AGENT_TASK_CREATED"
  | "IEP_AGENT_RECOMMENDATION_SUBMITTED"
  // Wave 2 — Read models
  | "IEP_READ_MODEL_ACCESSED"
  // Wave 2 — Migration runs
  | "IEP_MIGRATION_RUN_CREATED"
  | "IEP_MIGRATION_RUN_READ"
  | "IEP_MIGRATION_RUN_DRY_RUN_RECORDED"
  | "IEP_MIGRATION_CONFLICT_RESOLVED"
  | "IEP_MIGRATION_RUN_APPLIED"
  | "IEP_MIGRATION_RUN_ROLLED_BACK"
  | "IEP_MIGRATION_RUN_ROLLBACK_BLOCKED"
  | "IEP_MIGRATION_PARITY_COMPARED"
  | "IEP_MIGRATION_CUTOVER_READINESS_READ"
  // Wave 3 — Rights transfer
  | "IEP_RIGHTS_TRANSFER_RECORDED"
  // Wave 3 — Unlinked-evidence link assignment
  | "IEP_OBSERVATION_GOAL_ASSIGNED"
  // Wave 3 — Compliance packs (legal-review gate)
  | "IEP_COMPLIANCE_PACK_SEEDED"
  | "IEP_COMPLIANCE_PACK_READ"
  | "IEP_COMPLIANCE_PACK_APPROVED"
  | "IEP_COMPLIANCE_PACK_APPROVAL_DENIED"
  | "IEP_COMPLIANCE_RESULTS_PERSISTED"
  // Wave 3 — Saga re-trigger
  | "IEP_APPLY_SAGA_RETRIGGERED"
  // Wave 3 — Exports
  | "IEP_EXPORT_PLAN_JSON"
  | "IEP_EXPORT_TRANSFER_PACKET"
  | "IEP_EXPORT_PARENT_PACKAGE"
  | "IEP_EXPORT_SERVICE_DELIVERY_CSV"
  | "IEP_EXPORT_GOAL_PROGRESS_CSV"
  // Wave 1 completion — team membership (sped_team_memberships)
  | "IEP_TEAM_MEMBERSHIP_CREATED"
  | "IEP_TEAM_MEMBERSHIP_REVOKED"
  // Wave 1 completion — draft-version content sections (mirrors goals.ts)
  | "IEP_PRESENT_LEVEL_CREATED"
  | "IEP_PRESENT_LEVEL_UPDATED"
  | "IEP_PLACEMENT_CREATED"
  | "IEP_PLACEMENT_UPDATED"
  | "IEP_ASSESSMENT_PARTICIPATION_CREATED"
  | "IEP_ASSESSMENT_PARTICIPATION_UPDATED"
  | "IEP_SPECIAL_FACTORS_CREATED"
  | "IEP_SPECIAL_FACTORS_UPDATED"
  // Wave 1 completion — first service prescription on a draft version
  | "IEP_SERVICE_PRESCRIPTION_CREATED"
  // Wave 1 completion — service delivery / session logging
  | "IEP_SERVICE_DELIVERY_LOGGED"
  // IDEA-event routes + timeline read model
  | "IEP_IDEA_EVENT_RECORDED"
  | "IEP_IDEA_EVENTS_READ"
  | "IEP_TIMELINE_READ"
  // Screen read models (evidence-readiness, school queues, caseload actions,
  // district recommendation pipeline)
  | "IEP_EVIDENCE_READINESS_READ"
  | "IEP_SCHOOL_QUEUES_READ"
  | "IEP_CASELOAD_ACTIONS_READ"
  | "IEP_RECOMMENDATION_PIPELINE_READ"
  // School-wide caseload enumeration (school-scoped staff read; DISTRICT_ADMIN/
  // PLATFORM_ADMIN reads of the same route are audited as IEP_DRILLDOWN_READ)
  | "IEP_SCHOOL_CASELOAD_READ"
  // District-to-classroom journey (design handoff 2026-09) — case-manager
  // bootstrap (team.bootstrap_case_manager), the implementation-
  // responsibility loop, blocker escalation, teacher projection reads.
  | "IEP_CASE_MANAGER_ASSIGNED"
  | "IEP_CASE_MANAGER_REASSIGNED"
  | "IEP_CASE_MANAGER_READ"
  | "IEP_RESPONSIBILITY_ASSIGNED"
  | "IEP_RESPONSIBILITY_ACKNOWLEDGED"
  | "IEP_RESPONSIBILITY_REASSIGNED"
  | "IEP_RESPONSIBILITY_SUPERSEDED"
  | "IEP_IMPLEMENTATION_BLOCKER_RAISED"
  | "IEP_IMPLEMENTATION_BLOCKER_RESPONDED"
  | "IEP_TEACHER_IMPLEMENTATION_READ";

export interface EmitIepAuditInput {
  db: unknown;
  request: FastifyRequest;
  eventType: IepAuditEventType;
  tenantId: string | null;
  learnerId?: string | null;
  resourceId?: string | null;
  resourceType?: string;
  details?: Record<string, unknown>;
}

export async function emitIepAudit(input: EmitIepAuditInput): Promise<void> {
  // Routes set `request.auth` from the verified JWT (see routes/schemas.ts
  // `authenticate` preHandler).
  const auth = (input.request as unknown as { auth?: { sub?: string; role?: string } }).auth ?? {};
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: input.resourceType ?? "iep",
      resourceId: input.resourceId ?? null,
      details: {
        learnerId: input.learnerId ?? null,
        callerRole: auth.role ?? null,
        ...input.details,
      },
      ipAddress:
        (input.request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
        input.request.ip ||
        null,
      userAgent: input.request.headers["user-agent"] ?? null,
    });
  } catch (err) {
    iepRouteLog.logger.warn(
      {
        eventType: input.eventType,
        learnerId: input.learnerId,
        err,
      },
      "iep-svc audit append failed",
    );
  }
}
