/**
 * Shared typed CORS origin policy for every AIVO HTTP service.
 *
 * One rule, applied uniformly: browser origins allowed to make credentialed
 * cross-origin calls are an EXPLICIT allowlist from configuration — never a
 * reflected `origin: true`, never a wildcard, and in production never a
 * localhost/dev URL. Services register the result of `resolveCorsOrigins()`
 * with @fastify/cors (Node) or CORSMiddleware (Python mirrors the same env
 * contract).
 *
 * Environment contract:
 *   CORS_ORIGINS  comma-separated absolute origins, e.g.
 *                 "https://app.aivolearning.com,https://admin.aivolearning.com"
 *   APP_URL       single-origin fallback when CORS_ORIGINS is unset
 *
 * Behavior by environment:
 *   development/test  unset config → reflect (dev ergonomics), any configured
 *                     value is respected verbatim
 *   staging           unset config → DENY ALL (empty allowlist); localhost
 *                     origins tolerated only when explicitly configured
 *   production        unset config → DENY ALL; wildcard entries, localhost,
 *                     127.0.0.1, 0.0.0.0, .local and http:// (non-TLS)
 *                     origins are configuration ERRORS → throw at boot
 */

export type CorsOriginPolicy = boolean | string[];

export class CorsConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CorsConfigError";
  }
}

const WILDCARD_TOKENS = new Set(["*", "null"]);

const LOCAL_HOST_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[^/]+\.local)(:\d+)?$/i;

export function isProductionLike(env: string | undefined): boolean {
  return env === "production" || env === "staging";
}

function parseList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.replace(/\/+$/, ""));
}

/** Validate a single configured origin for production use. Throws on abuse. */
function assertProductionOrigin(origin: string): void {
  if (WILDCARD_TOKENS.has(origin)) {
    throw new CorsConfigError(
      `CORS_ORIGINS contains wildcard entry "${origin}" — production requires explicit origins`
    );
  }
  if (origin.includes("*")) {
    throw new CorsConfigError(
      `CORS_ORIGINS entry "${origin}" contains a wildcard — production requires explicit origins`
    );
  }
  if (LOCAL_HOST_RE.test(origin)) {
    throw new CorsConfigError(
      `CORS_ORIGINS entry "${origin}" is a localhost/dev origin — not allowed in production`
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new CorsConfigError(`CORS_ORIGINS entry "${origin}" is not a valid absolute origin`);
  }
  if (parsed.protocol !== "https:") {
    throw new CorsConfigError(
      `CORS_ORIGINS entry "${origin}" is not https — credentialed production origins must be TLS`
    );
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new CorsConfigError(
      `CORS_ORIGINS entry "${origin}" must be a bare origin (scheme://host[:port]) with no path`
    );
  }
}

export interface ResolveCorsOptions {
  /** Defaults to process.env.NODE_ENV. */
  env?: string | undefined;
  /** Defaults to process.env.CORS_ORIGINS. */
  corsOrigins?: string | undefined;
  /** Defaults to process.env.APP_URL. */
  appUrl?: string | undefined;
}

/**
 * Resolve the origin policy for @fastify/cors `origin`.
 *
 * Production/staging: returns an explicit (possibly empty ⇒ deny-all)
 * allowlist and THROWS CorsConfigError on wildcard/localhost/non-TLS entries.
 * Development/test: configured list verbatim, else reflect for ergonomics.
 */
export function resolveCorsOrigins(opts: ResolveCorsOptions = {}): CorsOriginPolicy {
  const env = opts.env ?? process.env.NODE_ENV;
  const raw = opts.corsOrigins ?? process.env.CORS_ORIGINS;
  const appUrl = opts.appUrl ?? process.env.APP_URL;

  const configured = raw ? parseList(raw) : appUrl ? parseList(appUrl) : null;

  if (isProductionLike(env)) {
    if (!configured || configured.length === 0) return [];
    for (const origin of configured) assertProductionOrigin(origin);
    return configured;
  }

  if (configured && configured.length > 0) return configured;
  return true;
}

/**
 * The standard registration options for @fastify/cors: explicit allowlist +
 * credentials. Kept in one place so every service ships the same posture.
 */
export function corsPluginOptions(opts: ResolveCorsOptions = {}): {
  origin: CorsOriginPolicy;
  credentials: boolean;
} {
  return { origin: resolveCorsOrigins(opts), credentials: true };
}
