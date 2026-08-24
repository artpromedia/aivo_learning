import type { FastifyReply, FastifyRequest } from "fastify";
import {
  resolveDistrictEnterpriseMode,
  type DistrictEnterpriseModeResolution,
} from "@aivo/feature-flags";

/**
 * District enterprise capability gate (2026-08 /admin outage repair, P0-B).
 * ---------------------------------------------------------------------------
 * The district reporting suite is a GA customer capability. It must never
 * disappear as an ordinary 404: routes register unconditionally, and when the
 * deployment's kill switch (AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE) disables
 * the capability — or the flag value is invalid, which FAILS CLOSED — the
 * routes answer a TYPED 503 the web transport classifies as
 * `feature_disabled` (deliberate, not retryable) instead of a generic
 * outage. Registration-time gating is what turned a missing ConfigMap mount
 * into a silent customer outage that /health, smoke, and the rollout gate
 * all missed.
 */

export const DISTRICT_CAPABILITY = "district_enterprise" as const;

export interface DistrictCapabilityState {
  /** Effective enforcement decision for this process. */
  enabled: boolean;
  /** The full flag resolution, including any fail-closed config error. */
  resolution: DistrictEnterpriseModeResolution;
}

/**
 * Resolve the capability once (boot) from the pod environment. Exposed
 * separately from the gate so readiness (/ready) can re-resolve and compare:
 * a live env that disagrees with the boot resolution, or a resolution that
 * carries `configError`, fails the `district_capability` readiness check.
 */
export function resolveDistrictCapability(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): DistrictCapabilityState {
  const resolution = resolveDistrictEnterpriseMode(env);
  return { enabled: resolution.enabled, resolution };
}

/**
 * Build the preHandler that enforces the kill switch with a typed 503.
 * Wire-order matters: inside the enterprise namespace this hook is added
 * AFTER `requireEnterpriseActor`, so an unauthenticated caller still gets
 * 401 (route present, credentials missing) and only authenticated org
 * admins learn the capability state. The body is customer-safe — machine
 * code, capability, retryability, correlation id; no environment details.
 */
export function districtCapabilityGate(getState: () => DistrictCapabilityState) {
  return async function districtCapabilityPreHandler(
    req: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const state = getState();
    if (state.enabled) return;
    reply.code(503).send({
      // `error` for the legacy error-envelope readers, `code` as the stable
      // machine field new consumers key on — same value, one meaning.
      error: "feature_disabled",
      code: "feature_disabled",
      capability: DISTRICT_CAPABILITY,
      retryable: false,
      message:
        "District tools are switched off for this deployment. An AIVO platform operator can re-enable them; retrying will not help.",
      requestId: (req as FastifyRequest & { requestId?: string }).requestId ?? null,
    });
  };
}
