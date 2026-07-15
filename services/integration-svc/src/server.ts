import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import type { SyncQueue } from "./queue/retry.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerObservabilityPlugin } from "@aivo/observability";
import { createDb, type Database } from "@aivo/db";
import { registerSisRoutes } from "./routes/sis.js";
import { registerLtiRoutes, registerLtiOidcRoutes } from "./routes/lti.js";
import { createDbLtiStore, createMemoryLtiStore } from "./lti/store.js";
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

  // Enterprise integration surfaces are flag-gated at REGISTRATION time
  // (AIVO_FEATURE_SIS_SYNC / AIVO_FEATURE_LTI_13, both set "true" by the
  // production enterprise configmap). With a flag off the routes are never
  // registered, so callers get a plain 404 — rostering stays CSV-only and no
  // LTI entrypoint (including the public launch/login ones) is reachable.
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);

  // One LTI runtime store per app: db-backed when a database is wired,
  // in-memory otherwise. Shared between the secured LTI routes (launch
  // consumes nonces/state) and the public OIDC routes (login mints them).
  const ltiStore = db ? createDbLtiStore(db) : createMemoryLtiStore();

  // SIS + most LTI routes live behind the enterprise service-auth hook. LTI
  // launch entrypoints stay public by protocol and verify their own id_token
  // (login-initiation and the tool JWKS are likewise public per LTI 1.3);
  // the AGS score endpoint and the SIS-health internal report authenticate
  // per-route (service token / identity JWT / LTI client-credentials bearer)
  // so they are skipped too.
  // The hook is encapsulated in this child scope so it does NOT apply to the
  // merged connector routes, which authenticate per-route (and expose a public
  // waitlist) — preserving the behavior they had as a standalone service.
  await app.register(async (secured) => {
    if (!options.skipAuth) {
      registerEnterpriseAuthHook(secured, {
        sourceService: "integration-svc",
        skipPaths: [
          "/healthz",
          "/metrics",
          "/api/lti/validate",
          "/api/lti/launch",
          "/api/lti/login",
          "/api/lti/jwks",
          "/api/internal/reports/sis-health",
          "/api/lti/ags/score",
        ],
      });
    }
    // Flag gating is route-level (requireFeature inside the route modules):
    // disabled flags answer with an explicit feature_disabled envelope
    // instead of a bare 404, and both states stay tested.
    registerSisRoutes(secured, { db });
    registerLtiRoutes(secured, db ?? undefined, { store: ltiStore });
  });

  // Public-by-protocol LTI 1.3 endpoints (OIDC login init, first-party JWKS,
  // OAuth2 token endpoint, NRPS). These authenticate per IMS spec — client
  // assertions verified against the registered platform's JWKS and scoped
  // bearers we mint — so they live outside the enterprise auth hook, like the
  // self-authenticating connector routes below.
  registerLtiOidcRoutes(app, db ?? undefined, { store: ltiStore });

  // Merged from the former integrations-svc (Sprint 3 consolidation): SIS
  // connector catalogue + connection management. Self-authenticating.
  registerConnectorRoutes(app, db ?? undefined, options.queue ?? null);
  registerInternalReportsRoutes(app, db ?? null);
  registerConnectorHealthRoutes(app);

  // Sprint 5 governance subscribers (DSAR erase/export at /__governance/*).
  registerGovernanceRoutes(app, db ?? undefined);
  return app;
}
