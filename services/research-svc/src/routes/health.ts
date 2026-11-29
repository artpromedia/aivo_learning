import { FastifyInstance } from "fastify";
import { healthSchema } from "./schemas.js";

export function registerHealthRoutes(app: FastifyInstance) {
  const handler = async () => ({
    status: "ok",
    service: "research-svc",
    // N-10a: the running build (docker/Dockerfile.service bakes GIT_SHA from GIT_COMMIT).
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    timestamp: new Date().toISOString(),
  });
  app.get("/api/research/health", { schema: healthSchema }, handler);
  // K8s probe alias
  app.get("/health", { schema: healthSchema }, handler);
}
