import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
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
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "math-recognizer-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "math-recognizer-svc" });
  }
  registerRecognizeRoutes(app, provider);
  return app;
}
