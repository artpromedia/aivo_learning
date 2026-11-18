import Fastify from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { assertBootEnv, corsPluginOptions } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerEvaluateRoute } from "./routes/evaluate.js";
import { registerCapabilitiesRoute } from "./routes/capabilities.js";
import { registerAttemptsRoute, registerInternalAttemptLookupRoute } from "./routes/attempts.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { closeDb, createDb } from "@aivo/db";
import { getAsrProvider } from "./services/asr-provider.js";
import { assertProductionReady } from "./services/mode.js";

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
  // Swagger UI (/docs, /docs/json) is never served in production and in
  // staging only with SPEECH_EVAL_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("speech-eval-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  // B05 (F05): the attempts contract and the per-learner consent verdict
  // need the shared database. Optional: without DATABASE_URL the legacy
  // evaluate/capabilities surface keeps working and /attempts refuses with a
  // typed 503 (the idempotency + consent contract cannot be honoured
  // without a durable store — it never evaluates anyway).
  const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
  if (db) {
    app.addHook("onClose", async () => {
      await closeDb(db);
    });
  }

  registerHealthRoutes(app);
  registerEvaluateRoute(app, db);
  registerCapabilitiesRoute(app, db);
  registerAttemptsRoute(app, db);
  // B10: learning-svc verifies a speak-step receipt here before scoring.
  registerInternalAttemptLookupRoute(app, db);
  registerGovernanceRoutes(app, db);

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  // Local development can opt into deterministic mock scoring (an explicit
  // SPEECH_EVAL_MODE=mock — never a silent default, see services/mode.ts).
  // Production must use live ASR with a configured provider and fails fast
  // before accepting traffic otherwise; an unset/invalid mode is rejected
  // exactly like an explicit "mock" would be.
  const problem = assertProductionReady({ providerName: getAsrProvider().name });
  if (problem) {
    throw new Error(problem.message);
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
