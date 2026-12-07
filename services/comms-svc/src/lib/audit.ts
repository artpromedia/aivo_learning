/**
 * comms-svc audit helper. Wraps `appendAudit` for every notification
 * lifecycle event (send queued, send succeeded, send failed,
 * preference updated). Audit-write failures log a warn-level
 * breadcrumb and do NOT break the notification dispatch path.
 *
 * Comms events are privacy-sensitive: which learner received which
 * communication, on which channel, is part of the consent record.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { commsRouteLog } from "./route-log.js";

export type CommsAuditEventType =
  | "SAFETY_EXCERPT_READ"
  | "SAFETY_EXCERPT_LIST_READ"
  | "SAFETY_RECORD_DESTRUCTION_REQUESTED"
  | "SAFETY_RECORD_MODERATOR_DECISION"
  // 0510: a custodian kept an abuse disclosure past its decision date, with a review date.
  | "SAFETY_RECORD_KEEP_DECISION"
  | "SAFETY_RECORD_REQUEST_SUBMITTED"
  | "NOTIFICATION_QUEUED"
  | "NOTIFICATION_SENT"
  | "NOTIFICATION_FAILED"
  | "NOTIFICATION_SKIPPED"
  | "NOTIFICATION_PREFERENCE_UPDATED"
  // X27: a PLATFORM_ADMIN read another user's notification preferences or
  // inbox under a stated x-support-reason (TUTOR_SUPPORT_ACCESS_READ's peer).
  | "COMMS_SUPPORT_ACCESS_READ"
  | "PARENT_DIGEST_DISPATCHED"
  | "MESSAGE_THREAD_CREATED"
  | "MESSAGE_SENT"
  // C02 — a member's authority over a learner-scoped thread was observed to
  // have ended; the immutable visibility cutoff recorded on their seat.
  | "MESSAGE_ACCESS_ENDED"
  | "PUSH_DEVICE_REGISTERED"
  | "PUSH_DEVICE_UNREGISTERED"
  | "IN_APP_NOTIFICATION_CREATED"
  | "NOTIFICATION_TASK_READ"
  | "NOTIFICATION_TASK_COMPLETED"
  | "SAFETY_ALERT_DISPATCHED"
  | "BILLING_ALERT_DISPATCHED"
  | "BILLING_NOTIFICATION_DELIVERED"
  | "BASELINE_READINESS_NOTIFICATION_DELIVERED"
  // A content-review reviewer or escalation email left for its recipient.
  | "CONTENT_REVIEW_NOTIFICATION_DELIVERED"
  // B04: a lesson.readiness_available event notified matched subscribers.
  | "LESSON_READINESS_NOTIFICATION_DELIVERED"
  // Non-notifiable readiness event acked (and thereby retired from the
  // upstream outbox) — the durable trace that it arrived and why it was
  // skipped, since the ack leaves no other evidence.
  | "BASELINE_READINESS_NOTIFICATION_SKIPPED";

export interface EmitCommsAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: CommsAuditEventType;
  tenantId: string | null;
  learnerId?: string | null;
  userId?: string | null;
  resourceType?: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
}

/**
 * Append one comms audit row. Never throws: a failed append is logged and
 * reported as `false` so a caller that must say so (the Speech Buddy safety
 * route, X14) can; callers that ignore the result keep the old behaviour.
 */
export async function emitCommsAudit(input: EmitCommsAuditInput): Promise<boolean> {
  const auth = (input.request as any).auth ?? {};
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId:
        input.userId ?? (typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null),
      onBehalfOfId: null,
      eventType: input.eventType === "NOTIFICATION_SENT" && ["queued", "deferred"].includes(String(input.details?.status)) ? "NOTIFICATION_QUEUED"
        : input.eventType === "NOTIFICATION_SENT" && input.details?.status === "suppressed" ? "NOTIFICATION_SKIPPED"
        : input.eventType,
      resourceType: input.resourceType ?? "notification",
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
    return true;
  } catch (err) {
    commsRouteLog.logger.warn(
      {
        eventType: input.eventType,
        resourceId: input.resourceId,
        err,
      },
      "comms-svc audit append failed",
    );
    return false;
  }
}
