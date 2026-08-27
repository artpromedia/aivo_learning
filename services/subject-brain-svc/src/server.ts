import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { registerSubjectContextRoutes } from "./routes/subject-context.js";
import { registerSkillGraphRoutes } from "./routes/skill-graph.js";
import { registerMisconceptionRoutes } from "./routes/misconceptions.js";
import { DrizzleMisconceptionRepository, type MisconceptionRepository } from "./services/misconception-repository.js";

const logger = createLogger("subject-brain-svc");

export interface BuildAppOptions {
  skipAuth?: boolean;
  /**
   * Inject the misconception-lifecycle repository (tests). Defaults to a
   * Postgres-backed repository (`@aivo/db`'s canonical adaptive schema)
   * when `DATABASE_URL` is set; when unset, the misconception routes
   * respond 503 rather than fabricating persistence — subject-brain-svc's
   * other routes stay fully DB-free.
   */
  misconceptionRepository?: MisconceptionRepository;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "subject-brain-svc");
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "subject-brain-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "subject-brain-svc" });
  }
  const misconceptionRepository =
    options.misconceptionRepository ??
    (process.env.DATABASE_URL ? new DrizzleMisconceptionRepository(createDb(process.env.DATABASE_URL)) : undefined);
  registerSubjectContextRoutes(app, { misconceptionRepository });
  registerSkillGraphRoutes(app);
  registerMisconceptionRoutes(app, { repository: misconceptionRepository });
  return app;
}
