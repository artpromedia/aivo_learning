/**
 * High-risk operation audit (§12).
 * ------------------------------------------------------------------
 * Every high-risk platform operation records the full event below. The schema
 * is the contract from the spec; `buildHighRiskAuditEvent` is pure (testable),
 * `emitPlatformAudit` ships it to audit-svc (best-effort) AND always writes a
 * structured line to stdout so the platform-admin pod's logs carry an immutable
 * local trail even if audit-svc is unreachable.
 */

export interface HighRiskAuditEvent {
  actor: string;
  role: string;
  permission: string;
  targetTenant: string | null;
  targetResource: string;
  action: string;
  reason: string;
  ticketRef?: string | null;
  mfaAssurance: string;
  requestId: string;
  requestContext: { ip?: string; userAgent?: string; cfAccessEmail?: string };
  beforeState?: unknown;
  afterState?: unknown;
  timestamp: string;
  result: "ok" | "blocked" | "error";
}

export interface BuildAuditInput {
  actor: string;
  role: string;
  permission: string;
  action: string;
  reason: string;
  ticketRef?: string | null;
  targetTenant?: string | null;
  targetResource: string;
  mfaAssurance: string;
  requestId: string;
  requestContext?: { ip?: string; userAgent?: string; cfAccessEmail?: string };
  beforeState?: unknown;
  afterState?: unknown;
  result: "ok" | "blocked" | "error";
  /** ISO timestamp; injected by the caller (Date is not available in pure tests). */
  timestamp: string;
}

export function buildHighRiskAuditEvent(input: BuildAuditInput): HighRiskAuditEvent {
  return {
    actor: input.actor,
    role: input.role,
    permission: input.permission,
    targetTenant: input.targetTenant ?? null,
    targetResource: input.targetResource,
    action: input.action,
    reason: input.reason,
    ticketRef: input.ticketRef ?? null,
    mfaAssurance: input.mfaAssurance,
    requestId: input.requestId,
    requestContext: input.requestContext ?? {},
    beforeState: input.beforeState,
    afterState: input.afterState,
    timestamp: input.timestamp,
    result: input.result,
  };
}

/** Emit to audit-svc (best-effort) and always to structured stdout. */
export async function emitPlatformAudit(event: HighRiskAuditEvent): Promise<void> {
  // Local immutable trail — captured by the pod log pipeline regardless of network.
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ kind: "platform.high_risk_audit", ...event }));

  const url = process.env.AUDIT_SVC_URL;
  if (!url) return;
  try {
    await fetch(`${url.replace(/\/$/, "")}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        occurred_at: event.timestamp,
        tenant_id: event.targetTenant,
        actor: {
          id: event.actor,
          role: event.role,
          ip: event.requestContext.ip ?? "",
          ua: event.requestContext.userAgent ?? "",
        },
        action: event.action,
        entity: { type: "platform", id: event.targetResource },
        outcome: event.result === "ok" ? "success" : "failure",
        details: {
          permission: event.permission,
          reason: event.reason,
          ticketRef: event.ticketRef,
          mfaAssurance: event.mfaAssurance,
          beforeState: event.beforeState,
          afterState: event.afterState,
        },
        request_id: event.requestId,
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    /* best-effort: stdout line above is the durable record */
  }
}
