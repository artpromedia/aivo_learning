/**
 * assessment-svc audit helper.
 *
 * Wraps `appendAudit` so every parent-assessment / IEP / baseline event
 * lands in the hash-chained `audit_events` table with consistent shape.
 * Audit-write failures must NEVER break the assessment flow — they log
 * a warn-level breadcrumb and return.
 *
 * Event types emitted here are consent-critical because parent
 * assessments and IEP documents touch protected learner information.
 * Reviewers should be able to trace every state change to a row in
 * `audit_events`.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { assessmentRouteLog } from "./route-log.js";

export type AssessmentAuditEventType =
  | "PARENT_ASSESSMENT_SUBMITTED"
  | "PARENT_ASSESSMENT_UPDATED"
  | "PARENT_INSIGHT_GENERATED"
  | "BASELINE_ASSESSMENT_STARTED"
  | "BASELINE_ASSESSMENT_PROGRESS"
  | "BASELINE_ASSESSMENT_PAUSED"
  | "BASELINE_ASSESSMENT_COMPLETED"
  // Guardian acknowledgement of a canonical profile revision (WS5) — the
  // family-facing decision receipt, pinned to the exact revision uuid.
  | "PROFILE_GUARDIAN_ACKNOWLEDGED"
  // Authorized profile reads (four-area Discovery contract §7): a care-team
  // projection served, any denied adult/raw profile read, and every audited
  // platform-support read. Rows name the surface, audience, tiers and codes —
  // never profile content.
  | "PROFILE_CARE_TEAM_VIEWED"
  | "PROFILE_READ_DENIED"
  | "PROFILE_SUPPORT_ACCESS_READ"
  // Care-team baseline readiness (ADR 0014): requirement-set replacement +
  // parent/admin waiver lifecycle — child-record mutations, always audited.
  | "BASELINE_REQUIREMENTS_REPLACED"
  | "BASELINE_REQUIREMENT_WAIVED"
  | "BASELINE_REQUIREMENT_REINSTATED"
  | "IEP_UPLOADED"
  | "IEP_EXTRACTED"
  // Retired unreviewed ingestion (WS3): an authenticated caller hit a 410
  // legacy write stub — a stale-client signal, never a state change.
  | "LEGACY_IEP_INGESTION_REFUSED"
  // Canonical IEP source-document pipeline (WS7): every byte-touching action
  // on a stored IEP source document is traceable.
  | "IEP_SOURCE_DOCUMENT_UPLOADED"
  | "IEP_SOURCE_DOCUMENT_REJECTED"
  | "IEP_SOURCE_DOCUMENT_DOWNLOADED"
  | "IEP_SOURCE_DOCUMENT_DELETED"
  | "IEP_SOURCE_DOCUMENT_RETENTION_DELETED"
  | "IEP_INGESTION_ITEM_DECIDED"
  | "IEP_INGESTION_FINALIZED"
  | "IEP_SHARED_WITH_PARENT"
  | "IEP_ACCOMMODATION_UPDATED"
  | "TEACHER_ASSESSMENT_SUBMITTED"
  | "THERAPIST_ASSESSMENT_SUBMITTED"
  | "SENSORY_PROFILE_UPDATED"
  | "ACCESSIBILITY_PREFERENCES_UPDATED"
  // Core assessment attempts (audit-trail core)
  | "ASSESSMENT_ATTEMPT_STARTED"
  | "ASSESSMENT_RESPONSE_RECORDED"
  | "ASSESSMENT_ATTEMPT_COMPLETED"
  // IEP authoring/lifecycle (audit-trail-35)
  | "IEP_DRAFT_CREATED"
  | "IEP_DRAFT_UPDATED"
  | "IEP_DRAFT_DELETED"
  | "IEP_PRESENT_LEVELS_UPDATED"
  | "IEP_GOAL_CREATED"
  | "IEP_GOAL_UPDATED"
  | "IEP_GOAL_DELETED"
  | "IEP_SERVICE_CREATED"
  | "IEP_SERVICE_UPDATED"
  | "IEP_SERVICE_DELETED"
  | "IEP_LIFECYCLE_TRANSITIONED"
  // IEP collaboration (audit-trail-36, audit-trail-05)
  | "IEP_TEAM_MEMBER_ADDED"
  | "IEP_TEAM_MEMBER_REMOVED"
  | "IEP_COMMENT_POSTED"
  | "IEP_COMMENT_RESOLVED"
  | "IEP_REVISION_RECORDED"
  | "IEP_REVIEW_NOTIFIED"
  | "IEP_SIGNATURE_ADDED"
  | "IEP_FINALISED"
  // IEP evaluations (audit-trail-37)
  | "IEP_EVALUATION_CREATED"
  | "IEP_EVALUATION_UPDATED"
  | "IEP_EVALUATION_AI_SUGGESTED"
  | "IEP_EVALUATION_SUBMITTED"
  | "IEP_EVALUATION_DECISION_RECORDED"
  // IEP parent-share (audit-trail-38)
  | "IEP_SHARE_LINK_CREATED"
  | "IEP_SHARE_LINK_REVOKED"
  // IEP updates: notes/reports/amendments/preferences (audit-trail-39)
  | "IEP_PROGRESS_NOTE_POSTED"
  | "IEP_PROGRESS_REPORT_CREATED"
  | "IEP_PROGRESS_REPORT_UPDATED"
  | "IEP_PROGRESS_REPORT_SENT"
  | "IEP_AMENDMENT_PROPOSED"
  | "IEP_AMENDMENT_ACKNOWLEDGED"
  | "IEP_AMENDMENT_OBJECTED"
  | "IEP_AMENDMENT_MERGED"
  | "IEP_NOTIFICATION_PREFERENCES_UPDATED"
  // Evidence ledger + profile synthesis (ADR 0009)
  | "PROFILE_REVISION_SYNTHESIZED"
  | "PROFILE_REVISION_APPROVED"
  | "PROFILE_REVISION_PRESENTATION_APPROVED"
  | "BASELINE_PREK_OBSERVATIONAL_COMPLETED"
  // B07: adult-assisted / probe PreK observation evidence recorded on the ladder.
  | "PREK_OBSERVATIONS_RECORDED"
  // K6: kindergarten facilitator observations (same table, grade_band K; never the alignment).
  | "K_OBSERVATIONS_RECORDED"
  // A2: PreK / K observation recording refused because effective guardian consent is missing.
  | "OBSERVATION_CONSENT_BLOCKED"
  | "PROFILE_REVISION_REJECTED"
  | "IEP_EVALUATION_EVIDENCE_SUMMARIZED"
  // Care-team baseline readiness (ADR 0014): requirement policy lifecycle +
  // gate decisions. Every policy edit, waiver, and blocked gate is traceable.
  | "BASELINE_REQUIREMENTS_REPLACED"
  | "BASELINE_REQUIREMENT_WAIVED"
  | "BASELINE_REQUIREMENT_REINSTATED"
  | "BASELINE_READINESS_EVALUATED"
  | "BASELINE_START_BLOCKED"
  | "BASELINE_FINALIZE_BLOCKED"
  // A discovery write (resume / answer / pause / finalize) was refused because
  // guardian consent is not effective: the run was parked with every response
  // preserved and nothing more was scored (migration 0394).
  | "BASELINE_COLLECTION_PARKED"
  // B14: every write (and every refusal) of the learner's baseline access
  // preferences — response mode / read-aloud, with the version compared and
  // the mode state that admitted or refused the choice.
  | "BASELINE_ACCESS_PREFERENCES_UPDATED"
  // District/school policy templates (ADR 0014, migration 0189): every
  // template lifecycle action is traceable, and PLATFORM_ADMIN reads of
  // tenant-scoped aggregates are audited too.
  | "BASELINE_POLICY_TEMPLATE_CREATED"
  | "BASELINE_POLICY_TEMPLATE_UPDATED"
  | "BASELINE_POLICY_TEMPLATE_ACTIVATED"
  | "BASELINE_POLICY_TEMPLATE_ARCHIVED"
  | "BASELINE_POLICY_TEMPLATE_COVERAGE_VIEWED"
  | "BASELINE_POLICY_TEMPLATE_AUDIT_VIEWED"
  | "BASELINE_POLICY_EXCEPTION_REQUESTED"
  | "BASELINE_POLICY_EXCEPTION_APPROVED"
  | "BASELINE_POLICY_EXCEPTION_DENIED"
  // B10: Speech Discovery educational probes — recorded (source
  // educational_probe) and specialist-reviewed (provenance unchanged).
  | "SPEECH_PROBE_RECORDED"
  | "SPEECH_PROBE_REVIEWED"
  | "SPEECH_PROBE_RELABEL_REFUSED"
  // A4: Operator acceptance (or refusal when missing an approval reference)
  // of a narrower assessment bank default via AIVO_BASELINE_BANK_ACCEPT_NARROWER.
  | "BASELINE_NARROWER_BANK_ACCEPTED"
  | "BASELINE_NARROWER_BANK_REFUSED"
  // Pre-learner assessment preparation commands and draft saves.
  | "PRELEARNER_COMMAND_EXECUTED"
  | "PRELEARNER_DRAFT_SAVED";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EmitAssessmentAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: AssessmentAuditEventType;
  tenantId: string | null;
  learnerId: string;
  resourceId?: string | null;
  resourceType?: string;
  details?: Record<string, unknown>;
}

export async function emitAssessmentAudit(input: EmitAssessmentAuditInput): Promise<void> {
  // Routes in this service authenticate by setting either `req.auth` (the
  // shared pattern) or `req.user` (the legacy IEP route pattern). Read both
  // so the actor id and role land in the audit row regardless.
  const auth =
    (input.request as any).auth ??
    (input.request as any).user ??
    {};
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      // user_id is a uuid column: a service principal ("service:<name>") is
      // not a user and must not fail the insert (the row keeps its callerRole).
      userId: typeof auth.sub === "string" && UUID_RE.test(auth.sub) ? auth.sub : null,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: input.resourceType ?? "assessment",
      resourceId: input.resourceId ?? null,
      details: {
        learnerId: input.learnerId,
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
    assessmentRouteLog.logger.warn(
      {
        eventType: input.eventType,
        learnerId: input.learnerId,
        err: (err as Error).message,
      },
      "assessment-svc audit append failed",
    );
  }
}
