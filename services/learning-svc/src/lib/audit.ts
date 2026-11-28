/**
 * learning-svc audit helper.
 *
 * Wraps `appendAudit` so every LessonRun lifecycle event lands in the
 * hash-chained `audit_events` table with consistent shape. Callers pass
 * the event type and a `details` payload; this helper fills in the
 * tenant + caller + resource columns and never throws — audit must not
 * break the lesson flow.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { learningRouteLog } from "./route-log.js";

export type LessonRunAuditEventType =
  | "LESSON_RUN_STARTED"
  | "LESSON_RUN_COMPLETED"
  | "LESSON_RUN_ABANDONED"
  | "THERAPY_SESSION_LOGGED"
  | "GRADEBOOK_ENTRY_UPDATED"
  | "TEACHER_ASSIGNMENT_CREATED"
  | "TEACHER_ASSIGNMENT_CHANGED"
  | "TEACHER_ASSIGNMENT_WITHDRAWN"
  | "TEACHER_OBJECTIVE_PINNED"
  | "TEACHER_OBJECTIVE_UNPINNED"
  | "ENTRY_CHECK_ACCESS_CHECK"
  | "ENTRY_CHECK_ATTEMPT_RECORDED"
  | "ENTRY_CHECK_PAUSED"
  | "ENTRY_CHECK_RESUMED"
  | "ENTRY_CHECK_SKIPPED"
  | "ENTRY_CHECK_COMPLETED"
  | "CBM_PROBE_RECORDED"
  | "SCRATCH_PAD_SESSION_CREATED"
  | "SCRATCH_PAD_SESSION_UPDATED"
  | "SCRATCH_PAD_AUTOSAVED"
  | "SCRATCH_PAD_RECOGNITION_CONFIRMED"
  | "SCRATCH_PAD_SUBMITTED"
  | "SCRATCH_PAD_RECOGNITION_RUN"
  | "SCRATCH_PAD_FEEDBACK_GIVEN"
  | "SCRATCH_PAD_REVIEW_ACCESSED"
  | "SCRATCH_PAD_EXPORTED"
  | "WORK_SURFACE_SUBMITTED"
  // B12 math surface: attempt opened (resolved or assignment launch), answered, ink artifact saved.
  | "MATH_SURFACE_ATTEMPT_OPENED"
  | "MATH_SURFACE_ANSWERED"
  | "MATH_SURFACE_ARTIFACT_SAVED"
  | "USAGE_SESSION_AUTHORIZED"
  | "USAGE_SESSION_COMPLETED"
  | "SETTLEMENT_COMMAND_RECORDED"
  // Certified authored-variant matrix (0232): serving-policy mutations by
  // content tooling (service token), platform-global rows.
  | "VARIANT_CERTIFICATION_UPSERTED"
  // F1 — learning-error correction incidents (docs/product-success/feature-contracts.md#f1)
  | "CORRECTION_INCIDENT_OPENED"
  | "CORRECTION_IMPACT_PREVIEWED"
  | "CORRECTION_QUARANTINE_APPLIED"
  | "CORRECTION_QUARANTINE_LIFTED"
  | "CORRECTION_ADJUDICATIONS_RECORDED"
  | "CORRECTION_JOB_REQUESTED"
  | "CORRECTION_INCIDENT_CLOSED"
  | "CORRECTION_INCIDENT_CANCELLED"
  | "CORRECTION_EXECUTION_REFUSED"
  // Child-profile adaptive teaching (B3): an unmapped concept request opened
  // or re-counted a tenant coverage task (concept_coverage_requests).
  | "CONCEPT_COVERAGE_REQUESTED"
  // Complete Learning Experience E1–E4 (migrations 0325–0328). Details carry
  // identifiers and outcome categories only — never child content.
  | "CO_LEARNING_REQUESTED"
  | "CO_LEARNING_JOINED"
  | "CO_LEARNING_JOIN_REFUSED"
  | "CO_LEARNING_ACCEPTED"
  | "CO_LEARNING_CUES_READ"
  | "CO_LEARNING_ACTION_RECORDED"
  | "CO_LEARNING_ENDED"
  | "PROJECT_CREATED"
  | "PROJECT_UPDATED"
  | "PROJECT_MILESTONE_ADDED"
  | "PROJECT_MILESTONE_UPDATED"
  | "PROJECT_ARTIFACT_CREATED"
  | "PROJECT_REVISION_SAVED"
  | "PROJECT_REVISION_CONFLICTED"
  | "PROJECT_REVISION_RECONCILED"
  | "PROJECT_MEDIA_RECORDED"
  | "PROJECT_FEEDBACK_ADDED"
  | "PROJECT_SUGGESTION_ADDED"
  | "PROJECT_SUGGESTION_DECIDED"
  | "PROJECT_RUBRIC_REVIEWED"
  | "PORTFOLIO_ENTRY_SAVED"
  | "PORTFOLIO_ENTRY_UPDATED"
  | "PORTFOLIO_SHARED"
  | "PORTFOLIO_SHARE_REVOKED"
  | "PORTFOLIO_SHARE_PREVIEWED"
  | "PORTFOLIO_SHARED_READ"
  | "CLASSROOM_CO_TEACHER_CHANGED"
  | "CLASSROOM_GROUP_CHANGED"
  | "CLASSROOM_SESSION_STARTED"
  | "CLASSROOM_COMMAND_ISSUED"
  | "CLASSROOM_SESSION_ENDED"
  | "CLASSROOM_ROSTER_READ"
  // Learner-side classroom actions (attributed to the learner + live session).
  | "CLASSROOM_SESSION_JOINED"
  | "CLASSROOM_COMMAND_ACKNOWLEDGED"
  | "CLASSROOM_BREAK_CHANGED"
  | "CLASSROOM_HELP_REQUESTED"
  | "CLASSROOM_CONNECTION_RESTORED"
  | "OFFLINE_PACKAGE_CHANGED"
  | "OFFLINE_GRANT_ISSUED"
  | "OFFLINE_GRANT_REVOKED"
  | "OFFLINE_RECONCILED"
  // Adult oversight read model (adult-oversight/1).
  | "OVERSIGHT_SUBJECT_READ"
  | "OVERSIGHT_CLASS_EXCEPTIONS_READ"
  | "OVERSIGHT_REVIEW_REQUESTED"
  // Admin child-level access through requireLearnerAccess (platform support
  // or district / sponsor admin with an x-support-reason, no link to the child).
  | "LEARNER_SUPPORT_ACCESS"
  // Optional expanded / recap / reteach explanation requested (its narrated items become guided practice).
  | "LESSON_EXPLANATION_REQUESTED"
  // P3 (D03): one engagement lifecycle batch recorded (attribution + counts only).
  | "LESSON_ENGAGEMENT_EVENTS_RECORDED"
  | "LESSON_REPRESENTATION_REQUESTED"
  | "LESSON_REPRESENTATION_APPLIED"
  // BH-03: a P8 whole-learner free-text attempt matched the learner safety
  // route — persisted withheld and escalated once (details: paths + policy
  // version only, never the learner's words).
  | "WHOLE_LEARNER_SAFETY_ROUTE"
  // BH-04: the learner's optional "share with an adult" recorded as a
  // durable request (route), delivered to the authorized adults or failed
  // (drain worker; those two append through @aivo/db directly).
  | "WHOLE_LEARNER_SHARE_REQUESTED"
  | "WHOLE_LEARNER_SHARE_DELIVERED"
  | "WHOLE_LEARNER_SHARE_FAILED"
  // BH-09: an answer reached a P8 task the trusted policy withholds now
  // (release flag OFF, or the district's approval revoked mid-task) —
  // recorded neutrally, never scored, never re-served.
  | "WHOLE_LEARNER_TASK_WITHHELD"
  // Cross-domain learning support controls (migration 0389): a learner or
  // authorized adult declined, or withdrew a decline of, cross-domain support.
  | "CROSS_DOMAIN_SUPPORT_DECLINED"
  | "CROSS_DOMAIN_SUPPORT_DECLINE_REVOKED"
  // Optional post-completion enrichment (G9): position/completion transitions, isolated from mastery.
  | "ENRICHMENT_PROGRESS_SAVED"
  | "ENRICHMENT_COMPLETED"
  | "ENRICHMENT_DECLINED"
  // aivo.lesson.v1 studio (LS-3). Details carry identifiers, revisions and
  // outcome categories only — never the learner's work or the lesson text.
  | "LESSON_STUDIO_ASSIGNMENT_AUTHORIZED"
  | "LESSON_STUDIO_SEQUENCE_SERVED"
  // Generated-lesson reserve: a lesson made ahead was served (the learner is charged at claim).
  | "LESSON_RESERVE_CLAIMED"
  | "LESSON_STUDIO_WORK_SAVED"
  | "LESSON_STUDIO_WORK_CHECKED"
  | "LESSON_STUDIO_WORK_REVIEWED"
  | "LESSON_STUDIO_JOURNEY_ADVANCED";

export interface EmitLessonAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: LessonRunAuditEventType;
  tenantId: string;
  learnerId: string;
  sessionId?: string | null;
  /** Resource the event is about; defaults to the lesson session. */
  resourceType?: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
}

export async function emitLessonAudit(input: EmitLessonAuditInput): Promise<void> {
  const auth = (input.request as any).auth ?? {};
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: input.resourceType ?? "lesson_session",
      resourceId: input.resourceId !== undefined ? input.resourceId : (input.sessionId ?? null),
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
    // Audit failure must not break the lesson flow. The observability
    // plugin captures the request id; we log a warn-level breadcrumb.
    learningRouteLog.logger.warn(
      { eventType: input.eventType, sessionId: input.sessionId, err },
      "learning-svc audit append failed",
    );
  }
}
