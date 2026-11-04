import type { BootEnvContract } from "@aivo/security";
import { validateSafetyModeratorEmail } from "./lib/safety-moderator.js";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (existing boot guards stay authoritative):
 * POSTMARK_API_TOKEN (assertEmailConfiguredInProd in routes/notifications.ts),
 * INTERNAL_SERVICE_KEY (assertInternalKeyConfiguredInProd in
 * routes/billing-notifications.ts) and NATS_URL (assertRealtimeBusReady()
 * crashes production boot when the broker is unset/unreachable). Twilio is
 * an optional integration gated on SMS_PROVIDER=twilio.
 */
export const bootEnvContract: BootEnvContract = {
  service: "comms-svc",
  vars: [
    // The email outbox, digests, and message threads are relational.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // SEC-3: hard Speech Buddy flags (self-harm, abuse disclosure) page the
    // on-call safety moderator. There is no fallback address any more — a
    // production/staging pod without a deliverable one must not start
    // (credential matrix COMM-011; helm values-{staging,production}.yaml).
    { name: "SAFETY_MODERATOR_EMAIL", kind: "string", validate: validateSafetyModeratorEmail },
  ],
};
