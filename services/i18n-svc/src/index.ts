import Fastify from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { assertBootEnv, corsPluginOptions } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerTranslationRoutes } from "./routes/translations.js";

const logger = createLogger("i18n-svc");
const PORT = parseInt(process.env.PORT || process.env.I18N_SVC_PORT || "3011", 10);

export async function buildApp() {
  const db = createDb(process.env.DATABASE_URL ?? "");
  const app = Fastify({ logger: false });

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Internationalization Service", version: "1.0.0" },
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
  // staging only with I18N_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("i18n-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  registerHealthRoutes(app);
  registerTranslationRoutes(app, db);

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "i18n-svc", app, beforeExit: () => app.close() });

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`AIVO Internationalization Service listening on port ${PORT}`);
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
    console.error("Failed to start i18n-svc:", err);
    process.exit(1);
  });
}
