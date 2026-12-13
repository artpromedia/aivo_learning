/**
 * Capability/mode discovery for math-recognizer-svc.
 *
 * GET /api/math-recognizer/capabilities tells callers, truthfully, which
 * provider is bound, which input modes it can actually recognize, and which
 * expression classes the deterministic verifier decides — closing the
 * "clients cannot query the active mode/provider" gap. Service-token
 * guarded like the recognize route (this is a service-to-service surface).
 */
import type { FastifyInstance } from "fastify";
import {
  MATH_RECOGNIZER_PROVIDER_ENV,
  registeredProviderIds,
  type ProviderResolution,
} from "../services/provider-registry.js";
import { VERIFICATION_CLASS_STATES, VERIFIER_IDENTITY } from "../services/verification.js";
import { requireServiceToken } from "./require-service-token.js";
import {
  describeHandwriting,
  resolveHandwritingReader,
  type HandwritingResolution,
} from "../services/handwriting-provider.js";
import { WORK_ANALYSIS_CONTRACT } from "../services/work-analysis.js";

export function registerCapabilityRoutes(
  app: FastifyInstance,
  resolution: ProviderResolution,
  handwriting: HandwritingResolution = resolveHandwritingReader(),
): void {
  app.get(
    "/api/math-recognizer/capabilities",
    { preHandler: requireServiceToken },
    async () => ({
      service: "math-recognizer-svc",
      selection: {
        env: MATH_RECOGNIZER_PROVIDER_ENV,
        requested: resolution.requested,
        source: resolution.source,
        registered: registeredProviderIds(),
        bound: resolution.provider !== null,
      },
      provider: resolution.descriptor,
      state: resolution.provider === null ? "unavailable" : "live",
      inputModes: resolution.descriptor?.inputModes ?? {},
      recognition: {
        // Honest platform truth: no evaluated ML/vision recognition provider
        // exists yet; handwriting/image understanding is not available.
        mlVision: "unavailable",
        note:
          "No evaluated ML/vision provider is registered. The bound provider (if any) " +
          "is the deterministic rule-based fallback: typed work only; ink is reduced " +
          "to stroke features and its content is never guessed.",
      },
      // Owned handwriting reader slot (AIVO_HANDWRITING_PROVIDER, off by
      // default). "configured" means bound to an in-cluster endpoint with a
      // qualification id, not that a probe succeeded; readings are always
      // proposals for the learner to confirm.
      handwriting: describeHandwriting(handwriting),
      verification: {
        verifier: VERIFIER_IDENTITY,
        classes: VERIFICATION_CLASS_STATES,
        contracts: { [WORK_ANALYSIS_CONTRACT]: "live" },
      },
    }),
  );
}
