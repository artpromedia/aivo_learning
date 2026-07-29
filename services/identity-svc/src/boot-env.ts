import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * COMMS_SVC_URL is load-bearing for account recovery: verification,
 * password-reset, and MFA emails all dispatch through it. It was previously
 * guarded only by a module-load throw inside routes/auth.ts that keyed on
 * NODE_ENV === "production" exactly — this contract makes the requirement
 * explicit and staging-inclusive.
 *
 * Intentionally absent: INTERNAL_SERVICE_KEY / INTERNAL_SERVICE_TOKEN — the
 * shared secret is resolvable under EITHER name (@aivo/security
 * internal-service-token), which a single-var contract cannot express;
 * senders fail closed (empty header → comms 401 → durable outbox row).
 * WEB_APP_URL is optional: link building falls back to the canonical site
 * origin in production (webOriginFor in routes/auth.ts).
 */
export const bootEnvContract: BootEnvContract = {
  service: "identity-svc",
  vars: [
    { name: "DATABASE_URL", kind: "postgres-url" },
    { name: "COMMS_SVC_URL", kind: "url" },
    { name: "WEB_APP_URL", kind: "url", required: false },
  ],
};
