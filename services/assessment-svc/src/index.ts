import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { adaptiveOutboxBacklog, createDb, drainAdaptiveOutboxOnce } from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
} from "@aivo/scheduling";
import { assertBootEnv, corsPluginOptions, registerActiveRoleHook, matchesLegacyInternalSecret } from "@aivo/security";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { deliverAssessmentOutboxRow } from "./services/outbox-delivery.js";
import { bootEnvContract } from "./boot-env.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerParentAssessmentRoutes } from "./routes/parent-assessment.js";
import { registerParentInsightRoutes } from "./routes/parent-insights.js";
import { registerTeacherAssessmentRoutes } from "./routes/teacher-assessment.js";
import { registerTherapistAssessmentRoutes } from "./routes/therapist-assessment.js";
import { registerAssessmentRoutes } from "./routes/assessments.js";
import { registerIepRoutes } from "./routes/iep.js";
import { registerLegacyIepWriteGate } from "./lib/iep-cutover.js";
import { registerIepDocumentRoutes } from "./routes/iep-documents.js";
import { registerAssessmentGovernanceRoutes } from "./routes/governance.js";
import { runIepDocumentRetentionOnce } from "./jobs/iep-document-retention.js";
import {
  reconcileUnfinalizedBaselinesOnce,
  unfinalizedBaselineBacklog,
} from "./jobs/baseline-finalize-reconciliation.js";
import { reconcileCanonicalCompletionOutbox } from "./jobs/canonical-completion-reconciliation.js";
import { registerIepEvaluationRoutes } from "./routes/iep-evaluations.js";
import { registerIepAuthoringRoutes } from "./routes/iep-authoring.js";
import { registerIepCollabRoutes } from "./routes/iep-collab.js";
import { registerIepUpdatesRoutes, checkReviewReminders } from "./routes/iep-updates.js";
import { registerIepParentShareRoutes } from "./routes/iep-parent-share.js";
import { registerLearnerBaselineRoutes } from "./routes/learner-baseline.js";
import { registerLearnerProfileRoutes } from "./routes/learner-profile.js";
import { registerLearnerAdaptiveProfileRoutes } from "./routes/learner-adaptive-profile.js";
import { registerFamilyLearningProfileRoutes } from "./routes/family-learning-profile.js";
import { registerCareTeamLearningProfileRoutes } from "./routes/care-team-learning-profile.js";
import { AUTHORIZATION_UNAVAILABLE_BODY, AuthorizationUnavailableError } from "./lib/profile-read-authorization.js";
import { registerPrelearnerRoutes } from "./routes/prelearner.js";
import { registerDiscoveryServingRoute } from "./routes/discovery-serving.js";
import { registerDiscoveryPlayerRoutes } from "./routes/discovery-player.js";
import { registerBaselineRunRoutes, configuredServingEstimator } from "./routes/baseline-run.js";
import { loadPinnedScaleArtifacts, scaleArtifactBootSummary } from "./services/scale-artifacts.js";
import { registerBaselineRequirementRoutes } from "./routes/baseline-requirements.js";
import { registerBaselineCoverageRoutes } from "./routes/baseline-coverage.js";
import { registerOnboardingProjectionRoutes } from "./routes/onboarding-projection.js";
import { registerBaselinePolicyTemplateRoutes } from "./routes/baseline-policy-templates.js";
import { registerBaselinePolicyExceptionRoutes } from "./routes/baseline-policy-exceptions.js";
import { verifyAssessmentScorecardBoot } from "./services/baseline-item-mode.js";
import { registerSensoryProfileRoutes } from "./routes/sensory-profile.js";
import { registerAccessibilityPreferencesRoutes } from "./routes/accessibility-preferences.js";
import { registerPrekObservationRoutes } from "./routes/prek-observations.js";
import { registerBaselineAccessModeRoutes } from "./routes/baseline-access-modes.js";
import { registerSpeechEducationalProbeRoutes } from "./routes/speech-educational-probes.js";
import { registerIepAccommodationsInternalRoutes } from "./routes/iep-accommodations-internal.js";
import { assessmentRouteLog } from "./lib/route-log.js";

const logger = createLogger("assessment-svc");
const PORT = parseInt(process.env.PORT || process.env.ASSESSMENT_PORT || "3012", 10);

export async function buildApp(db = createDb(process.env.DATABASE_URL ?? "")) {
  const app = Fastify({ logger: false });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "assessment-svc");

  // Surface unhandled errors. Without this, `Fastify({ logger: false })`
  // silently 500s and the stack disappears.
  app.setErrorHandler((err: any, req: any, reply: any) => {
    logger.error("request_error", {
      method: req.method,
      path: req.routeOptions?.url ?? req.url,
      request_id: req.requestId,
      err_message: err?.message,
      err_name: err?.name,
      err_code: err?.code,
      stack: err?.stack,
      cause_message: err?.cause?.message,
      cause_name: err?.cause?.name,
      cause_code: err?.cause?.code,
      cause_detail: err?.cause?.detail,
      cause_hint: err?.cause?.hint,
      cause_position: err?.cause?.position,
      cause_where: err?.cause?.where,
      cause_table: err?.cause?.table,
      cause_column: err?.cause?.column,
      cause_dataType: err?.cause?.dataType,
      cause_constraint: err?.cause?.constraint,
      cause_stack: err?.cause?.stack,
    });
    // A learner-access decision the policy engine could not make: the
    // designed retryable 503 (contract §7), in the same shape the profile
    // read surfaces send.
    if (err instanceof AuthorizationUnavailableError) {
      return reply.status(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
    }
    const status = err?.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    // A server error never echoes its message to the caller: a database
    // driver error's message is the failed query WITH its parameters (for a
    // baseline write, the learner's serialized run state). Client errors
    // (validation, typed refusals thrown with a 4xx statusCode) keep theirs.
    if (status >= 500) return reply.status(status).send({ error: "Internal Server Error" });
    reply.status(status).send({ error: err?.message ?? "Internal Server Error" });
  });

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());

  // IEP PDF intake — bound the request size to 10 MB so an oversized
  // upload is rejected at the framework boundary rather than buffered
  // into memory by the route handler.
  await app.register(multipart, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });

  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Assessment Service", version: "1.0.0" },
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
  // staging only with ASSESSMENT_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("assessment-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  app.decorate("db", db);

  // ADR 0020 — enforce the `x-aivo-active-role` header (hint, never a grant)
  // against the caller's token. No-op when the header is absent.
  registerActiveRoleHook(app);

  await registerHealthRoutes(app);
  await registerParentAssessmentRoutes(app);
  await registerParentInsightRoutes(app);
  await registerTeacherAssessmentRoutes(app);
  await registerTherapistAssessmentRoutes(app);
  await registerAssessmentRoutes(app);
  // Design handoff S8 / red-team P0-09: once a tenant has cut over to the
  // canonical plane, every legacy IEP WRITER below (drafts, goals, services,
  // team, comments, revisions, signatures, notes, reports, amendments, parent
  // share links) answers a typed 410 with the canonical route hint. Reads
  // and evaluation evidence are untouched.
  registerLegacyIepWriteGate(app, db);
  await registerIepRoutes(app);
  await registerIepDocumentRoutes(app);
  registerAssessmentGovernanceRoutes(app);
  await registerIepEvaluationRoutes(app);
  await registerIepAuthoringRoutes(app);
  await registerIepCollabRoutes(app);
  await registerIepUpdatesRoutes(app);
  await registerIepParentShareRoutes(app);
  await registerLearnerBaselineRoutes(app);
  await registerLearnerProfileRoutes(app);
  await registerLearnerAdaptiveProfileRoutes(app);
  await registerFamilyLearningProfileRoutes(app);
  await registerCareTeamLearningProfileRoutes(app);
  registerPrelearnerRoutes(app);
  await registerBaselineRunRoutes(app);
  registerDiscoveryPlayerRoutes(app);
  await registerDiscoveryServingRoute(app);
  await registerBaselineRequirementRoutes(app);
  // Onboarding decision 5: learning-svc asks whether the bank can measure a
  // grade before it sends a child to a baseline that cannot start.
  await registerBaselineCoverageRoutes(app);
  await registerOnboardingProjectionRoutes(app);
  await registerBaselinePolicyTemplateRoutes(app);
  await registerBaselinePolicyExceptionRoutes(app);
  await registerSensoryProfileRoutes(app);
  await registerAccessibilityPreferencesRoutes(app);
  await registerPrekObservationRoutes(app);
  await registerBaselineAccessModeRoutes(app);
  // B10: Speech Discovery educational communication probes (source
  // educational_probe) with a specialist-review queue; provenance is
  // reported separately from the governed clinical source.
  await registerSpeechEducationalProbeRoutes(app);
  await registerIepAccommodationsInternalRoutes(app);

  // Outbox observability: backlog depth + oldest undelivered age. Internal
  // surface — requires the service token, and fails closed (503) when none
  // is configured (X8: it used to skip the check and answer anyone).
  app.get("/internal/outbox-backlog", async (req: any, reply: any) => {
    const token = process.env.INTERNAL_SERVICE_TOKEN;
    if (!token) {
      return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
    }
    if (!matchesLegacyInternalSecret(req.headers["x-service-token"], token)) {
      return reply.status(401).send({ error: "service token required" });
    }
    const [outbox, unfinalized] = await Promise.all([
      adaptiveOutboxBacklog(db, "assessment-svc"),
      unfinalizedBaselineBacklog(db),
    ]);
    return { ...outbox, unfinalizedBaselines: unfinalized };
  });

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  // AIVO_BASELINE_ITEM_MODE + certification gate (ADR 0014 Decision 5):
  // unknown mode or an uncertified llm mode refuses to boot in
  // production/staging; dev logs and forces reviewed_bank in-process.
  verifyAssessmentScorecardBoot(process.env, undefined, (msg) => logger.warn(msg));

  // Serving-estimator decision (GL-A5-3): recorded at boot so operators can
  // confirm the effective estimator; anything but an explicit "posterior"
  // serves the default SGD walk (see AIVO_BASELINE_ESTIMATOR runbook entry).
  logger.info(`baseline serving estimator: ${configuredServingEstimator()}`);

  const db = createDb(process.env.DATABASE_URL ?? "");
  const app = await buildApp(db);

  // Calibration-artifact pins (AIVO_SCALE_ARTIFACT_PINS, contract §5.8):
  // loaded, digest-verified and validated once per process; the boot line
  // names each pin and the reason codes of any refusal (configuration only,
  // no learner data). A refused / absent pin means band output, never a
  // failed boot or a failed baseline.
  logger.info(
    `baseline scale artifacts: ${JSON.stringify(scaleArtifactBootSummary(await loadPinnedScaleArtifacts(db)))}`,
  );

  await bootstrapOpsAlerts({ service: "assessment-svc", app, beforeExit: () => app.close() });

  // Care-team readiness outbox drain (ADR 0014): deliver baseline.* /
  // assessment.* events to brain-svc's internal readiness-recheck route and
  // comms-svc's parent-notification route with service auth, bounded retry,
  // and dead-letter — fleet-safe via the shared advisory-lock scheduler
  // (same pattern as learning-svc). Started when EITHER downstream is
  // configured; rows for an unconfigured audience stay durably queued.
  // IX04: INTEGRATION_SVC_URL (LMS activity events) also starts it, and so
  // does NATS_URL (event-spine rows such as assessment.baseline.completed).
  if (
    process.env.NODE_ENV !== "test" &&
    (process.env.BRAIN_SVC_URL ||
      process.env.COMMS_SVC_URL ||
      process.env.INTEGRATION_SVC_URL ||
      process.env.NATS_URL)
  ) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const outboxHandle = startSafeCron({
      jobName: "assessment-outbox-drain",
      periodMs: 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: assessmentRouteLog.logger as never,
      run: async () => {
        const stats = await drainAdaptiveOutboxOnce(db, {
          sourceService: "assessment-svc",
          log: assessmentRouteLog.logger,
          deliver: deliverAssessmentOutboxRow,
        });
        return {
          status: stats.deadLettered > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.delivered,
          failed: stats.retried + stats.deadLettered,
        };
      },
    });
    app.addHook("onClose", async () => outboxHandle.stop());
  }

  // Baseline finalize reconciliation (red-team AIVO P0 §I): every 5 minutes,
  // fleet-safe via the shared advisory-lock scheduler, retry
  // completed-but-unfinalized baseline sessions through the SAME idempotent
  // finalizer the route uses. Readiness policy is re-checked per session;
  // answers are never re-scored; duplicate revisions are impossible (an
  // already-finalized session replays). Sessions younger than the grace
  // window are left to the client's own retry.
  if (process.env.NODE_ENV !== "test") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const reconcileHandle = startSafeCron({
      jobName: "baseline-finalize-reconcile",
      periodMs: 5 * 60 * 1000,
      tickIntervalMs: 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: assessmentRouteLog.logger as never,
      run: async () => {
        const stats = await reconcileUnfinalizedBaselinesOnce(db, assessmentRouteLog.logger, {
          estimator: configuredServingEstimator(),
        });
        return {
          status: stats.failed > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.finalized + stats.alreadyFinalized,
          failed: stats.failed,
        };
      },
    });
    app.addHook("onClose", async () => reconcileHandle.stop());
  }

  // Canonical-completion outbox reconciliation (BD-1 item 5): every 10
  // minutes, fleet-safe via the shared advisory-lock scheduler, enqueue the
  // assessment.canonical_completed outbox rows for any completed canonical
  // assessment that has none (rows written before the transactional move, or
  // by a path that failed after commit) and recompute the affected learners'
  // readiness. Idempotent on the outbox key; announces only on a real flip.
  if (process.env.NODE_ENV !== "test") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const canonicalReconcileHandle = startSafeCron({
      jobName: "canonical-completion-outbox-reconcile",
      periodMs: 10 * 60 * 1000,
      tickIntervalMs: 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: assessmentRouteLog.logger as never,
      run: async () => {
        const stats = await reconcileCanonicalCompletionOutbox(db, assessmentRouteLog.logger);
        return {
          status: stats.failed > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.enqueued,
          failed: stats.failed,
        };
      },
    });
    app.addHook("onClose", async () => canonicalReconcileHandle.stop());
  }

  // IEP source-document retention (WS7): hourly, fleet-safe via the shared
  // advisory-lock scheduler — transient_delete documents purge once their
  // review is finalized, retain_30d documents purge past retain_until,
  // legal_hold rows are skipped. Same startSafeCron pattern as the outbox.
  if (process.env.NODE_ENV !== "test") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const retentionHandle = startSafeCron({
      jobName: "iep-document-retention",
      periodMs: 60 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: assessmentRouteLog.logger as never,
      run: async () => {
        const stats = await runIepDocumentRetentionOnce(db);
        return {
          status: stats.errors > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.deleted,
          failed: stats.errors,
        };
      },
    });
    app.addHook("onClose", async () => retentionHandle.stop());
  }

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Assessment service listening on port ${PORT}`);

  // Phase D — fire annual review reminders (90/60/30 days). Once on boot
  // (catches anything missed while the service was down) and then daily.
  // Idempotent at the row level, so multiple instances racing is safe.
  setTimeout(() => {
    checkReviewReminders(db).catch((err) =>
      logger.error("Initial reminder run failed", { err: err?.message || String(err) }),
    );
  }, 30_000);
  setInterval(
    () => {
      checkReviewReminders(db).catch((err) =>
        logger.error("Daily reminder run failed", { err: err?.message || String(err) }),
      );
    },
    24 * 60 * 60 * 1000,
  );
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
    logger.error("Failed to start assessment-svc", { err: err?.message || String(err) });
    process.exit(1);
  });
}
