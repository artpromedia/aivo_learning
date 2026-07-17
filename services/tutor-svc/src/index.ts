import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { startRateLimitCleanup } from "@aivo/rate-limit";
import { registerHealthRoutes } from "./routes/health.js";
import { registerStoreRoutes } from "./routes/store.js";
import { registerChatRoutes } from "./routes/chat.js";
import { registerHomeworkRoutes } from "./routes/homework.js";
import { registerCurriculumRoutes } from "./routes/curriculum.js";
import websocket from "@fastify/websocket";
import { registerSpeechBuddyRoutes } from "./routes/speechBuddy.js";
import { getRealtimeBus } from "./realtime/bus.js";
import { subscribeRelationshipRevocations } from "./realtime/relationship-consumer.js";
import { registerEfRoutes } from "./routes/ef.js";
import { registerTutorSessionRoutes } from "./routes/tutorSession.js";
import { registerAgentSessionRoutes } from "./routes/agentSession.js";
import { registerTutorSurfaceRoutes } from "./routes/tutorSurface.js";
import { registerTutorSurfaceSubmitRoute } from "./routes/surfaceSubmit.js";
import { registerTutorRecommendationCandidatesRoute } from "./routes/recommendationCandidates.js";
import { registerAuthHook } from "./lib/tenant.js";
import { registerRaiGateway } from "./lib/rai-gateway.js";

const logger = createLogger("tutor-svc");
const PORT = parseInt(process.env.PORT || process.env.TUTOR_PORT || "3006", 10);

export async function buildApp() {
  const db = createDb(process.env.DATABASE_URL ?? "");
  // 25 MB body limit (default is 1 MB): homework uploads carry a base64-encoded
  // photo of a worksheet, which routinely exceeds 1 MB → otherwise 413.
  const app = Fastify({ logger: false, bodyLimit: 26_214_400 });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "tutor-svc");

  await app.register(cors, { origin: true, credentials: true });

  // Global rate limit: 120 req / minute per IP. Defends every route
  // (including the new EF partner endpoints) against amplification by
  // an authenticated caller. Individual routes still apply tighter
  // caps via their per-subject token buckets.
  await app.register(rateLimit, {
    max: 120,
    timeWindow: "1 minute",
  });

  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Tutor Service", version: "1.0.0" },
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

  // WebSocket support is REQUIRED for the Speech Buddy stream endpoint.
  // We register it eagerly so a missing dependency or registration
  // failure aborts startup instead of degrading silently to HTTP-only.
  await app.register(websocket);

  registerHealthRoutes(app);
  registerAuthHook(app);
  // RAI policy enforcement: consults responsible-ai-svc before inference,
  // short-circuits opted-out tenants with a graceful fallback (Sprint 7).
  registerRaiGateway(app);
  registerStoreRoutes(app, db);
  registerChatRoutes(app, db);
  registerHomeworkRoutes(app, db);
  registerCurriculumRoutes(app, db);
  registerEfRoutes(app, db);
  registerTutorSessionRoutes(app, db);
  registerAgentSessionRoutes(app, db);
  registerTutorSurfaceRoutes(app, db);
  registerTutorSurfaceSubmitRoute(app, db);
  registerTutorRecommendationCandidatesRoute(app, db);
  await registerSpeechBuddyRoutes(app, db);

  // Consumer side of the care-team revocation fan-out: drop a revoked user's
  // live channels (e.g. speech-buddy sockets) the moment family-svc publishes.
  // getRealtimeBus() stays OUTSIDE the try: in production it throws when the
  // NATS broker is unavailable, and that must crash boot rather than be
  // downgraded to the warn below (events would silently stop flowing).
  const bus = await getRealtimeBus();
  try {
    const offRevocations = await subscribeRelationshipRevocations(bus, app.log);
    app.addHook("onClose", async () => {
      await offRevocations();
    });
  } catch (err) {
    app.log.warn({ err }, "failed to subscribe to relationship revocations");
  }

  // Sweep expired rows from the shared distributed rate-limit table so it
  // cannot grow without bound (the EF write limiter lives in `rate_limits`).
  const stopRateLimitCleanup = startRateLimitCleanup(db, {
    onError: (err) => app.log.warn({ err }, "rate-limit cleanup sweep failed"),
  });
  app.addHook("onClose", async () => {
    stopRateLimitCleanup();
  });

  return app;
}

async function start() {
  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "tutor-svc", app, beforeExit: () => app.close() });

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Tutor service listening on port ${PORT}`);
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
    logger.error(err, "Failed to start tutor-svc");
    process.exit(1);
  });
}
