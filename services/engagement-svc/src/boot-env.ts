import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (module-import guards in the route files stay
 * authoritative): AI_SVC_URL / BRAIN_SVC_URL (requireUrl) and
 * INTERNAL_AI_TOKEN (routes/lessonPlans.ts).
 */
export const bootEnvContract: BootEnvContract = {
  service: "engagement-svc",
  vars: [
    // XP/shop/quests/challenges are relational; no fallback store exists.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Engagement events fan out over NATS; when unset the publisher just
    // drops events with a log line, so production must configure it.
    { name: "NATS_URL", kind: "nats-url" },
  ],
};
