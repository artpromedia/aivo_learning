import { FastifyInstance } from "fastify";
import { familyHealthRootSchema, getHealth2Schema } from "./schemas.js";

export async function registerHealthRoutes(app: FastifyInstance) {
  // `sha` — the running build's commit (docker/Dockerfile.service bakes
  // GIT_SHA from the immutable image's GIT_COMMIT). The mobile E2E release
  // gate proves the deployed staging release matches the intended SHA before
  // any fixture convergence; a commit id discloses nothing sensitive.
  const handler = async () => ({
    status: "ok",
    service: "family-svc",
    timestamp: new Date().toISOString(),
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
  app.get("/health", { schema: familyHealthRootSchema }, handler);
  app.get("/api/family/health", { schema: getHealth2Schema }, handler);
}
