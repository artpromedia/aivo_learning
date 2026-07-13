/**
 * Shared production HTTP hardening for every Node service.
 *
 * Two concerns every Fastify service must resolve identically:
 *
 * 1. CORS — `origin: true` (reflect any Origin) with credentials is a
 *    production cross-site vulnerability. `resolveCorsOrigins()` mirrors the
 *    fail-closed policy identity-svc pioneered: explicit `CORS_ORIGINS` list
 *    wins everywhere; dev reflects for local tooling; production without an
 *    explicit list falls back to `APP_URL` or serves NO cross-origin access.
 *
 * 2. Boot env validation — production must refuse to start on missing or
 *    known-development secrets instead of limping into runtime failures.
 *    `assertServiceProductionEnv()` is the shared, typed fail-closed guard.
 */

export interface CorsResolution {
  /** Value for @fastify/cors `origin`. */
  origin: boolean | string[];
  /** How the value was derived — logged by callers for operability. */
  source: "env:CORS_ORIGINS" | "dev:reflect" | "prod:app-url" | "prod:closed";
}

function nodeEnv(): string {
  return process.env.NODE_ENV ?? "development";
}

function isProdLike(): boolean {
  const env = nodeEnv();
  return env === "production" || env === "staging";
}

/**
 * Resolve the CORS origin policy for a service.
 *
 * - `CORS_ORIGINS` (comma-separated) → explicit allowlist, all environments.
 * - development/test → `true` (reflect) so local tooling keeps working.
 * - production/staging → `[APP_URL]` when set, otherwise `[]` (closed).
 */
export function resolveCorsOrigins(
  env: NodeJS.ProcessEnv = process.env,
): CorsResolution {
  const raw = env.CORS_ORIGINS;
  if (raw) {
    const list = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length > 0) return { origin: list, source: "env:CORS_ORIGINS" };
  }
  if (!isProdLike()) return { origin: true, source: "dev:reflect" };
  if (env.APP_URL) return { origin: [env.APP_URL], source: "prod:app-url" };
  return { origin: [], source: "prod:closed" };
}

/** Known development placeholder values that must never reach production. */
const DEV_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^dev([-_]|$)/i,
  /^change[-_ ]?me/i,
  /^changeit$/i,
  /^placeholder/i,
  /^example/i,
  /^test[-_]secret/i,
  /^secret$/i,
  /^password$/i,
  /^aivo-internal-dev-token$/,
  /^dev-secret/i,
  /^insecure/i,
];

export interface EnvVarSpec {
  /** Environment variable name. */
  name: string;
  /** Minimum length for secret material (default 16; 0 disables). */
  minLength?: number;
  /**
   * Optional format check. "url" requires http(s)://, "postgres" requires
   * postgres://, "redis" requires redis(s)://.
   */
  format?: "url" | "postgres" | "redis";
  /**
   * When true the variable is only required in production (staging may run
   * with a documented substitute).
   */
  productionOnly?: boolean;
}

export interface ProductionEnvReport {
  ok: boolean;
  problems: string[];
}

function checkFormat(spec: EnvVarSpec, value: string): string | null {
  switch (spec.format) {
    case "url":
      return /^https?:\/\//.test(value)
        ? null
        : `${spec.name} must be an http(s) URL`;
    case "postgres":
      return /^postgres(ql)?:\/\//.test(value)
        ? null
        : `${spec.name} must be a postgres:// URL`;
    case "redis":
      return /^rediss?:\/\//.test(value)
        ? null
        : `${spec.name} must be a redis:// URL`;
    default:
      return null;
  }
}

/**
 * Validate a service's required environment in production-like environments.
 *
 * Returns a report in dev/test (never throws there so local workflows are
 * unaffected); in production/staging it THROWS on the first failing spec so
 * the service refuses to boot rather than serving with weak or missing
 * configuration. Checks: presence, minimum secret length, known development
 * placeholder values, localhost/dev URLs, and coarse format shape.
 */
export function assertServiceProductionEnv(
  service: string,
  specs: EnvVarSpec[],
  env: NodeJS.ProcessEnv = process.env,
): ProductionEnvReport {
  const problems: string[] = [];
  const prodLike = isProdLike();

  for (const spec of specs) {
    if (spec.productionOnly && nodeEnv() !== "production") continue;
    const value = env[spec.name];
    if (!value) {
      problems.push(`${spec.name} is not set`);
      continue;
    }
    const minLength = spec.minLength ?? 16;
    if (minLength > 0 && value.length < minLength) {
      problems.push(
        `${spec.name} is shorter than ${minLength} characters — refuse weak secret material`,
      );
    }
    if (DEV_PLACEHOLDER_PATTERNS.some((p) => p.test(value))) {
      problems.push(`${spec.name} carries a known development placeholder value`);
    }
    if (
      spec.format &&
      /(?:^|@|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/.test(value)
    ) {
      problems.push(`${spec.name} points at a local development address`);
    }
    const formatProblem = checkFormat(spec, value);
    if (formatProblem) problems.push(formatProblem);
  }

  const report: ProductionEnvReport = { ok: problems.length === 0, problems };
  if (!report.ok && prodLike) {
    throw new Error(
      `[${service}] refusing to boot in ${nodeEnv()}: ${problems.join("; ")}`,
    );
  }
  return report;
}
