import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * SPEECH_EVAL_MODE / ASR provider credentials are governed by the existing
 * start() guards (production requires SPEECH_EVAL_MODE=live and a configured
 * ASR provider) — those stay authoritative; the forbidden-value entry below
 * is a strictly-weaker backstop that can never disagree with them.
 */
export const bootEnvContract: BootEnvContract = {
  service: "speech-eval-svc",
  vars: [
    // Peer services (tutor/learning/BFF) present this shared token on
    // /evaluate; when unset in production requests fail closed with 503, so
    // surface the misconfiguration at boot instead.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
  ],
  forbiddenValues: {
    // Deterministic mock scoring is a dev-only affordance.
    SPEECH_EVAL_MODE: ["mock"],
  },
};
