import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (existing guards stay authoritative):
 * INTERNAL_SERVICE_TOKEN (module-import fail-fast in lib/tenant.ts),
 * INTERNAL_AI_TOKEN + BRAIN_SVC_URL (services/content-generator.ts /
 * routes/sessions.ts requireUrl) and NATS_URL (getRealtimeBus() throws at
 * boot in production when the broker is unset/unreachable).
 */
export const bootEnvContract: BootEnvContract = {
  service: "learning-svc",
  vars: [
    // Sessions, assignments, usage ledger, and progress are relational.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Best-effort peer integrations (mastery signals, recommendations,
    // scratch-pad recognition, ledger, RAI checks) — validated when set.
    { name: "MASTERY_SVC_URL", kind: "url", required: false },
    { name: "RECOMMENDATION_SVC_URL", kind: "url", required: false },
    { name: "MATH_RECOGNIZER_URL", kind: "url", required: false },
    { name: "PROBLEM_SESSION_SVC_URL", kind: "url", required: false },
    { name: "RESPONSIBLE_AI_SVC_URL", kind: "url", required: false },
    { name: "SUBJECT_BRAIN_SVC_URL", kind: "url", required: false },
  ],
};
