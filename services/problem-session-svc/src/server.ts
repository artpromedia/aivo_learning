import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import {
  InMemoryProblemSessionStore,
  type ProblemSessionStore,
} from "./services/problem-session-store.js";
import { registerSessionRoutes } from "./routes/sessions.js";
import { registerEventRoutes } from "./routes/events.js";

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
  await app.register(cors, { origin: true, credentials: true });

  app.get("/healthz", async () => ({ status: "ok", service: "problem-session-svc" }));

  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "problem-session-svc" });
  }

  registerSessionRoutes(app, store, db);
  registerEventRoutes(app, store, db);

  return app;
}
