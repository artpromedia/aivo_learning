import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * DATABASE_URL is intentionally absent: index.ts already refuses to boot
 * without it in production (the in-memory store is dev-only) and that guard
 * stays authoritative.
 */
export const bootEnvContract: BootEnvContract = {
  service: "problem-session-svc",
  vars: [
    // Best-effort recommendation-signal emitter — validated when set.
    { name: "RECOMMENDATION_SVC_URL", kind: "url", required: false },
  ],
};
