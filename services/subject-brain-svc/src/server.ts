import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { registerSubjectContextRoutes } from "./routes/subject-context.js";
import { registerSkillGraphRoutes } from "./routes/skill-graph.js";

const logger = createLogger("subject-brain-svc");

export interface BuildAppOptions {
  skipAuth?: boolean;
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
  registerSubjectContextRoutes(app);
  registerSkillGraphRoutes(app);
  return app;
}
