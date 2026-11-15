/**
 * research-svc audit helper for the measurement routes. Wraps `appendAudit`
 * for every protocol mutation, participant lifecycle event, observation,
 * review and export. Audit-write failures log a warn-level breadcrumb and do
 * NOT break the mutation flow — same convention as family-svc's emitFamilyAudit.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { researchRouteLog } from "./route-log.js";

export type MeasurementAuditEventType =
  | "MEASUREMENT_PROTOCOL_CREATED"
  | "MEASUREMENT_PROTOCOL_ACTIVATED"
  | "MEASUREMENT_PROTOCOL_AMENDED"
  | "MEASUREMENT_PARTICIPANT_ENROLLED"
  | "MEASUREMENT_PARTICIPANT_UPDATED"
  | "MEASUREMENT_PARTICIPANT_WITHDRAWN"
  | "MEASUREMENT_OBSERVATION_RECORDED"
  | "MEASUREMENT_OBSERVATION_CORRECTED"
  | "MEASUREMENT_REVIEWER_ASSIGNED"
  | "MEASUREMENT_REVIEW_SUBMITTED"
  | "MEASUREMENT_EXPORT_CREATED"
  | "MEASUREMENT_REFUSED"
  | "RESEARCH_ANONYMIZED_EXPORT_ACCESSED";

export interface EmitMeasurementAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: MeasurementAuditEventType;
  /** Defaults to "measurement". */
  resourceType?: string;
  tenantId: string | null;
  resourceId?: string | null;
  /**
   * Caller from resolveCaller. `userId` is a uuid column — service identities
   * carry non-uuid actor ids, so those land in `details.actorId` instead.
   */
  actor?: { actorId: string; role: string };
  details?: Record<string, unknown>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function emitMeasurementAudit(input: EmitMeasurementAuditInput): Promise<void> {
  const actorId = input.actor?.actorId ?? null;
  const role = input.actor?.role ?? null;
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId: actorId && UUID_RE.test(actorId) ? actorId : null,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: input.resourceType ?? "measurement",
      resourceId: input.resourceId ?? null,
      details: {
        actorId,
        callerRole: role,
        ...input.details,
      },
      ipAddress:
        (input.request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
        input.request.ip ||
        null,
      userAgent: input.request.headers["user-agent"] ?? null,
    });
  } catch (err) {
    researchRouteLog.logger.warn(
      {
        eventType: input.eventType,
        resourceId: input.resourceId ?? null,
        err,
      },
      "measurement audit write failed",
    );
  }
}
