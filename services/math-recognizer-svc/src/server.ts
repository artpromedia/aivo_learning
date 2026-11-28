import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { DEFAULT_PUBLIC_PATHS, registerEnterpriseAuthHook, registerEnterpriseHealth, registerGovernanceSubscriber } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { resolveMathProvider, resolutionForInjected } from "./services/provider-registry.js";
import { registerRecognizeRoutes } from "./routes/recognize.js";
import { registerCapabilityRoutes } from "./routes/capabilities.js";
import type { MathRecognizerProvider } from "./services/provider-interface.js";
import { resolveHandwritingReader, type HandwritingResolution } from "./services/handwriting-provider.js";

const logger = createLogger("math-recognizer-svc");

export interface BuildAppOptions {
  provider?: MathRecognizerProvider;
  skipAuth?: boolean;
  /** Owned handwriting reader slot (AIVO_HANDWRITING_PROVIDER); injected by tests. */
  handwriting?: HandwritingResolution;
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
    registerEnterpriseAuthHook(app, { sourceService: "math-recognizer-svc", skipPaths: [...DEFAULT_PUBLIC_PATHS, "/__governance/erase", "/__governance/export"] });
  }
  // The built-in rule-based recognizer has no database, disk cache or remote
  // model. Injected/future providers must supply their own privacy evidence.
  const stateless = () => {
    if (resolution.source === "injected" || resolution.requested !== "rule-based" || !resolution.provider)
      throw new Error("recognition_provider_confirmation_required");
    return { counts: { retained_recognition_inputs: 0 }, bundle: {} };
  };
  registerGovernanceSubscriber(app, { service: "math-recognizer-svc", erase: stateless, export: stateless });
  // Off by default everywhere (AIVO_HANDWRITING_PROVIDER=none): the read
  // route then answers not_available. The reader keeps no state of its own.
  const handwriting = options.handwriting ?? resolveHandwritingReader();
  registerRecognizeRoutes(app, resolution, handwriting);
  registerCapabilityRoutes(app, resolution, handwriting);
  return app;
}
