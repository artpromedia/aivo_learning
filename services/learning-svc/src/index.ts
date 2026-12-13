import Fastify from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger, registerObservabilityPlugin, registerSafeErrorHandler } from "@aivo/observability";
import { adaptiveOutboxBacklog, closeDb, createDb, drainAdaptiveOutboxOnce } from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
} from "@aivo/scheduling";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { learningOutboxDeliverer } from "./services/whole-learner-share.js";
import {
  completionBacklog,
  reconcileCompletedSessionsOnce,
} from "./services/completion-reconciler.js";
import {
  claimUnclaimedFinishedSessionsOnce,
  unclaimedSweepOutcome,
} from "./services/unclaimed-completion-sweeper.js";
import { registerLessonReserveRoutes } from "./routes/lesson-reserve.js";
import { nightlyReserveFillOnce } from "./services/lesson-reserve-runner.js";
import { sweepReserveOnce } from "./services/lesson-reserve.js";
import { LESSON_OVERVIEW_CATALOG_PREWARM_JOB, prewarmReviewedAuthoredOverviews } from "./services/lesson-overview-prewarm.js";
import { explainerVideoModeEnabled } from "./services/lesson-explanations.js";
import {
  CLASS_OBJECTIVE_SIGNAL_SWEEP_JOB,
  classObjectiveSignalsEnabled,
  sweepClassObjectiveSignalsOnce,
} from "./services/class-objective-signal-sweep.js";
import { assertBootEnv, corsPluginOptions } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { verifyLessonScorecardBoot } from "./certification/verify-lesson-scorecard.js";
import { describeLessonServing, lessonServingDecision } from "./services/lesson-script-mode.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerSessionRoutes } from "./routes/sessions.js";
import { registerSessionCoviewStreamRoutes } from "./routes/session-coview-stream.js";
import { getRealtimeBus } from "./realtime/bus.js";
import { subscribeRelationshipRevocations } from "./realtime/relationship-consumer.js";
import { registerAssignmentRoutes } from "./routes/assignments.js";
import { registerUsageRoutes } from "./routes/usage.js";
import { sweepExpiredUsage, sweepHomeworkHelperUsage } from "@aivo/entitlement-runtime";
import { registerAuthHook } from "./lib/tenant.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerSurfaceRoutes } from "./routes/surfaces.js";
import { registerScratchPadRoutes } from "./routes/scratch-pad.js";
import { registerProgressRoutes } from "./routes/progress.js";
import { registerLessonShellRoutes } from "./routes/lesson-shell.js";
import { registerLessonShellSupportRoutes } from "./routes/lesson-shell-supports.js";
import { registerLessonStudioRoutes } from "./routes/lesson-studio.js";
import { registerLessonEngagementEventRoutes } from "./routes/lesson-engagement-events.js";
import { registerLessonRepresentationRoutes } from "./routes/lesson-representations.js";
import { registerLessonShellExplanationRoutes } from "./routes/lesson-shell-explanations.js";
import { registerAdultOversightRoutes } from "./routes/adult-oversight.js";
import { registerTeacherTargetPreviewRoutes } from "./routes/teacher-target-preview.js";
import { registerInstructionalTargetInternalRoutes } from "./routes/instructional-target-internal.js";
import { registerCurriculumEventInternalRoutes } from "./routes/curriculum-event-internal.js";
import { registerTeacherObjectiveCoverageRoutes } from "./routes/teacher-objective-coverage.js";
import { registerHolidayItemRoutes } from "./routes/holiday-items.js";
import { registerAdaptiveRoutes } from "./routes/adaptive.js";
import { registerEntryCheckRoutes } from "./routes/entry-check.js";
import { registerConceptRoutes } from "./routes/concepts.js";
import { registerMissionRoutes } from "./routes/mission.js";
import { registerContentVariantRoutes } from "./routes/content-variants.js";
import { registerLanguageCapabilityRoutes } from "./routes/language-capability.js";
import { registerSettlementRoutes } from "./routes/settlement.js";
import { registerCorrectionRoutes } from "./routes/corrections.js";
import { registerDomainItemRoutes } from "./routes/domain-items.js";
import { registerKProgressRoutes } from "./routes/k-progress.js";
import { registerTaskSupportRoutes } from "./routes/task-support.js";
import { runPendingCorrectionJobsOnce } from "./services/corrections/jobs.js";
import { registerTestHelperRoutes } from "./routes/test-helpers.js";
import { registerOfflinePackageRoutes } from "./routes/offline-packages.js";
import { registerEnrichmentRoutes } from "./routes/enrichment.js";
import { registerClassroomLiveRoutes } from "./routes/classroom-live.js";
import { registerCoLearningRoutes } from "./routes/co-learning.js";
import { registerContentReviewRoutes } from "./routes/content-reviews.js";
import { registerCrossDomainRoutes } from "./routes/cross-domain.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerPortfolioRoutes } from "./routes/portfolio.js";
import { MEDIA_DELETION_DRAIN_JOB, drainMediaDeletionTasksOnce } from "./services/projects/media-deletion.js";
import { defaultMediaStorage, isProjectMediaS3Configured } from "./services/projects/media-storage.js";
import { defaultMediaScanner } from "./services/projects/media-validation.js";
import { PROJECT_MEDIA_QUARANTINE_RESCAN_JOB, rescanQuarantinedProjectMediaOnce } from "./services/projects/quarantine-rescan.js";
import {
  runScratchPadRetentionSweep,
  SCRATCH_PAD_RETENTION_JOB,
  SCRATCH_PAD_RETENTION_PERIOD_MS,
} from "./services/scratch-pad-retention.js";
import { learningRouteLog } from "./lib/route-log.js";

const logger = createLogger("learning-svc");
const PORT = parseInt(process.env.PORT || process.env.LEARNING_PORT || "3005", 10);

/**
 * Build the configured Fastify app without binding to a port. Exposed
 * so the api-client OpenAPI dump (`scripts/dump-openapi.mjs`) can mount
 * the same route surface and call `app.swagger()` without starting
 * background work or listening on a socket.
 */
export async function buildApp() {
  const db = createDb(process.env.DATABASE_URL ?? "");
  const app = Fastify({ logger: false });
  // onClose hooks run LIFO, so registering first ends the pool only after
  // every worker and subscription hook below has stopped. Without this the
  // idle pool holds the process open for PG_POOL_IDLE_TIMEOUT_SEC.
  app.addHook("onClose", async () => closeDb(db));

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "learning-svc");
  registerSafeErrorHandler(app, logger);

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Learning Service", version: "1.0.0" },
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
  // staging only with LEARNING_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("learning-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  registerHealthRoutes(app, db);
  registerAuthHook(app);
  registerSessionRoutes(app, db);
  registerSessionCoviewStreamRoutes(app, db);
  registerAssignmentRoutes(app, db);
  registerUsageRoutes(app, db);
  registerGovernanceRoutes(app, db);
  registerSurfaceRoutes(app, db);
  registerScratchPadRoutes(app, db);
  registerProgressRoutes(app, db);
  registerLessonShellRoutes(app, db);
  registerLessonShellSupportRoutes(app, db);
  // LS-3: the aivo.lesson.v1 studio format (LESSON_STUDIO_V1).
  registerLessonStudioRoutes(app, db);
  // Generated-lesson reserve: internal fill request + platform health view.
  registerLessonReserveRoutes(app, db);
  registerLessonEngagementEventRoutes(app, db);
  // P4 (D01): representation.v1 — offers, idempotent request, receipt, apply.
  registerLessonRepresentationRoutes(app, db);
  registerLessonShellExplanationRoutes(app, db);
  registerAdultOversightRoutes(app, db);
  registerTeacherTargetPreviewRoutes(app, db);
  // CC5 (S1): the planner's target for one learner and subject, for the web Today composer.
  registerInstructionalTargetInternalRoutes(app, db);
  // CC9 (S4): curriculum events withdraw reserve lessons the class has left.
  registerCurriculumEventInternalRoutes(app, db);
  // IX03 (B.12): taught vs labelled — this week's class objective per class / student.
  registerTeacherObjectiveCoverageRoutes(app, db);
  registerHolidayItemRoutes(app, db);
  registerAdaptiveRoutes(app, db);
  registerEntryCheckRoutes(app, db);
  registerConceptRoutes(app, db);
  registerMissionRoutes(app, db);
  registerContentVariantRoutes(app, db);
  registerLanguageCapabilityRoutes(app);
  registerSettlementRoutes(app, db);
  // F1 — learning-error correction incidents (docs/product-success/feature-contracts.md#f1).
  registerCorrectionRoutes(app, db);
  // abc-design §A — domain item bank governance + adult review queue.
  registerDomainItemRoutes(app, db);
  // K4 — Kindergarten progress projection over tutor-svc's K evidence + K3 reviews.
  registerKProgressRoutes(app, db);
  registerTaskSupportRoutes(app, db);
  // Complete Learning Experience E1–E4 (docs/learning-experience/). Each
  // family is behind its own default-off rollout flag (new work only).
  registerCoLearningRoutes(app, db);
  // Qualified human review of E1/E2 instructional content (master prompt §9).
  registerContentReviewRoutes(app, db);
  registerCrossDomainRoutes(app, db);
  registerProjectRoutes(app, db);
  registerPortfolioRoutes(app, db);
  registerClassroomLiveRoutes(app, db);
  registerOfflinePackageRoutes(app, db);
  registerEnrichmentRoutes(app, db);
  // Test-only fixture helpers (no-op unless LEARNING_TEST_MODE=1 with
  // FIXTURE_AUTH_TOKEN set, outside production).
  registerTestHelperRoutes(app, db);

  // Background sweepers and fleet-safe crons must not run inside test worker
  // processes (`NODE_ENV=test` or `node --test`'s `NODE_TEST_CONTEXT`): during
  // concurrent DB certification runs against a shared Postgres database,
  // per-suite `buildApp()` timers would otherwise drain outbox rows, claim
  // unfinished sessions, or hit another suite's stubbed `globalThis.fetch`.
  const inTestProcess =
    process.env.NODE_ENV === "test" || Boolean(process.env.NODE_TEST_CONTEXT);

  // Usage-ledger sweeper: expire overdue reservations and abandon stale
  // sessions so a closed laptop can't hold reserved minutes against a Free
  // learner's weekly pool for the rest of the week.
  if (db && !inTestProcess) {
    const sweep = () =>
      Promise.all([
        sweepExpiredUsage(db).catch((err: unknown) =>
          learningRouteLog.logger.warn({ err }, "usage-ledger sweep failed"),
        ),
        // Homework Helper meters that stopped beating without a pause or a
        // completion (a killed app) are closed; nothing is charged for the gap.
        sweepHomeworkHelperUsage(db).catch((err: unknown) =>
          learningRouteLog.logger.warn({ err }, "homework-helper sweep failed"),
        ),
      ]);
    const sweeper = setInterval(sweep, 60_000);
    sweeper.unref?.();
    app.addHook("onClose", async () => clearInterval(sweeper));
  }

  // Adaptive-evidence outbox drain (ADR 0011 Phase 8): deliver mastery
  // signals/observations to recommendation-svc + mastery-svc with service
  // auth, response inspection, bounded retry, dead-letter — fleet-safe via
  // the shared advisory-lock scheduler. The outbox row is written in the
  // completion path; this worker is the only sender.
  if (db && !inTestProcess) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const outboxHandle = startSafeCron({
      jobName: "learning-outbox-drain",
      periodMs: 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        const stats = await drainAdaptiveOutboxOnce(db, {
          sourceService: "learning-svc",
          log: learningRouteLog.logger,
          // BH-04: share requests resolve their adults and move state at
          // delivery time; every other row keeps the HTTP/JetStream path.
          deliver: learningOutboxDeliverer(db),
        });
        return {
          status: stats.deadLettered > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.delivered,
          failed: stats.retried + stats.deadLettered,
        };
      },
    });
    app.addHook("onClose", async () => outboxHandle.stop());
    app.get("/internal/outbox-backlog", async () => adaptiveOutboxBacklog(db, "learning-svc"));

    // Completion reconciler (F05): back-fill outbox rows + summaries a
    // COMPLETED lesson-shell session is missing (pre-atomic-completion
    // rows, or any future gap of the same shape). Idempotent by
    // construction — every write conflicts away on its deterministic key —
    // and fleet-safe via the same advisory-lock scheduler as the drain.
    const reconcileHandle = startSafeCron({
      jobName: "lesson-completion-reconcile",
      periodMs: 15 * 60 * 1000,
      tickIntervalMs: 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        const stats = await reconcileCompletedSessionsOnce(db, learningRouteLog.logger, { windowHours: 48 });
        const backfilled =
          stats.enqueuedSignals +
          stats.enqueuedObservations +
          stats.enqueuedFolds +
          stats.enqueuedScaffolds +
          stats.summariesInserted;
        return {
          status: stats.failed > 0 ? ("partial" as const) : ("ok" as const),
          sent: backfilled,
          failed: stats.failed,
        };
      },
    });
    app.addHook("onClose", async () => reconcileHandle.stop());
    app.get("/internal/completion-backlog", async () => completionBacklog(db, { windowHours: 48 }));

    // P04: claim FINISHED-BUT-UNCLAIMED lessons on the server (the final
    // verdict landed, the completion claim never committed — device killed
    // or signed out with it queued, the learner left the "still saving"
    // card, or the claim aborted). Same route, same atomic claim, same keys
    // as the client's completion; fleet-safe via the advisory-lock cron.
    const unclaimedHandle = startSafeCron({
      jobName: "lesson-unclaimed-completion-sweep",
      periodMs: 5 * 60 * 1000,
      tickIntervalMs: 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      // A refused sweeper identity (401/403) reports the pass FAILED, a
      // typed completion failure PARTIAL — never "ok" while nothing can land.
      run: async () =>
        unclaimedSweepOutcome(await claimUnclaimedFinishedSessionsOnce(app, db, learningRouteLog.logger, { graceMinutes: 15 })),
    });
    app.addHook("onClose", async () => unclaimedHandle.stop());

    // Generated-lesson reserve (services/lesson-reserve.ts). The nightly pass
    // fills every active learner/tutor pair, then every other subject each
    // active learner is entitled to, up to five lessons each, through the
    // prepare route itself (bounded per run); the sweep expires,
    // invalidates on version / mode / profile / artifact changes, releases
    // abandoned claims and re-measures the depth gauge. Both fleet-safe.
    const reserveNightlyHandle = startSafeCron({
      jobName: "lesson-reserve-nightly-fill",
      periodMs: 24 * 60 * 60 * 1000,
      tickIntervalMs: 15 * 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        const stats = await nightlyReserveFillOnce(app, db, { limit: 500 });
        return { status: stats.failed > 0 ? ("partial" as const) : ("ok" as const), sent: stats.filled, failed: stats.failed };
      },
    });
    app.addHook("onClose", async () => reserveNightlyHandle.stop());
    const reserveSweepHandle = startSafeCron({
      jobName: "lesson-reserve-sweep",
      periodMs: 15 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        const stats = await sweepReserveOnce(db, { learnerLimit: 200 });
        const invalidated = Object.values(stats.invalidated).reduce((a, b) => a + b, 0);
        return { status: "ok" as const, sent: stats.expired + invalidated + stats.released, failed: 0 };
      },
    });
    app.addHook("onClose", async () => reserveSweepHandle.stop());

    if (explainerVideoModeEnabled()) {
      const catalogOverviewHandle = startSafeCron({
        jobName: LESSON_OVERVIEW_CATALOG_PREWARM_JOB,
        periodMs: 24 * 60 * 60 * 1000,
        tickIntervalMs: 15 * 60 * 1000,
        lock: createDrizzleAdvisoryLock(dbAny),
        ledger: createDrizzleLedger(dbAny),
        log: learningRouteLog.logger as never,
        run: () => prewarmReviewedAuthoredOverviews(db),
      });
      app.addHook("onClose", async () => catalogOverviewHandle.stop());
    }

    // DV11 (audit I3): daily class objective status signals to
    // recommendation-svc for parent and teacher cards. Off unless
    // LEARNING_CLASS_OBJECTIVE_SIGNALS=on; see class-objective-signal-sweep.ts.
    if (classObjectiveSignalsEnabled()) {
      const classObjectiveSignalHandle = startSafeCron({
        jobName: CLASS_OBJECTIVE_SIGNAL_SWEEP_JOB,
        periodMs: 24 * 60 * 60 * 1000,
        tickIntervalMs: 15 * 60 * 1000,
        lock: createDrizzleAdvisoryLock(dbAny),
        ledger: createDrizzleLedger(dbAny),
        log: learningRouteLog.logger as never,
        run: async () => {
          const stats = await sweepClassObjectiveSignalsOnce(db, { log: learningRouteLog.logger });
          const failed = stats.failedClassrooms + stats.failedLearners;
          return { status: failed > 0 ? ("partial" as const) : ("ok" as const), sent: stats.emittedSignals, failed };
        },
      });
      app.addHook("onClose", async () => classObjectiveSignalHandle.stop());
    }

    // E2: physical deletion of project media queued by erasure, learner
    // deletes and rejected uploads (opaque keys only). Only a confirmed delete
    // or an already-absent object completes a task; failures back off and
    // exhaust into `review` (visible as a partial run in the cron ledger).
    const mediaDeletionHandle = startSafeCron({
      jobName: MEDIA_DELETION_DRAIN_JOB,
      periodMs: 5 * 60 * 1000,
      tickIntervalMs: 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        if (process.env.NODE_ENV === "production" && !isProjectMediaS3Configured()) {
          return { status: "ok" as const, sent: 0, failed: 0 };
        }
        const r = await drainMediaDeletionTasksOnce(db, defaultMediaStorage(), { limit: 200 });
        return {
          status: r.review > 0 ? ("partial" as const) : ("ok" as const),
          sent: r.deleted + r.absent,
          failed: r.retried + r.review,
        };
      },
    });
    app.addHook("onClose", async () => mediaDeletionHandle.stop());

    const scratchPadRetentionHandle = startSafeCron({
      jobName: SCRATCH_PAD_RETENTION_JOB,
      periodMs: SCRATCH_PAD_RETENTION_PERIOD_MS,
      tickIntervalMs: 5 * 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        const stats = await runScratchPadRetentionSweep(db, new Date(), process.env);
        if (stats.expired || stats.held || stats.skipped) {
          learningRouteLog.logger.info({ job: SCRATCH_PAD_RETENTION_JOB, ...stats }, "scratch-pad retention sweep");
        }
        return {
          status: stats.skipped > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.expired,
          failed: stats.skipped,
        };
      },
    });
    app.addHook("onClose", async () => scratchPadRetentionHandle.stop());

    // E2: rescan project media held in quarantine/ during temporary ClamAV
    // unavailability, promoting clean files to primary keys and purging infected ones.
    const quarantineRescanHandle = startSafeCron({
      jobName: PROJECT_MEDIA_QUARANTINE_RESCAN_JOB,
      periodMs: 2 * 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        if (process.env.NODE_ENV === "production" && !isProjectMediaS3Configured()) {
          return { status: "ok" as const, sent: 0, failed: 0 };
        }
        const r = await rescanQuarantinedProjectMediaOnce(
          db,
          defaultMediaStorage(),
          defaultMediaScanner(),
          { limit: 100 },
        );
        return {
          status: r.held > 0 ? ("partial" as const) : ("ok" as const),
          sent: r.promoted + r.rejected + r.erased,
          failed: r.held,
        };
      },
    });
    app.addHook("onClose", async () => quarantineRescanHandle.stop());

    // F1: drive pending correction jobs (recompute / reconcile) one pass per
    // tick — leased, checkpointed, resumable; a dead-lettered job stays
    // visible until an operator replays it.
    const correctionHandle = startSafeCron({
      jobName: "learning-correction-jobs",
      periodMs: 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: learningRouteLog.logger as never,
      run: async () => {
        const stats = await runPendingCorrectionJobsOnce(db);
        return { status: stats.failed > 0 ? ("partial" as const) : ("ok" as const), sent: stats.completed, failed: stats.failed };
      },
    });
    app.addHook("onClose", async () => correctionHandle.stop());
  }

  // Consumer side of the care-team revocation fan-out: drop a revoked member's
  // live co-view streams the moment family-svc publishes the event.
  // getRealtimeBus() stays OUTSIDE the try: in production it throws when the
  // NATS broker is unavailable, and that must crash boot rather than be
  // downgraded to the warn below (events would silently stop flowing).
  const bus = await getRealtimeBus();
  try {
    const offRevocations = await subscribeRelationshipRevocations(bus, learningRouteLog.logger);
    app.addHook("onClose", async () => {
      await offRevocations();
    });
  } catch (err) {
    learningRouteLog.logger.warn({ err }, "failed to subscribe to relationship revocations");
  }

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  // Generated-lesson certification gate (ADR 0014 Decision 6): an llm
  // lesson-script mode requires a sealed scorecard bound to this exact
  // image + prompt/model-policy versions. Violation: production/staging
  // refuses to start; dev logs and forces authored_only in-process.
  const lessonBoot = verifyLessonScorecardBoot(process.env, undefined, (msg) => logger.warn(msg));
  logger.info(
    `lesson script mode: ${lessonBoot.mode} (certification: ${lessonBoot.certification})`,
  );
  // What a learner gets, stated every boot: authored_only is "pending
  // certification, target llm_required" and a kill switch over an llm mode
  // is "paused" — neither is logged as an ordinary steady state.
  logger.info(describeLessonServing(lessonServingDecision(process.env)));

  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "learning-svc", app, beforeExit: () => app.close() });
  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Learning service listening on port ${PORT}`);
}

// Only auto-start when invoked as the entry module (not when imported
// by the api-client dump shim via `buildApp`).
const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  start().catch((err) => {
    logger.error(err, "Failed to start learning-svc");
    process.exit(1);
  });
}
