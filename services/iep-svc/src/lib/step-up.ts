/**
 * Step-up verification for signing.
 *
 * A signature may carry a step-up grant (`x-step-up-token`, scope
 * `iep:sign`) the signer completed moments earlier. Whether that grant is
 * real is decided by identity-svc's `/api/auth/step-up/verify-internal` —
 * the one gate that checks it against the caller's own subject, login
 * session and tenant/role context and consumes it in the fleet-wide
 * single-use ledger. This module only asks, and reports one of three facts:
 *
 *   - `absent`    no grant was presented;
 *   - `verified`  identity confirmed AND consumed a real grant;
 *   - `refused`   a grant was presented and is not good (wrong person,
 *                 session, scope, expired, already used), or it could not
 *                 be checked.
 *
 * A rollout-skipped answer from identity (`{ valid: true, skipped: true }`,
 * returned while the step-up feature is switched off there) is NOT a
 * verification: nothing was checked, so it is reported as `refused` with
 * reason `step_up_not_enforced`. A signature is never recorded as step-up
 * verified on anything less than a real, consumed grant.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyRequest } from "fastify";

export const SIGNING_STEP_UP_SCOPE = "iep:sign";

export type StepUpOutcome =
  | { status: "absent" }
  | { status: "verified"; jti: string | null }
  | { status: "refused"; reason: "invalid" | "unavailable" | "step_up_not_enforced" };

export interface StepUpCaller {
  sub: string;
  tenantId: string | null;
  role: string | undefined;
  sid: string | undefined;
}

export type StepUpVerifier = (token: string, caller: StepUpCaller) => Promise<StepUpOutcome>;

function identityUrl(): string | null {
  const v = process.env.IDENTITY_SVC_URL;
  if (v) return v;
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3001";
}
function internalKey(): string {
  return internalSenderSecret("INTERNAL_SERVICE_KEY");
}

/** Ask identity-svc to verify and consume the grant. Fails closed. */
export function buildIdentityStepUpVerifier(fetchImpl: typeof fetch = fetch): StepUpVerifier {
  return async (token, caller) => {
    const base = identityUrl();
    const key = internalKey();
    if (!base || !key) return { status: "refused", reason: "unavailable" };
    let res: Response;
    try {
      res = await fetchImpl(`${base}/api/auth/step-up/verify-internal`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-key": key },
        body: JSON.stringify({ token, scope: SIGNING_STEP_UP_SCOPE, callerSub: caller.sub, callerTenantId: caller.tenantId, callerRole: caller.role, callerSid: caller.sid }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      return { status: "refused", reason: "unavailable" };
    }
    // 5xx is the verifier failing, not a verdict on the grant.
    if (res.status >= 500) return { status: "refused", reason: "unavailable" };
    // A refusal without a readable body is still a refusal.
    const body = (await res.json().catch(() => null)) as { valid?: unknown; skipped?: unknown; jti?: unknown } | null;
    if (!res.ok || !body || body.valid !== true) return { status: "refused", reason: "invalid" };
    if (body.skipped === true) return { status: "refused", reason: "step_up_not_enforced" };
    return { status: "verified", jti: typeof body.jti === "string" ? body.jti : null };
  };
}

let verifier: StepUpVerifier = buildIdentityStepUpVerifier();

/** Test-only: replace the identity-svc call. Pass null to restore it. */
export function __setStepUpVerifierForTests(next: StepUpVerifier | null): void {
  verifier = next ?? buildIdentityStepUpVerifier();
}

/** Whether a signature must carry a verified grant (off unless the deployment turns it on). */
export function signingStepUpRequired(): boolean {
  return ["1", "true", "on"].includes((process.env.IEP_SIGNATURE_STEP_UP_REQUIRED ?? "").toLowerCase());
}

export async function verifySigningStepUp(req: FastifyRequest): Promise<StepUpOutcome> {
  const header = req.headers["x-step-up-token"];
  const token = (Array.isArray(header) ? header[0] : header)?.trim();
  if (!token) return { status: "absent" };
  const claims = req.auth as { sub: string; tenantId?: string | null; role?: string; sid?: string };
  return verifier(token, { sub: claims.sub, tenantId: claims.tenantId ?? null, role: claims.role, sid: claims.sid });
}
