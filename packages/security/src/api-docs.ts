/**
 * Whether a service serves its Swagger UI and OpenAPI document over HTTP at
 * /docs (deferred item X11; red team 2026-11-04, SEC-2). The full route map
 * of a service is reconnaissance material, so it is never served in
 * production. This is tutor-svc's rule (services/tutor-svc/src/lib/api-docs.ts)
 * made available to every service:
 *
 *   development / test   served
 *   staging              not served unless <SERVICE>_DOCS_ENABLED=1
 *   production           never served; <SERVICE>_DOCS_ENABLED=1 is refused
 *                        (throws), so the setting cannot look like it worked
 *   anything else        (NODE_ENV unset, empty, or a name this module does
 *                        not know, e.g. "prod" or "qa") not served unless
 *                        <SERVICE>_DOCS_ENABLED=1: an environment that does
 *                        not say what it is fails closed, like staging
 *
 * <SERVICE> is the service name upper-cased with "-" as "_", e.g.
 * ADMIN_SVC_DOCS_ENABLED for admin-svc (and TUTOR_SVC_DOCS_ENABLED, the name
 * tutor-svc already uses).
 *
 * The environment is read the way boot-env.ts reads it (NODE_ENV or ENV), and
 * the stricter answer wins: a pod that says "production" under either name is
 * production. Only NODE_ENV exactly "development" or "test" is local.
 *
 * This gates the HTTP surface (@fastify/swagger-ui, which serves /docs,
 * /docs/json and /docs/yaml). @fastify/swagger itself registers no route, so
 * services keep registering it: in-process readers of `app.swagger()` (the
 * api-client `api:dump`, family-svc `check:openapi-coverage`) work in every
 * environment.
 *
 * Imports nothing, so it is safe to load from any service bootstrap.
 */

export const API_DOCS_PREFIX = "/docs";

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

/** The opt-in variable for `service`, e.g. "admin-svc" -> "ADMIN_SVC_DOCS_ENABLED". */
export function apiDocsOptInEnv(service: string): string {
  const name = service.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  if (!name) throw new ApiDocsConfigError("apiDocsOptInEnv: a service name is required");
  return `${name}_DOCS_ENABLED`;
}

/**
 * True when `service` may serve /docs. Throws {@link ApiDocsConfigError} for
 * the one contradictory configuration: the opt-in set in production.
 */
export function apiDocsEnabled(service: string, env: ApiDocsEnvSource = process.env): boolean {
  const optInEnv = apiDocsOptInEnv(service);
  const tier = deployTier(env);
  const optIn = (env[optInEnv] ?? "").trim() === "1";
  if (tier === "production") {
    if (optIn) {
      throw new ApiDocsConfigError(
        `${optInEnv}=1 is refused in production: ${service} never serves ${API_DOCS_PREFIX} there`,
      );
    }
    return false;
  }
  if (tier === "local") return true;
  // staging, and any environment that does not say it is development or test.
  return optIn;
}

/**
 * True when `url` is `/docs` itself or a path under it (`/docs/...`), never a
 * sibling such as `/docs-internal` or `/documents`. The query string is
 * ignored.
 */
export function isApiDocsPath(url: string): boolean {
  const path = url.split("?", 1)[0] ?? "";
  return path === API_DOCS_PREFIX || path.startsWith(`${API_DOCS_PREFIX}/`);
}

/**
 * Whether an auth hook may let `url` through without a credential: only a
 * docs path ({@link isApiDocsPath}) and only while `service` serves its docs.
 * Never throws, so a production pod with the refused opt-in still answers no.
 */
export function isServedApiDocsUrl(
  url: string,
  service: string,
  env: ApiDocsEnvSource = process.env,
): boolean {
  if (!isApiDocsPath(url)) return false;
  try {
    return apiDocsEnabled(service, env);
  } catch {
    return false;
  }
}
