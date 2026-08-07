import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { installAuditing } from "@aivo/audit-client";
import { createDb } from "@aivo/db";
import { districtEnterpriseModeEnabled } from "@aivo/feature-flags";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import {
  assertAdminEnterpriseProdGuards,
  logAdminEnterpriseFlags,
  registerAdminIpAllowlist,
  registerActiveRoleHook,
} from "@aivo/security";
import {
  startSafeCron,
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  type SafeCronHandle,
} from "@aivo/scheduling";
import { requirePlatformActor, requireEnterpriseActor } from "./lib/namespace-guards.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerPlatformRoutes } from "./routes/platform.js";
import { registerPlatformConfigRoutes } from "./routes/platform-config.js";
import { registerPlatformOverviewDemoRoutes } from "./routes/platform-overview-demo.js";
import { registerBrainAdminRoutes } from "./routes/brain-admin.js";
import { registerAuditRoutes } from "./routes/audit.js";
import { registerAuditVerifyRoutes } from "./routes/audit-verify.js";
import { registerSearchRoutes } from "./routes/search.js";
import { registerLeadRoutes } from "./routes/leads.js";
import { registerPadWaitlistRoutes } from "./routes/pad-waitlist.js";
import { registerBillingCouponRoutes } from "./routes/billing-coupons.js";
import { registerCurriculumMappingRoutes } from "./routes/curriculum-mappings.js";
import { registerCollaborationLimitRoutes } from "./routes/collaboration-limits.js";
import { registerModerationRoutes } from "./routes/moderation.js";
import { registerComplianceRoutes } from "./routes/compliance.js";
import { registerApiKeyRoutes } from "./routes/api-keys.js";
import { registerScimTokenRoutes } from "./routes/scim-tokens.js";
import { registerEvidenceRoutes } from "./routes/evidence.js";
import { registerJobsRoutes } from "./routes/jobs.js";
import { registerAdminInternalJobRoutes } from "./routes/internal-jobs.js";
import { registerContentCmsRoutes } from "./routes/content-cms.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerLearnerImportRoutes } from "./routes/learner-import.js";
import { registerStaffSchoolImportRoutes } from "./routes/staff-school-import.js";
import { registerClassroomRoutes } from "./routes/classrooms.js";
import { registerSchoolOverviewRoutes } from "./routes/school-overview.js";
import { registerSchoolActionRoutes } from "./routes/school-actions.js";
import { registerDistrictOverviewRoutes } from "./routes/district-overview.js";
import { registerDistrictAdaptiveRoutes } from "./routes/district-adaptive.js";
import { refreshDistrictAdaptiveDaily } from "./lib/district-adaptive-rollup.js";
import { registerReportRoutes } from "./routes/reports.js";
import { registerNotificationRoutes } from "./routes/notifications.js";
import { registerFeatureFlagRoutes } from "./routes/feature-flags.js";
import { registerFocusOpsRoutes } from "./routes/focus-ops.js";
import { registerSecurityRoutes } from "./routes/security.js";
import { registerPronunciationRoutes } from "./routes/pronunciation.js";
import { registerSupportRoutes } from "./routes/support.js";
import { registerBaselineRoutes } from "./routes/baseline.js";
import { registerIepRoutes } from "./routes/iep.js";
import { registerSettingsRoutes } from "./routes/settings.js";
import { registerContentPlatformRoutes } from "./routes/content-platform.js";
import { registerAdminTestHelperRoutes } from "./routes/test-helpers.js";
import { startEvidenceCron } from "./lib/soc2-evidence.js";
import { startWatchdog, configureWatchdogAlerts } from "./lib/watchdog.js";
import { runJanitorOnce } from "./lib/janitor.js";
import { runAuditRetentionOnce } from "./lib/audit-retention.js";
import { runPacingAdvanceOnce } from "./lib/pacing-advance.js";
import { runCreatorWeeklyOnce } from "./lib/creator-weekly.js";
import { runMemoryExpiryOnce } from "./lib/memory-expiry.js";

const logger = createLogger("admin-svc");
const PORT = parseInt(process.env.PORT || process.env.ADMIN_SVC_PORT || "3013", 10);

type CronHandles = Record<string, SafeCronHandle>;

export async function buildApp(
  handles: CronHandles = {},
  db = createDb(process.env.DATABASE_URL ?? ""),
) {
  logAdminEnterpriseFlags(logger);
  // Surface (or, with ADMIN_ENTERPRISE_ENFORCE_PROD_GUARDS=1, reject) a
  // production boot where step-up / delegated-admin RBAC are still off — those
  // flags default OFF, which leaves destructive admin ops un-gated.
  assertAdminEnterpriseProdGuards(logger);
  const app = Fastify({ logger: false });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "admin-svc");

  await app.register(cors, { origin: true, credentials: true });
  installAuditing(app, { defaultAllowlist: ["name", "scopes", "tenantId"] });
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Admin Service", version: "1.0.0" },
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
  await app.register(swaggerUI, { routePrefix: "/docs" });

  // Global hooks FIRST so they apply to every (encapsulated) child scope below.
  registerAdminIpAllowlist(app);
  // ADR 0020 — enforce the `x-aivo-active-role` header (hint, never a grant)
  // against the caller's token. No-op when the header is absent.
  registerActiveRoleHook(app);

  registerHealthRoutes(app);
  // No-op unless ADMIN_TEST_MODE=1 outside production (e2e fault injection
  // + deterministic platform-metrics seeds).
  registerAdminTestHelperRoutes(app, db);

  // ── PLATFORM namespace (admin separation §13) ───────────────────────────
  // Cross-tenant / platform-global endpoints. The encapsulated `requirePlatformActor`
  // preHandler rejects district/school/consumer roles for the WHOLE group — no
  // single loose middleware can let a customer admin reach platform operations.
  // Each route still enforces its granular `requirePermission` underneath.
  await app.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerPlatformRoutes(platform, db);
    registerPlatformConfigRoutes(platform, db);
    registerPlatformOverviewDemoRoutes(platform, db);
    registerBrainAdminRoutes(platform, db);
    registerSearchRoutes(platform, db);
    registerLeadRoutes(platform, db);
    registerPadWaitlistRoutes(platform, db);
    registerBillingCouponRoutes(platform, db);
    registerCurriculumMappingRoutes(platform, db);
    registerCollaborationLimitRoutes(platform, db);
    registerModerationRoutes(platform, db);
    registerComplianceRoutes(platform, db);
    registerApiKeyRoutes(platform, db);
    registerEvidenceRoutes(platform, db);
    registerJobsRoutes(platform, db);
    registerGovernanceRoutes(platform, db);
    registerFeatureFlagRoutes(platform, db);
    // AIVO Focus platform ops (Phase 19): cross-tenant Focus aggregates over
    // the READ-ONLY apps/web projections + step-up-gated release/quarantine.
    registerFocusOpsRoutes(platform, db);
    registerSecurityRoutes(platform, db);
    registerSupportRoutes(platform, db);
  });

  // districtEnterpriseMode gates the district/school reporting consoles at
  // REGISTRATION time (off → plain 404). Default is ON outside production
  // (historical dev/test behavior); production deployments opt in through
  // the enterprise configmap (AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE).
  const districtMode = districtEnterpriseModeEnabled(
    process.env as Record<string, string | undefined>,
  );

  // ── ENTERPRISE namespace (tenant-scoped org administration) ──────────────
  // District/school dashboards. `requireEnterpriseActor` admits org-admin roles
  // (and PLATFORM_ADMIN as superuser); per-route logic still enforces tenant
  // scoping + granular permissions.
  await app.register(async (ent) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    if (districtMode) {
      registerDistrictOverviewRoutes(ent, db);
      registerSchoolOverviewRoutes(ent, db);
      registerDistrictAdaptiveRoutes(ent, db);
    }
    registerClassroomRoutes(ent, db);
    registerLearnerImportRoutes(ent, db);
    registerStaffSchoolImportRoutes(ent, db);
    registerNotificationRoutes(ent, db);
    registerSchoolActionRoutes(ent, db);
  });

  // ── SHARED / dual-use endpoints ─────────────────────────────────────────
  // Reached by BOTH planes depending on scope (e.g. SCIM is district-configured;
  // audit/reports/settings are consumed by platform and org surfaces). These keep
  // their granular per-route `requirePermission` rather than a role-family wall,
  // so legitimate cross-use is preserved without ambiguous platform/customer
  // sharing on the platform-global routes above.
  registerAuditRoutes(app, db);
  registerAuditVerifyRoutes(app, db);
  registerScimTokenRoutes(app, db);
  registerContentCmsRoutes(app, db);
  registerContentPlatformRoutes(app, db);
  // School-report registry/runs are part of the district reporting suite —
  // gated with the overview consoles above.
  if (districtMode) {
    registerReportRoutes(app, db);
  }
  registerPronunciationRoutes(app, db);
  registerBaselineRoutes(app, db);
  registerIepRoutes(app, db);
  registerSettingsRoutes(app, db);
  // Wire the internal-jobs route up with a handle map that is mutated
  // by `start()` once the schedulers are running. The dump path leaves
  // it empty, which is safe because the route reads `handles[jobName]`
  // at request time.
  registerAdminInternalJobRoutes(app, handles);

  return app;
}

async function start() {
  const db = createDb(process.env.DATABASE_URL ?? "");
  const handles: CronHandles = {};
  const app = await buildApp(handles, db);

  await bootstrapOpsAlerts({ service: "admin-svc", app, beforeExit: () => app.close() }).then(
    (boot) => {
      // v2.1 §9.1 dedup: feed the watchdog the durable OpsAlertClient
      // instead of the legacy in-process @aivo/ops-alert client.
      configureWatchdogAlerts(boot.client);
    },
  );

  // Schedulers — these run regardless of which replica is leader; the
  // shared scheduler picks one via the advisory lock.
  const evidenceHandle = startEvidenceCron(db, logger);
  const lock = createDrizzleAdvisoryLock(db as any);
  const ledger = createDrizzleLedger(db as any);
  const janitorHandle = startSafeCron({
    jobName: "admin.run-history-janitor",
    ledger,
    lock,
    log: logger,
    run: () => runJanitorOnce(db),
  });
  const retentionHandle = startSafeCron({
    jobName: "admin.audit-retention",
    ledger,
    lock,
    log: logger,
    run: () => runAuditRetentionOnce(db),
  });
  // Phase 2: keep learner_pacing_weeks.status (planned/active/done) in step
  // with the calendar. Daily, fleet-safe via the shared advisory lock.
  const pacingAdvanceHandle = startSafeCron({
    jobName: "curriculum.pacing-advance",
    ledger,
    lock,
    log: logger,
    run: () => runPacingAdvanceOnce(db),
  });
  // Wave E (S12): tutor-memory retention — purge rows past expires_at
  // (180-day TTL) so consent-gated memories never outlive their window.
  const memoryExpiryHandle = startSafeCron({
    jobName: "tutor.memory-expiry",
    ledger,
    lock,
    log: logger,
    run: () => runMemoryExpiryOnce(db),
  });
  // ADR 0011 Phase 11: materialize the district/school adaptive posture
  // read model (aggregate counts only; district rows reconcile to school
  // rows by construction). Hourly, fleet-safe.
  const adaptiveRollupHandle = startSafeCron({
    jobName: "admin.district-adaptive-rollup",
    periodMs: 60 * 60 * 1000,
    ledger,
    lock,
    log: logger,
    run: async () => {
      const result = await refreshDistrictAdaptiveDaily(db);
      return { status: "ok", sent: result.tenants };
    },
  });
  // Remediation Sprint 06: the Sunday-night Creator — pre-generates each
  // active learner's next playable lesson via web-v2's internal route.
  // WeeklySchedule (not period) so it fires exactly once, Sunday 23:00 UTC.
  const creatorWeeklyHandle = startSafeCron({
    jobName: "creator.weekly-generation",
    schedule: { dayOfWeek: 0, hour: 23 },
    ledger,
    lock,
    log: logger,
    run: () => runCreatorWeeklyOnce(db),
  });
  handles["creator.weekly-generation"] = creatorWeeklyHandle;
  handles["admin.soc2-evidence"] = evidenceHandle;
  handles["admin.run-history-janitor"] = janitorHandle;
  handles["admin.audit-retention"] = retentionHandle;
  handles["curriculum.pacing-advance"] = pacingAdvanceHandle;
  handles["tutor.memory-expiry"] = memoryExpiryHandle;
  handles["admin.district-adaptive-rollup"] = adaptiveRollupHandle;

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`AIVO Admin Service listening on port ${PORT}`);

  startWatchdog(db, { log: logger });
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
    logger.error(err, "Failed to start admin-svc");
    process.exit(1);
  });
}
