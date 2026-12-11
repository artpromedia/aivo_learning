/**
 * Shared transport for responsible-ai-svc -> audit-svc writes.
 *
 * audit-svc authenticates producers through the enterprise auth hook
 * (packages/enterprise-core/src/fastify-auth.ts), which resolves a presented
 * `x-service-token` with `resolveServiceIdentity()`
 * (packages/security/src/service-client.ts). That resolver rejects with 401
 * `service_name_missing` unless the caller ALSO names itself on
 * `x-internal-service`, and with `service_audience_mismatch` when an
 * `x-aivo-audience` other than "audit-svc" is sent. The emitters used to send
 * the token alone, so every audit write on staging/production was refused
 * with 401 and the violation codes were lost.
 *
 * `x-tenant-id` is deliberately NOT sent: audit-svc 403s a producer whose
 * header tenant differs from the body's tenantId, and the body already
 * carries it.
 */
import { internalSenderSecret, isDeployedEnvironment } from "@aivo/security/internal-service-token";

export const AUDIT_CALLER_SERVICE = "responsible-ai-svc";
export const AUDIT_AUDIENCE = "audit-svc";

/** The secret presented on `x-service-token`. */
export function auditServiceToken(): string {
  const configured = process.env.INTERNAL_SERVICE_TOKEN ?? "";
  if (configured) return configured;
  // Production and staging never present the public dev token (X9).
  if (isDeployedEnvironment()) return "\0PROD_TOKEN_NOT_CONFIGURED\0";
  return internalSenderSecret("INTERNAL_SERVICE_TOKEN");
}

/** Headers every audit-svc write from this service carries. */
export function auditServiceHeaders(token: string = auditServiceToken()): Record<string, string> {
  return {
    "content-type": "application/json",
    "x-service-token": token,
    "x-internal-service": AUDIT_CALLER_SERVICE,
    "x-aivo-audience": AUDIT_AUDIENCE,
  };
}

/** A code-shaped token: lower snake case, bounded. Anything else is dropped. */
const CODE_SHAPED = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_BODY_CHARS = 2048;

/**
 * The code-shaped reason of a failed audit-svc response, for the log line.
 * Reads `reason` (e.g. "service_name_missing", "service_token_mismatch"),
 * then `error`, and keeps either only when it matches CODE_SHAPED; free
 * text such as "verified producer required" yields "unrecognized". Never
 * returns any other part of the body. Never throws.
 */
export async function auditFailureReason(res: Response): Promise<string> {
  let text: string;
  try {
    text = (await res.text()).slice(0, MAX_BODY_CHARS);
  } catch {
    return "body_unreadable";
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return "unrecognized";
  }
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    for (const key of ["reason", "error"]) {
      const v = obj[key];
      if (typeof v === "string" && CODE_SHAPED.test(v)) return v;
      if (v && typeof v === "object") {
        const code = (v as Record<string, unknown>).code;
        if (typeof code === "string" && CODE_SHAPED.test(code)) return code;
      }
    }
  }
  return "unrecognized";
}

/** Violation codes / severity: strict shape, bounded length and count. */
const VIOLATION_CODE = /^[a-z][a-z0-9_.:-]{0,63}$/;
const MAX_CODES = 16;

/** Only code-shaped violation codes, at most MAX_CODES, de-duplicated. */
export function safeViolationCodes(codes: unknown): string[] {
  if (!Array.isArray(codes)) return [];
  const out: string[] = [];
  for (const c of codes) {
    if (typeof c === "string" && VIOLATION_CODE.test(c) && !out.includes(c)) {
      out.push(c);
      if (out.length >= MAX_CODES) break;
    }
  }
  return out;
}

/** The severity when code-shaped, else "unrecognized". */
export function safeSeverity(severity: unknown): string {
  return typeof severity === "string" && CODE_SHAPED.test(severity) ? severity : "unrecognized";
}
