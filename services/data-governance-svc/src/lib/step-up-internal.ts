/**
 * Fail-closed step-up verification for data-governance's high-risk routes
 * (round 9 for exports; round 10 extracts it here and adds DSAR erasure).
 *
 * Delegates to identity-svc `/api/auth/step-up/verify-internal` — the
 * authoritative gate that CONSUMES the single-use jti in the durable
 * fleet-wide ledger AND enforces sub + sid + stepUpCtx against the caller's
 * verified bearer. A local signature+scope-only check (the pre-round-9
 * shape) accepted a valid token for its whole 5-minute TTL, replayable and
 * usable across a different operator's session; a header-PRESENCE check
 * (the pre-round-10 DSAR shape) accepted literally anything.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyRequest } from "fastify";
import type { StepUpScope } from "@aivo/security";
import { actorOf } from "../routes/context.js";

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

export async function hasVerifiedStepUp(
  request: FastifyRequest,
  scope: StepUpScope,
  requireEnforced = false,
): Promise<boolean> {
  const token = request.headers["x-step-up-token"];
  if (typeof token !== "string" || token.length === 0) return false;
  const a = actorOf(request);
  let res: Response;
  try {
    res = await fetch(`${identityUrl()}/api/auth/step-up/verify-internal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({
        token,
        scope,
        callerSub: a.actorId,
        callerTenantId: a.tenantId ?? null,
        callerRole: a.authRole ?? a.actorRole,
        callerSid: a.authSessionId,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return false; // verifier unreachable → fail closed
  }
  let body: { valid?: unknown; skipped?: unknown; jti?: unknown; scope?: unknown } | null = null;
  try {
    body = (await res.json()) as { valid?: unknown; skipped?: unknown; jti?: unknown; scope?: unknown };
  } catch {
    /* ignored */
  }
  return !!(res.ok && body?.valid && (!requireEnforced || (body.skipped !== true && typeof body.jti === "string" && body.scope === scope)));
}
