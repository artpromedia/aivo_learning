import type { AuditStatus } from "@aivo/admin-contracts/receipt";

/**
 * High-risk operation audit (§12 + admin design doc 10).
 * ------------------------------------------------------------------
 * Every high-risk platform operation records the full event below. The schema
 * is the contract from the spec; `buildHighRiskAuditEvent` is pure (testable),
 * and `emitPlatformAuditAcked` ships it to audit-svc AND always writes a
 * structured line to stdout so the platform-admin pod's logs carry an immutable
 * local trail even if audit-svc is unreachable.
 *
 * What changed in packet A5: emission used to be fire-and-forget while the
 * banner claimed "Every action is audited". The claim and the mechanism now
 * agree — emission returns a DELIVERY STATUS that rides on the operation's
 * receipt:
 *
 *   confirmed  audit-svc acknowledged and returned a reference id
 *   delayed    audit-svc unreachable/erroring; the stdout line is the durable
 *              local record and the caller schedules a background retry
 *   failed     the local stdout write itself failed — the one state with no
 *              record anywhere. The UI blocks further high-risk operations for
 *              this operator until acknowledged (contract:
 *              highRiskAllowedAfter in @aivo/admin-contracts).
 *
 * BACKEND REQUIREMENT (flagged per packet A5, not invented): audit-svc ack —
 * the POST /events response carrying `{ id }` — plus a receipt store keyed by
 * operation id. The emitter below reads the ack when present and degrades to
 * `delayed` when the endpoint predates it.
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

/** Outcome of one emission attempt — becomes the receipt's `auditStatus`. */
export interface AuditDelivery {
  status: AuditStatus;
  /** audit-svc's reference id when confirmed. */
  ref: string | null;
}

/**
 * Emit to structured stdout (the durable local trail) and to audit-svc,
 * reading the acknowledgement. Never throws — the caller always gets a status
 * it can put on the receipt.
 */
export async function emitPlatformAuditAcked(event: HighRiskAuditEvent): Promise<AuditDelivery> {
  // Local immutable trail — captured by the pod log pipeline regardless of
  // network. If even THIS write fails, there is no record anywhere: that is
  // `failed`, the state that blocks further high-risk ops until acknowledged.
  try {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ kind: "platform.high_risk_audit", ...event }));
  } catch {
    return { status: "failed", ref: null };
  }

  const url = process.env.AUDIT_SVC_URL;
  if (!url) return { status: "delayed", ref: null };
  const serviceToken =
    process.env.INTERNAL_SERVICE_TOKEN?.trim() ||
    process.env.INTERNAL_SERVICE_KEY?.trim() ||
    "";
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(serviceToken ? { authorization: `Bearer ${serviceToken}` } : {}),
      },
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
    if (!res.ok) return { status: "delayed", ref: null };
    const ack = (await res.json().catch(() => null)) as { id?: string } | null;
    return ack?.id
      ? { status: "confirmed", ref: String(ack.id) }
      : // The endpoint accepted but predates the ack contract (backend
        // requirement A5) — recorded locally + shipped, but not confirmable.
        { status: "delayed", ref: null };
  } catch {
    return { status: "delayed", ref: null };
  }
}

/**
 * @deprecated Prefer `emitPlatformAuditAcked` directly. Returns the delivery
 * status (D18 T9 / OPS-3) instead of discarding it.
 */
export async function emitPlatformAudit(event: HighRiskAuditEvent): Promise<AuditDelivery> {
  return emitPlatformAuditAcked(event);
}
