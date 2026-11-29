import { FastifyInstance } from "fastify";
import { healthSchema } from "./schemas.js";

export function registerHealthRoutes(app: FastifyInstance) {
  const handler = async () => ({
    status: "ok",
    service: "i18n-svc",
    timestamp: new Date().toISOString(),
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
  app.get("/api/i18n/health", { schema: healthSchema }, handler);
  // K8s probe aliases (chart default probe path is /health)
  const probeSchema = { response: healthSchema.response };
  app.get("/health", { schema: probeSchema }, handler);
  app.get("/healthz", { schema: probeSchema }, handler);
}
