/**
 * X27, billing half (owner accepted the recommended default on 2026-11-15):
 * a PLATFORM_ADMIN or SUPPORT caller reading another tenant's billing states
 * an audited need-to-know reason.
 *
 * Same header and audit convention as tutor-svc (lib/scope.ts,
 * TUTOR_SUPPORT_ACCESS_READ), iep-svc and comms-svc
 * (COMMS_SUPPORT_ACCESS_READ):
 *
 *   - the reason travels in `x-support-reason`, percent-encoded UTF-8 (the
 *     platform-admin console's encodeSupportReason); it is decoded, trimmed
 *     and capped at 500 characters; blank or absent is no reason;
 *   - without one the read is refused: 403 `admin_requires_reason`, and
 *     nothing is read;
 *   - with one, a BILLING_SUPPORT_ACCESS_READ row is appended to the
 *     hash-chained audit_events stream BEFORE anything is read, filed under
 *     the tenant being read and naming the caller, the route and the reason;
 *     if it cannot be written the read is refused with 503
 *     `support_access_audit_failed` and serves nothing.
 *
 * Scope of the rule. Only the two roles the decision names, in either token
 * spelling, and only when the tenant being read is not the caller's own token
 * tenant (a read of one's own tenant is not a support read). Every other
 * caller (the account owner, a district admin inside its tenant, a service
 * token) is untouched, and this gate never ADMITS anyone: each route keeps
 * its own authorization check and calls this after it.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import type { JWTPayload } from "@aivo/security";
import { emitBillingAudit } from "./audit.js";
import { billingRouteLog } from "./route-log.js";

export const SUPPORT_REASON_HEADER = "x-support-reason";
export const SUPPORT_REASON_REQUIRED_CODE = "admin_requires_reason";
export const SUPPORT_READ_AUDIT_FAILED_CODE = "support_access_audit_failed";
export const SUPPORT_READ_EVENT = "BILLING_SUPPORT_ACCESS_READ";
const MAX_REASON_CHARS = 500;

const SUPPORT_READER_ROLES = new Set(["PLATFORM_ADMIN", "platform_admin", "SUPPORT", "support"]);

/** The decoded, trimmed, capped `x-support-reason`, or undefined. */
export function supportReasonFrom(req: FastifyRequest): string | undefined {
  const header = req.headers[SUPPORT_REASON_HEADER];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") return undefined;
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    /* not percent-encoded: keep it as sent */
  }
  const trimmed = value.trim().slice(0, MAX_REASON_CHARS);
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Is this a support read under X27: a PLATFORM_ADMIN / SUPPORT caller reading another tenant? */
export function isSupportRead(user: JWTPayload, targetTenantId: string | null | undefined): boolean {
  if (!SUPPORT_READER_ROLES.has(String(user.role ?? ""))) return false;
  return !(user.tenantId && targetTenantId && user.tenantId === targetTenantId);
}

/**
 * Call AFTER the route's own authorization check and BEFORE any read.
 * Returns true when the read may proceed; otherwise it has replied (403 /
 * 503) and the route must return.
 */
export async function requireBillingSupportReason(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  user: JWTPayload,
  target: { tenantId: string | null | undefined; resource: string; learnerId?: string | null; householdId?: string | null },
): Promise<boolean> {
  if (!isSupportRead(user, target.tenantId)) return true;
  const supportReason = supportReasonFrom(req);
  if (!supportReason) {
    reply.code(403).send({ error: SUPPORT_REASON_REQUIRED_CODE, code: SUPPORT_REASON_REQUIRED_CODE });
    return false;
  }
  try {
    await emitBillingAudit(db, billingRouteLog.logger, {
      strict: true,
      eventType: SUPPORT_READ_EVENT,
      tenantId: target.tenantId ?? null,
      userId: user.sub ?? null,
      resourceId: target.learnerId ?? target.householdId ?? target.tenantId ?? null,
      details: {
        route: req.routeOptions?.url ?? req.url,
        resource: target.resource,
        supportReason,
        role: user.role,
        ...(target.learnerId ? { learnerId: target.learnerId } : {}),
        ...(target.householdId ? { householdId: target.householdId } : {}),
      },
    });
  } catch (err) {
    billingRouteLog.logger.error(
      // Never the error object: a Postgres error's detail can carry the
      // failing row, and with it the operator-typed reason.
      {
        event: "billing.support_read_audit_failed",
        tenantId: target.tenantId ?? null,
        errName: err instanceof Error ? err.name : typeof err,
        errCode: (err as { code?: unknown } | null)?.code ?? null,
      },
      "support read refused: its audit row could not be written",
    );
    reply.code(503).send({ error: SUPPORT_READ_AUDIT_FAILED_CODE, code: SUPPORT_READ_AUDIT_FAILED_CODE });
    return false;
  }
  return true;
}
