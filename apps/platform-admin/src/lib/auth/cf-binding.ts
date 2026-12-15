import { randomUUID } from "crypto";
import type { NextRequest } from "next/server";
import { buildHighRiskAuditEvent, emitPlatformAuditAcked } from "./audit";
import { CF_ACCESS_EMAIL_HEADER } from "@/lib/security/request-gate";

export interface CfBindingResult {
  ok: boolean;
  cfAccessEmail: string | null;
}

/**
 * D18 OPS-13: Bind the verified Cloudflare Access email (`x-aivo-cf-access-email`,
 * stripped on untrusted ingress and set only after JWT verification in
 * middleware.ts) to the staff sign-in email. Refuses on mismatch and records
 * both emails in the platform audit trail on both match and mismatch.
 */
export async function verifyCloudflareEmailBinding(
  req: NextRequest,
  staffEmail: string | null | undefined,
  opts: { requestId?: string; actorId?: string; role?: string } = {},
): Promise<CfBindingResult> {
  const cfRaw = req.headers.get(CF_ACCESS_EMAIL_HEADER)?.trim() ?? "";
  if (!cfRaw) return { ok: true, cfAccessEmail: null };

  const cfAccessEmail = cfRaw.toLowerCase();
  const normalizedStaff = (staffEmail ?? "").trim().toLowerCase();
  const matched = Boolean(normalizedStaff) && cfAccessEmail === normalizedStaff;
  const requestId = opts.requestId ?? randomUUID();

  await emitPlatformAuditAcked(
    buildHighRiskAuditEvent({
      actor: opts.actorId ?? cfAccessEmail,
      role: opts.role ?? "UNAUTHENTICATED",
      permission: "auth:login",
      action: matched ? "platform.login.cf_bound" : "platform.login.cf_email_mismatch",
      reason: matched
        ? "Verified Cloudflare Access email matched staff sign-in email"
        : "Verified Cloudflare Access email did not match staff sign-in email",
      targetResource: `staff:${normalizedStaff || "unknown"}`,
      mfaAssurance: matched ? "aal2" : "none",
      requestId,
      requestContext: {
        ip: req.headers.get("x-forwarded-for") ?? undefined,
        userAgent: req.headers.get("user-agent") ?? undefined,
        cfAccessEmail,
      },
      beforeState: { cfAccessEmail, staffEmail: normalizedStaff || null },
      result: matched ? "ok" : "blocked",
      timestamp: new Date().toISOString(),
    }),
  );

  return { ok: matched, cfAccessEmail };
}
