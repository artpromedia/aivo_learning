import { FastifyInstance } from "fastify";
import { composeHealth, pingHttp } from "@aivo/observability";

/**
 * comms-svc health endpoints.
 *
 * `/health` + `/healthz` are SHALLOW liveness probes: a dependency-free 200
 * that reports only that the process is up. The shared Helm chart points the
 * k8s liveness/readiness/startup probes at `/health`, so it must NOT depend on
 * a third party — a Postmark blip (HEAD timeout -> 503) would otherwise mark
 * every replica NotReady at once, taking the whole service down and blocking
 * every rollout (atomic upgrades time out -> "context deadline exceeded").
 *
 * The DEEP downstream check (Postmark HEAD on https://api.postmarkapp.com/server)
 * stays on the explicit `/api/comms/health` endpoint for LB / monitoring that
 * wants to pull a replica whose email path is degraded.
 */
export function registerHealthRoutes(app: FastifyInstance) {
  // Shallow liveness — process-up only, never 503 on a downstream hiccup.
  const liveness = async (_req: any, reply: any) => {
    reply.code(200).send({ status: "healthy", service: "comms-svc" });
  };
  app.get("/health", liveness);
  app.get("/healthz", liveness);

  // Deep readiness — includes the Postmark downstream probe; 503 when degraded.
  const readiness = async (_req: any, reply: any) => {
    const downstream: Record<string, () => Promise<any>> = {};
    if (process.env.POSTMARK_API_TOKEN || process.env.OONRUMAIL_API_KEY) {
      downstream.postmark = () => pingHttp("https://api.postmarkapp.com/server");
    }
    const result = await composeHealth({ service: "comms-svc", downstream });
    reply.code(result.status === "healthy" ? 200 : 503).send(result);
  };
  app.get("/api/comms/health", readiness);
}
