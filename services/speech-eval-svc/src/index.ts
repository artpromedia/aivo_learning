import Fastify from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { assertBootEnv, corsPluginOptions } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerEvaluateRoute } from "./routes/evaluate.js";
import { getAsrProvider } from "./services/asr-provider.js";

const logger = createLogger("speech-eval-svc");
const PORT = parseInt(process.env.PORT || process.env.SPEECH_EVAL_PORT || "3080", 10);

/**
 * Build the configured Fastify app without binding to a port.
 * Exposed so the api-client dump shim can mount the same route
 * surface and call `app.swagger()` without starting the server.
 */
export async function buildApp() {
  const app = Fastify({ logger: false });

  registerObservabilityPlugin(app, "speech-eval-svc");

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  await app.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024, // 10 MB cap per recording
      files: 1,
    },
  });
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Speech Eval Service", version: "1.0.0" },
      servers: process.env.SWAGGER_SERVER_URL
        ? [{ url: process.env.SWAGGER_SERVER_URL }]
        : process.env.NODE_ENV === "production"
          ? []
          : [{ url: `http://localhost:${PORT}` }],
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      },
    },
  });
  await app.register(swaggerUI, { routePrefix: "/docs" });

  registerHealthRoutes(app);
  registerEvaluateRoute(app);

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  // Local development can opt into deterministic mock scoring. Production
  // must use live ASR and fails fast before accepting traffic otherwise.
  const mode = (process.env.SPEECH_EVAL_MODE ?? "").trim().toLowerCase();
  if (process.env.NODE_ENV === "production" && mode !== "live") {
    throw new Error(
      "SPEECH_EVAL_MODE=live is required in production; placeholder scores are forbidden.",
    );
  }
  if (process.env.NODE_ENV === "production" && getAsrProvider().name === "null") {
    throw new Error("A configured ASR_PROVIDER with valid credentials is required in production");
  }
  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "speech-eval-svc", app, beforeExit: () => app.close() });
  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Speech eval service listening on port ${PORT}`);
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  start().catch((err) => {
    logger.error(err, "Failed to start speech-eval-svc");
    process.exit(1);
  });
}
