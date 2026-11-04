/**
 * Whether tutor-svc serves its OpenAPI document and Swagger UI at /docs
 * (red team 2026-11-04, SEC-2). The full route map of a child-facing service
 * is reconnaissance material, so it is never served in production.
 *
 *   development / test   served
 *   staging              not served unless TUTOR_SVC_DOCS_ENABLED=1
 *   production           never served; TUTOR_SVC_DOCS_ENABLED=1 is refused
 *                        at boot so the setting cannot look like it worked
 */
import type { FastifyInstance } from "fastify";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";

export const TUTOR_DOCS_ENV = "TUTOR_SVC_DOCS_ENABLED";
export const TUTOR_DOCS_PREFIX = "/docs";

export class ApiDocsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiDocsConfigError";
  }
}

export function tutorApiDocsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const nodeEnv = (env.NODE_ENV ?? "").trim().toLowerCase();
  const optIn = (env[TUTOR_DOCS_ENV] ?? "").trim() === "1";
  if (nodeEnv === "production") {
    if (optIn) {
      throw new ApiDocsConfigError(
        `${TUTOR_DOCS_ENV}=1 is refused in production: tutor-svc never serves ${TUTOR_DOCS_PREFIX} there`,
      );
    }
    return false;
  }
  if (nodeEnv === "staging") return optIn;
  return true;
}

/**
 * Register @fastify/swagger + Swagger UI only when {@link tutorApiDocsEnabled}
 * allows it. Returns whether the docs were registered.
 */
export async function registerTutorApiDocs(
  app: FastifyInstance,
  opts: { port: number; env?: Record<string, string | undefined> },
): Promise<boolean> {
  const env = opts.env ?? process.env;
  if (!tutorApiDocsEnabled(env)) return false;
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Tutor Service", version: "1.0.0" },
      servers: env.SWAGGER_SERVER_URL
        ? [{ url: env.SWAGGER_SERVER_URL }]
        : [{ url: `http://localhost:${opts.port}` }],
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      },
    },
  });
  await app.register(swaggerUI, { routePrefix: TUTOR_DOCS_PREFIX });
  return true;
}
