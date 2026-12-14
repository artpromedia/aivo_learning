import { registerTeamContentExclusionRoutes } from "./routes/content-exclusions.js";
import { registerDailySheetRoutes } from "./routes/daily-sheets.js";
import { registerBehaviorRoutes } from "./routes/behavior.js";
import { registerTaskAnalysisRoutes } from "./routes/task-analyses.js";
import { registerTrialRoutes } from "./routes/trials.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { VersionNotDraftError } from "./lib/draft-lock.js";
import { createLogger, registerObservabilityPlugin, registerSafeErrorHandler } from "@aivo/observability";
import { installAuditing } from "@aivo/audit-client";
import { createDb } from "@aivo/db";
import { assertBootEnv, corsPluginOptions, registerActiveRoleHook } from "@aivo/security";
import { createDrizzleAdvisoryLock, createDrizzleLedger, startSafeCron, type SafeCronHandle } from "@aivo/scheduling";
import { bootEnvContract, resolveListenHost } from "./boot-env.js";
import { registerFamilyIepErasure } from "./routes/governance.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerPlansRoutes } from "./routes/plans.js";
import { registerVersionsRoutes } from "./routes/versions.js";
import { registerGoalsRoutes } from "./routes/goals.js";
import { registerSkillsRoutes } from "./routes/skills.js";
import { registerLessonContextRoutes } from "./routes/lesson-context.js";
import { registerAccommodationConfirmationRoutes } from "./routes/accommodation-confirmations.js";
import { registerVersionSectionRoutes } from "./routes/version-sections.js";
import { registerServicePrescriptionRoutes } from "./routes/service-prescriptions.js";
import { registerServiceDeliveryRoutes } from "./routes/service-deliveries.js";
import { registerTeamRoutes } from "./routes/team.js";
import { registerCaseManagerRoutes } from "./routes/case-manager.js";
import { registerResponsibilityRoutes } from "./routes/responsibilities.js";
import { registerTeacherProjectionRoutes } from "./routes/teacher-projection.js";
import { registerObservationsRoutes } from "./routes/observations.js";
import { registerProgressRoutes } from "./routes/progress.js";
import { registerProviderContributionRoutes } from "./routes/provider-contributions.js";
import { registerDraftRoutes } from "./routes/drafts.js";
import { registerVersionSupportRoutes } from "./routes/version-supports.js";
import { registerProgressReportDeliveryRoutes } from "./routes/progress-report-delivery.js";
import { registerMeetingsRoutes } from "./routes/meetings.js";
import { registerNoticesRoutes } from "./routes/notices.js";
import { registerConsentsRoutes } from "./routes/consents.js";
import { registerSignaturesRoutes } from "./routes/signatures.js";
import { registerFamilyRequestRoutes } from "./routes/family-requests.js";
import { registerFamilyDraftRoutes } from "./routes/family-drafts.js";
import { registerRecommendationsRoutes } from "./routes/recommendations.js";
import { registerEvidenceRoutes } from "./routes/evidence.js";
import { registerAgentRoutes } from "./routes/agent.js";
import { registerWritingAssistRoutes } from "./routes/writing-assist.js";
import { registerReadModelRoutes } from "./routes/read-models.js";
import { registerIdeaEventRoutes } from "./routes/idea-events.js";
import { registerMigrationRoutes } from "./routes/migration.js";
import { registerCompliancePacksRoutes } from "./routes/compliance-packs.js";
import { registerExportsRoutes } from "./routes/exports.js";
import { registerIepFixtureRoutes } from "./routes/test-helpers.js";
import { registerInternalEventRoutes, subscribeExternalEvidenceEvents } from "./workers/consumers.js";
import { drainSpedOutboxOnce } from "./lib/outbox.js";
import { getRealtimeBus } from "./realtime/bus.js";
import { iepRouteLog } from "./lib/route-log.js";

const logger = createLogger("iep-svc");
// Port contract: PORT (helm-injected, probed at :3000) MUST win over the
// per-service var — a service that binds only IEP_SVC_PORT crash-loops
// behind the aivo-service chart (scripts/check-service-port-contract.mjs).
const PORT = parseInt(process.env.PORT || process.env.IEP_SVC_PORT || "3030", 10);

/**
 * Build the configured Fastify app without binding to a port or starting
 * background workers' timers beyond registration — exposed so the OpenAPI
 * dump tooling and in-process e2e can mount the same route surface.
 */
export async function buildApp(db = createDb(process.env.DATABASE_URL ?? "")) {
  const app = Fastify({ logger: false });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "iep-svc");

  // 5xx bodies are `{ error: "internal_error", ref }`; 4xx keep `{ error: message }`.
  registerSafeErrorHandler(app, logger, {
    // A typed domain refusal (e.g. `VersionNotDraftError`) keeps its stable
    // `code` so clients branch on it rather than on message text.
    clientErrorBody: (err) => ({
      error: err?.message ?? "Bad Request",
      ...(err instanceof VersionNotDraftError ? { code: err.code, versionState: err.versionState } : {}),
    }),
  });

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging, reflect only in dev.
  await app.register(cors, corsPluginOptions());

  installAuditing(app, { defaultAllowlist: ["eventType", "resourceType", "tenantId"] });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "AIVO IEP Service",
        version: "1.0.0",
        description: "Canonical IEP legal record — the SOLE writer of sped_* tables.",
      },
      servers: process.env.SWAGGER_SERVER_URL
        ? [{ url: process.env.SWAGGER_SERVER_URL }]
        : process.env.NODE_ENV === "production"
          ? []
          : [{ url: `http://localhost:${PORT}` }],
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      },
    },
  });
  // Swagger UI (/docs, /docs/json) is never served in production and in
  // staging only with IEP_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("iep-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  // ADR 0020 — enforce the `x-aivo-active-role` header (hint, never a grant)
  // against the caller's token. No-op when the header is absent.
  registerActiveRoleHook(app);

  registerHealthRoutes(app, db);
  registerFamilyIepErasure(app, db);
  registerPlansRoutes(app, db);
  registerTrialRoutes(app, db);
  registerTaskAnalysisRoutes(app, db);
  registerBehaviorRoutes(app, db);
  registerDailySheetRoutes(app, db);
  registerTeamContentExclusionRoutes(app, db);
  registerVersionsRoutes(app, db);
  registerGoalsRoutes(app, db);
  registerSkillsRoutes(app, db);
  registerLessonContextRoutes(app, db);
  registerAccommodationConfirmationRoutes(app, db);
  registerVersionSectionRoutes(app, db);
  registerServicePrescriptionRoutes(app, db);
  registerServiceDeliveryRoutes(app, db);
  registerTeamRoutes(app, db);
  registerCaseManagerRoutes(app, db);
  registerResponsibilityRoutes(app, db);
  registerTeacherProjectionRoutes(app, db);
  registerObservationsRoutes(app, db);
  registerProgressRoutes(app, db);
  registerProgressReportDeliveryRoutes(app, db);
  registerVersionSupportRoutes(app, db);
  registerDraftRoutes(app, db);
  registerProviderContributionRoutes(app, db);
  registerMeetingsRoutes(app, db);
  registerNoticesRoutes(app, db);
  registerConsentsRoutes(app, db);
  registerSignaturesRoutes(app, db);
  registerFamilyRequestRoutes(app, db);
  registerFamilyDraftRoutes(app, db);
  registerRecommendationsRoutes(app, db);
  registerEvidenceRoutes(app, db);
  registerAgentRoutes(app, db);
  registerWritingAssistRoutes(app, db);
  registerReadModelRoutes(app, db);
  registerIdeaEventRoutes(app, db);
  registerMigrationRoutes(app, db);
  registerCompliancePacksRoutes(app, db);
  registerExportsRoutes(app, db);
  registerInternalEventRoutes(app, db);
  registerIepFixtureRoutes(app, db);

  // Outbox publisher: fleet-safe via the shared advisory-lock cron (any
  // replica may win the tick; the lock serializes actual drains).
  if (process.env.NODE_ENV !== "test") {
    const dbAny = db as any;
    const outboxHandle: SafeCronHandle = startSafeCron({
      jobName: "iep-svc.sped-outbox-drain",
      periodMs: 30 * 1000,
      tickIntervalMs: 15 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: iepRouteLog.logger as never,
      run: async () => {
        const stats = await drainSpedOutboxOnce(db, { log: iepRouteLog.logger as never });
        return {
          status: stats.deadLettered > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.delivered,
          failed: stats.retried + stats.deadLettered,
        };
      },
    });
    app.addHook("onClose", async () => outboxHandle.stop());

    // Consumer side: subscribe to the two wave-1 evidence event types on the
    // realtime bus, best-effort. The HTTP internal-events route above is the
    // always-available path; this is a bonus for producers on the same bus.
    try {
      const bus = await getRealtimeBus();
      const unsubscribe = await subscribeExternalEvidenceEvents(bus, db, iepRouteLog.logger as never);
      app.addHook("onClose", unsubscribe);
    } catch (err) {
      iepRouteLog.logger.warn({ err }, "[iep-svc] realtime bus unavailable — internal HTTP ingestion remains the primary path");
    }
  }

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  const db = createDb(process.env.DATABASE_URL ?? "");
  const app = await buildApp(db);

  await app.listen({ port: PORT, host: resolveListenHost(process.env.IEP_SVC_HOST) });
  logger.info(`AIVO IEP Service listening on port ${PORT}`);
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  start().catch((err) => {
    logger.error(err, "Failed to start iep-svc");
    process.exit(1);
  });
}
