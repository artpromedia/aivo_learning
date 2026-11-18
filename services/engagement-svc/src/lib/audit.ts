/**
 * engagement-svc audit helper.
 *
 * The XP / streak / badge / quest / challenge / SEL / break / shop /
 * lesson-plan / sibling / event ledgers all mutate learner economy
 * state. Without a hash-chained audit row each mutation, parents and
 * district admins can't see when (or by whom) reward state changed, and
 * the fraud-detection team can't reconstruct cheating. Every mutation
 * here emits one audit row.
 *
 * Audit-write failures must NEVER break engagement flow — they log a
 * warn-level breadcrumb and return.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { engagementRouteLog } from "./route-log.js";

export type EngagementAuditEventType =
  | "XP_AWARDED"
  | "STREAK_UPDATED"
  | "STREAK_FROZEN"
  | "BADGE_AWARDED"
  | "CURRENCY_GRANTED"
  | "QUEST_STARTED"
  | "QUEST_COMPLETED"
  | "CHALLENGE_CREATED"
  | "CHALLENGE_JOINED"
  | "CHALLENGE_ANSWER_SUBMITTED"
  | "SEL_CHECKIN_RECORDED"
  | "BREAK_LOGGED"
  | "SHOP_PURCHASE_COMPLETED"
  | "SHOP_ITEM_EQUIPPED"
  | "SIBLING_LINK_CREATED"
  | "SIBLING_LINK_REMOVED"
  | "LESSON_PLAN_CREATED"
  | "LESSON_PLAN_GENERATED"
  | "LESSON_PLAN_UPDATED"
  | "ENGAGEMENT_EVENT_INGESTED"
  // Reads (no content in the row): a non-self SEL check-in read, and a
  // district/sponsor admin drilldown onto one learner.
  | "engagement.sel.read"
  | "ENGAGEMENT_SUPPORT_ACCESS_READ"
  | "RECOGNITION_RETRACTED";

export interface EmitEngagementAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: EngagementAuditEventType;
  tenantId: string | null;
  learnerId: string | null;
  /** Verified caller, when the handler holds claims the request does not carry. */
  actor?: { sub: string; role?: string | null };
  resourceId?: string | null;
  resourceType?: string;
  details?: Record<string, unknown>;
}

export async function emitEngagementAudit(input: EmitEngagementAuditInput): Promise<void> {
  // engagement-svc routes attach the verified JWT claims to request.auth
  // when present; the older xp/sel handlers carry them as `claims` only and
  // never write back to the request, so we accept either path.
  const auth =
    input.actor ??
    (input.request as any).auth ??
    (input.request as any).user ??
    {};
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId: typeof auth.sub === "string" && auth.sub !== "service" ? auth.sub : null,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: input.resourceType ?? "engagement",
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
    // No learner or actor identifiers in the log line.
    engagementRouteLog.logger.warn(
      {
        eventType: input.eventType,
        err,
      },
      "engagement-svc audit append failed",
    );
  }
}
