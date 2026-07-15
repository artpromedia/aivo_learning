import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * INTERNAL_SERVICE_TOKEN and DATABASE_URL are intentionally absent: index.ts
 * already fails fast on both in production and stays authoritative for them.
 */
export const bootEnvContract: BootEnvContract = {
  service: "alerts-proxy-svc",
  vars: [
    // Optional peer link (auto-incident → status page); validated when set.
    { name: "STATUS_PAGE_SVC_URL", kind: "url", required: false },
    { name: "PORT", kind: "integer", required: false },
    { name: "ALERTS_PROXY_SVC_PORT", kind: "integer", required: false },
  ],
};
