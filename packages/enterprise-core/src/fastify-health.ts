import type { FastifyInstance } from "fastify";

/**
 * Shape of the JSON body returned by the public health route. Kept minimal
 * and stable so k8s probes, load-balancer health checks, and uptime monitors
 * can rely on it without coordination.
 */
export interface HealthResponse {
  status: "ok";
  service: string;
  sha: string | null;
}

const schema = {
  response: {
    200: {
      type: "object",
      required: ["status", "service", "sha"],
      properties: {
        status: { type: "string" },
        service: { type: "string" },
        sha: { type: ["string", "null"] },
      },
    },
  },
} as const;

/**
 * Register the public health endpoint that every aivo service must expose.
 *
 * Conventions:
 * - `/health` is the canonical k8s `httpGet` probe path (matches the shared
 *   helm chart default in `infra/helm/aivo-service`).
 * - `/healthz` is kept as an alias for legacy probes and ingress checks.
 * - Both routes return 200 and identify the running service and build.
 *
 * Call this BEFORE `registerEnterpriseAuthHook` so the route exists even
 * when the auth hook's skip list changes. The auth hook's default skip
 * list (`DEFAULT_PUBLIC_PATHS` in `fastify-auth.ts`) also exempts these
 * paths, so the two are belt-and-braces consistent.
 */
export function registerEnterpriseHealth(app: FastifyInstance, service: string): void {
  const handler = async (): Promise<HealthResponse> => ({
    status: "ok",
    service,
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
  });
  app.get("/health", { schema }, handler);
  app.get("/healthz", { schema }, handler);
}
