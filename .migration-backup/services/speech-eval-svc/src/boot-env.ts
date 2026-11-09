import type { BootEnvContract } from "@aivo/security";
import { RETIRED_DIRECT_PROVIDERS } from "./services/asr-provider.js";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * SPEECH_EVAL_MODE / ASR provider selection are governed by the existing
 * start() guards (production requires SPEECH_EVAL_MODE=live and a configured
 * ASR provider) — those stay authoritative; the forbidden-value entry below
 * is a strictly-weaker backstop that can never disagree with them.
 *
 * CC-07 follow-up: the only ASR provider is ai-svc (ASR_PROVIDER=ai-svc), so
 * production needs the ai-svc URL and the shared INTERNAL_AI_TOKEN. No
 * hosted-provider key (OPENAI_API_KEY / AZURE_SPEECH_KEY) is read any more.
 */
export const bootEnvContract: BootEnvContract = {
  service: "speech-eval-svc",
  vars: [
    // Peer services (tutor/learning/BFF) present this shared token on
    // /evaluate; when unset in production requests fail closed with 503, so
    // surface the misconfiguration at boot instead.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    // Governed transcription: ai-svc POST /api/ai/transcribe over the shared
    // internal-service credential.
    { name: "AI_SVC_URL", kind: "url" },
    { name: "INTERNAL_AI_TOKEN", kind: "secret" },
    // The direct hosted ASR providers are retired (learner audio must route
    // through ai-svc); a stale selector must not survive a deploy. Optional
    // (unset → NullProvider, which the start() guard already refuses in
    // production), but a retired value is a boot-time problem everywhere.
    {
      name: "ASR_PROVIDER",
      kind: "string",
      required: false,
      validate: (value) =>
        (RETIRED_DIRECT_PROVIDERS as readonly string[]).includes(value.trim().toLowerCase())
          ? `ASR_PROVIDER="${value}" names a retired direct hosted ASR provider — learner audio must route through ai-svc; set ASR_PROVIDER=ai-svc`
          : null,
    },
  ],
  forbiddenValues: {
    // Deterministic mock scoring is a dev-only affordance.
    SPEECH_EVAL_MODE: ["mock"],
  },
};
