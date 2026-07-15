import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { registerAnalyzeRoutes } from "./routes/analyze.js";

const logger = createLogger("science-solver-svc");

export interface BuildAppOptions {
  skipAuth?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "science-solver-svc");
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "science-solver-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "science-solver-svc" });
  }
  registerAnalyzeRoutes(app);
  return app;
}
