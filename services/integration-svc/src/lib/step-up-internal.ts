/**
 * Fail-closed step-up verification for integration-svc's privileged
 * platform routes (redesign addendum C3, WS1): provider registry create and
 * publish.
 *
 * Delegates to identity-svc `/api/auth/step-up/verify-internal` — the
 * authoritative gate that CONSUMES the grant's single-use jti and binds it
 * to the caller's sub + login session (sid) + tenant/role context — the
 * same delegation admin-svc and data-governance-svc use. A missing token,
 * an unreachable verifier or any non-valid answer is a refusal.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { StepUpScope } from "@aivo/security";

// Resolved at CALL time so tests can point these at a stub verify-internal.
function identityUrl(): string {
  return (
    process.env.IDENTITY_SVC_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3001")
  );
}
function internalKey(): string {
  return (
    internalSenderSecret("INTERNAL_SERVICE_KEY")
  );
}

/** Verified claims of the platform caller (requirePlatformAdmin's payload). */
export interface StepUpCaller {
  sub?: string;
  tenantId?: string | null;
  role?: string;
  sid?: string;
}

export async function verifyStepUpViaIdentity(
  headers: Record<string, unknown>,
  caller: StepUpCaller,
  scope: StepUpScope,
): Promise<boolean> {
  const token = headers["x-step-up-token"];
  if (typeof token !== "string" || token.length === 0) return false;
  const base = identityUrl();
  if (!base) return false;
  let res: Response;
  try {
    res = await fetch(`${base}/api/auth/step-up/verify-internal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({
        token,
        scope,
        callerSub: caller.sub,
        callerTenantId: caller.tenantId ?? null,
        callerRole: caller.role,
        callerSid: caller.sid,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return false; // verifier unreachable → fail closed
  }
  let body: { valid?: unknown } | null = null;
  try {
    body = (await res.json()) as { valid?: unknown };
  } catch {
    /* ignored */
  }
  return !!(res.ok && body?.valid);
}
