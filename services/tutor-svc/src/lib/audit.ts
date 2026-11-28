/**
 * tutor-svc audit helper.
 *
 * Every tutor-runtime mutation (session start, AI message generation,
 * homework submission) emits a hash-chained row into `audit_events`.
 * Audit-write failures must NEVER break the learner-facing flow — they
 * log a warn-level breadcrumb and the request continues.
 *
 * Tutor events are responsible-AI critical: regulators and parent
 * dashboards trace AI-to-learner output back to the audit row.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { tutorRouteLog } from "./route-log.js";

export type TutorAuditEventType =
  | "TUTOR_REPRESENTATION_GENERATED"
  | "TUTOR_LESSON_PERSONALIZATION_DECIDED"
  | "TUTOR_SESSION_STARTED"
  | "TUTOR_SESSION_COMPLETED"
  | "TUTOR_SESSION_CO_LEARN_ACTIVATED"
  | "TUTOR_MESSAGE_GENERATED"
  | "TUTOR_MESSAGE_SENT"
  | "TUTOR_HOMEWORK_SHARING_CHANGED"
  | "TUTOR_HOMEWORK_SUBMITTED"
  | "TUTOR_HOMEWORK_CORRECTED"
  | "TUTOR_HOMEWORK_QUESTION_CONFIRMED"
  | "TUTOR_HOMEWORK_CANCELLED"
  | "TUTOR_HOMEWORK_SESSION_STARTED"
  | "TUTOR_HOMEWORK_SESSION_COMPLETED"
  | "TUTOR_HOMEWORK_HINT_REQUESTED"
  // CR-F: the worked solution of one homework question was shown (a separate,
  // recorded action). Details carry ids, revisions, versions and codes only.
  | "TUTOR_HOMEWORK_SOLUTION_REVEALED"
  // LJ-D3: a parent or teacher turned the worked-solution reveal on or off for a learner.
  | "TUTOR_HOMEWORK_REVEAL_POLICY_CHANGED"
  // LJ WS5: homework ink turned in with the learner-confirmed answer (ids, revisions, verdict only).
  | "TUTOR_HOMEWORK_WORK_TURNED_IN"
  // Learner safety route served (deterministic safe line; escalation is the caller's).
  | "TUTOR_SAFETY_ROUTE_SERVED"
  | "TUTOR_SAFETY_INTERVENTION"
  | "TUTOR_EF_PLAN_CREATED"
  | "TUTOR_EF_STEP_COMPLETED"
  | "TUTOR_EF_BREAKDOWN_REQUESTED"
  | "TUTOR_AGENT_SESSION_OPENED"
  | "TUTOR_AGENT_SESSION_CLOSED"
  | "TUTOR_AGENT_SESSION_TURN"
  | "TUTOR_AGENT_MEMORY_DELETED"
  | "TUTOR_LEARNING_PLAN_CREATED"
  | "TUTOR_LEARNING_PLAN_REVISED"
  | "TUTOR_OUTCOME_RECORD_WRITTEN"
  // K2/K5: kindergarten lesson sessions (routes/kLessons.ts).
  | "TUTOR_K_LESSON_OPENED"
  | "TUTOR_K_STEP_ANSWERED"
  | "TUTOR_K_STEP_SKIPPED"
  | "TUTOR_K_SUPPORT_REPORTED"
  | "TUTOR_K_LESSON_COMPLETED"
  | "TUTOR_K_TRY_AT_HOME_ACK"
  // R15 / R6: kindergarten artifact review and photo capture (routes/kArtifacts.ts,
  // routes/kLessons.ts). Details carry modes, kinds, counts and relationships:
  // never an artifact id, a storage key, a note's text or image bytes.
  | "TUTOR_K_PHOTO_CAPTURED"
  | "TUTOR_K_PHOTO_DELETED"
  | "TUTOR_K_ARTIFACTS_LISTED"
  | "TUTOR_K_ARTIFACT_OPENED"
  | "TUTOR_K_ARTIFACT_READ"
  | "TUTOR_K_ARTIFACT_REVIEWED"
  // D02 item 3: an adult confirmed a needs_confirmation scoring receipt.
  | "TUTOR_RECEIPT_CONFIRMED"
  // B10: an assessed-code receipt issued for learning-svc (routes/internalCodeRuns.ts).
  | "TUTOR_CODE_RECEIPT_ISSUED"
  | "TUTOR_EF_SESSION_OUTCOME_RECORDED"
  | "TUTOR_SUBSCRIPTION_ACTIVATED"
  | "TUTOR_SUBSCRIPTION_CANCELLED"
  | "TUTOR_CURRICULUM_UPLOADED"
  | "TUTOR_CURRICULUM_DELETED"
  | "TUTOR_SUPPORT_ACCESS_READ";

export interface EmitTutorAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: TutorAuditEventType;
  tenantId: string | null;
  /** null only for a read about a parent scope that served no learner (X30). */
  learnerId: string | null;
  sessionId?: string | null;
  /** Audited resource kind; defaults to "tutor_session". Admin drilldown
   *  grants (TUTOR_SUPPORT_ACCESS_READ) use "learner_scope". */
  resourceType?: string;
  details?: Record<string, unknown>;
  /**
   * Rethrow an append failure after logging it. For callers whose access
   * decision depends on the row existing (an admin drilldown served only as
   * an audited read). Learner-facing flows leave it unset: an audit outage
   * must never break them.
   */
  strict?: boolean;
}

export async function emitTutorAudit(input: EmitTutorAuditInput): Promise<void> {
  const auth = (input.request as any).auth ?? {};
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: input.resourceType ?? "tutor_session",
      resourceId: input.sessionId ?? null,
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
    tutorRouteLog.logger.warn(
      {
        eventType: input.eventType,
        sessionId: input.sessionId,
        err,
      },
      "tutor-svc audit append failed",
    );
    if (input.strict) throw err;
  }
}
