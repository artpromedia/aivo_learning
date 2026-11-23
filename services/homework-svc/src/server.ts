import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import rateLimit from "@fastify/rate-limit";
import { corsPluginOptions } from "@aivo/security";
import { createDb } from "@aivo/db";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin, registerSafeErrorHandler } from "@aivo/observability";
import { registerHomeworkSessionRoutes } from "./routes/homework-sessions.js";
import { startHomeworkOutboxDrain } from "./lib/outbox-drain.js";
import { registerUploadRoutes } from "./routes/uploads.js";
import { type HomeworkOcrProvider } from "./services/homework-ocr.js";
import { defaultOcrOrchestrator } from "./services/ocr/orchestrator.js";
import { registerConfiguredEngines } from "./services/ocr/engines/index.js";
import { homeworkRouteLog } from "./lib/route-log.js";
import { homeworkHelperGateFor, type HomeworkHelperGate } from "./lib/homework-helper.js";

const logger = createLogger("homework-svc");

export interface BuildAppOptions {
  ocrProvider?: HomeworkOcrProvider;
  skipAuth?: boolean;
  /** Optional drizzle client. When provided (or DATABASE_URL is set),
   *  every session-start writes a row to homework_assignments +
   *  homework_sessions so the practice session survives restart and
   *  is queryable by sibling services. Without it, sessions stay
   *  in-memory only — acceptable for tests, refused in production. */
  db?: any;
  /**
   * The Homework Helper gate (plan + monthly allowance). Defaults to the real
   * gate over `db`. Hermetic route tests that stub the database inject
   * `permissiveHomeworkHelperGate`; nothing else should.
   */
  homeworkHelperGate?: HomeworkHelperGate;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "homework-svc");
  registerSafeErrorHandler(app, logger);
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  // Global rate limit, matching tutor-svc: 120 req / minute per IP. The OCR
  // upload route accepts large base64 payloads, and session endpoints write
  // rows per call — neither should be an unthrottled amplification surface
  // just because the caller holds a valid token.
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  registerEnterpriseHealth(app, "homework-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "homework-svc" });
  }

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
  if (!db && process.env.NODE_ENV === "production") {
    throw new Error(
      "homework-svc: DATABASE_URL required in production. In-memory-only " +
        "sessions are forbidden because they vanish on restart and break " +
        "compliance audits.",
    );
  }

  const homeworkHelperGate = options.homeworkHelperGate ?? homeworkHelperGateFor(db);
  registerHomeworkSessionRoutes(app, db, undefined, homeworkHelperGate);
  // Default to the multi-provider OCR orchestrator (handles text today; the only
  // image engine — opt-in local Tesseract, HW-D1 — registers against it via env,
  // see services/ocr/engines/index.ts). A caller may still inject any HomeworkOcrProvider.
  if (!options.ocrProvider) {
    // Register whichever real OCR engines have credentials/opt-in in this env.
    // Idempotent (replace-by-name), so safe to call once per app build. Logs the
    // active engines so a deploy can confirm local OCR is wired (empty = text-only).
    const engines = registerConfiguredEngines(defaultOcrOrchestrator);
    if (engines.length > 0) {
      homeworkRouteLog.logger.info({ engines }, "homework-svc: OCR engines registered");
    }
  }
  registerUploadRoutes(app, options.ocrProvider ?? defaultOcrOrchestrator, db, homeworkHelperGate);

  // IX04: deliver this service's transactional-outbox rows (the
  // completion-only LMS activity events) to integration-svc. Not in tests —
  // suites drain explicitly with drainHomeworkOutboxOnce.
  if (db && process.env.NODE_ENV !== "test") {
    const stopDrain = startHomeworkOutboxDrain(db, {
      info: (o, m) => logger.info(m ?? "homework-outbox-drain", o as Record<string, unknown>),
      warn: (o, m) => logger.warn(m ?? "homework-outbox-drain", o as Record<string, unknown>),
    });
    app.addHook("onClose", async () => stopDrain());
  }
  return app;
}
