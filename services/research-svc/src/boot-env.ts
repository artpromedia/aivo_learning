import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 */
export const bootEnvContract: BootEnvContract = {
  service: "research-svc",
  vars: [
    // Research analytics aggregates live in Postgres; there is no fallback store.
    { name: "DATABASE_URL", kind: "postgres-url" },
  ],
};
