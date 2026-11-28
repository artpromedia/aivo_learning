import Fastify from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import rateLimit from "@fastify/rate-limit";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { installHomeworkSafetyPager } from "./lib/homework-safety-alert.js";
import { startRateLimitCleanup } from "@aivo/rate-limit";
import { registerHealthRoutes } from "./routes/health.js";
import { registerStoreRoutes } from "./routes/store.js";
import { registerChatRoutes } from "./routes/chat.js";
import { registerHomeworkRoutes } from "./routes/homework.js";
import { registerAnswerRequestRoutes } from "./routes/answer-requests.js";
import { registerCurriculumRoutes } from "./routes/curriculum.js";
import websocket from "@fastify/websocket";
import { registerSpeechBuddyRoutes } from "./routes/speechBuddy.js";
import { getRealtimeBus } from "./realtime/bus.js";
import { subscribeRelationshipRevocations } from "./realtime/relationship-consumer.js";
import { registerEfRoutes } from "./routes/ef.js";
import { registerTutorSessionRoutes } from "./routes/tutorSession.js";
import { registerAgentSessionRoutes } from "./routes/agentSession.js";
import { registerLearningPlanRoutes } from "./routes/learningPlan.js";
import { registerKLessonRoutes } from "./routes/kLessons.js";
import { registerAgentOpsRoutes } from "./routes/agentOps.js";
import { registerAgentAvailabilityRoute } from "./routes/agentAvailability.js";
import { registerTutorSurfaceRoutes } from "./routes/tutorSurface.js";
import { registerTutorAvailabilityRoutes } from "./routes/tutorAvailability.js";
import { registerTutorOpsStatusRoutes } from "./routes/tutorOpsStatus.js";
import { registerReceiptConfirmationRoute } from "./routes/receiptConfirmation.js";
import { registerTutorSurfaceSubmitRoute } from "./routes/surfaceSubmit.js";
import { registerInternalRepresentationRoutes } from "./routes/internalRepresentations.js";
import { registerInternalLessonPersonalizationRoutes } from "./routes/internalLessonPersonalization.js";
import { registerInternalCodeRunRoutes } from "./routes/internalCodeRuns.js";
import { registerTutorRecommendationCandidatesRoute } from "./routes/recommendationCandidates.js";
import { registerTestHelperRoutes } from "./routes/test-helpers.js";
import { registerAuthHook } from "./lib/tenant.js";
import { registerRaiGateway } from "./lib/rai-gateway.js";
import { TUTOR_OUTBOX_JOB, startTutorOutboxDrain, tutorOutboxDrainEnabled } from "./lib/outbox-drain.js";
import { K_PHOTO_RETENTION_JOB, startKPhotoRetentionSweep } from "./lib/k-photo-retention.js";
import { scratchPadKArtifactStore } from "./lib/k-artifact-storage.js";
import { verifyAgenticBootCertification } from "./certification/verify-scorecard.js";
import { assertTutorBootEnv } from "./boot-env.js";
import { registerTutorApiDocs } from "./lib/api-docs.js";
import { tutorRouteLog } from "./lib/route-log.js";

const logger = createLogger("tutor-svc");
const PORT = parseInt(process.env.PORT || process.env.TUTOR_PORT || "3006", 10);

export async function buildApp() {
  // IX03: production/staging pods must prove the aivo-enterprise-flags
  // ConfigMap mounted (AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS present and
  // boolean-shaped) before serving any child-facing reply. See boot-env.ts.
  assertTutorBootEnv();

  // Agentic-mode certification gate (mirror of ai-svc main.py): when
  // AIVO_FEATURE_TUTOR_AGENTIC_MODE is enabled, a sealed agent-eval
  // scorecard must be mounted (AGENT_SCORECARD_PATH) whose
  // tutorSvcImageDigest matches THIS image (AGENT_IMAGE_DIGEST) and whose
  // per-tutor status is "passed" for every tutor in AGENT_ENABLED_TUTORS.
  // Production/staging refuses to boot on any mismatch; dev logs and
  // disables the flag. No-op while the flag is off.
  verifyAgenticBootCertification();

  const db = createDb(process.env.DATABASE_URL ?? "");
  // 25 MB body limit (default is 1 MB): homework uploads carry a base64-encoded
  // photo of a worksheet, which routinely exceeds 1 MB → otherwise 413.
  const app = Fastify({ logger: false, bodyLimit: 26_214_400 });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "tutor-svc");

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());

  // Global rate limit: 120 req / minute per IP. Defends every route
  // (including the new EF partner endpoints) against amplification by
  // an authenticated caller. Individual routes still apply tighter
  // caps via their per-subject token buckets.
  await app.register(rateLimit, {
    max: 120,
    timeWindow: "1 minute",
  });

  // OpenAPI + Swagger UI at /docs: development/test only, staging only with
  // TUTOR_SVC_DOCS_ENABLED=1, never in production (red team 2026-11-04).
  await registerTutorApiDocs(app, { port: PORT });

  // WebSocket support is REQUIRED for the Speech Buddy stream endpoint.
  // We register it eagerly so a missing dependency or registration
  // failure aborts startup instead of degrading silently to HTTP-only.
  await app.register(websocket);

  registerHealthRoutes(app);
  registerAuthHook(app);
  // RAI policy enforcement: consults responsible-ai-svc before inference,
  // short-circuits opted-out tenants with a graceful fallback (Sprint 7).
  registerRaiGateway(app);
  registerStoreRoutes(app, db);
  registerChatRoutes(app, db);
  registerHomeworkRoutes(app, db);
  // IX03 (B.13): "asked for the answer n times; got guidance instead" — adult counts only.
  registerAnswerRequestRoutes(app, db);
  registerCurriculumRoutes(app, db);
  registerEfRoutes(app, db);
  registerTutorSessionRoutes(app, db);
  registerAgentSessionRoutes(app, db);
  // 14-Tutor Agentic Completeness: pre-session learning plans, the
  // server-authoritative replan, and post-session outcome records.
  registerLearningPlanRoutes(app, db);
  // K2/K5: kindergarten lesson sessions — deterministic authored K content
  // served step by step (server-scored), try-at-home tasks, and the
  // internal progress feed learning-svc's K projection reads.
  registerKLessonRoutes(app, db);
  // All-Tutors program: per-tutor ops (readiness matrix, pause/kill,
  // trace review) + the availability probe lesson-shell prepare consults.
  registerAgentOpsRoutes(app, db);
  registerAgentAvailabilityRoute(app, db);
  registerTutorSurfaceRoutes(app, db);
  registerTutorAvailabilityRoutes(app, db);
  registerTutorOpsStatusRoutes(app, db);
  registerReceiptConfirmationRoute(app, db);
  registerTutorSurfaceSubmitRoute(app, db);
  // P4 (D01): the ONE constraint engine for representation.v1 — learning-svc
  // delegates generation here (named internal service call) so interest
  // stop/pause/caution/fatigue are decided in exactly one place.
  registerInternalRepresentationRoutes(app, db);
  registerInternalLessonPersonalizationRoutes(app, db);
  // B10: assessed-code receipts for Pixel — learning-svc runs an item's
  // declared test cases through the real sandboxed runner here and scores
  // from the versioned receipt (fail-closed without CODE_RUNNER_MODE).
  registerInternalCodeRunRoutes(app, db);
  registerTutorRecommendationCandidatesRoute(app, db);
  await registerSpeechBuddyRoutes(app, db);
  // Test-only fixture helpers (no-op unless TUTOR_TEST_MODE=1 outside
  // production AND FIXTURE_AUTH_TOKEN is set; every request additionally
  // requires the x-fixture-auth header — see routes/test-helpers.ts).
  registerTestHelperRoutes(app, db);

  // Consumer side of the care-team revocation fan-out: drop a revoked user's
  // live channels (e.g. speech-buddy sockets) the moment family-svc publishes.
  // getRealtimeBus() stays OUTSIDE the try: in production it throws when the
  // NATS broker is unavailable, and that must crash boot rather than be
  // downgraded to the warn below (events would silently stop flowing).
  const bus = await getRealtimeBus();
  try {
    const offRevocations = await subscribeRelationshipRevocations(bus, tutorRouteLog.logger);
    app.addHook("onClose", async () => {
      await offRevocations();
    });
  } catch (err) {
    tutorRouteLog.logger.warn({ err }, "failed to subscribe to relationship revocations");
  }

  // Sweep expired rows from the shared distributed rate-limit table so it
  // cannot grow without bound (the EF write limiter lives in `rate_limits`).
  const stopRateLimitCleanup = startRateLimitCleanup(db, {
    onError: (err) => tutorRouteLog.logger.warn({ err }, "rate-limit cleanup sweep failed"),
  });
  app.addHook("onClose", async () => {
    stopRateLimitCleanup();
  });

  // IX04: deliver tutor-svc's transactional-outbox rows (the completion-only
  // LMS activity events the homework complete route enqueues) to
  // integration-svc. Not under NODE_ENV=test — suites drain explicitly with
  // drainTutorOutboxOnce.
  if (tutorOutboxDrainEnabled()) {
    const stopOutboxDrain = startTutorOutboxDrain(db, {
      info: (o, m) => logger.info(m ?? TUTOR_OUTBOX_JOB, o as Record<string, unknown>),
      warn: (o, m) => logger.warn(m ?? TUTOR_OUTBOX_JOB, o as Record<string, unknown>),
    });
    app.addHook("onClose", async () => {
      stopOutboxDrain();
    });
  }

  // R15 / R6: kindergarten photo retention (K_PHOTO_RETENTION_DAYS, default
  // 90) and the photo object deletion queue (guardian delete, expiry,
  // learner erasure). Fleet-safe via @aivo/scheduling's advisory lock +
  // ledger. Not under NODE_ENV=test — suites run runKPhotoRetentionSweep.
  if (tutorOutboxDrainEnabled()) {
    // The scheduler logs (msg, data) and the sweep logs (data, msg): accept both.
    const line = (a: unknown, b: unknown): [string, Record<string, unknown>] =>
      typeof a === "string" ? [a, (b ?? {}) as Record<string, unknown>] : [typeof b === "string" ? b : K_PHOTO_RETENTION_JOB, (a ?? {}) as Record<string, unknown>];
    const stopPhotoSweep = await startKPhotoRetentionSweep(db, scratchPadKArtifactStore(), {
      info: (a, b) => logger.info(...line(a, b)),
      error: (a, b) => logger.warn(...line(a, b)),
    });
    app.addHook("onClose", async () => {
      stopPhotoSweep();
    });
  }

  return app;
}

async function start() {
  const app = await buildApp();
  const { client } = await bootstrapOpsAlerts({ service: "tutor-svc", app, beforeExit: () => app.close() });
  installHomeworkSafetyPager(client);

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Tutor service listening on port ${PORT}`);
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
    logger.error(err, "Failed to start tutor-svc");
    process.exit(1);
  });
}
