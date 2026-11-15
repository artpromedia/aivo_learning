/**
 * Shared step-up gate for admin-svc high-risk platform routes (ninth
 * red-team round, verification fold-back).
 *
 * The per-route `verifyStepUpToken` helpers used to verify a StepUpJWT
 * LOCALLY on signature + purpose + token_use + exact scope — with NO
 * subject check, NO session (sid) binding, NO tenant/role (stepUpCtx)
 * binding, and NO single-use jti consumption. That made a step-up grant
 * for a destructive scope (tenant:suspend, config:update, focus:release)
 * REPLAYABLE for its whole 5-minute TTL and usable across a different
 * operator's session (confused deputy).
 *
 * This delegates to identity-svc `/api/auth/step-up/verify-internal` —
 * the single authoritative gate that consumes the jti in the durable
 * fleet-wide ledger AND enforces sub + sid + stepUpCtx against the
 * caller's verified bearer — exactly as `evidence.ts` (data:export)
 * already does. One grant now authorizes at most one action, only for the
 * operator and login session that completed it.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
// Resolved at CALL time (not module load) so the value tracks the running
// deployment's env — and so tests can point it at a stub verify-internal.
function identityUrl(): string {
  const v = process.env.IDENTITY_SVC_URL;
  if (v) return v;
  if (process.env.NODE_ENV === "production") {
    throw new Error("admin-svc: IDENTITY_SVC_URL must be set in production");
  }
  return "http://localhost:3001";
}
function internalKey(): string {
  return (
    internalSenderSecret("INTERNAL_SERVICE_KEY")
  );
}

/**
 * Verify + CONSUME a step-up grant for `scope` on behalf of the request's
 * verified actor. Returns true when the grant is valid, single-use-fresh,
 * and bound to this caller + login session; false otherwise (including a
 * missing token). The flag-off case returns true (identity answers
 * `{valid:true, skipped:true}`), matching identity's in-process no-op.
 */
export async function verifyStepUpViaIdentity(req: any, scope: string): Promise<boolean> {
  const token = (req.headers?.["x-step-up-token"] as string) || "";
  let res: Response;
  try {
    res = await fetch(`${identityUrl()}/api/auth/step-up/verify-internal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({
        token,
        scope,
        callerSub: req.user?.sub,
        // Rounds 8–9: valid only for the exact tenant/role context and the
        // stable LOGIN SESSION (sid) that completed it. A tenant-less
        // platform caller sends null; identity compares with `?? null`.
        callerTenantId: req.user?.tenantId ?? null,
        callerRole: req.user?.role,
        callerSid: req.user?.sid,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Verifier unreachable → fail closed.
    return false;
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* ignored */
  }
  return !!(res.ok && body?.valid);
}
