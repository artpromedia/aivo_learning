import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * iep-svc is the sole writer of the IEP legal record — an in-memory/mock
 * database is meaningless here, so DATABASE_URL is required. NATS_URL is
 * optional (the realtime bus falls back to an in-process emitter outside
 * production; production without it refuses to boot the outbox drain — see
 * src/realtime/bus.ts).
 */
export const bootEnvContract: BootEnvContract = {
  service: "iep-svc",
  vars: [
    { name: "DATABASE_URL", kind: "postgres-url" },
    { name: "PORT", kind: "integer", required: false },
    { name: "IEP_SVC_PORT", kind: "integer", required: false },
    { name: "IEP_SVC_HOST", kind: "string", required: false },
    { name: "NATS_URL", kind: "nats-url", required: false },
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret", required: false },
  ],
};

export function resolveListenHost(configured: string | undefined): string {
  return configured?.trim() || "0.0.0.0";
}
