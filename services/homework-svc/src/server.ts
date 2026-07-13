import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import rateLimit from "@fastify/rate-limit";
import { createDb } from "@aivo/db";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { registerHomeworkSessionRoutes } from "./routes/homework-sessions.js";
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
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "homework-svc");
  // Fail-closed CORS (shared policy): explicit CORS_ORIGINS allowlist wins;
  // dev reflects for local tooling; production/staging falls back to APP_URL
  // or serves no cross-origin access at all. Never `origin: true` in prod.
  const corsPolicy = resolveCorsOrigins();
  await app.register(cors, { origin: corsPolicy.origin, credentials: true });
  logger.info({ source: corsPolicy.source }, "CORS origin policy resolved");
  // Global rate limit, matching tutor-svc: 120 req / minute per IP. The OCR
  // upload route accepts large base64 payloads, and session endpoints write
  // rows per call — neither should be an unthrottled amplification surface
  // just because the caller holds a valid token.
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  registerEnterpriseHealth(app, "homework-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "homework-svc" });
  }

  const db = options.db ?? (process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null);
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
  return app;
}
