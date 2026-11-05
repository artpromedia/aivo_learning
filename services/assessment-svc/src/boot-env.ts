import type { BootEnvContract } from "@aivo/security";
import { validateOcrSvcUrlSetting } from "./lib/ocr-client.js";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (already fail-fast at module import in production,
 * those guards stay authoritative): INTERNAL_AI_TOKEN (lib/ai-svc-auth.ts),
 * AI_SVC_URL / COMMS_SVC_URL / APP_URL / BRAIN_SVC_URL (requireUrl in the
 * route modules). CLAMAV_* is governed by the av-scan fail-closed logic.
 */
export const bootEnvContract: BootEnvContract = {
  service: "assessment-svc",
  vars: [
    // Assessments/IEPs are relational — an in-memory fallback is meaningless.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Peer services authenticate with the shared static token; comms-svc
    // dispatch signs with the internal key (empty ⇒ silently dropped email).
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    { name: "INTERNAL_SERVICE_KEY", kind: "secret" },
    // SEC-3: IEP document OCR. Required in production/staging so a missing
    // provider is a recorded decision ("disabled") instead of a silent
    // "unavailable" on every upload (credential matrix SEC-004).
    { name: "OCR_SVC_URL", kind: "string", validate: validateOcrSvcUrlSetting },
    // Optional feature-flagged integrations — validated when set.
    { name: "PROBLEM_SESSION_SVC_URL", kind: "url", required: false },
    { name: "RESPONSIBLE_AI_SVC_URL", kind: "url", required: false },
  ],
};
