import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  assertServiceProductionEnv,
  resolveCorsOrigins,
  type EnvVarSpec,
} from "@aivo/security";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import rawBody from "fastify-raw-body";
import postgres from "postgres";
import { createLogger } from "@aivo/observability";
import { installAuditing } from "@aivo/audit-client";
import { assertBootEnv, corsPluginOptions } from "@aivo/security";
import { createDb, installPlatformAuthority } from "@aivo/db";
import { billingBootEnvContract } from "./boot-env.js";
import { bootstrapOpsAlerts, postgresJsOutboxClient } from "@aivo/ops-alerts";
import {
  startSafeCron,
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  type SafeCronHandle,
} from "@aivo/scheduling";
import { registerHealthRoutes } from "./routes/health.js";
import { registerPlanRoutes } from "./routes/plans.js";
import { configureEnrollmentPolicy, enrollmentObserverAuthorized, enrollmentRuntimeSnapshot } from "./lib/enrollment-qualification.js";
import { registerStaffRefundRoutes } from "./routes/staff-refunds.js";
import { registerWebhookRoutes } from "./routes/webhooks.js";
import { registerAppleIapRoutes } from "./routes/apple-iap.js";
import { registerGooglePlayRoutes } from "./routes/google-play.js";
import { registerOpsRecoveryRoutes } from "./routes/ops-recovery.js";
import { registerDailyJobsRoutes } from "./routes/daily-jobs.js";
import { registerCouponRoutes } from "./routes/coupons.js";
import { registerPriceCampaignRoutes } from "./routes/price-campaigns.js";
import { registerPilotProvisioningRoutes } from "./routes/pilot-provisioning.js";
import { registerPilotLifecycle } from "./routes/pilot-lifecycle.js";
import { registerPilotStatusRoutes } from "./routes/pilot-status.js";
import { registerInternalJobRoutes } from "./routes/internal-jobs.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerBillingTestHelperRoutes } from "./routes/test-helpers.js";
import { registerSeatRoutes } from "./routes/seats.js";
import { registerSalesSeatPoolRoutes } from "./routes/sales-seat-pool.js";
import { registerRecoveryNotice } from "./routes/recovery-notice.js";
import { registerAdminSubscriptionRoutes } from "./routes/admin-subscriptions.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerLearnerBillingRoutes } from "./routes/learner-billing.js";
import { registerOfferRoutes } from "./routes/offers.js";
import { offerSaleReadiness } from "./lib/offer-catalog.js";
import { acquisitionOfferVersion } from "./lib/stripe.js";
import { registerHouseholdBillingRoutes } from "./routes/household-billing.js";
import { registerFocusAddonRoutes } from "./routes/focus-addons.js";
import { registerSalesLeadRoutes } from "./routes/sales-leads.js";
import { registerServiceCostRoutes } from "./routes/service-cost.js";
import { registerEntitlementPreviewRoutes } from "./routes/entitlement-preview.js";
import { registerDistrictReleaseRoutes } from "./routes/district-release.js";
import { registerPlanTutorEntitlementRoutes } from "./routes/plan-tutor-entitlements.js";
import { registerSponsorVoucherRoutes } from "./routes/sponsor-vouchers.js";
import { drainOutboxOnce } from "./lib/outbox.js";
import { runQuotaNotificationScan } from "./lib/quotaNotificationService.js";
import { runExpiryBatchForScheduler } from "./lib/expiryReminderService.js";
import { runTrialEndingBatchForScheduler } from "./lib/trialEndingReminderService.js";
import { runReconciliationForScheduler } from "./lib/reconciliationService.js";
import { runUtilizationForScheduler } from "./jobs/utilization.js";
import { runGoogleAckRetryForScheduler } from "./jobs/google-ack-retry.js";
import { runProviderInboxReplayForScheduler } from "./jobs/provider-inbox-replay.js";
import { runAddonGraceExpiryForScheduler } from "./jobs/addon-grace-expiry.js";
import { setBillingOpsPager } from "./lib/ops-pager.js";

const logger = createLogger("billing-svc");
const PORT = parseInt(process.env.PORT || process.env.BILLING_SVC_PORT || "3009", 10);

/**
 * Boot-guard spec (exported for tests). assertServiceProductionEnv refuses to
 * boot in production/staging when any of these is missing, shorter than its
 * minimum length, a known dev placeholder, or pointing at localhost; in
 * dev/test it only returns a report. Derived from what this service actually
 * reads: Postgres persistence, the internal S2S key enforced by the enterprise
 * auth hook, and the Stripe rail (payments + webhook signature verification).
 */
export const PRODUCTION_ENV_SPECS: EnvVarSpec[] = [
  { name: "DATABASE_URL", format: "postgres" },
  { name: "INTERNAL_SERVICE_KEY" },
  { name: "STRIPE_SECRET_KEY", minLength: 20 },
  { name: "STRIPE_WEBHOOK_SECRET", minLength: 20 },
];

/**
 * Shared between buildApp() and start(). The internal-jobs route closes
 * over this map by reference, so start() can populate the handles after
 * the schedulers actually launch in start() — buildApp() just needs the
 * routes registered for the api-client OpenAPI dump. The dump path
 * leaves the map empty; live boot fills it.
 */
type CronHandles = Record<string, SafeCronHandle>;

export async function buildApp(
  handles: CronHandles = {},
  db = createDb(process.env.DATABASE_URL ?? ""),
) {
  // R7: every access-token verification in this process re-reads the
  // identity store (session liveness, deactivation, role / tenant, active
  // membership, current extra roles), so an identity-svc session deletion
  // or deactivation refuses the bearer here on its next request.
  installPlatformAuthority(db);
  const app = Fastify({ logger: false });
const qualificationInstalled = await configureEnrollmentPolicy(db, process.env, { service: "billing" });
  app.get("/internal/enrollment-runtime", async (request, reply) => {
    if (!enrollmentObserverAuthorized(request.headers.authorization)) return reply.code(404).send();
    reply.header("Cache-Control", "no-store");
    return enrollmentRuntimeSnapshot(db);
  });
  if (!qualificationInstalled) logger.warn("Enrollment qualification not activated: approved SKU/scope reader and canonical P11 policy are not installed");

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  installAuditing(app, { defaultAllowlist: ["plan", "tenantId"] });
  // Stripe signature verification requires the byte-for-byte body the
  // signer hashed. fastify-raw-body opts in per-route via
  // `config: { rawBody: true }`.
  await app.register(rawBody, {
    field: "rawBody",
    global: false,
    encoding: "utf8",
    runFirst: true,
  });
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Billing Service", version: "1.0.0" },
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
  // staging only with BILLING_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("billing-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  registerHealthRoutes(app);
  registerPlanRoutes(app, db);
  registerWebhookRoutes(app, db);
  registerStaffRefundRoutes(app, db);
  // iOS StoreKit IAP rail: purchase verify/restore + App Store Server
  // Notifications V2 (converges onto the same subscriptions rows as Stripe).
  registerAppleIapRoutes(app, db);
  // Google Play Billing rail: verify/restore + RTDN Pub/Sub consumer
  // (server-side Play API verification + acknowledgement; same rows again).
  registerGooglePlayRoutes(app, db);
  registerDailyJobsRoutes(app, db);
  registerOpsRecoveryRoutes(app, db);
  registerCouponRoutes(app, db);
  // Round-2 S2: price campaign console over the same DISCOUNT coupon rows
  // checkout evaluates (lifecycle, step-up publish/revoke, provider sync,
  // ledger-only outcomes).
  registerPriceCampaignRoutes(app, db);
  registerPilotProvisioningRoutes(app, db);
  registerPilotStatusRoutes(app, db);
  registerPilotLifecycle(app, db);
  registerSeatRoutes(app, db);
  // RT-08: service-to-service seat-pool provisioning for authorized sales orders.
  registerSalesSeatPoolRoutes(app, db);
  registerAdminSubscriptionRoutes(app, db);
  registerRecoveryNotice(app, db);
  registerLearnerBillingRoutes(app, db);
  // Versioned consumer offers: operator readiness + stamp reconciliation.
  registerOfferRoutes(app, db);
  // Household multi-learner billing: per-learner subscriptions with the
  // graduated additional-learner discount (server-side positions, signed
  // price previews, provider fail-closed checkout).
  registerHouseholdBillingRoutes(app, db);
  // AIVO Focus per-learner add-on: entitlement resolver + Stripe checkout/
  // cancel/resume/portal + the internal lifecycle-event seam (web BFF
  // projector) + explicit enterprise contract inclusion.
  registerFocusAddonRoutes(app, db);
  registerSalesLeadRoutes(app, db);
  registerInternalJobRoutes(app, handles);
  registerInternalReportsRoutes(app, db);
  registerBillingTestHelperRoutes(app, db);
  registerGovernanceRoutes(app, db);
  // F6 — full service cost periods (FINANCE / PLATFORM_ADMIN; reads ai-svc's
  // routing receipts + budget ledger, writes only service_cost_* tables).
  registerServiceCostRoutes(app, db);
  // F7 — entitlement-effect preview consulted by admin-svc school-deployment
  // reviews (pure read over the tenant's current entitlement rows; no writes).
  registerEntitlementPreviewRoutes(app, db);
  // Round 2 / R — identity-svc's learner release ends the district's
  // coverage here (seat, sponsored plan) through its outbox.
  registerDistrictReleaseRoutes(app, db);
  registerPlanTutorEntitlementRoutes(app, db);
  // J1.3 / J1.6 — sponsor license vouchers, waitlist, dashboard & impact reports.
  registerSponsorVoucherRoutes(app, db);

  return app;
}

async function start() {
  // Fail-closed env preflight: throws (and the pod crash-loops visibly) in
  // production/staging on bad configuration; in dev it only logs the report.
  const envReport = assertServiceProductionEnv("billing-svc", PRODUCTION_ENV_SPECS);
  if (!envReport.ok) {
    logger.warn(
      { problems: envReport.problems },
      "boot env preflight found problems (fatal in production/staging)",
    );
  }
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  // P13: RTDN_PUSH_TOKEN joins it in production once BILLING_RTDN_PUSH_TOKEN_REQUIRED is on.
  assertBootEnv(billingBootEnvContract(process.env));

  // Consumer offer on sale. An unregistered AIVO_CONSUMER_OFFER_VERSION throws
  // here: the pod must not start pricing or gating against a guess. An offer
  // whose provider prices are missing still boots (Free and every existing
  // subscriber must keep working); its checkout answers 503 until they are
  // configured, and this line says so.
  const offerReadiness = offerSaleReadiness(acquisitionOfferVersion());
  if (offerReadiness.readyForMonthlyCheckout) {
    logger.info({ offerVersion: offerReadiness.offerVersion }, "consumer offer on sale");
  } else {
    logger.error(
      {
        offerVersion: offerReadiness.offerVersion,
        stripe: offerReadiness.stripe,
        problems: offerReadiness.problems,
      },
      "consumer offer on sale is not fully configured: paid checkout will be refused until its Stripe prices are set",
    );
  }

  const db = createDb(process.env.DATABASE_URL ?? "");

  // Mutable handles map — wired into the internal-jobs route via
  // closure, then populated below once the schedulers exist.
  const handles: CronHandles = {};
  const app = await buildApp(handles, db);

  const lock = createDrizzleAdvisoryLock(db as any);
  const ledger = createDrizzleLedger(db as any);
  const expiryHandle = startSafeCron({
    jobName: "billing.daily-expiry-reminders",
    ledger,
    lock,
    log: logger,
    run: () => runExpiryBatchForScheduler(db),
  });
  handles["billing.daily-expiry-reminders"] = expiryHandle;

  // Daily trial-ending reminders: notify subscriptions whose free trial ends
  // within 3 days, exactly once (latched on trial_ending_reminder_sent_at).
  const trialEndingHandle = startSafeCron({
    jobName: "billing.daily-trial-ending-reminders",
    ledger,
    lock,
    log: logger,
    run: () => runTrialEndingBatchForScheduler(db),
  });
  handles["billing.daily-trial-ending-reminders"] = trialEndingHandle;

  // Daily Stripe reconciliation. Walks active subscriptions and repairs
  // local drift if a webhook was dropped or arrived out of order.
  // No-ops cleanly when Stripe is not configured.
  const reconciliationHandle = startSafeCron({
    jobName: "billing.daily-stripe-reconciliation",
    ledger,
    lock,
    log: logger,
    run: () => runReconciliationForScheduler(db),
  });
  handles["billing.daily-stripe-reconciliation"] = reconciliationHandle;

  // Nightly seat-utilization rollup: promotes matured future-dated
  // allocations, refreshes per-pool `used` from identity-svc active users,
  // and raises `billing.overage` events. No-ops cleanly when there are no
  // pools or identity-svc is unreachable.
  const utilizationHandle = startSafeCron({
    jobName: "billing.nightly-seat-utilization",
    ledger,
    lock,
    log: logger,
    run: () => runUtilizationForScheduler(db),
  });
  handles["billing.nightly-seat-utilization"] = utilizationHandle;

  // Daily tutor add-on grace expiry (G-049): grace_period rows whose
  // grace_ends_at has been reached move to `expired`, one audit event per
  // tenant. The shared readers already stop granting at grace_ends_at, so a
  // missed run never extends access.
  const addonGraceHandle = startSafeCron({
    jobName: "billing.addon-grace-expiry",
    ledger,
    lock,
    log: logger,
    run: () => runAddonGraceExpiryForScheduler(db),
  });
  handles["billing.addon-grace-expiry"] = addonGraceHandle;

  // Hourly discount-reservation sweep (RT-01): expire overdue holds and
  // return their slots to the campaign budget even when the provider's
  // checkout.session.expired event was never delivered. Idempotent.
  const discountSweepHandle = startSafeCron({
    jobName: "billing.discount-reservation-sweep",
    periodMs: 60 * 60_000,
    tickIntervalMs: 60_000,
    ledger,
    lock,
    log: logger,
    run: async () => {
      const { sweepExpiredDiscountReservations } = await import(
        "./lib/discount-reservations.js"
      );
      const released = await sweepExpiredDiscountReservations(db);
      return { status: "ok" as const, released };
    },
  });
  handles["billing.discount-reservation-sweep"] = discountSweepHandle;

  // Drain the notification outbox (~every minute): parent upgrade emails and
  // sales-lead notifications are written transactionally with the request and
  // delivered here with at-least-once semantics + backoff.
  const outboxHandle = startSafeCron({
    jobName: "billing.outbox-drain",
    periodMs: 60_000,
    tickIntervalMs: 60_000,
    ledger,
    lock,
    log: logger,
    run: async () => {
      const r = await drainOutboxOnce(db);
      return { status: "ok" as const, sent: r.processed, failed: r.failed };
    },
  });
  handles["billing.outbox-drain"] = outboxHandle;

  // Free weekly-quota notifications (~every 15 minutes): when a learner's
  // metered tutor time reaches the 60-minute cap, the parent gets exactly
  // one notice for that week (idempotent per learner+week; the week key
  // resets the latch each Monday).
  const quotaScanHandle = startSafeCron({
    jobName: "billing.quota-reached-scan",
    periodMs: 15 * 60_000,
    tickIntervalMs: 60_000,
    ledger,
    lock,
    log: logger,
    run: () => runQuotaNotificationScan(db),
  });
  handles["billing.quota-reached-scan"] = quotaScanHandle;

  let sharedSql: ReturnType<typeof postgres> | null = null;
  const opsAlerts = await bootstrapOpsAlerts({
    service: "billing-svc",
    app,
    pgOutboxClient: process.env.OPS_ALERTS_OUTBOX_PG_TABLE
      ? () => {
          if (!sharedSql) sharedSql = postgres(process.env.DATABASE_URL!, { max: 2 });
          return postgresJsOutboxClient(sharedSql as any);
        }
      : undefined,
    beforeExit: async () => {
      await app.close();
      if (sharedSql) await sharedSql.end({ timeout: 1 });
    },
  });

  // Pages raised from route handlers and the inbox replay (for example O40's
  // unmapped Stripe price) go through the same pager as the jobs below.
  setBillingOpsPager((input) => opsAlerts.client.page(input));

  if (opsAlerts.pgRequestedButUnwired) {
    logger.warn(
      { table: process.env.OPS_ALERTS_OUTBOX_PG_TABLE },
      "billing-svc: OPS_ALERTS_OUTBOX_PG_TABLE is set but pgOutboxClient was not wired",
    );
  }

  // Google Play acknowledgement retry (~every 15 minutes): a verified Play
  // purchase that failed its inline acknowledge is re-attempted here until
  // it succeeds or the 3-day revocation cliff passes (then: exhausted metric
  // + CRITICAL ops-alert page + audit event). Registered after the
  // ops-alerts bootstrap so the pager client is available; no-ops cleanly
  // when the Google rail is not configured.
  const googleAckHandle = startSafeCron({
    jobName: "billing.google-ack-retry",
    periodMs: 15 * 60_000,
    tickIntervalMs: 60_000,
    ledger,
    lock,
    log: logger,
    run: () =>
      runGoogleAckRetryForScheduler(db, {
        alert: (input) => opsAlerts.client.page(input),
      }),
  });
  handles["billing.google-ack-retry"] = googleAckHandle;

  // GL-F04 — provider-event inbox replay (~every 5 minutes). Recovers
  // payment notifications that were received but never applied: a dispatch
  // that failed, or a worker that died holding the lease. Provider
  // redelivery covers most of those, but only while the provider is still
  // retrying; this job keeps working after Stripe/Pub-Sub/Apple have given
  // up, which is the window in which the pre-fix code lost events for good.
  // Nothing is marked applied without re-fetching the provider's own state.
  const inboxReplayHandle = startSafeCron({
    jobName: "billing.provider-inbox-replay",
    periodMs: 5 * 60_000,
    tickIntervalMs: 60_000,
    ledger,
    lock,
    log: logger,
    run: () => runProviderInboxReplayForScheduler(db),
  });
  handles["billing.provider-inbox-replay"] = inboxReplayHandle;

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info({ port: PORT, outboxKind: opsAlerts.outbox.kind }, "AIVO Billing Service listening");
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
    console.error("Failed to start billing-svc:", err);
    process.exit(1);
  });
}
