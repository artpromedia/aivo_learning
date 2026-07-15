import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * DATABASE_URL is intentionally absent: registry/repository.ts already
 * throws at boot in production when no drizzle client is available and that
 * guard stays authoritative.
 */
export const bootEnvContract: BootEnvContract = {
  service: "responsible-ai-svc",
  vars: [
    // The RAI gateway and impersonation-audit emitters sign calls to
    // audit-svc with this token; both currently fall back to the dev token,
    // which production must never serve with.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    // Peer link for audit emission — validated when set.
    { name: "AUDIT_SVC_URL", kind: "url", required: false },
  ],
};
