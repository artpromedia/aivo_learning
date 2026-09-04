/**
 * GET /api/speech-eval/capabilities
 *
 * Capability/mode discovery — closes the gap noted in the Day-One speech
 * audit ("clients cannot query the active mode/provider"; health returns
 * only status/service/timestamp). Every field here is derived from real
 * config/bindings (env resolution, the bound AsrProvider, the declared
 * scoring-method constants) — nothing here is a fabricated or guessed state.
 */
import { FastifyInstance } from "fastify";
import { getAsrProvider } from "../services/asr-provider.js";
import { isMockMode } from "../services/mode.js";
import { LIVE_SCORING_METHOD, MOCK_SCORING_METHOD } from "../services/scoring-method.js";

/** Closed union per the packet: a language can be genuinely live-grade,
 *  currently degraded (mock, or a coarse heuristic overlay), configured but
 *  transiently unavailable (no provider bound), or simply not offered. */
export type LanguageCapabilityState = "live" | "degraded" | "unavailable" | "unsupported";

export interface LanguageCapability {
  language: string;
  state: LanguageCapabilityState;
}

/**
 * The BCP-47 languages this service is configured to accept. Defaults to the
 * single language the route itself has ever defaulted to (evaluate.ts,
 * `language = "en-US"`) rather than fabricating a broader list the providers
 * were never evaluated against (see the packet's per-language launch
 * evaluations, none of which have run). Ops can widen this via
 * SPEECH_EVAL_SUPPORTED_LANGUAGES once a language is actually evaluated.
 */
function configuredLanguages(): string[] {
  const raw = (process.env.SPEECH_EVAL_SUPPORTED_LANGUAGES ?? "").trim();
  if (!raw) return ["en-US"];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function registerCapabilitiesRoute(app: FastifyInstance) {
  app.get(
    "/api/speech-eval/capabilities",
    {
      schema: {
        tags: ["SpeechEval"],
        operationId: "speechEvalCapabilities",
        summary: "Report the active scoring mode, provider, per-language capability, and scoring-method grade",
        response: {
          200: {
            type: "object",
            required: ["service", "mode", "provider", "scoringMethod", "languages", "retention", "timestamp"],
            additionalProperties: true,
            properties: {
              service: { type: "string" },
              mode: { type: "string", enum: ["live", "mock"] },
              provider: {
                type: "object",
                required: ["name", "bound"],
                properties: { name: { type: "string" }, bound: { type: "boolean" } },
              },
              scoringMethod: {
                type: "object",
                required: ["id", "version", "grade", "description"],
                properties: {
                  id: { type: "string" },
                  version: { type: "string" },
                  grade: { type: "string", enum: ["degraded"] },
                  description: { type: "string" },
                },
              },
              languages: {
                type: "array",
                items: {
                  type: "object",
                  required: ["language", "state"],
                  properties: {
                    language: { type: "string" },
                    state: { type: "string", enum: ["live", "degraded", "unavailable", "unsupported"] },
                  },
                },
              },
              languagesNote: { type: "string" },
              retention: {
                type: "object",
                required: ["audioPersisted", "ttlSeconds", "policy"],
                properties: {
                  audioPersisted: { type: "boolean" },
                  ttlSeconds: { type: ["number", "null"] },
                  policy: { type: "string" },
                  note: { type: "string" },
                },
              },
              timestamp: { type: "string", format: "date-time" },
            },
          },
        },
      },
    },
    async () => {
      const provider = getAsrProvider();
      const mock = isMockMode();
      const providerBound = provider.name !== "null";
      const scoringMethod = mock ? MOCK_SCORING_METHOD : LIVE_SCORING_METHOD;

      // Never claim "live" (full validated, phoneme-level grade) for any
      // language: the only scorer that exists today is the coarse token-set
      // heuristic (grade "degraded" on LIVE_SCORING_METHOD itself). A
      // configured language with a bound provider is "degraded" — real ASR,
      // coarse scoring; without a bound provider it is "unavailable" — the
      // route would fail closed with a 503, never a fabricated score.
      const languages: LanguageCapability[] = configuredLanguages().map((language) => ({
        language,
        state: mock ? "degraded" : providerBound ? "degraded" : "unavailable",
      }));

      return {
        service: "speech-eval-svc",
        mode: mock ? "mock" : "live",
        provider: { name: provider.name, bound: providerBound },
        scoringMethod,
        languages,
        languagesNote:
          "Only languages listed here are configured/evaluated; any other BCP-47 code is unsupported.",
        retention: {
          audioPersisted: false,
          ttlSeconds: null,
          policy: "transient-in-memory-only",
          note:
            "Audio bytes are held in memory only for the duration of the request and are never " +
            "written to disk, a database, or object storage; there is no TTL because nothing is retained.",
        },
        timestamp: new Date().toISOString(),
      };
    },
  );
}
