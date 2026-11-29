import { FastifyInstance } from "fastify";
import { healthRootSchema, healthSchema } from "./connectors-schemas.js";

export function registerHealthRoutes(app: FastifyInstance) {
  const handler = async () => ({
    status: "ok",
    service: "integration-svc",
    timestamp: new Date().toISOString(),
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
  app.get("/api/integrations/health", { schema: healthSchema }, handler);
  // K8s probe alias
  app.get("/health", { schema: healthRootSchema }, handler);
}
