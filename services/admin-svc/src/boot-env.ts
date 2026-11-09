import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging, logged in
 * development).
 *
 * Deliberately narrow: only what admin-svc cannot run safely without. Both
 * values reach the pod from the chart's ExternalSecret in staging and
 * production (aivo-<env>/platform#DATABASE_URL,
 * aivo-<env>/internal-auth#AIVO_INTERNAL_SECRET).
 */
export const bootEnvContract: BootEnvContract = {
  service: "admin-svc",
  vars: [
    // Every route, the schedulers and the leader lock are relational; there
    // is no fallback store.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Authenticates /internal/jobs/:jobName/run-now (the route refuses every
    // call without it) and is what admin-svc presents when the Background
    // Jobs "Run now" action calls an owning service's run-now route.
    { name: "AIVO_INTERNAL_SECRET", kind: "secret" },
  ],
};
