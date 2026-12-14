import type { RouteOptions } from "fastify";
import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { installAuditing } from "@aivo/audit-client";
import { createDb, installPlatformAuthority, drainAdaptiveOutboxOnce, reconcileLeadHandoffMirrors, requeueStaleDeliveries } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import {
  assertAdminEnterpriseProdGuards,
  assertBootEnv,
  corsPluginOptions,
  logAdminEnterpriseFlags,
  registerAdminIpAllowlist,
  registerActiveRoleHook,
} from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import {
  startSafeCron,
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  type SafeCronHandle,
} from "@aivo/scheduling";
import { requirePlatformActor, requireEnterpriseActor } from "./lib/namespace-guards.js";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "./lib/operations.js";
import {
  districtCapabilityGate,
  resolveDistrictCapability,
  type DistrictCapabilityState,
} from "./lib/district-capability.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerPlatformNotifications } from "./routes/platform-notifications.js";
import { registerPlatformTenantSummary } from "./routes/platform-tenant-summary.js";
import { registerPlatformSearchRoutes } from "./routes/platform-search.js";
import { registerPrivateWorkspace } from "./routes/private-workspace.js";
import { registerIntelPolicyRoutes } from "./routes/intel-policy.js";
import { registerIntelEvaluationRoutes } from "./routes/intel-evaluation.js";
import { registerIntelPipelineRoutes } from "./routes/intel-pipeline.js";
import { registerWorkspaceBadges } from "./routes/workspace-badges.js";
import { registerPlatformRoutes } from "./routes/platform.js";
import { registerWorkforceRuntime } from "./routes/workforce-runtime.js";
import { registerWorkforceConfigChange } from "./routes/workforce-config-change.js";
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
import { registerDomainItemRoutes } from "./routes/domain-items.js";
import { registerCollaborationLimitRoutes } from "./routes/collaboration-limits.js";
import { registerModerationRoutes, registerInternalModerationRoute } from "./routes/moderation.js";
import { registerComplianceRoutes } from "./routes/compliance.js";
import { registerApiKeyRoutes } from "./routes/api-keys.js";
import { registerSafetyModeratorGrantRoutes } from "./routes/safety-moderator-grants.js";
import { registerScimTokenRoutes } from "./routes/scim-tokens.js";
import { registerEvidenceRoutes } from "./routes/evidence.js";
import { registerJobsRoutes } from "./routes/jobs.js";
import { registerAdminInternalJobRoutes } from "./routes/internal-jobs.js";
import { registerContentCmsRoutes } from "./routes/content-cms.js";
import { registerContentWorkflowRoutes } from "./routes/content-workflow.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerLearnerImportRoutes } from "./routes/learner-import.js";
import { registerStaffSchoolImportRoutes } from "./routes/staff-school-import.js";
import { registerClassroomRoutes } from "./routes/classrooms.js";
import { registerReceiptRoutes } from "./routes/receipts.js";
import { registerPlatformLearningEvidenceRoutes } from "./routes/platform-learning-evidence.js";
import { registerPlatformReceiptRoutes } from "./routes/platform-receipts.js";
import { registerSalesRoutes } from "./routes/sales.js";
import {
  registerDistrictLaunchPlatformRoutes,
  registerDistrictLaunchEnterpriseRoutes,
} from "./routes/district-launch-ops.js";
import { registerSchoolOverviewRoutes } from "./routes/school-overview.js";
import { registerSchoolActionRoutes } from "./routes/school-actions.js";
import { registerDistrictOverviewRoutes } from "./routes/district-overview.js";
import { registerDistrictComplianceRoutes } from "./routes/district-compliance.js";
import { registerDistrictAdaptiveRoutes } from "./routes/district-adaptive.js";
import { refreshDistrictAdaptiveDaily } from "./lib/district-adaptive-rollup.js";
import { registerReportRoutes } from "./routes/reports.js";
import { registerNotificationRoutes } from "./routes/notifications.js";
import { registerFeatureFlagRoutes } from "./routes/feature-flags.js";
import { registerFocusOpsRoutes } from "./routes/focus-ops.js";
import { registerSecurityRoutes } from "./routes/security.js";
import { registerPronunciationRoutes } from "./routes/pronunciation.js";
import { registerSupportRoutes } from "./routes/support.js";
import { registerContentSufficiencyRoutes } from "./routes/content-sufficiency.js";
import { registerSchoolDeploymentRoutes } from "./routes/school-deployments.js";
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
  observeRegistration?: (route: RouteOptions) => void,
) {
  // R7: every access-token verification in this process re-reads the
  // identity store (session liveness, deactivation, role / tenant, active
  // membership, current extra roles), so an identity-svc session deletion
  // or deactivation refuses the bearer here on its next request.
  installPlatformAuthority(db);
  logAdminEnterpriseFlags(logger);
  // Surface (or, with ADMIN_ENTERPRISE_ENFORCE_PROD_GUARDS=1, reject) a
  // production boot where step-up / delegated-admin RBAC are still off — those
  // flags default OFF, which leaves destructive admin ops un-gated.
  assertAdminEnterpriseProdGuards(logger);
  const app = Fastify({ logger: false });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "admin-svc");

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev. It used to be
  // `origin: true` with credentials, which let any site make credentialed
  // calls (red team 2026-11-04, SEC-2).
  await app.register(cors, corsPluginOptions());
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
  // Swagger UI (/docs, /docs/json) is never served in production and in
  // staging only with ADMIN_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("admin-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  // Global hooks FIRST so they apply to every (encapsulated) child scope below.
  registerAdminIpAllowlist(app);
  // ADR 0020 — enforce the `x-aivo-active-role` header (hint, never a grant)
  // against the caller's token. No-op when the header is absent.
  registerActiveRoleHook(app);

  // Install before the first business route. Framework docs, CORS and metrics are registered above.
  if (observeRegistration) app.addHook("onRoute", observeRegistration);
  registerWorkforceRuntime(app, db);
  registerWorkforceConfigChange(app, db);
  registerHealthRoutes(app, db);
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
    // Preserve the namespace and per-route policy checks. Gate only this subtree.
    await platform.register(async (control) => {
      control.addHook("onRequest", async (_request, reply) => {
        reply.header("cache-control", "private, no-store");
        if (process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 !== "true") {
          return reply.code(404).send({ error: "not_found" });
        }
      });
      registerPlatformNotifications(control, db);
      registerPlatformTenantSummary(control, db);
      registerPlatformSearchRoutes(control, db);
      registerPrivateWorkspace(control, db);
      control.decorate("db", db);
      await registerIntelPolicyRoutes(control);
      await registerIntelEvaluationRoutes(control);
      await registerIntelPipelineRoutes(control);
      registerWorkspaceBadges(control, db);
    });
    registerPlatformRoutes(platform, db);
    registerPlatformConfigRoutes(platform, db);
    registerPlatformOverviewDemoRoutes(platform);
    registerBrainAdminRoutes(platform, db);
    registerSearchRoutes(platform, db);
    registerLeadRoutes(platform, db);
    registerPadWaitlistRoutes(platform, db);
    registerBillingCouponRoutes(platform, db);
    registerCurriculumMappingRoutes(platform, db);
    registerDomainItemRoutes(platform, db);
    registerCollaborationLimitRoutes(platform, db);
    registerModerationRoutes(platform, db, { includeInternal: false });
    registerComplianceRoutes(platform, db);
    registerApiKeyRoutes(platform, db);
    registerSafetyModeratorGrantRoutes(platform, db);
    registerEvidenceRoutes(platform, db);
    registerJobsRoutes(platform, db);
    registerFeatureFlagRoutes(platform, db);
    // AIVO Focus platform ops (Phase 19): cross-tenant Focus aggregates over
    // the READ-ONLY apps/web projections + step-up-gated release/quarantine.
    registerFocusOpsRoutes(platform, db);
    registerSecurityRoutes(platform, db);
    registerSupportRoutes(platform, db);
    // F3 — content sufficiency forecast (product-success/f3@1): platform
    // content planning over the existing inventories; aggregates only.
    registerContentSufficiencyRoutes(platform, db);
    // F7 — school implementation, pilot review and renewal (product-success/
    // f7@1): deployment checklist + evidence ledger; billing writes proxied.
    registerSchoolDeploymentRoutes(platform, db);
    // Redesign B1: learner-evidence board at platform scope (aggregates
    // only, audit:read, every read audited) over the read-only web store.
    registerPlatformLearningEvidenceRoutes(platform, db);
    // Redesign addendum C2 (WS1): durable re-read of platform-scoped
    // operation receipts (tenant_id NULL), the receiptPath those
    // mutations return.
    registerPlatformReceiptRoutes(platform, db);
    // RT-08: lead → deal → versioned quote → order → commercial
    // authorization → idempotent fulfillment (sales.* capabilities).
    registerSalesRoutes(platform, db);
    // B01/B04: evidence-bearing deployment readiness projection (OPS3).
    registerDistrictLaunchPlatformRoutes(platform, db);
  });

  // districtEnterpriseMode (2026-08 /admin outage repair, P0-B): the
  // district/school reporting consoles register UNCONDITIONALLY. The flag is
  // a KILL SWITCH resolved once at boot (absent = enabled — districts are
  // GA; explicit false = disabled; INVALID value = fail closed with a
  // configuration error /ready surfaces). A disabled capability answers a
  // TYPED 503 feature_disabled through `districtCapabilityGate`, never a
  // 404 — registration-time gating is how a missing ConfigMap mount became
  // an invisible customer outage that /health, smoke, and the rollout gate
  // all missed.
  const districtCapability: DistrictCapabilityState = resolveDistrictCapability(
    process.env as Record<string, string | undefined>,
  );
  if (districtCapability.resolution.configError) {
    logger.error(districtCapability.resolution.configError, "district_flag_config_invalid");
  }
  const districtGate = districtCapabilityGate(() => districtCapability);
  // Readiness (/ready) verifies the boot-time capability state against a
  // fresh resolution and fails on a config error — decorate so the health
  // module can read the same object the gate enforces.
  app.decorate("districtCapability", districtCapability);

  // ── ENTERPRISE namespace (tenant-scoped org administration) ──────────────
  // District/school dashboards. `requireEnterpriseActor` admits org-admin roles
  // (and PLATFORM_ADMIN as superuser); per-route logic still enforces tenant
  // scoping + granular permissions.
  await app.register(async (ent) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    // District reporting suite: authentication (the namespace wall above)
    // runs FIRST, so an unauthenticated probe stays 401 and only verified
    // org admins observe the capability state; the gate then answers the
    // typed 503 when the kill switch is pulled. Scoped so the rest of the
    // enterprise namespace (classrooms, imports, notifications) is never
    // capability-gated.
    //
    // The overview's eight aggregate statements run on a DEDICATED bounded
    // pool: small max (its own concurrency ceiling) and a connection-level
    // statement_timeout, so an abandoned request can never leave an
    // expensive query running and a dashboard burst cannot exhaust the
    // main pool. Tests that inject stub dbs skip the dedicated pool.
    const overviewDb = process.env.DATABASE_URL
      ? createDb(process.env.DATABASE_URL, {
          max: parseInt(process.env.DISTRICT_OVERVIEW_POOL_MAX || "4", 10),
          connection: {
            statement_timeout: parseInt(
              process.env.DISTRICT_OVERVIEW_STATEMENT_TIMEOUT_MS || "4000",
              10,
            ),
          },
        })
      : undefined;
    await ent.register(async (districtSuite) => {
      districtSuite.addHook("preHandler", districtGate);
      registerDistrictOverviewRoutes(districtSuite, db, { overviewDb });
      registerDistrictComplianceRoutes(districtSuite, db);
      registerSchoolOverviewRoutes(districtSuite, db);
      registerDistrictAdaptiveRoutes(districtSuite, db);
    });
    registerClassroomRoutes(ent, db);
    registerLearnerImportRoutes(ent, db);
    registerStaffSchoolImportRoutes(ent, db);
    // B10/B12: school-scoped roster discrepancy queue read & resolution (SA3).
    registerDistrictLaunchEnterpriseRoutes(ent, db);
    registerNotificationRoutes(ent, db);
    registerSchoolActionRoutes(ent, db);
    // Contract C-8 (admin-estate Prompt 4): durable operation receipts —
    // tenant-pinned reads with live delivery truth + audited manual retry.
    registerReceiptRoutes(ent, db);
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
  registerContentWorkflowRoutes(app, db);
  registerContentPlatformRoutes(app, db);
  // School-report registry/runs are part of the district reporting suite —
  // same kill-switch as the overview consoles above, same typed 503, and
  // registered unconditionally for the same reason. These shared-namespace
  // routes carry per-route auth (not the enterprise wall), so here the gate
  // answers before route auth: a disabled deployment reports the capability
  // state to any caller — it discloses no data and no tenant facts.
  await app.register(async (reports) => {
    reports.addHook("preHandler", districtGate);
    registerReportRoutes(reports, db);
  });
  registerPronunciationRoutes(app, db);
  registerBaselineRoutes(app, db);
  registerIepRoutes(app, db);
  registerSettingsRoutes(app, db);
  // Internal machine-to-machine routes (authenticated via constant-time shared
  // internal secrets rather than human operator JWTs).
  registerGovernanceRoutes(app, db);
  registerInternalModerationRoute(app, db);
  // Wire the internal-jobs route up with a handle map that is mutated
  // by `start()` once the schedulers are running. The dump path leaves
  // it empty, which is safe because the route reads `handles[jobName]`
  // at request time.
  registerAdminInternalJobRoutes(app, handles);

  return app;
}

async function start() {
  // Before anything binds or connects: production/staging refuse to boot
  // without a real AIVO_INTERNAL_SECRET (and DATABASE_URL) — src/boot-env.ts.
  assertBootEnv(bootEnvContract);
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
  // Admin-estate Prompt 4: drain the transactional outbox for admin-svc
  // deliveries (deferred audit appends today; anything an admin operation
  // enqueues tomorrow). Claims take a visibility lease so a worker that
  // dies mid-delivery leaves recoverable rows: each drain first requeues
  // deliveries whose lease expired (worker-restart survival), then delivers
  // one batch with bounded backoff into the dead-letter state that
  // `POST /admin/receipts/:id/retry` replays.
  const outboxLog = {
    info: (o: object, m?: string) => logger.info(o as Record<string, unknown>, m),
    warn: (o: object, m?: string) => logger.warn(o as Record<string, unknown>, m),
  };
  const outboxDeliver = createAdminOutboxDeliver(db, outboxLog);
  const outboxDrainHandle = startSafeCron({
    jobName: "admin.outbox-drain",
    periodMs: 60_000,
    ledger,
    lock,
    log: logger,
    run: async () => {
      const requeued = await requeueStaleDeliveries(db, ADMIN_SVC_SOURCE, { log: outboxLog });
      const stats = await drainAdaptiveOutboxOnce(db, {
        sourceService: ADMIN_SVC_SOURCE,
        claimLeaseMs: 5 * 60_000,
        deliver: outboxDeliver,
        log: outboxLog,
      });
      // C12: a lead.handoff.requested row this drain failed or dead-lettered
      // WITHOUT its handler recording an outcome on the lead (unknown event
      // type on an older build, a handler that threw before it could write)
      // would leave the lead reading `pending` while nothing is scheduled —
      // heal the mirror in the same cycle so the sales queue shows it.
      const leadMirrorsReconciled = (await reconcileLeadHandoffMirrors(db, { log: outboxLog.warn })).length;
      return {
        status: "ok",
        sent: stats.delivered,
        details: { ...stats, requeued, leadMirrorsReconciled },
      };
    },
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
  handles["admin.outbox-drain"] = outboxDrainHandle;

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
