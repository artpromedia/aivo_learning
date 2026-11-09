/**
 * Shared strict CORS origin resolver.
 *
 * `{ origin: true }` reflects ANY origin and, combined with
 * `credentials: true`, lets any website make credentialed cross-origin calls.
 * This helper replaces that footgun with a single policy every service can
 * share:
 *
 *   - The allowlist comes from `CORS_ORIGINS` (comma-separated) or, when unset,
 *     `APP_URL`.
 *   - In production/staging the resolver REJECTS wildcard (`*`), localhost /
 *     127.0.0.1 / [::1], and any non-TLS (`http://`) origin, and refuses to
 *     boot with an empty allowlist — a credentialed API must know exactly who
 *     may call it.
 *   - In development it allows localhost origins for convenience.
 */

export interface StrictCorsOptions {
  /** Comma-separated allowlist (defaults to process.env.CORS_ORIGINS). */
  corsOrigins?: string;
  /** Fallback single origin (defaults to process.env.APP_URL). */
  appUrl?: string;
  /** Environment name (defaults to process.env.NODE_ENV). */
  nodeEnv?: string;
}

const LOCALHOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?$/i;

function isProdLike(env: string | undefined): boolean {
  return env === "production" || env === "staging";
}

function parseList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Resolve the array of allowed origins, or throw in production/staging when the
 * configuration is unsafe or empty. Returns a boolean/array suitable for
 * `@fastify/cors`'s `origin` option.
 *
 * @throws Error when a production/staging config is missing or contains a
 *   wildcard, localhost, or non-TLS origin.
 */
export function resolveStrictCorsOrigins(
  opts: StrictCorsOptions = {},
): string[] | boolean {
  const env = opts.nodeEnv ?? process.env.NODE_ENV;
  const prod = isProdLike(env);
  const fromList = parseList(opts.corsOrigins ?? process.env.CORS_ORIGINS);
  const appUrl = (opts.appUrl ?? process.env.APP_URL ?? "").trim();
  const origins = fromList.length > 0 ? fromList : appUrl ? [appUrl] : [];

  if (!prod) {
    // Dev: an explicit allowlist wins; otherwise reflect localhost only.
    if (origins.length > 0) return origins;
    return true;
  }

  // Production / staging: fail closed.
  if (origins.length === 0) {
    throw new Error(
      "CORS misconfiguration: production requires a CORS_ORIGINS allowlist (or APP_URL); refusing to reflect arbitrary origins with credentials",
    );
  }
  for (const origin of origins) {
    if (origin === "*") {
      throw new Error("CORS misconfiguration: wildcard origin '*' is forbidden in production");
    }
    if (LOCALHOST_RE.test(origin)) {
      throw new Error(`CORS misconfiguration: localhost origin '${origin}' is forbidden in production`);
    }
    if (!/^https:\/\//i.test(origin)) {
      throw new Error(
        `CORS misconfiguration: non-TLS origin '${origin}' is forbidden in production (must be https://)`,
      );
    }
  }
  return origins;
}
