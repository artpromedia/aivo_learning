import { parseAllowedHosts } from "./host";

/**
 * Centralised, typed access to the Platform Admin runtime configuration.
 * Keeping this in one place makes the isolation boundary auditable: every host,
 * audience, and enforcement flag the control plane relies on is listed here.
 */

export const DEPLOYMENT_MARKER = process.env.DEPLOYMENT_MARKER || "platform-admin";

export const ALLOWED_HOSTS = parseAllowedHosts(
  process.env.PLATFORM_ADMIN_ALLOWED_HOSTS ||
    "admin.aivolearning.com,localhost:3200,127.0.0.1:3200",
);

/** Cloudflare Access application config (edge identity layer). */
export const CF_ACCESS = {
  teamDomain: process.env.CF_ACCESS_TEAM_DOMAIN || "",
  aud: process.env.CF_ACCESS_AUD || "",
  /** Hard-require a valid Cf-Access-Jwt-Assertion when true (production). */
  enforce: process.env.CF_ACCESS_ENFORCE === "true",
};

/** Session / token audience isolation (§10). */
export const SESSION = {
  cookieName: "aivo_platform_session",
  /** Snapshot of the acting admin while impersonating, scoped to this host only. */
  impersonatorCookieName: "aivo_platform_impersonator",
  audience: process.env.PLATFORM_SESSION_AUDIENCE || "aivo:platform-admin",
  issuer: process.env.PLATFORM_SESSION_ISSUER || "aivo:identity-svc",
  /** httpOnly host-only cookie lifetime — short, appropriate to admin risk. */
  maxAgeSeconds: 60 * 30, // 30 minutes
};

export const IS_PROD = process.env.NODE_ENV === "production";
