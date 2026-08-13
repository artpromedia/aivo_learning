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

export type IepAuditEventType =
  // Plan lifecycle
  | "IEP_PLAN_CREATED"
  | "IEP_PLAN_READ"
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
  | "IEP_OBJECTIVE_CREATED"
  | "IEP_OBJECTIVE_UPDATED"
  | "IEP_MEASUREMENT_PLAN_CREATED"
  | "IEP_MEASUREMENT_PLAN_SUPERSEDED"
  // Observations
  | "IEP_OBSERVATION_RECORDED"
  | "IEP_OBSERVATION_UNLINKED"
  | "IEP_OBSERVATION_EXCLUDED"
  | "IEP_OBSERVATION_CORRECTED"
  // Progress
  | "IEP_GOAL_PROGRESS_COMPUTED"
  | "IEP_PROGRESS_REPORT_CREATED"
  | "IEP_PROGRESS_REPORT_RELEASED"
  // Access / drilldown
  | "IEP_DRILLDOWN_READ"
  | "IEP_ACCESS_DENIED"
  // Internal event ingestion
  | "IEP_INTERNAL_EVENT_INGESTED"
  | "IEP_UNLINKED_EVIDENCE_TASK_CREATED";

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
    input.request.log.warn(
      {
        eventType: input.eventType,
        learnerId: input.learnerId,
        err: (err as Error).message,
      },
      "iep-svc audit append failed",
    );
  }
}
