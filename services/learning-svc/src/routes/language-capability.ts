/**
 * Instructional-language capability surface (Workstream 9, point 3):
 *
 *   GET /api/learning/language/instructional-capability
 *       the full deterministic per-locale instructional-capability matrix
 *       (instructionalContentCertification / assessmentEquivalence /
 *       asrCapability / ttsCapability) — today: en certified, every other
 *       known platform locale interface-only, anything unrecognized
 *       unsupported. That IS the truth (CURRENT_STATE_AUDIT.md §9):
 *       generated lesson scripts and every authored template are
 *       English-only.
 *   GET /api/learning/language/instructional-capability/:locale
 *       the same matrix row for one locale (any string; an unrecognized
 *       locale still returns a row, marked unsupported — never a 404 that
 *       could read as "we don't know", when the honest answer is "we know,
 *       and it's unsupported").
 *
 * No learner scoping: this is static, deterministic, tenant-independent
 * capability truth, not learner data.
 */
import { FastifyInstance } from "fastify";
import {
  INSTRUCTIONAL_LANGUAGE_MATRIX_VERSION,
  fullInstructionalCapabilityMatrix,
  instructionalCapabilityFor,
} from "../services/language-context.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export function registerLanguageCapabilityRoutes(app: FastifyInstance): void {
  app.get("/api/learning/language/instructional-capability", {
    schema: {
      tags: ["Language"],
      operationId: "getInstructionalLanguageCapabilityMatrix",
      summary: "Deterministic per-locale instructional-content capability matrix",
      response: { 200: LOOSE },
    },
  }, async () => {
    return {
      matrixVersion: INSTRUCTIONAL_LANGUAGE_MATRIX_VERSION,
      locales: fullInstructionalCapabilityMatrix(),
    };
  });

  app.get<{ Params: { locale: string } }>("/api/learning/language/instructional-capability/:locale", {
    schema: {
      tags: ["Language"],
      operationId: "getInstructionalLanguageCapabilityForLocale",
      summary: "Deterministic instructional-content capability for one locale",
      params: {
        type: "object",
        required: ["locale"],
        properties: { locale: { type: "string" } },
      },
      response: { 200: LOOSE },
    },
  }, async (request) => {
    return {
      matrixVersion: INSTRUCTIONAL_LANGUAGE_MATRIX_VERSION,
      capability: instructionalCapabilityFor(request.params.locale),
    };
  });
}
