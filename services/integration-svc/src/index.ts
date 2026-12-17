import { buildApp } from "./server.js";

export { buildApp } from "./server.js";
export * from "./services/sis-provider-interface.js";
export * from "./services/clever-adapter.js";
export * from "./services/classlink-adapter.js";
export * from "./services/lti13-launch-validator.js";

const PORT = parseInt(process.env.PORT || process.env.INTEGRATION_PORT || "3068", 10);

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();

async function start() {
  const { createDb } = await import("@aivo/db");
  const { bootstrapOpsAlerts } = await import("@aivo/ops-alerts");
  const { startSafeCron, createDrizzleAdvisoryLock, createDrizzleLedger } =
    await import("@aivo/scheduling");
  const { createLogger } = await import("@aivo/observability");
  const { runConnectorSyncWatchdogOnce } = await import("./lib/connector-sync-watchdog.js");
  const { createBullMqQueueFromEnv, createSyncWorker } = await import("./queue/bullmq-adapter.js");
  const { InMemorySyncQueue } = await import("./queue/retry.js");
  const { assertProviderTokenEncryptionReady } = await import("./lib/credentials.js");

  // D20 Phase B Proposal 7: fail-closed production boot guard for dedicated provider-token key.
  assertProviderTokenEncryptionReady();

  const logger = createLogger("integration-svc");
  const db = createDb(process.env.DATABASE_URL ?? "");

  // Durable sync queue (PR3-P1-01). Production REQUIRES the Redis-backed
  // BullMQ queue so a sync request accepted by the API tier survives a pod
  // restart — fail startup rather than silently degrade to in-process work.
  // Dev/tests fall back to InMemorySyncQueue (in-process execution).
  const bullQueue = createBullMqQueueFromEnv();
  if (!bullQueue && process.env.NODE_ENV === "production") {
    throw new Error(
      "integration-svc: REDIS_URL is required in production — the sync queue must be durable (accepted sync jobs may not live in-process)",
    );
  }
  const queue = bullQueue ?? new InMemorySyncQueue();
  logger.info(
    `SyncQueue backend: ${bullQueue ? "bullmq (REDIS_URL set)" : "in-memory (REDIS_URL unset; dev only)"}`,
  );

  const role = (process.env.ROLE ?? "").toLowerCase();
  let worker: { close: () => Promise<void> } | null = null;
  if (role === "worker" && bullQueue && process.env.REDIS_URL) {
    const IORedis = (await import("ioredis")).default;
    const { createSyncJobHandler } = await import("./queue/sync-job-handler.js");
    const conn = new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
    const handler = createSyncJobHandler({ db, queue: bullQueue, logger });
    // bullmq accepts an existing ioredis client at runtime; cast to bridge the
    // structural gap between this service's ioredis and bullmq's bundled copy
    // (see createBullMqQueueFromEnv for the same boundary).
    worker = createSyncWorker(
      conn as unknown as Parameters<typeof createSyncWorker>[0],
      handler,
    );
    logger.info("BullMQ sync worker started (ROLE=worker)");
  }

  const app = await buildApp({ db, queue });
  await bootstrapOpsAlerts({
    service: "integration-svc",
    app,
    beforeExit: async () => {
      if (worker) await worker.close().catch(() => undefined);
      if (bullQueue) await bullQueue.close().catch(() => undefined);
      await app.close();
    },
  });

  // Merged from integrations-svc: flag connectors whose last sync is stale.
  // Scheduled only when SIS sync is enabled — with AIVO_FEATURE_SIS_SYNC off
  // the roster-sync surface is unregistered (see server.ts), so a stale-sync
  // watchdog would only page operators about a feature that is switched off.
  const { resolveEnterpriseFlags } = await import("@aivo/feature-flags");
  if (resolveEnterpriseFlags(process.env as Record<string, string | undefined>).sisSync) {
    startSafeCron({
      jobName: "integration.connector-sync-watchdog",
      lock: createDrizzleAdvisoryLock(db as never),
      ledger: createDrizzleLedger(db as never),
      log: logger,
      run: () => runConnectorSyncWatchdogOnce(db),
    });
  } else {
    logger.info("connector-sync-watchdog disabled (AIVO_FEATURE_SIS_SYNC off)");
  }

  // Classroom Sync (ADR 0044) schedulers:
  //   - polling reconciliation: the reliability fallback that repairs missed
  //     notifications (and, IX03, refreshes LMS calendars) with a nightly
  //     full pull per connection;
  //   - notification renewal: re-register provider change feeds before
  //     expiry for tenants with classroomSync + classroomSyncNotifications on
  //     (and expire registrations for disabled/killed tenants);
  //   - event-dedup retention: purge expired provider message ids.
  // All three are ALWAYS scheduled at boot so pilot districts enabled via
  // district_settings.feature_overrides work while fleet ConfigMap flags stay false.
  const {
    enqueueClassroomSyncReconciliation,
    enqueueClassroomSyncNotificationRenewal,
  } = await import("./instructional/sync-runner.js");
  startSafeCron({
    jobName: "integration.classroom-sync-reconciliation",
    lock: createDrizzleAdvisoryLock(db as never),
    ledger: createDrizzleLedger(db as never),
    log: logger,
    run: async () => {
      const { sent } = await enqueueClassroomSyncReconciliation(db, queue);
      return { status: "ok", sent };
    },
  });
  startSafeCron({
    jobName: "integration.classroom-sync-notification-renewal",
    lock: createDrizzleAdvisoryLock(db as never),
    ledger: createDrizzleLedger(db as never),
    log: logger,
    run: async () => {
      const { sent } = await enqueueClassroomSyncNotificationRenewal(db, queue);
      return { status: "ok", sent };
    },
  });
  startSafeCron({
    jobName: "integration.classroom-sync-dedup-retention",
    lock: createDrizzleAdvisoryLock(db as never),
    ledger: createDrizzleLedger(db as never),
    log: logger,
    run: async () => {
      const { lte } = await import("drizzle-orm");
      const { integrationEventDedup } = await import("@aivo/db");
      const purged = await (db as any)
        .delete(integrationEventDedup)
        .where(lte(integrationEventDedup.expiresAt, new Date()))
        .returning({ id: integrationEventDedup.id });
      return { status: "ok", sent: purged.length };
    },
  });

  // IX04 grade passback drain. Always scheduled: rows whose provider flag is
  // off (lti13 / classroomSync+Submissions) are left untouched by the drain
  // itself, so flipping a flag on resumes delivery without a restart.
  const { drainLmsPassbackOnce, LMS_PASSBACK_DRAIN_JOB } = await import("./passback/worker.js");
  startSafeCron({
    jobName: LMS_PASSBACK_DRAIN_JOB,
    periodMs: 60_000,
    tickIntervalMs: 30_000,
    lock: createDrizzleAdvisoryLock(db as never),
    ledger: createDrizzleLedger(db as never),
    log: logger,
    run: () => drainLmsPassbackOnce(db, { log: logger as never }),
  });

  // D20 disconnect purge (counsel, 2026-12-15): a disconnected district's
  // imported data goes when its window ends, 30 days or at once on request.
  // Always scheduled; the runner does nothing unless
  // INTEGRATION_DISCONNECT_PURGE_ENABLED is "true". Hourly, so a purge the
  // district asked for at once is done within the hour.
  const { runDueIntegrationDisconnectPurges } = await import("./services/disconnect-service.js");
  startSafeCron({
    jobName: "integration.disconnect-purge",
    periodMs: 60 * 60_000,
    lock: createDrizzleAdvisoryLock(db as never),
    ledger: createDrizzleLedger(db as never),
    log: logger,
    run: async () => {
      const { processed } = await runDueIntegrationDisconnectPurges(db);
      return { status: "ok", sent: processed };
    },
  });

  // SIS import crash-recovery: re-claim and re-run jobs whose runner died
  // mid-flight (stuck in queued/running past the stale cutoff). Idempotent —
  // roster upserts are keyed on a natural sourcedId, so a re-run converges.
  const { recoverAndRunStuckSisJobs } = await import("./services/sis-import-job.js");
  startSafeCron({
    jobName: "integration.sis-import-recovery",
    lock: createDrizzleAdvisoryLock(db as never),
    ledger: createDrizzleLedger(db as never),
    log: logger,
    run: async () => {
      const rerun = await recoverAndRunStuckSisJobs({ db });
      if (rerun.length > 0) logger.warn({ rerun }, "recovered stuck SIS import jobs");
      return { status: "ok", sent: rerun.length };
    },
  });

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Integration service listening on port ${PORT}`);
}

if (isMain) {
  start().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
