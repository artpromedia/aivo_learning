import { missingSsoSettings, staffSsoRequired } from "./auth/sso-config";
import { parseAllowedHosts } from "./host";
import { hasValidPlatformSessionSecret } from "./auth/cookie-crypto";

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

/**
 * Runtime secrets the control plane cannot function without. Returns the NAMES
 * (never the values) of any that are missing/placeholder, so the readiness
 * probe can fail closed: a pod without these must never become Ready and take
 * traffic. Enforced in production only — dev/test run with safe fallbacks.
 *
 * Required:
 *   - COOKIE_SECRET (or AUTH_SECRET) — F-27 platform-session signing; without a
 *     real key every MFA/login BFF route throws (the 2026-07-18 outage).
 *   - PLATFORM_SESSION_KEY — platform session token audience isolation (§10).
 *   - JWT_PRIVATE_KEY — BFF re-mint of expired identity access tokens
 *     (lib/auth/mint.ts). identity-svc tokens live 15m inside the 30m platform
 *     session; without the signing key every backend call 401s from minute 15
 *     of a session (surfaced as the coupons "Create failed (HTTP_401)"
 *     incident), so a key-less pod half-works and must not become Ready.
 *   - INTERNAL_SERVICE_KEY — the shared internal secret this BFF presents to
 *     identity-svc's internal-key-gated platform doors (/api/auth/admin-login
 *     and the MFA completion doors /api/auth/admin/verify-mfa,
 *     admin/mfa/resend and admin WebAuthn, red-team rounds 3 to 4) and the
 *     admin-sso-exchange. Without it every platform password login fails, so
 *     a key-less pod must never become Ready. Delivered declaratively by the web-platform-admin-secrets
 *     ExternalSecret (infra/k8s/external-secrets/{staging,production}).
 *   - CF_ACCESS_AUD and CF_ACCESS_TEAM_DOMAIN, only when edge enforcement is
 *     on (CF_ACCESS_ENFORCE=true). Enforcing Access without the application
 *     audience or the team domain (whose JWKS and issuer the assertion is
 *     checked against) would 404 every request.
 *   - The workforce SSO settings (see missingSsoSettings), only when
 *     PLATFORM_STAFF_SSO_REQUIRED="true". With it off, staff sign in with
 *     email, password and MFA and the SSO settings are not needed.
 */
export function missingRequiredSecrets(env: NodeJS.ProcessEnv = process.env): string[] {
  if (env.NODE_ENV !== "production") return [];
  const missing: string[] = [];
  if (!hasValidPlatformSessionSecret(env)) missing.push("COOKIE_SECRET");
  if (!env.PLATFORM_SESSION_KEY) missing.push("PLATFORM_SESSION_KEY");
  if (!env.JWT_PRIVATE_KEY) missing.push("JWT_PRIVATE_KEY");
  if (!env.INTERNAL_SERVICE_KEY) missing.push("INTERNAL_SERVICE_KEY");
  if (env.CF_ACCESS_ENFORCE === "true") {
    if (!env.CF_ACCESS_AUD?.trim()) missing.push("CF_ACCESS_AUD");
    if (!env.CF_ACCESS_TEAM_DOMAIN?.trim()) missing.push("CF_ACCESS_TEAM_DOMAIN");
  }
  if (staffSsoRequired(env)) missing.push(...missingSsoSettings(env));
  return [...new Set(missing)];
}

/**
 * The exact commit this image was built from (Dockerfile runner: ARG
 * GIT_COMMIT → ENV GIT_SHA), surfaced by /api/health for release
 * verification (UX pack 2026-10-19, Q01/Q17). Null outside image builds or
 * when CI passed no commit — a release check treats null as "identity
 * unknown", never a match.
 */
export function releaseSha(raw: string | undefined): string | null {
  const v = (raw ?? "").trim();
  return v && v !== "unknown" ? v : null;
}
