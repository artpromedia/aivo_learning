import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (existing guards stay authoritative): DATABASE_URL
 * (server.ts refuses in-memory stores in production) and NATS_URL
 * (getRealtimeBus() throws at boot in production when the broker is
 * unset/unreachable).
 */
export const bootEnvContract: BootEnvContract = {
  service: "recommendation-svc",
  vars: [
    // Service-to-service callers (the web BFF) present this bearer token;
    // without it every internal call falls through to JWT verification.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    // Signs recommendation-pending notifications to comms-svc (empty key in
    // production means the notification is silently rejected).
    { name: "INTERNAL_SERVICE_KEY", kind: "secret" },
    // Peer link for the notifier — validated when set.
    { name: "COMMS_SVC_URL", kind: "url", required: false },
  ],
};
