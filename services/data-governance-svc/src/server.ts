import { sql } from "drizzle-orm";
import { runAuthorizedErasure } from "./services/family-erasure.js";
import { startProcessorDispatch } from "./services/family-processor-worker.js";
import { registerFamilyOwnerProof } from "./routes/family-owner-proof.js";
import { registerFamilyDeletion } from "./routes/family-deletion.js";
import { familyWorkerSchedule, startFamilyDeletionWorker } from "./services/family-deletion-worker.js";
import { registerWorkforcePrivacy } from "./routes/workforce-privacy.js";
import { registerPrivacyExecutionRoutes } from "./routes/privacy-execution.js";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { appendAudit, auditEvents, createDb } from "@aivo/db";
import { installAuditing } from "@aivo/audit-client";
import { registerEnterpriseAuthHook, registerEnterpriseHealth, DEFAULT_PUBLIC_PATHS } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { registerExportRoutes } from "./routes/exports.js";
import { registerExportJobRoutes } from "./routes/export-jobs.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { initDeletionStoreFromDb, registerDeletionRoutes } from "./routes/deletion-requests.js";
import { initLegalHoldStoreFromDb, registerLegalHoldRoutes } from "./routes/legal-holds.js";
import { initDpaStoreFromDb, registerDpaRoutes } from "./routes/dpa.js";
import { initDsarStoreFromDb } from "./services/dsar-store.js";
import { initExportArtifactStoreFromDb } from "./services/export-artifact-store.js";
import { initExportJobStoreFromDb } from "./services/export-job-store.js";
import { initCatalogStoreFromDb } from "./services/catalog-store.js";
import { initConsentStoreFromDb } from "./services/consent-store.js";
import { registerRetentionRoutes } from "./routes/retention.js";
import { registerDsarRoutes } from "./routes/dsar/index.js";
import { registerConsentRoutes } from "./routes/consent/index.js";
import { registerCatalogRoutes } from "./routes/catalog/index.js";
import { registerRetentionPolicyRoutes } from "./routes/retention/index.js";
import { assertExportStorageConfigured } from "./lib/export-storage.js";

import { registerMarketingAudiences } from "./routes/marketing-audiences.js";
import { registerMarketingRelease } from "./routes/marketing-release.js";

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
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "data-governance-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, {
      sourceService: "data-governance-svc",
      // The internal reporting read enforces INTERNAL_SERVICE_TOKEN itself
      // (fail-closed 503 when unset) — service-to-service only.
      // Both download routes are token-authenticated, not header-authenticated.
      skipPaths: [
        ...DEFAULT_PUBLIC_PATHS,
        "/api/internal/reports/dsar",
        // These exact endpoints verify workforce bearers and live database authority.
        "/api/staff/v1/privacy/cases",
        "/api/staff/v1/adult-audiences",
        "/api/staff/v1/adult-audiences/exports/prepare",
        "/api/staff/v1/adult-audiences/exports",
        // Service-to-service consent upsert — enforces INTERNAL_SERVICE_TOKEN
        // itself (fail-closed 503 when unset), never enterprise-header auth.
        "/api/data-governance/internal/consents",
        "/exports/download",
        "/api/governance/exports/download",
      ],
    });
  }

  // Pick the DPA store implementation. Production uses Postgres (records
  // must survive restart and remain queryable for compliance audits);
  // tests and local dev tolerate the in-memory store.
  // `??` only falls through on null/undefined, so an EXPLICIT `db: null` was
  // indistinguishable from "not provided" and an ambient DATABASE_URL silently
  // won — meaning a caller could not ask this service for a dbless instance at
  // all. Presence of the key is what distinguishes the two: pass `db: null` to
  // mean "no database", omit it to mean "use DATABASE_URL if it is set".
  const db = "db" in options
    ? options.db ?? null
    : process.env.DATABASE_URL
      ? createDb(process.env.DATABASE_URL)
      : null;
  initDpaStoreFromDb(db);
  initDsarStoreFromDb(db);
  initExportArtifactStoreFromDb(db);
  initExportJobStoreFromDb(db);
  initCatalogStoreFromDb(db);
  initConsentStoreFromDb(db);
  initDeletionStoreFromDb(db);
  initLegalHoldStoreFromDb(db);

  registerWorkforcePrivacy(app, db);
  registerMarketingAudiences(app, db);
  registerMarketingRelease(app, db);
  registerExportRoutes(app, db);
  registerExportJobRoutes(app, db);
  registerInternalReportsRoutes(app, db);
  registerDeletionRoutes(app, db);
  registerLegalHoldRoutes(app);
  registerDpaRoutes(app);
  registerRetentionRoutes(app);
  // Sprint 5 — Compliance Console.
  registerDsarRoutes(app, {
    isFamilyRequest: db ? async id => {
      const found = await db.execute(sql`SELECT dsar_id FROM family_deletion_subjects WHERE dsar_id=${id}::uuid`);
      return (Array.isArray(found) ? found : found.rows).length>0;
    } : undefined,
    erase: db ? (req) => runAuthorizedErasure(db, req) : undefined,
    auditRead: db
      ? async (row) => {
          await appendAudit(db, "audit_events", auditEvents, {
            tenantId: row.tenantId,
            // user_id is a uuid column; a non-uuid principal rides in details.
            userId: row.actorId && /^[0-9a-f-]{36}$/i.test(row.actorId) ? row.actorId : null,
            eventType: row.eventType,
            resourceType: "dsar_request",
            resourceId: row.resourceId,
            details: { ...row.details, actorId: row.actorId },
          });
        }
      : undefined,
  });
  registerConsentRoutes(app, db);
  registerCatalogRoutes(app);
  registerRetentionPolicyRoutes(app);
  registerPrivacyExecutionRoutes(app, db);
  registerFamilyDeletion(app, db);
  registerFamilyOwnerProof(app, db);
  if (db && process.env.NODE_ENV !== "test" && familyWorkerSchedule().enabled) {
    const stopProcessors = startProcessorDispatch(db);
    app.addHook("onClose", async () => { await stopProcessors(); });
    const stop = startFamilyDeletionWorker(db);
    if(stop) app.addHook("onClose", stop);
  }
  return app;
}
