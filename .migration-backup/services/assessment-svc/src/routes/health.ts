import { FastifyInstance } from "fastify";

/** Build commit (docker/Dockerfile.service ARG GIT_COMMIT → ENV GIT_SHA) —
 *  same contract as identity-svc/apps/web health. Null outside image builds;
 *  consumers must treat null as "identity unknown", never as a match. This is
 *  what lets a device's About panel prove WHICH assessment-svc it talks to. */
const buildSha = (): string | null => process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null;

export async function registerHealthRoutes(app: FastifyInstance) {
  const handler = async () => ({
    status: "healthy",
    service: "assessment-svc",
    sha: buildSha(),
    timestamp: new Date().toISOString(),
  });
  app.get("/health", { schema: { tags: ["Health"] } }, handler);
  app.get("/api/assessments/health", { schema: { tags: ["Health"] } }, handler);
}
