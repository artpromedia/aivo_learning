/**
 * Whether tutor-svc serves its OpenAPI document and Swagger UI at /docs
 * (red team 2026-11-04, SEC-2). The full route map of a child-facing service
 * is reconnaissance material, so it is never served in production.
 *
 *   development / test   served (packages/api-client's `api:dump` boots the
 *                        built service with NODE_ENV=test and reads
 *                        `app.swagger()`, so the document must exist there)
 *   staging              not served unless TUTOR_SVC_DOCS_ENABLED=1
 *   production           never served; TUTOR_SVC_DOCS_ENABLED=1 is refused
 *                        at boot so the setting cannot look like it worked
 *   anything else        (NODE_ENV unset, empty, or a name this module does
 *                        not know, e.g. "prod" or "qa") not served unless
 *                        TUTOR_SVC_DOCS_ENABLED=1 — an environment that does
 *                        not say what it is fails closed, like staging
 *
 * The environment is read the way boot-env.ts reads it (NODE_ENV or ENV), and
 * the stricter answer wins: a pod that says "production" under either name is
 * production. Only NODE_ENV exactly "development" or "test" is local; the same
 * rule the public dev token and the local safety-moderator default follow.
 * This module is the only place tutor-svc registers
 * @fastify/swagger, the same shape as the gated test-helper module
 * (routes/test-helpers.ts): the auth hook's /docs exemption (lib/tenant.ts)
 * exists only while the docs are actually served.
 */
import type { FastifyInstance } from "fastify";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";

export const TUTOR_DOCS_ENV = "TUTOR_SVC_DOCS_ENABLED";
export const TUTOR_DOCS_PREFIX = "/docs";

export type ApiDocsEnvSource = Record<string, string | undefined>;

export class ApiDocsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiDocsConfigError";
  }
}

type DeployTier = "production" | "staging" | "local" | "unknown";

function deployTier(env: ApiDocsEnvSource): DeployTier {
  const nodeEnv = (env.NODE_ENV ?? "").trim().toLowerCase();
  const envName = (env.ENV ?? "").trim().toLowerCase();
  if (nodeEnv === "production" || envName === "production") return "production";
  if (nodeEnv === "staging" || envName === "staging") return "staging";
  if (nodeEnv === "development" || nodeEnv === "test") return "local";
  return "unknown";
}

/**
 * True when the docs may be registered. Throws {@link ApiDocsConfigError} for
 * the one contradictory configuration: the opt-in set in production.
 */
export function tutorApiDocsEnabled(env: ApiDocsEnvSource = process.env): boolean {
  const tier = deployTier(env);
  const optIn = (env[TUTOR_DOCS_ENV] ?? "").trim() === "1";
  if (tier === "production") {
    if (optIn) {
      throw new ApiDocsConfigError(
        `${TUTOR_DOCS_ENV}=1 is refused in production: tutor-svc never serves ${TUTOR_DOCS_PREFIX} there`,
      );
    }
    return false;
  }
  if (tier === "local") return true;
  // staging, and any environment that does not say it is development or test.
  return optIn;
}

/**
 * Whether `url` is a docs URL the auth hook may let through without a
 * credential: only `/docs` itself or a path under it (never a sibling such as
 * `/docs-internal`), and only while the docs are served. Never throws, so a
 * production pod with the refused opt-in still answers "no".
 */
export function isServedTutorApiDocsUrl(url: string, env: ApiDocsEnvSource = process.env): boolean {
  const path = url.split("?", 1)[0] ?? "";
  if (path !== TUTOR_DOCS_PREFIX && !path.startsWith(`${TUTOR_DOCS_PREFIX}/`)) return false;
  try {
    return tutorApiDocsEnabled(env);
  } catch {
    return false;
  }
}

/**
 * Register @fastify/swagger + Swagger UI only when {@link tutorApiDocsEnabled}
 * allows it. Returns whether the docs were registered.
 */
export async function registerTutorApiDocs(
  app: FastifyInstance,
  opts: { port: number; env?: ApiDocsEnvSource },
): Promise<boolean> {
  const env = opts.env ?? process.env;
  if (!tutorApiDocsEnabled(env)) return false;
  let servers: { url: string }[];
  if (env.SWAGGER_SERVER_URL) {
    servers = [{ url: env.SWAGGER_SERVER_URL }];
  } else if (deployTier(env) === "staging") {
    servers = [];
  } else {
    servers = [{ url: `http://localhost:${opts.port}` }];
  }
  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Tutor Service", version: "1.0.0" },
      servers,
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      },
    },
  });
  await app.register(swaggerUI, { routePrefix: TUTOR_DOCS_PREFIX });
  return true;
}
