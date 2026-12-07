import { drainPushDeliveries } from "./lib/push-delivery.js";
// @aivo/comms-svc – email dispatch, postmark webhooks
import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { setCommsOpsPager } from "./lib/ops-pager.js";
import { runSafetyQueueRetentionOnce } from "./lib/safety-queue-retention.js";
import { runSafetyRecordRetentionOnce } from "./lib/safety-record-retention.js";
import {
  assertBootEnv,
  assertServiceProductionEnv,
  corsPluginOptions,
  registerActiveRoleHook,
  type EnvVarSpec,
} from "@aivo/security";
import { startSafeCron, createDrizzleAdvisoryLock, createDrizzleLedger } from "@aivo/scheduling";
import { bootEnvContract } from "./boot-env.js";
import { registerCommsErasure } from "./routes/governance.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerNotificationRoutes } from "./routes/notifications.js";
import { registerSafetyExcerptRoutes } from "./routes/safety-excerpts.js";
import { registerSafetyRecordDecisionRoutes } from "./routes/safety-record-decisions.js";
import {
  registerNotificationTaskRoutes,
  runTaskEscalationSweep,
} from "./routes/notification-tasks.js";
import { assertRealtimeBusReady } from "./realtime/bus.js";
import { registerBillingNotificationRoutes } from "./routes/billing-notifications.js";
import { registerBaselineReadinessNotificationRoutes } from "./routes/baseline-readiness-notifications.js";
import { registerLessonReadinessSubscriptionRoutes } from "./routes/lesson-readiness-subscriptions.js";
import { registerContentReviewEventRoutes } from "./routes/content-review-events.js";
import { registerMessageRoutes } from "./routes/messages.js";
import { registerInboxStreamRoutes } from "./routes/inbox-stream.js";
import { registerEmailEventsRoutes } from "./routes/webhook-email-events.js";
import { registerMarketingDestination } from "./routes/marketing-audience-claim.js";
import { registerUnsubscribeRoutes } from "./routes/unsubscribe.js";
import { runDigestCleanupOnce } from "./lib/digest-cleanup.js";
import { runEmailOutboxRetentionOnce } from "./lib/email-outbox-retention.js";
import { runSafetyQueueResendOnce } from "./lib/safety-hard-flag.js";
import { startRateLimitCleanup } from "@aivo/rate-limit";
import {
  runContributionNudgeForScheduler,
  runExpiryWarningForScheduler,
} from "./lib/inviteReminderService.js";
import { runBrainChangeReminderForScheduler } from "./lib/brainChangeReminderService.js";
import { setEmailOutboxDb } from "./lib/postmark.js";
import { recordProviderEvent } from "./lib/email-outbox.js";
import { applyProviderSuppression } from "./lib/email-suppression.js";
import { startEmailOutboxWorker, type EmailWorkerHandle } from "./lib/email-worker.js";

const logger = createLogger("comms-svc");
const PORT = parseInt(process.env.PORT || process.env.COMMS_SVC_PORT || "3010", 10);

/**
 * Boot-guard spec (exported for tests). assertServiceProductionEnv refuses to
 * boot in production/staging on missing/placeholder/localhost values; in
 * dev/test it only returns a report. Derived from what this service actually
 * reads: Postgres (email outbox + digests), the internal S2S key, the Postmark
 * server token (email is this service's core rail), and — only when the
 * Twilio SMS provider is enabled via SMS_PROVIDER — the Twilio credentials.
 */
export function productionEnvSpecs(env: NodeJS.ProcessEnv = process.env): EnvVarSpec[] {
  const specs: EnvVarSpec[] = [
    { name: "DATABASE_URL", format: "postgres" },
    { name: "INTERNAL_SERVICE_KEY" },
    { name: "POSTMARK_API_TOKEN" },
  ];
  if (env.SMS_PROVIDER === "twilio") {
    specs.push(
      { name: "TWILIO_ACCOUNT_SID" },
      { name: "TWILIO_AUTH_TOKEN" },
      // E.164 sender number (e.g. +15551234567) — length, not secrecy.
      { name: "TWILIO_FROM_NUMBER", minLength: 8 },
    );
  }
  return specs;
}

/**
 * Production must never boot in a mode that accepts mail into an outbox but
 * cannot drain it, or bypasses the durable outbox entirely. Both switches are
 * useful for local migrations/debugging only; in production-like environments
 * they turn successful API responses into silent transactional-email loss.
 */
export function assertEmailOutboxEnabledInProduction(
  env: NodeJS.ProcessEnv = process.env,
): void {
  const productionLike = env.NODE_ENV === "production" || env.NODE_ENV === "staging";
  if (!productionLike) return;
  if (env.EMAIL_OUTBOX_WORKER_DISABLED === "1") {
    throw new Error(
      "comms-svc: EMAIL_OUTBOX_WORKER_DISABLED=1 is forbidden in production/staging; " +
        "queued transactional mail would never drain.",
    );
  }
  if (env.EMAIL_OUTBOX_DISABLED === "1") {
    throw new Error(
      "comms-svc: EMAIL_OUTBOX_DISABLED=1 is forbidden in production/staging; " +
        "transactional delivery must remain durable.",
    );
  }
}

export async function buildApp(db = createDb(process.env.DATABASE_URL ?? "")) {
  const app = Fastify({ logger: false });

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Communications Service", version: "1.0.0" },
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
  // staging only with COMMS_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("comms-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  // Wire the email outbox so every sendEmail() call persists to Postgres
  // before Postmark is touched. The drain worker (started in start()) is the
  // only thing that talks to the provider. Tests that build the app with a
  // mock db keep using the direct-send path automatically.
  setEmailOutboxDb(db);

  // ADR 0020 — enforce the `x-aivo-active-role` header (hint, never a grant)
  // against the caller's token. No-op when the header is absent.
  registerActiveRoleHook(app);

  registerHealthRoutes(app, db);
  registerCommsErasure(app, db);
  registerNotificationRoutes(app, db);
  registerSafetyExcerptRoutes(app, db);
  registerSafetyRecordDecisionRoutes(app, db);
  registerNotificationTaskRoutes(app, db);
  registerBillingNotificationRoutes(app, db);
  registerBaselineReadinessNotificationRoutes(app, db);
  registerLessonReadinessSubscriptionRoutes(app, db);
  registerContentReviewEventRoutes(app, db);
  registerMessageRoutes(app, db);
  registerInboxStreamRoutes(app, db);
  registerUnsubscribeRoutes(app, db);
  registerMarketingDestination(app, db);
  registerEmailEventsRoutes(app, {
    recordEvent: async (ev) => {
      try {
        await recordProviderEvent(db, ev);
      } catch (err) {
        logger.warn(
          { err: (err as Error).message, messageId: ev.messageId, type: ev.type },
          "failed to reconcile provider event against email_outbox",
        );
      }
      // Not caught: a lost suppression must surface as a 5xx so the provider
      // redelivers the event batch.
      await applyProviderSuppression(db, ev);
    },
  });

  return app;
}

async function start() {
  // Fail-closed env preflight: throws (and the pod crash-loops visibly) in
  // production/staging on bad configuration; in dev it only logs the report.
  const envReport = assertServiceProductionEnv("comms-svc", productionEnvSpecs());
  if (!envReport.ok) {
    logger.warn(
      { problems: envReport.problems },
      "boot env preflight found problems (fatal in production/staging)",
    );
  }
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);
  assertEmailOutboxEnabledInProduction();

  const db = createDb(process.env.DATABASE_URL ?? "");
  const app = await buildApp(db);

  const opsAlerts = await bootstrapOpsAlerts({ service: "comms-svc", app, beforeExit: () => app.close() });
  // X14: request handlers page through the same client (lib/ops-pager.ts).
  setCommsOpsPager((input) => opsAlerts.client.page(input));

  // Routes publish to the bus lazily inside best-effort try/catch, so a broken
  // broker would otherwise go unnoticed. Resolve it once here: in production
  // this throws (and the pod crash-loops visibly) when NATS is unreachable.
  await assertRealtimeBusReady();

  // Sprint 7: fleet-wide daily digest cleanup via the shared scheduler.
  const lock = createDrizzleAdvisoryLock(db as any);
  const ledger = createDrizzleLedger(db as any);
  startSafeCron({
    jobName: "comms.digest-cleanup",
    lock,
    ledger,
    log: logger,
    run: () => runDigestCleanupOnce(db),
  });
  startSafeCron({
    jobName: "comms.email-outbox-retention",
    lock,
    ledger,
    log: logger,
    run: () => runEmailOutboxRetentionOnce(db),
  });
  const stopRateLimitCleanup = startRateLimitCleanup(db as any);

  // ADR 0011 Phase 10 / BD-12: durable task escalation + expiry sweep —
  // high-priority unread tasks past the window get their escalation marker;
  // tasks past expires_at close as expired. Hourly, fleet-safe. Nothing is
  // ever deleted by this sweep.
  startSafeCron({
    jobName: "comms.task-escalation",
    periodMs: 60 * 60 * 1000,
    lock,
    ledger,
    log: logger,
    run: async () => {
      const result = await runTaskEscalationSweep(db);
      return { status: "ok", sent: result.escalated, failed: 0 };
    },
  });

  // Sprint C-08: invite reminder batches.
  //  - contribution-nudge: accepted-≥48h-no-contribution teammates get one
  //    warm nudge, ledger-capped to 1 per member per 7 days, opt-out honored.
  //  - expiry-warning: teacher→parent token invites expiring within 24h get a
  //    pre-expiry warning so completion doesn't depend on chasing.
  startSafeCron({
    jobName: "comms.invite-contribution-nudge",
    lock,
    ledger,
    log: logger,
    run: () => runContributionNudgeForScheduler(db),
  });
  startSafeCron({
    jobName: "comms.invite-expiry-warning",
    lock,
    ledger,
    log: logger,
    run: () => runExpiryWarningForScheduler(db),
  });

  // Sprint C-13: brain-profile change review reminder. A structural change the
  // parent hasn't acknowledged within 7 days gets ONE warm reminder, latched
  // per-change on `reminder_sent_at` so it never repeats; opt-out honored via
  // the parent's brain_profile_changed email preference. Non-blocking: lessons
  // keep running; window expiry escalates to a persistent in-app badge web-side.
  startSafeCron({
    jobName: "comms.brain-change-review-reminder",
    lock,
    ledger,
    log: logger,
    run: () => runBrainChangeReminderForScheduler(db),
  });

  // X13: the reader the Speech Buddy hard-flag queue never had. Every
  // minute (and ~5 s after boot, so a restart re-sends at once) it re-pages
  // the moderator for unsent rows of safety_hard_flag_queue and raises a
  // critical ops alert while any stays unsent past the bound
  // (lib/safety-hard-flag.ts).
  startSafeCron({
    jobName: "comms.safety-queue-resend",
    periodMs: 60_000,
    tickIntervalMs: 60_000,
    lock,
    ledger,
    log: logger,
    run: () => runSafetyQueueResendOnce(db, { page: (input) => opsAlerts.client.page(input) }),
  });

  // X13 (owner accepted the recommended default on 2026-11-15): sent rows of
  // safety_hard_flag_queue are kept 1 year after their page was made, then
  // deleted (lib/safety-queue-retention.ts). Unsent rows are never touched.
  startSafeCron({
    jobName: "comms.safety-queue-retention",
    lock,
    ledger,
    log: logger,
    run: async () => {
      const queue = await runSafetyQueueRetentionOnce(db);
      const stats = await runSafetyRecordRetentionOnce(db);
      logger.info({ ...stats }, "Safety record retention sweep");
      return {
        ...queue,
        // A conflict, a due record kept under a legal hold, or an abuse
        // disclosure past its decision date needs a person.
        status: stats.conflicts || stats.legalHold || stats.decisionsOverdue ? "partial" : queue.status,
        sent: (queue.sent ?? 0) + stats.destroyed,
      };
    },
  });

  startSafeCron({ jobName: "comms.push-dispatch", periodMs: 30_000, lock, ledger, log: logger, run: () => drainPushDeliveries(db) });

  // Durable email outbox drainer. Every replica may drain concurrently: row
  // reservation uses SELECT ... FOR UPDATE SKIP LOCKED, so no two workers can
  // claim the same email. EMAIL_OUTBOX_WORKER_DISABLED=1 is local-only and the
  // production boot guard above refuses it.
  let emailWorker: EmailWorkerHandle | null = null;
  if (process.env.EMAIL_OUTBOX_WORKER_DISABLED !== "1") {
    emailWorker = startEmailOutboxWorker(db, {
      tickIntervalMs: parseInt(process.env.EMAIL_OUTBOX_TICK_MS ?? "15000", 10),
      batchSize: parseInt(process.env.EMAIL_OUTBOX_BATCH_SIZE ?? "50", 10),
    });
    logger.info("email-outbox drain worker started");
  }

  app.addHook("onClose", async () => {
    stopRateLimitCleanup();
    if (emailWorker) await emailWorker.stop();
  });

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`AIVO Communications Service listening on port ${PORT}`);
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
    console.error("Failed to start comms-svc:", err);
    process.exit(1);
  });
}
