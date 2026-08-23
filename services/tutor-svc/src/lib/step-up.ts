/**
 * Spec 5 (Tutor Agent Operations console) — step-up enforcement for
 * kill-class and stage/rollout mutations on the per-tutor ops surface.
 *
 * The platform convention (identity-svc requireStepUp / assessment-svc
 * baseline-policy-templates): the caller presents an `x-step-up-token`
 * (StepUpJWT minted by identity-svc /api/auth/step-up/*, forwarded verbatim
 * by the platform-admin BFF). This service verifies signature, purpose,
 * scope, subject, and expiry, and consumes the token's jti in the shared
 * `consumed_step_up_jtis` ledger (atomic INSERT ... ON CONFLICT DO NOTHING,
 * identity-svc `checkAndConsumeJti` semantics) so a grant can never be
 * replayed anywhere in the fleet. Tokens without a jti cannot prove
 * single-use and are refused outright.
 *
 * The operation keys are registered in packages/security
 * HIGH_RISK_OPERATIONS ("tutor_agent.kill" / "tutor_agent.stage.write" /
 * "tutor_agent.tool.kill"), all bound to step-up scope "config:update".
 *
 * Flag-gated by ADMIN_ENTERPRISE_STEP_UP_AUTH (default ON in production) —
 * the same rollout convention every other step-up-guarded surface follows.
 * Refusals are a typed 403 STEP_UP_REQUIRED (replay: STEP_UP_REPLAYED); the
 * console's step-up interceptor recognises the marker on any error status.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { loadAdminEnterpriseFlags, verifyJWT, type StepUpJWT } from "@aivo/security";
import { consumedStepUpJtis } from "@aivo/db";

/** Every tutor-agent high-risk operation is bound to this step-up scope. */
export const TUTOR_OPS_STEP_UP_SCOPE = "config:update";

/** ≥ token TTL (identity-svc parity) so a consumed jti outlives its token. */
const STEP_UP_JTI_RETENTION_MS = 6 * 60 * 1000;

/**
 * Enforce step-up on one mutation. Returns true when the request was
 * REFUSED (reply already sent, typed 403); false when the caller may
 * proceed (valid single-use token, or the rollout flag is off).
 */
export async function tutorOpsStepUpRefused(
  request: FastifyRequest,
  reply: FastifyReply,
  db: any,
): Promise<boolean> {
  if (!loadAdminEnterpriseFlags().STEP_UP_AUTH) return false;
  const challenge = (code = "STEP_UP_REQUIRED") => {
    reply
      .header("WWW-Authenticate", "StepUp")
      .code(403)
      .send({ error: "Step-up required", code, scope: TUTOR_OPS_STEP_UP_SCOPE });
    return true;
  };
  const token = (request.headers["x-step-up-token"] || "") as string;
  if (!token) return challenge();
  let claims: StepUpJWT;
  try {
    claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
  } catch {
    return challenge();
  }
  const callerSub = (request as { auth?: { sub?: string } }).auth?.sub;
  if (
    claims.purpose !== "step-up" ||
    // Round 9: require the explicit step_up token family.
    claims.token_use !== "step_up" ||
    claims.scope !== TUTOR_OPS_STEP_UP_SCOPE ||
    !callerSub ||
    claims.sub !== callerSub
  ) {
    return challenge();
  }
  if (!claims.jti) return challenge();
  try {
    const inserted = (await db
      .insert(consumedStepUpJtis)
      .values({
        jti: claims.jti,
        userId: claims.sub ?? null,
        expiresAt: new Date(Date.now() + STEP_UP_JTI_RETENTION_MS),
      })
      .onConflictDoNothing()
      .returning({ jti: consumedStepUpJtis.jti })) as Array<{ jti: string }>;
    if (inserted.length === 0) return challenge("STEP_UP_REPLAYED");
  } catch {
    // A ledger we cannot write cannot prove single-use — fail closed.
    return challenge();
  }
  return false;
}
