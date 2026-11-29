import type { FastifyInstance } from "fastify";
import type { Database } from "@aivo/db";
import { spedOutboxBacklog } from "../lib/outbox.js";
import { iepHealthRootSchema, iepHealthSchema, iepHealthZSchema, iepReadinessSchema } from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

/** Backlog age past which readiness starts warning (still 200, degraded). */
const BACKLOG_WARN_SECONDS = 15 * 60;
/** Backlog age past which readiness fails (503) — the publisher is stuck. */
const BACKLOG_FAIL_SECONDS = 60 * 60;

export function registerHealthRoutes(app: FastifyInstance, db: Database): void {
  const liveness = async () => ({
    status: "ok",
    service: "iep-svc",
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    timestamp: new Date().toISOString(),
  });

  app.get("/health", { schema: iepHealthRootSchema }, liveness);
  app.get("/api/iep/health", { schema: iepHealthSchema }, liveness);
  app.get("/healthz", { schema: iepHealthZSchema }, liveness);

  app.get("/readyz", { schema: iepReadinessSchema }, async (req, reply) => {
    try {
      const backlog = await spedOutboxBacklog(db);
      const degraded =
        backlog.oldestPendingSeconds !== null && backlog.oldestPendingSeconds >= BACKLOG_FAIL_SECONDS;
      const warn =
        !degraded &&
        backlog.oldestPendingSeconds !== null &&
        backlog.oldestPendingSeconds >= BACKLOG_WARN_SECONDS;
      const body = {
        status: degraded ? "fail" : warn ? "warn" : "ok",
        service: "iep-svc",
        timestamp: new Date().toISOString(),
        outbox: backlog,
      };
      return reply.status(degraded ? 503 : 200).send(body);
    } catch (err) {
      // A driver error message carries the failed statement; never echo it.
      iepRouteLog.logger.error({ err }, "readiness check failed");
      return reply.status(503).send({
        status: "fail",
        service: "iep-svc",
        timestamp: new Date().toISOString(),
        error: "readiness_check_failed",
      });
    }
  });
}
