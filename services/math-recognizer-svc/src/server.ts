import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { resolveMathProvider, resolutionForInjected } from "./services/provider-registry.js";
import { registerRecognizeRoutes } from "./routes/recognize.js";
import { registerCapabilityRoutes } from "./routes/capabilities.js";
import type { MathRecognizerProvider } from "./services/provider-interface.js";

const logger = createLogger("math-recognizer-svc");

export interface BuildAppOptions {
  provider?: MathRecognizerProvider;
  skipAuth?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  // Env-driven provider selection (MATH_RECOGNIZER_PROVIDER). Today only the
  // deterministic rule-based fallback is registered; an unregistered value
  // resolves to an unbound provider and the recognize route fails closed
  // with 503 rather than silently substituting the fallback.
  const resolution = options.provider
    ? resolutionForInjected(options.provider)
    : resolveMathProvider();
  if (!resolution.provider) {
    logger.warn(
      `MATH_RECOGNIZER_PROVIDER="${resolution.requested}" is not a registered provider; ` +
        "recognition will respond 503 unavailable",
    );
  }
  registerObservabilityPlugin(app, "math-recognizer-svc");
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "math-recognizer-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "math-recognizer-svc" });
  }
  registerRecognizeRoutes(app, resolution);
  registerCapabilityRoutes(app, resolution);
  return app;
}
