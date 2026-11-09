/**
 * Audit emitter. When AUDIT_SVC_URL is set, events POST to services/audit-svc
 * (the append-only, hash-chained log) using the @aivo/audit-client event shape.
 * Otherwise events are logged (dev) — the help center never blocks a user action
 * on the audit transport (best-effort, fire-and-forget).
 */
export interface AuditEvent {
  action: string; // dot.namespaced, e.g. "help_center.support_request.created"
  entityType: string;
  entityId: string;
  outcome: "success" | "failure";
  actorId?: string;
  actorRole?: string;
  tenantId?: string | null;
  details?: Record<string, unknown>;
  requestId?: string;
  occurredAt: string;
}

export async function emitAudit(event: AuditEvent): Promise<void> {
  const url = process.env.AUDIT_SVC_URL;
  if (!url) {
    if (process.env.NODE_ENV !== "production") {
      console.info("[audit]", event.action, event.entityType, event.entityId, event.outcome);
    }
    return;
  }
  try {
    await fetch(`${url.replace(/\/$/, "")}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.INTERNAL_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}` } : {}),
      },
      body: JSON.stringify({
        occurred_at: event.occurredAt,
        tenant_id: event.tenantId ?? null,
        actor: { id: event.actorId ?? "anonymous", role: event.actorRole ?? "public", ip: "", ua: "" },
        action: event.action,
        entity: { type: event.entityType, id: event.entityId },
        outcome: event.outcome,
        details: event.details ?? {},
        request_id: event.requestId ?? "",
      }),
      // Don't hang a user request on audit.
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    console.warn("[audit] emit failed", (err as Error).message);
  }
}
