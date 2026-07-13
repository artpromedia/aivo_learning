import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import type { SyncQueue } from "./queue/retry.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerObservabilityPlugin } from "@aivo/observability";
import { createDb, type Database } from "@aivo/db";
import { registerSisRoutes } from "./routes/sis.js";
import { registerLtiRoutes } from "./routes/lti.js";
import { registerConnectorRoutes } from "./routes/connectors.js";
import { registerHealthRoutes as registerConnectorHealthRoutes } from "./routes/connectors-health.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { installAuditing } from "@aivo/audit-client";

export interface BuildAppOptions {
  skipAuth?: boolean;
  /**
   * Optional pre-built database handle. When omitted we lazily create one
   * using DATABASE_URL (or fall back to `null` for in-memory/test mode where
   * routes detect the absence and switch to mock storage).
   */
  db?: Database | null;
  /**
   * Sync-job queue for the connector sync trigger route. In production the
   * entrypoint passes the Redis-backed BullMQ queue (REQUIRED — index.ts
   * fails startup without REDIS_URL) so accepted sync requests survive a pod
   * restart; dev/tests pass InMemorySyncQueue (or omit) for the in-process
   * fallback.
   */
  queue?: SyncQueue | null;
}

function resolveDb(input?: Database | null): Database | null {
  if (input !== undefined) return input;
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  try {
    return createDb(url);
  } catch {
    return null;
  }
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "integration-svc");
  await app.register(cors, { origin: true, credentials: true });
  // Auto-emit audit events for routes annotated with `audited(...)`
  // (SIS connect/disconnect/sync). No-ops when AUDIT_SVC_URL is unset.
  installAuditing(app, { defaultAllowlist: ["provider"] });
  app.get("/healthz", async () => ({ status: "ok", service: "integration-svc" }));

  const db = resolveDb(options.db);
  if (!db && process.env.NODE_ENV === "production") {
    throw new Error("integration-svc: DATABASE_URL is required in production for durable OAuth, connection, and waitlist state");
  }

  // SIS + most LTI routes live behind the enterprise service-auth hook. LTI
  // launch entrypoints stay public by protocol and verify their own id_token.
  // The hook is encapsulated in this child scope so it does NOT apply to the
  // merged connector routes, which authenticate per-route (and expose a public
  // waitlist) — preserving the behavior they had as a standalone service.
  await app.register(async (secured) => {
    if (!options.skipAuth) {
      registerEnterpriseAuthHook(secured, {
        sourceService: "integration-svc",
        skipPaths: ["/healthz", "/metrics", "/api/lti/validate", "/api/lti/launch", "/api/internal/reports/sis-health"],
      });
    }
    registerSisRoutes(secured, { db });
    registerLtiRoutes(secured, db ?? undefined);
  });

  // Merged from the former integrations-svc (Sprint 3 consolidation): SIS
  // connector catalogue + connection management. Self-authenticating.
  registerConnectorRoutes(app, db ?? undefined, options.queue ?? null);
  registerInternalReportsRoutes(app, db ?? null);
  registerConnectorHealthRoutes(app);

  // Sprint 5 governance subscribers (DSAR erase/export at /__governance/*).
  registerGovernanceRoutes(app, db ?? undefined);
  return app;
}
