import type { FastifyInstance } from "fastify";
import type { RecognizeInput, RecognizeOutput } from "../services/provider-interface.js";
import { UNKNOWN_PROVIDER_DESCRIPTOR, type ProviderResolution } from "../services/provider-registry.js";
import { VERIFIER_IDENTITY } from "../services/verification.js";
import { requireServiceToken } from "./require-service-token.js";
import {
  resolveHandwritingReader,
  type HandwritingReadInput,
  type HandwritingResolution,
} from "../services/handwriting-provider.js";
import { analyseWork } from "../services/work-analysis.js";

export function registerRecognizeRoutes(
  app: FastifyInstance,
  resolution: ProviderResolution,
  handwriting: HandwritingResolution = resolveHandwritingReader(),
): void {
  // Owned handwriting reader (LJ-D6). Stateless proposal: strokes in, a
  // proposed reading out, nothing stored. The answer that is scored is the
  // one the learner confirms; this result never carries correctness.
  app.post<{ Body: HandwritingReadInput & { learnerId?: string } }>(
    "/api/math-recognizer/handwriting/read",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      const body = request.body;
      if (!body || (body.strokes !== undefined && !Array.isArray(body.strokes))) {
        return reply.code(400).send({ error: "strokes must be an array" });
      }
      if (handwriting.state !== "configured") {
        return {
          status: "not_available",
          reason: handwriting.reason,
          provider: handwriting.mode,
          needsConfirmation: true,
          usableForScoring: false,
        };
      }
      const result = await handwriting.reader.read({
        strokes: body.strokes,
        subject: typeof body.subject === "string" ? body.subject : undefined,
        locale: typeof body.locale === "string" ? body.locale : undefined,
      });
      return { ...result, provider: "owned" };
    },
  );

  app.post<{ Body: unknown }>(
    "/api/math-recognizer/work-analysis",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      const body = request.body;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return reply.code(400).send({ error: "invalid_body" });
      }
      const input = body as Record<string, unknown>;
      if (Object.hasOwn(input, "strokes")) {
        return reply.code(400).send({ error: "strokes_not_accepted" });
      }
      if (Object.hasOwn(input, "expectedAnswer") || Object.hasOwn(input, "answer")) {
        return reply.code(400).send({ error: "answer_not_accepted" });
      }
      if (
        !Array.isArray(input.lines) ||
        input.lines.length < 1 ||
        input.lines.length > 30 ||
        input.lines.some(
          (line) => typeof line !== "string" || line.trim().length > 200,
        )
      ) {
        return reply.code(400).send({ error: "invalid_lines" });
      }
      const lines = input.lines.map((line) => (line as string).trim()).filter(Boolean);
      return analyseWork(lines);
    },
  );

  app.post<{ Body: RecognizeInput }>(
    "/api/math-recognizer/recognize",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      const body = request.body;
      if (!body || body.subject !== "math") {
        return reply.code(400).send({ error: "subject='math' is required" });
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
