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
import { eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { getAsrProvider } from "../services/asr-provider.js";
import { isMockMode } from "../services/mode.js";
import { LIVE_SCORING_METHOD, MOCK_SCORING_METHOD } from "../services/scoring-method.js";
import {
  hasSpeechCaptureConsent,
  isApprovedCaptureBuild,
  isStageRealSpeechCaptureKilled,
  isTenantRealSpeechCaptureEnabled,
} from "../services/consent.js";
import { requireAuth } from "./require-auth.js";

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
export function configuredLanguages(): string[] {
  const raw = (process.env.SPEECH_EVAL_SUPPORTED_LANGUAGES ?? "").trim();
  if (!raw) return ["en-US"];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Base language of a BCP-47 tag, lower-cased ("en-US" → "en"). */
function baseLanguage(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
}

/**
 * K-T3: may speech-therapy evaluation score this language? True when its base
 * language is the base of a configured language, so every English tag a caller
 * sends today (en, en-us, en-GB) keeps working while fr-FR is refused until a
 * French evaluation exists and ops configures it.
 */
export function isEvaluationLanguageConfigured(tag: string): boolean {
  const base = baseLanguage(tag);
  return base !== "" && configuredLanguages().some((configured) => baseLanguage(configured) === base);
}

/**
 * K-T3: what this service is for, stated on the wire. Speech-therapy
 * evaluation (pronunciation/fluency scoring) stays limited to the configured
 * languages above. A spoken answer in any other subject is NOT evaluated
 * here: it goes to the general recogniser — the browser's Web Speech
 * recogniser, or ai-svc `POST /api/ai/transcribe` — set to the lesson's
 * response language by the capture policy (family-svc speech-capture-policy,
 * enforced by ai-svc capture_upload_policy).
 */
export const SPEECH_EVAL_SCOPE = "speech_therapy_evaluation" as const;
export const GENERAL_RECOGNITION = Object.freeze({
  recognizer: "web-speech-or-ai-svc-transcribe",
  route: "/api/ai/transcribe",
  languageSource: "lesson.responseLanguage",
  note:
    "Spoken answers in other subjects use the general recogniser with the lesson's response language; " +
    "this service's language list applies to speech-therapy evaluation only.",
});

export function registerCapabilitiesRoute(app: FastifyInstance, db: any | null = null) {
  app.get(
    "/api/speech-eval/capabilities",
    {
      schema: {
        tags: ["SpeechEval"],
        operationId: "speechEvalCapabilities",
        summary: "Report the active scoring mode, provider, per-language capability, and scoring-method grade",
        querystring: {
          type: "object",
          additionalProperties: true,
          properties: {
            /** B05 (F05): one language's capture verdict, so the client can hide the mic. */
            lang: { type: "string", maxLength: 35 },
            /** With `lang`: fold the learner's consent policy into the verdict (auth required). */
            learnerId: { type: "string" },
          },
        },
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
              scope: { type: "string", enum: [SPEECH_EVAL_SCOPE] },
              generalRecognition: {
                type: "object",
                additionalProperties: true,
                properties: {
                  recognizer: { type: "string" },
                  route: { type: "string" },
                  languageSource: { type: "string" },
                  note: { type: "string" },
                },
              },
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
    async (request, reply) => {
      const provider = getAsrProvider();
      const mock = isMockMode();
      const providerBound = provider.name !== "null";
      const scoringMethod = mock ? MOCK_SCORING_METHOD : LIVE_SCORING_METHOD;
      const killed = isStageRealSpeechCaptureKilled();
      const { lang, learnerId, captureBuild: queryCaptureBuild } = (request.query ?? {}) as {
        lang?: string;
        learnerId?: string;
        captureBuild?: string;
      };
      const headerCaptureBuild =
        typeof request.headers["x-aivo-capture-build"] === "string"
          ? request.headers["x-aivo-capture-build"]
          : undefined;
      const presentedCaptureBuild = headerCaptureBuild ?? queryCaptureBuild;

      // Never claim "live" (full validated, phoneme-level grade) for any
      // language: the only scorer that exists today is the coarse token-set
      // heuristic (grade "degraded" on LIVE_SCORING_METHOD itself). A
      // configured language with a bound provider is "degraded" — real ASR,
      // coarse scoring; without a bound provider it is "unavailable" — the
      // route would fail closed with a 503, never a fabricated score.
      const languages: LanguageCapability[] = configuredLanguages().map((language) => ({
        language,
        state: killed ? "unavailable" : mock ? "degraded" : providerBound ? "degraded" : "unavailable",
      }));

      // B05 (F05): the per-language capture verdict — the client hides the
      // mic when capture is not supported for this language and learner.
      let capture:
        | { lang: string; state: LanguageCapabilityState; captureSupported: boolean; reasons: string[] }
        | undefined;
      if (lang) {
        const supported = configuredLanguages().includes(lang);
        const reasons: string[] = [];
        let state: LanguageCapabilityState = supported
          ? killed
            ? "unavailable"
            : mock
              ? "degraded"
              : providerBound
                ? "degraded"
                : "unavailable"
          : "unsupported";
        if (killed) reasons.push("feature_disabled");
        if (!supported) reasons.push("language_unsupported");
        else if (!mock && !providerBound) reasons.push("provider_unbound");
        if (presentedCaptureBuild !== undefined && !isApprovedCaptureBuild(presentedCaptureBuild)) {
          reasons.push("unapproved_capture_build");
          state = supported ? "unavailable" : state;
        }
        if (learnerId) {
          // The learner's consent policy is private — require a caller
          // identity before answering it.
          await requireAuth(request as never, reply as never);
          if (reply.sent) return reply;
          if (!db) {
            reasons.push("consent_unverifiable");
            state = "unavailable";
          } else {
            try {
              const [learnerRow] = await db
                .select({ tenantId: learners.tenantId })
                .from(learners)
                .where(eq(learners.id, learnerId))
                .limit(1);
              const expectedTenant = (request.auth?.tenantId ?? "").trim() || learnerRow?.tenantId || null;
              const orgEnabled = await isTenantRealSpeechCaptureEnabled(db, learnerRow?.tenantId ?? expectedTenant);
              if (!orgEnabled && !reasons.includes("feature_disabled")) {
                reasons.push("feature_disabled");
                state = supported ? "unavailable" : state;
              }
              const consented = await hasSpeechCaptureConsent(db, learnerId, new Date(), expectedTenant);
              if (!consented) {
                reasons.push("consent_required");
                state = supported ? "unavailable" : state;
              }
            } catch {
              reasons.push("consent_unverifiable");
              state = "unavailable";
            }
          }
        }
        // "live" is never emitted today (no phoneme-grade scorer exists), so
        // capture is supported exactly when the verdict is "degraded" and no
        // gate reason blocked it.
        capture = {
          lang,
          state,
          captureSupported: (state as LanguageCapabilityState) === "degraded" && reasons.length === 0,
          reasons,
        };
      }

      return {
        service: "speech-eval-svc",
        mode: mock ? "mock" : "live",
        provider: { name: provider.name, bound: providerBound },
        scoringMethod,
        languages,
        ...(capture ? { capture } : {}),
        languagesNote:
          "Only languages listed here are configured/evaluated; any other BCP-47 code is unsupported.",
        scope: SPEECH_EVAL_SCOPE,
        generalRecognition: GENERAL_RECOGNITION,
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
