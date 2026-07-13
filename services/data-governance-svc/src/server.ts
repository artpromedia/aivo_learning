import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import { createDb } from "@aivo/db";
import { installAuditing } from "@aivo/audit-client";
import { registerEnterpriseAuthHook, registerEnterpriseHealth, DEFAULT_PUBLIC_PATHS } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { registerExportRoutes } from "./routes/exports.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { initDeletionStoreFromDb, registerDeletionRoutes } from "./routes/deletion-requests.js";
import { initDpaStoreFromDb, registerDpaRoutes } from "./routes/dpa.js";
import { initDsarStoreFromDb } from "./services/dsar-store.js";
import { initExportArtifactStoreFromDb } from "./services/export-artifact-store.js";
import { initCatalogStoreFromDb } from "./services/catalog-store.js";
import { registerRetentionRoutes } from "./routes/retention.js";
import { registerDsarRoutes } from "./routes/dsar/index.js";
import { registerConsentRoutes } from "./routes/consent/index.js";
import { registerCatalogRoutes } from "./routes/catalog/index.js";
import { registerRetentionPolicyRoutes } from "./routes/retention/index.js";
import { assertExportStorageConfigured } from "./lib/export-storage.js";

const logger = createLogger("data-governance-svc");

export interface BuildAppOptions {
  skipAuth?: boolean;
  /** Optional drizzle client. Pass to wire the Postgres-backed DPA
   *  store; omit to fall back to the in-memory store (allowed only
   *  outside production — see selectDpaStore for the fail-closed
   *  policy). */
  db?: any;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  assertExportStorageConfigured();
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "data-governance-svc");
  installAuditing(app, {
    defaultAllowlist: ["tenantId", "learnerId", "requesterRole", "exportBeforeDelete"],
  });
  // Fail-closed CORS (shared policy): explicit CORS_ORIGINS allowlist wins;
  // dev reflects for local tooling; production/staging falls back to APP_URL
  // or serves no cross-origin access at all. Never `origin: true` in prod.
  const corsPolicy = resolveCorsOrigins();
  await app.register(cors, { origin: corsPolicy.origin, credentials: true });
  logger.info({ source: corsPolicy.source }, "CORS origin policy resolved");
  registerEnterpriseHealth(app, "data-governance-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, {
      sourceService: "data-governance-svc",
      // The internal reporting read enforces INTERNAL_SERVICE_TOKEN itself
      // (fail-closed 503 when unset) — service-to-service only.
      skipPaths: [...DEFAULT_PUBLIC_PATHS, "/api/internal/reports/dsar", "/exports/download"],
    });
  }

  // Pick the DPA store implementation. Production uses Postgres (records
  // must survive restart and remain queryable for compliance audits);
  // tests and local dev tolerate the in-memory store.
  const db = options.db ?? (process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null);
  initDpaStoreFromDb(db);
  initDsarStoreFromDb(db);
  initExportArtifactStoreFromDb(db);
  initCatalogStoreFromDb(db);
  initDeletionStoreFromDb(db);

  registerExportRoutes(app, db);
  registerInternalReportsRoutes(app, db);
  registerDeletionRoutes(app, db);
  registerDpaRoutes(app);
  registerRetentionRoutes(app);
  // Sprint 5 — Compliance Console.
  registerDsarRoutes(app);
  registerConsentRoutes(app);
  registerCatalogRoutes(app);
  registerRetentionPolicyRoutes(app);
  return app;
}
