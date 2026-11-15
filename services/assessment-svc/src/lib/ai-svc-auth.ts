/**
 * Internal auth for calls to ai-svc.
 *
 * ai-svc gates /api/ai/* (generate, parse-iep, eligibility-suggest,
 * generate-baseline, generate-discovery-chapter, iep/draft, …) on a shared
 * secret presented via the `X-Internal-Auth` header. assessment-svc is one of
 * the callers. Production fails fast at import if the token is unset so a
 * misconfiguration surfaces at boot rather than as a 401 storm at first use.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
const IS_PROD = process.env.NODE_ENV === "production";

if (IS_PROD && !process.env.INTERNAL_AI_TOKEN) {
  throw new Error(
    "assessment-svc: INTERNAL_AI_TOKEN must be set in production (shared secret with ai-svc).",
  );
}

export const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");

/** JSON headers plus the ai-svc internal-auth header. */
export function aiSvcHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-Internal-Auth": INTERNAL_AI_TOKEN,
    ...extra,
  };
}
