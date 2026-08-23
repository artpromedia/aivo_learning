import { FastifyInstance } from "fastify";
import { healthSchema, healthRootSchema } from "./schemas.js";

export function registerHealthRoutes(app: FastifyInstance) {
  // `sha` — the running build's commit (docker/Dockerfile.service bakes
  // GIT_SHA from GIT_COMMIT); the mobile E2E release gate compares it to the
  // intended release before fixture convergence. Discloses nothing sensitive.
  const handler = async () => ({
    status: "ok",
    service: "learning-svc",
    timestamp: new Date().toISOString(),
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
  app.get("/health", { schema: healthRootSchema }, handler);
  app.get("/api/learning/health", { schema: healthSchema }, handler);
}
