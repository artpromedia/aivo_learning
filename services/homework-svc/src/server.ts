import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import rateLimit from "@fastify/rate-limit";
import { corsPluginOptions, trustedProxySetting, verifyJWT } from "@aivo/security";
import { BEARER_AUDIENCE } from "./lib/bearer-audience.js";
import {
  closeRateLimitRedisOnShutdown,
  createRateLimitRedis,
  sharedRateLimitOptions,
  type VerifyBearer,
} from "@aivo/rate-limit/fastify";
import { createDb } from "@aivo/db";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin, registerSafeErrorHandler } from "@aivo/observability";
import { registerHomeworkSessionRoutes } from "./routes/homework-sessions.js";
import { startHomeworkOutboxDrain } from "./lib/outbox-drain.js";
import { registerUploadRoutes } from "./routes/uploads.js";
import { type HomeworkOcrProvider } from "./services/homework-ocr.js";
import { defaultOcrOrchestrator } from "./services/ocr/orchestrator.js";
import { registerConfiguredEngines } from "./services/ocr/engines/index.js";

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
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  // SEC-2: X-Forwarded-For is honoured only from TRUSTED_PROXY_CIDRS (unset → trust none).
  const app = Fastify({ logger: false, trustProxy: trustedProxySetting("HOMEWORK_TRUSTED_PROXY_CIDRS") });
  registerObservabilityPlugin(app, "homework-svc");
  registerSafeErrorHandler(app, logger);
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  // Global rate limit, matching tutor-svc: 120 req / minute per verified
  // principal (client IP when unauthenticated). The OCR upload route accepts
  // large base64 payloads, and session endpoints write rows per call —
  // neither should be an unthrottled amplification surface just because the
  // caller holds a valid token. Redis-backed and shared by every replica
  // when REDIS_URL is set (SEC-2).
  const rateLimitRedis = createRateLimitRedis();
  closeRateLimitRedisOnShutdown(app, rateLimitRedis);
  await app.register(
    rateLimit,
    sharedRateLimitOptions({
      max: 120,
      timeWindow: "1 minute",
      verify: (async (token: string) => verifyJWT(token, { audience: BEARER_AUDIENCE })) as unknown as VerifyBearer,
      redis: rateLimitRedis,
      nameSpace: "rl:homework-svc:",
      onDegraded: (err) => logger.warn("rate_limit.store_degraded", { err: String(err) }),
    }) as any,
  );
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

  registerHomeworkSessionRoutes(app, db);
  // Default to the multi-provider OCR orchestrator (handles text today; cloud image
  // engines — Vision/Textract/Tesseract — register against it via env, see
  // services/ocr/orchestrator.ts). A caller may still inject any HomeworkOcrProvider.
  if (!options.ocrProvider) {
    // Register whichever real OCR engines have credentials/opt-in in this env.
    // Idempotent (replace-by-name), so safe to call once per app build. Logs the
    // active engines so a deploy can confirm cloud OCR is wired (empty = text-only).
    const engines = registerConfiguredEngines(defaultOcrOrchestrator);
    if (engines.length > 0) {
      app.log.info({ engines }, "homework-svc: OCR engines registered");
    }
  }
  registerUploadRoutes(app, options.ocrProvider ?? defaultOcrOrchestrator, db);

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
