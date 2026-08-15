import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (existing guards stay authoritative): DATABASE_URL
 * (buildApp refuses process-local status in production) plus
 * INTERNAL_SERVICE_TOKEN and the monitored-service *_SVC_URL set, which
 * routes/status.ts already fails fast on at module import in production.
 */
export const bootEnvContract: BootEnvContract = {
  service: "status-page-svc",
  vars: [
    // Best-effort audit emission for status-page mutations — validated when set.
    { name: "AUDIT_SVC_URL", kind: "url", required: false },
    // Public status page URL used in the RSS <link> and subscriber emails.
    // Defaults to https://help.aivolearning.com/status when unset.
    { name: "STATUS_PUBLIC_URL", kind: "url", required: false },
    { name: "PORT", kind: "integer", required: false },
    { name: "STATUS_PAGE_SVC_PORT", kind: "integer", required: false },
  ],
};
