import { FastifyInstance, FastifyReply } from "fastify";
import { sql } from "drizzle-orm";
import { learningCapabilityReadiness } from "../lib/boot-env.js";
import { healthSchema, healthRootSchema, readySchema, readyRootSchema } from "./schemas.js";

export function registerHealthRoutes(app: FastifyInstance, db?: any) {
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

  const readyHandler = async (_request: unknown, reply: FastifyReply) => {
    let database = true;
    if (db) {
      try {
        await db.execute(sql`SELECT 1`);
      } catch {
        database = false;
      }
    }
    const capabilities = learningCapabilityReadiness();
    const ok = database;
    return reply.code(ok ? 200 : 503).send({
      status: ok ? "ready" : "degraded",
      service: "learning-svc",
      timestamp: new Date().toISOString(),
      sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
      database,
      capabilities,
    });
  };
  app.get("/ready", { schema: readyRootSchema }, readyHandler);
  app.get("/api/learning/ready", { schema: readySchema }, readyHandler);
}
