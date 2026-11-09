import type { FastifyInstance } from "fastify";
import type { RecognizeInput, RecognizeOutput } from "../services/provider-interface.js";
import { UNKNOWN_PROVIDER_DESCRIPTOR, type ProviderResolution } from "../services/provider-registry.js";
import { VERIFIER_IDENTITY } from "../services/verification.js";
import { requireServiceToken } from "./require-service-token.js";

export function registerRecognizeRoutes(
  app: FastifyInstance,
  resolution: ProviderResolution,
): void {
  app.post<{ Body: RecognizeInput }>(
    "/api/math-recognizer/recognize",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      const body = request.body;
      if (!body || !body.learnerId || body.subject !== "math") {
        return reply.code(400).send({ error: "learnerId and subject='math' are required" });
      }
      if (!resolution.provider) {
        // Fail closed: a requested-but-unregistered provider never silently
        // degrades to the fallback, and no recognition is fabricated.
        return reply.code(503).send({
          error: `math recognition provider "${resolution.requested}" is not available`,
          degraded: true,
          state: "unavailable",
          provider: { id: resolution.requested, version: "unbound", kind: "unknown" },
        });
      }
      const result = await resolution.provider.recognize(body);
      return withEnvelopeBackstop(result, resolution);
    },
  );
}

/**
 * Guarantee envelope provenance even for injected providers that predate
 * the honesty contract: provider identity is filled from the resolution and
 * a missing state is reported as "degraded" — never assumed to be "live".
 */
function withEnvelopeBackstop(
  result: RecognizeOutput,
  resolution: ProviderResolution,
): RecognizeOutput {
  const descriptor = resolution.descriptor ?? UNKNOWN_PROVIDER_DESCRIPTOR;
  const state = result.state ?? "degraded";
  return {
    ...result,
    provider: result.provider ?? {
      id: descriptor.id,
      version: descriptor.version,
      kind: descriptor.kind,
    },
    state,
    degraded: result.degraded ?? state !== "live",
    needsConfirmation: result.needsConfirmation ?? true,
    ambiguities: result.ambiguities ?? [],
    verification: result.verification ?? {
      verifier: { id: VERIFIER_IDENTITY.id, version: VERIFIER_IDENTITY.version },
      steps: [],
      firstDivergenceIndex: null,
      unitConsistency: {
        status: "not-enough-evidence",
        detail: "provider returned no verification report",
      },
    },
  };
}
