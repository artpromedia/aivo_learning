import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { RuleBasedMathRecognizer } from "./services/rule-based-recognizer.js";
import { registerRecognizeRoutes } from "./routes/recognize.js";
import type { MathRecognizerProvider } from "./services/provider-interface.js";

const logger = createLogger("math-recognizer-svc");

export interface BuildAppOptions {
  provider?: MathRecognizerProvider;
  skipAuth?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const provider = options.provider ?? new RuleBasedMathRecognizer();
  registerObservabilityPlugin(app, "math-recognizer-svc");
  // Fail-closed CORS (shared policy): explicit CORS_ORIGINS allowlist wins;
  // dev reflects for local tooling; production/staging falls back to APP_URL
  // or serves no cross-origin access at all. Never `origin: true` in prod.
  const corsPolicy = resolveCorsOrigins();
  await app.register(cors, { origin: corsPolicy.origin, credentials: true });
  logger.info({ source: corsPolicy.source }, "CORS origin policy resolved");
  registerEnterpriseHealth(app, "math-recognizer-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "math-recognizer-svc" });
  }
  registerRecognizeRoutes(app, provider);
  return app;
}
