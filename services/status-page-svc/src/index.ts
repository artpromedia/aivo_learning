import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { registerOtelPlugin } from "@aivo/otel-bootstrap";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { createDb } from "@aivo/db";
import { assertBootEnv, corsPluginOptions } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerStatusRoutes } from "./routes/status.js";
import { registerOpsAlertsOutboxRoutes } from "./routes/ops-alerts-outbox.js";
import { registerComponentRoutes } from "./routes/components.js";
import { registerStatusIncidentRoutes } from "./routes/statuspage-incidents.js";
import { registerUpdateRoutes } from "./routes/updates.js";
import { registerMaintenanceRoutes } from "./routes/maintenances.js";
import { registerSubscriberRoutes } from "./routes/subscribers.js";
import { registerPublicSummaryRoutes } from "./routes/public-summary.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import {
  InMemoryStatusPageRepository,
  setStatusRepo,
  type StatusPageRepository,
} from "./statuspage/repository.js";
import { DrizzleStatusPageRepository } from "./statuspage/db-repository.js";

const logger = createLogger("status-page-svc");
const PORT = parseInt(process.env.PORT || process.env.STATUS_PAGE_SVC_PORT || "3014", 10);

export async function buildApp(
  options: { db?: any; repository?: StatusPageRepository } = {},
) {
  const app = Fastify({ logger: false });

  // W3C trace context + tenant_id baggage + structured logs (Sprint 8).
  registerOtelPlugin(app, "status-page-svc");

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Status Page Service", version: "1.0.0" },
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
  // staging only with STATUS_PAGE_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("status-page-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  // Persistence: components/incidents/updates/maintenances/subscribers live
  // in Postgres (one row per entity, optimistic locking) so state survives
  // restarts and holds across replicas. The in-memory repository backs only
  // the db-less dev/test seam and is seeded with deterministic fixtures.
  // `??` only falls through on null/undefined, so an EXPLICIT `db: null` was
  // indistinguishable from "not provided" and an ambient DATABASE_URL silently
  // won — meaning a caller could not ask this service for a dbless instance at
  // all. Presence of the key is what distinguishes the two: pass `db: null` to
  // mean "no database", omit it to mean "use DATABASE_URL if it is set".
  const db = "db" in options
    ? options.db ?? null
    : process.env.DATABASE_URL
      ? createDb(process.env.DATABASE_URL)
      : null;
  if (!db && !options.repository && process.env.NODE_ENV === "production") {
    throw new Error(
      "status-page-svc: DATABASE_URL is required in production; process-local status is forbidden",
    );
  }
  setStatusRepo(
    options.repository ??
      (db
        ? new DrizzleStatusPageRepository(db)
        : new InMemoryStatusPageRepository({ seeded: process.env.NODE_ENV !== "production" })),
  );

  registerHealthRoutes(app);
  registerStatusRoutes(app);
  registerOpsAlertsOutboxRoutes(app);
  // Status-page management + public summary (Sprint 8).
  registerComponentRoutes(app);
  registerStatusIncidentRoutes(app);
  registerUpdateRoutes(app);
  registerMaintenanceRoutes(app);
  registerSubscriberRoutes(app);
  registerPublicSummaryRoutes(app);
  registerInternalReportsRoutes(app);

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "status-page-svc", app, beforeExit: () => app.close() });

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`AIVO Status Page Service listening on port ${PORT}`);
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
    console.error("Failed to start status-page-svc:", err);
    process.exit(1);
  });
}
