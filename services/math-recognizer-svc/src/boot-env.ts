import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 */
export const bootEnvContract: BootEnvContract = {
  service: "math-recognizer-svc",
  vars: [
    // Peer services present this shared token on /api/math-recognizer/*;
    // when unset in production every request 503s (fail-closed), so surface
    // the misconfiguration at boot instead.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
  ],
};
