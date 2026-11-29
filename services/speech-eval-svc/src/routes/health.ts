import { FastifyInstance } from "fastify";

const healthResponse = {
  type: "object",
  required: ["status", "service", "sha", "timestamp"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    sha: { type: ["string", "null"] },
    timestamp: { type: "string", format: "date-time" },
  },
} as const;

export function registerHealthRoutes(app: FastifyInstance) {
  const handler = async () => ({
    status: "ok",
    service: "speech-eval-svc",
    // N-10a: the running build (docker/Dockerfile.service bakes GIT_SHA from GIT_COMMIT).
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    timestamp: new Date().toISOString(),
  });
  app.get(
    "/health",
    {
      schema: {
        tags: ["Health"],
        operationId: "speechEvalHealth",
        summary: "Service health probe (root)",
        response: { 200: healthResponse },
      },
    },
    handler,
  );
  app.get(
    "/api/speech-eval/health",
    {
      schema: {
        tags: ["Health"],
        operationId: "speechEvalHealthApi",
        summary: "Service health probe",
        response: { 200: healthResponse },
      },
    },
    handler,
  );
}
