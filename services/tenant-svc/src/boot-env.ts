import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * DATABASE_URL is intentionally absent: server.ts already refuses
 * process-local authority stores in production and that guard stays
 * authoritative. Everything else tenant-svc reads has safe defaults.
 */
export const bootEnvContract: BootEnvContract = {
  service: "tenant-svc",
  vars: [
    { name: "PORT", kind: "integer", required: false },
    { name: "TENANT_PORT", kind: "integer", required: false },
  ],
};
