/**
 * Shared step-up gate for billing-svc's high-risk platform routes (the same
 * pattern as admin-svc and integration-svc `lib/step-up-internal.ts`).
 *
 * Delegates to identity-svc `/api/auth/step-up/verify-internal`, the single
 * authoritative gate that CONSUMES the grant's jti in the fleet-wide ledger
 * and binds it to the caller's subject, login session (sid) and
 * tenant/role context. One grant authorizes at most one action, only for
 * the operator and session that completed it. A local signature-only check
 * would let a grant be replayed for its whole TTL.
 *
 * When identity's step-up rollout flag is off it answers
 * `{ valid: true, skipped: true }`; that is honoured (the platform decides
 * enforcement in one place) and reported as `mode: "skipped"` so the
 * caller can record on the receipt that no grant was checked.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyRequest } from "fastify";
import type { StepUpScope } from "@aivo/security";

// Resolved at CALL time (not module load) so tests can point them at a stub.
function identityUrl(): string {
  const v = process.env.IDENTITY_SVC_URL;
  if (v) return v;
  if (process.env.NODE_ENV === "production") {
    throw new Error("billing-svc: IDENTITY_SVC_URL must be set in production");
  }
  return "http://localhost:3001";
}
function internalKey(): string {
  return (
    internalSenderSecret("INTERNAL_SERVICE_KEY")
  );
}

export interface StepUpCaller {
  sub: string;
  role?: string | null;
  tenantId?: string | null;
  sid?: string | null;
}

export type StepUpOutcome = { ok: true; mode: "verified" | "skipped" } | { ok: false; reason: string };

/**
 * Verify and consume a step-up grant (`x-step-up-token`) for `scope` on
 * behalf of the verified bearer `caller`. Fails closed: an unreachable
 * verifier, a non-2xx answer or an unreadable body is a refusal.
 */
export async function verifyStepUpViaIdentity(
  req: FastifyRequest,
  caller: StepUpCaller,
  scope: StepUpScope,
): Promise<StepUpOutcome> {
  const header = req.headers["x-step-up-token"];
  const token = typeof header === "string" ? header : "";
  let res: Response;
  try {
    res = await fetch(`${identityUrl()}/api/auth/step-up/verify-internal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey() },
      body: JSON.stringify({
        token,
        scope,
        callerSub: caller.sub,
        callerTenantId: caller.tenantId ?? null,
        callerRole: caller.role ?? null,
        callerSid: caller.sid ?? null,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return { ok: false, reason: "verifier_unreachable" };
  }
  let body: { valid?: unknown; skipped?: unknown; reason?: unknown } | null = null;
  try {
    body = (await res.json()) as { valid?: unknown; skipped?: unknown; reason?: unknown };
  } catch {
    /* unreadable body → refusal below */
  }
  if (res.ok && body?.valid === true) {
    return { ok: true, mode: body.skipped === true ? "skipped" : "verified" };
  }
  return { ok: false, reason: typeof body?.reason === "string" ? body.reason : "invalid" };
}
