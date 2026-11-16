import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook, resolveStrictCorsOrigins } from "@aivo/enterprise-core";
import type { SyncQueue } from "./queue/retry.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerObservabilityPlugin } from "@aivo/observability";
import { createDb, type Database } from "@aivo/db";
import { assertIntegrationBootEnv } from "./boot-env.js";
import { registerSisRoutes } from "./routes/sis.js";
import { registerLtiRoutes, registerLtiOidcRoutes } from "./routes/lti.js";
import { createDbLtiStore, createMemoryLtiStore, type LtiRuntimeStore } from "./lti/store.js";
import type { LtiJitProvisioner } from "./lti/jit.js";
import { registerConnectorRoutes } from "./routes/connectors.js";
import { registerClassroomSyncRoutes } from "./routes/classroom-sync.js";
import { registerTeacherClassSyncRoutes } from "./routes/teacher-class-sync.js";
import { registerProviderRegistryRoutes } from "./routes/provider-registry.js";
import { registerPlatformIntegrationRoutes } from "./routes/platform-integrations.js";
import { registerInternalInstructionalFocusRoutes } from "./routes/internal-instructional-focus.js";
import { registerLmsEventRoutes } from "./routes/lms-events.js";
import { registerLmsAssignmentRoutes } from "./routes/lms-assignments.js";
import { registerHealthRoutes as registerConnectorHealthRoutes } from "./routes/connectors-health.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerEdFiSedmRoutes } from "./routes/edfi-sedm.js";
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
  /**
   * LTI runtime store override (tests): lets a server-composition test
   * register a platform in the same store the real route wiring uses.
   * Production derives it from `db`.
   */
  ltiStore?: LtiRuntimeStore;
  /**
   * IX04 JIT provisioner override (tests): identity-svc link-user +
   * tenant-svc course-link/enroll. Production builds the HTTP provisioner
   * from IDENTITY_SVC_URL / TENANT_SVC_URL / INTERNAL_SERVICE_TOKEN.
   */
  ltiJit?: LtiJitProvisioner;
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
  // Fail fast at boot if a required dependency is missing/malformed. In
  // production/staging this refuses to start on a config that would otherwise
  // silently degrade (null DB, in-memory queue, drop-on-floor roster writer).
  // Tests pass skipAuth and rely on the dev-permissive rules.
  if (!options.skipAuth) {
    assertIntegrationBootEnv();
  }
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "integration-svc");
  // Strict shared CORS allowlist — rejects wildcard, localhost, and non-TLS
  // origins in production instead of reflecting any credentialed origin.
  await app.register(cors, {
    origin: resolveStrictCorsOrigins(),
    credentials: true,
  });
  // Auto-emit audit events for routes annotated with `audited(...)`
  // (SIS connect/disconnect/sync). No-ops when AUDIT_SVC_URL is unset.
  installAuditing(app, { defaultAllowlist: ["provider"] });
  app.get("/healthz", async () => ({ status: "ok", service: "integration-svc" }));

  const db = resolveDb(options.db);
  if (!db && process.env.NODE_ENV === "production") {
    throw new Error("integration-svc: DATABASE_URL is required in production for durable OAuth, connection, and waitlist state");
  }

  // One LTI runtime store per app: db-backed when a database is wired,
  // in-memory otherwise. Shared between the secured LTI routes (launch
  // consumes nonces/state) and the public OIDC routes (login mints them).
  const ltiStore = options.ltiStore ?? (db ? createDbLtiStore(db) : createMemoryLtiStore());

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
    registerLtiRoutes(secured, db ?? undefined, { store: ltiStore, jit: options.ltiJit });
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
  // Classroom Sync (ADR 0044): instructional content sync + review + feeds.
  // Self-authenticating per route (role-scoped JWTs; the Pub/Sub push leg
  // verifies Google's OIDC push identity itself).
  registerClassroomSyncRoutes(app, db ?? undefined, options.queue ?? null);
  // D03: class-sync overview (replaces the approval inbox as the primary
  // teacher read) + internal post-syllabus-link re-resolution hook.
  registerTeacherClassSyncRoutes(app, db ?? null);
  // CC-01: platform provider registry — the single provider authority.
  registerProviderRegistryRoutes(app, db ?? null);
  // C6 (WS3): operator per-tenant integration drill-down (tenants.read,
  // audited, freshness always present). Self-authenticating.
  registerPlatformIntegrationRoutes(app, db ?? null, options.queue ?? null);
  registerInternalInstructionalFocusRoutes(app, db ?? null);
  // IX04 grade passback: the outbox intake (service-token, self-authenticating)
  // and teacher LMS assignments (identity JWT, self-authenticating).
  registerLmsEventRoutes(app, db ?? null);
  registerLmsAssignmentRoutes(app, db ?? null);
  registerInternalReportsRoutes(app, db ?? null);
  registerConnectorHealthRoutes(app);
  // Ed-Fi SEDM 6.1 early-access EXPORT adapter (docs/iep-platform/
  // INTEROPERABILITY_PLAN.md). Self-authenticating per route; flag-gated on
  // edfiSedm61 (default OFF) via requireFeature, same envelope as every
  // other gated surface in this service.
  registerEdFiSedmRoutes(app, db ?? null);

  // Sprint 5 governance subscribers (DSAR erase/export at /__governance/*).
  registerGovernanceRoutes(app, db ?? undefined);
  return app;
}
