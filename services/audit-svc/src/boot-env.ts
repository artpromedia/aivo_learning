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
  service: "audit-svc",
  vars: [
    // Every producer (HttpAuditTransport in peer services) authenticates
    // with this shared static token; without it audit emission 401s and
    // events are silently dropped.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
  ],
};
