import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import {
  InMemoryProblemSessionStore,
  type ProblemSessionStore,
} from "./services/problem-session-store.js";
import { registerSessionRoutes } from "./routes/sessions.js";
import { registerEventRoutes } from "./routes/events.js";

const logger = createLogger("problem-session-svc");

export interface BuildAppOptions {
  store?: ProblemSessionStore;
  /** When true, skip auth hook (used by unit tests). */
  skipAuth?: boolean;
  /**
   * Optional drizzle client. Required for the per-learner scope check on
   * routes that accept tenantId/learnerId/problemSessionId from caller
   * input. When not provided (in-process tests), the scope helpers return
   * 503 so the guard is never silently dropped.
   */
  db?: any;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const store = options.store ?? new InMemoryProblemSessionStore();
  const db = options.db ?? null;

  registerObservabilityPlugin(app, "problem-session-svc");
  // Fail-closed CORS (shared policy): explicit CORS_ORIGINS allowlist wins;
  // dev reflects for local tooling; production/staging falls back to APP_URL
  // or serves no cross-origin access at all. Never `origin: true` in prod.
  const corsPolicy = resolveCorsOrigins();
  await app.register(cors, { origin: corsPolicy.origin, credentials: true });
  logger.info({ source: corsPolicy.source }, "CORS origin policy resolved");

  registerEnterpriseHealth(app, "problem-session-svc");

  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "problem-session-svc" });
  }

  registerSessionRoutes(app, store, db);
  registerEventRoutes(app, store, db);

  return app;
}
